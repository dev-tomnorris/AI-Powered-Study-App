import json
import re

from pydantic import ValidationError

from app.config import Settings
from app.schemas.content import QuizQuestionBase
from app.schemas.enums import QuizQuestionType
from app.schemas.ai import GeneratedStudyItems
from app.schemas.seed import SeedFlashcard, SeedLesson, SeedQuiz, SeedQuizQuestion, SeedTopic
from app.services.ollama import AI_RATE_LIMIT, OllamaUnavailableError, generate_json

MAX_FLASHCARDS = 5
MAX_QUESTIONS = 5
MAX_MARKDOWN_FLASHCARDS = 30
MAX_MARKDOWN_QUESTIONS = 20
MAX_LESSONS = 1
MAX_MARKDOWN_LENGTH = 12000


def _is_table_separator(line: str) -> bool:
    stripped = line.strip()
    if not stripped.startswith("|"):
        return False
    cells = [cell.strip() for cell in stripped.strip("|").split("|")]
    return bool(cells) and all(re.fullmatch(r":?-+:?", cell or "-") for cell in cells)


def _count_markdown_table_rows(body_markdown: str) -> int:
    """Count data rows in markdown pipe tables (excludes separators and header rows)."""
    count = 0
    for line in body_markdown.splitlines():
        stripped = line.strip()
        if not stripped.startswith("|") or stripped.count("|") < 2:
            continue
        if _is_table_separator(stripped):
            continue
        cells = [cell.strip() for cell in stripped.strip("|").split("|")]
        if len(cells) < 2 or not cells[0]:
            continue
        if cells[0].lower() in {"action", "actions"}:
            continue
        count += 1
    return count


def _markdown_study_targets(body_markdown: str) -> tuple[int, int]:
    """Scale requested flashcard/quiz counts with source length and table density."""
    text = body_markdown.strip()
    length = len(text)
    table_rows = _count_markdown_table_rows(text)

    if table_rows >= 15:
        target_flashcards = min(MAX_MARKDOWN_FLASHCARDS, max(15, table_rows // 2))
        target_questions = min(MAX_MARKDOWN_QUESTIONS, max(8, table_rows // 4))
        return target_flashcards, target_questions

    if length < 400:
        return 3, 2
    if length < 1500:
        return 6, 4
    if length < 4000:
        return 10, 6
    return MAX_MARKDOWN_FLASHCARDS, MAX_MARKDOWN_QUESTIONS


def _markdown_format_hints(body_markdown: str) -> str:
    table_rows = _count_markdown_table_rows(body_markdown)
    if table_rows < 10:
        return ""

    return f"""
- Source format: markdown tables (reference / cheat sheet). About {table_rows} table rows detected.
- Treat each table row as one study fact (action ↔ keybinding, term ↔ definition, etc.).
- Flashcard patterns: "Keybinding for: {{action}}?" → exact keybinding; or "What does {{keybinding}} do?" → action.
- Sample rows from many sections across the full document; do not stop after the first table.
- If a "daily driver", "recommended", or "muscle memory" section exists, include it AND other sections.
- For multiple_choice quizzes, use wrong answers taken from other rows in this same document.
"""


class ContentGenerationError(Exception):
    """Raised when generated content cannot be parsed or validated."""


def build_generation_prompt(topic_focus: str, *, retry: bool = False) -> str:
    prefix = ""
    if retry:
        prefix = (
            "Your previous response was invalid JSON or did not match the schema. "
            "Return ONLY corrected JSON.\n\n"
        )

    return prefix + f"""You are a study content generator for programming and engineering topics.
Return ONLY valid JSON for a single topic object (no markdown, no commentary).

Schema:
{{
  "title": "string",
  "description": "string",
  "sort_order": 0,
  "lessons": [
    {{
      "title": "string",
      "body_markdown": "string (short lesson in markdown)",
      "sort_order": 0,
      "flashcards": [{{"front": "string", "back": "string"}}],
      "quizzes": [
        {{
          "title": "string",
          "questions": [
            {{
              "type": "multiple_choice",
              "prompt": "string",
              "options_json": "[\\"option A\\", \\"option B\\", \\"option C\\"]",
              "correct_answer": "exact option text",
              "explanation": "string"
            }},
            {{
              "type": "short_answer",
              "prompt": "string",
              "options_json": null,
              "correct_answer": "string",
              "explanation": "string"
            }}
          ]
        }}
      ]
    }}
  ]
}}

Rules:
- Exactly 1 lesson in the lessons array.
- At most {MAX_FLASHCARDS} flashcards.
- At most {MAX_QUESTIONS} quiz questions total across all quizzes (prefer 1 quiz).
- multiple_choice must include options_json as a JSON array string with at least 2 options.
- correct_answer for multiple_choice must exactly match one option string.

Topic focus: {topic_focus}
"""


def build_markdown_generation_prompt(
    body_markdown: str,
    title_hint: str | None = None,
    *,
    retry: bool = False,
) -> str:
    prefix = ""
    if retry:
        prefix = (
            "Your previous response was invalid JSON or did not match the schema. "
            "Return ONLY corrected JSON.\n\n"
        )

    title_line = ""
    if title_hint and title_hint.strip():
        title_line = f"\nSuggested title hint: {title_hint.strip()}\n"

    target_flashcards, target_questions = _markdown_study_targets(body_markdown)
    format_hints = _markdown_format_hints(body_markdown)

    return prefix + f"""You are a study content generator. Create flashcards and quiz questions from the source document below.
Return ONLY valid JSON (no markdown fences, no commentary).

Schema:
{{
  "suggested_title": "string (short title derived from the source)",
  "flashcards": [{{"front": "string", "back": "string"}}],
  "quizzes": [
    {{
      "title": "string",
      "questions": [
        {{
          "type": "multiple_choice",
          "prompt": "string",
          "options_json": "[\\"option A\\", \\"option B\\", \\"option C\\"]",
          "correct_answer": "exact option text",
          "explanation": "string"
        }},
        {{
          "type": "short_answer",
          "prompt": "string",
          "options_json": null,
          "correct_answer": "string",
          "explanation": "string"
        }}
      ]
    }}
  ]
}}

Rules:
- Create flashcards and quiz questions ONLY from facts explicitly present in the source.
- Do not invent concepts, APIs, or examples not in the source.
- Target {target_flashcards} flashcards and {target_questions} quiz questions for this source.
- Generate up to those targets when the source has enough distinct facts; cover the full document, not just the opening section.
- Hard maximum: {MAX_MARKDOWN_FLASHCARDS} flashcards and {MAX_MARKDOWN_QUESTIONS} quiz questions total (prefer 1 quiz).
- Use a mix of multiple_choice and short_answer where appropriate.
- multiple_choice must include options_json as a JSON array string with at least 2 options.
- correct_answer for multiple_choice must exactly match one option string.
{format_hints}{title_line}
Source document (markdown):
---
{body_markdown}
---
"""


def _extract_json_object(raw: str) -> dict:
    text = raw.strip()
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text)
        text = re.sub(r"\s*```$", "", text)

    try:
        parsed = json.loads(text)
        if isinstance(parsed, dict):
            return parsed
    except json.JSONDecodeError:
        pass

    start = text.find("{")
    end = text.rfind("}")
    if start >= 0 and end > start:
        snippet = text[start : end + 1]
        parsed = json.loads(snippet)
        if isinstance(parsed, dict):
            return parsed

    raise ContentGenerationError("Model response is not valid JSON.")


def _normalize_options_json(value: str | list | None) -> str | None:
    if value is None:
        return None
    if isinstance(value, list):
        return json.dumps([str(item) for item in value])
    text = str(value).strip()
    if text.startswith("["):
        return text
    return json.dumps([part.strip() for part in text.split("|") if part.strip()])


def _normalize_question(raw: dict) -> SeedQuizQuestion:
    question_type = QuizQuestionType(str(raw.get("type", "")).strip())
    options_json = _normalize_options_json(raw.get("options_json"))
    question = SeedQuizQuestion(
        type=question_type,
        prompt=str(raw.get("prompt", "")).strip(),
        options_json=options_json,
        correct_answer=str(raw.get("correct_answer", "")).strip(),
        explanation=str(raw.get("explanation", "")).strip(),
    )
    QuizQuestionBase.model_validate(question.model_dump())
    return question


def _enforce_limits(topic: SeedTopic) -> SeedTopic:
    if len(topic.lessons) > MAX_LESSONS:
        topic.lessons = topic.lessons[:MAX_LESSONS]
    if not topic.lessons:
        raise ContentGenerationError("Generated topic must include one lesson.")

    lesson = topic.lessons[0]
    if len(lesson.flashcards) > MAX_FLASHCARDS:
        lesson.flashcards = lesson.flashcards[:MAX_FLASHCARDS]

    question_count = 0
    trimmed_quizzes: list[SeedQuiz] = []
    for quiz in lesson.quizzes:
        remaining = MAX_QUESTIONS - question_count
        if remaining <= 0:
            break
        questions = quiz.questions[:remaining]
        question_count += len(questions)
        trimmed_quizzes.append(
            SeedQuiz(title=quiz.title, questions=questions)
        )
    lesson.quizzes = trimmed_quizzes
    return topic


def _enforce_study_item_limits(items: GeneratedStudyItems) -> GeneratedStudyItems:
    flashcards = items.flashcards[:MAX_MARKDOWN_FLASHCARDS]

    question_count = 0
    trimmed_quizzes: list[SeedQuiz] = []
    for quiz in items.quizzes:
        remaining = MAX_MARKDOWN_QUESTIONS - question_count
        if remaining <= 0:
            break
        questions = quiz.questions[:remaining]
        question_count += len(questions)
        trimmed_quizzes.append(SeedQuiz(title=quiz.title, questions=questions))

    return GeneratedStudyItems(
        suggested_title=items.suggested_title.strip(),
        flashcards=flashcards,
        quizzes=trimmed_quizzes,
    )


def parse_generated_study_items(raw: str) -> GeneratedStudyItems:
    data = _extract_json_object(raw)
    suggested_title = str(data.get("suggested_title", "")).strip()
    if not suggested_title:
        raise ContentGenerationError("Generated study items must include suggested_title.")

    raw_flashcards = data.get("flashcards", [])
    if not isinstance(raw_flashcards, list):
        raise ContentGenerationError("flashcards must be an array.")

    flashcards: list[SeedFlashcard] = []
    for card in raw_flashcards:
        if not isinstance(card, dict):
            continue
        front = str(card.get("front", "")).strip()
        back = str(card.get("back", "")).strip()
        if front and back:
            flashcards.append(SeedFlashcard(front=front, back=back))

    raw_quizzes = data.get("quizzes", [])
    if not isinstance(raw_quizzes, list):
        raise ContentGenerationError("quizzes must be an array.")

    quizzes: list[SeedQuiz] = []
    for quiz in raw_quizzes:
        if not isinstance(quiz, dict):
            continue
        raw_questions = quiz.get("questions", [])
        if not isinstance(raw_questions, list):
            continue
        normalized_questions = [
            _normalize_question(question)
            for question in raw_questions
            if isinstance(question, dict)
        ]
        title = str(quiz.get("title", "")).strip() or "Quiz"
        quizzes.append(SeedQuiz(title=title, questions=normalized_questions))

    if not flashcards and not any(quiz.questions for quiz in quizzes):
        raise ContentGenerationError(
            "Generated study items must include at least one flashcard or quiz question."
        )

    items = GeneratedStudyItems(
        suggested_title=suggested_title,
        flashcards=flashcards,
        quizzes=quizzes,
    )
    return _enforce_study_item_limits(items)


def parse_generated_topic(raw: str) -> SeedTopic:
    data = _extract_json_object(raw)
    topic = SeedTopic.model_validate(data)

    normalized_lessons: list[SeedLesson] = []
    for lesson in topic.lessons[:MAX_LESSONS]:
        normalized_quizzes: list[SeedQuiz] = []
        for quiz in lesson.quizzes:
            normalized_questions = [_normalize_question(q.model_dump()) for q in quiz.questions]
            normalized_quizzes.append(SeedQuiz(title=quiz.title, questions=normalized_questions))
        normalized_lessons.append(
            SeedLesson(
                title=lesson.title,
                body_markdown=lesson.body_markdown,
                sort_order=lesson.sort_order,
                flashcards=[SeedFlashcard(front=c.front, back=c.back) for c in lesson.flashcards],
                quizzes=normalized_quizzes,
            )
        )

    topic = SeedTopic(
        title=topic.title.strip(),
        description=topic.description.strip(),
        sort_order=topic.sort_order,
        lessons=normalized_lessons,
    )
    return _enforce_limits(topic)


async def generate_content_draft(topic_focus: str, settings: Settings) -> SeedTopic:
    AI_RATE_LIMIT.check()

    last_error: Exception | None = None
    for attempt in range(2):
        try:
            prompt = build_generation_prompt(topic_focus, retry=attempt > 0)
            raw = await generate_json(prompt, settings)
            return parse_generated_topic(raw)
        except (ContentGenerationError, ValidationError, json.JSONDecodeError, ValueError) as exc:
            last_error = exc
        except OllamaUnavailableError:
            raise

    message = "Could not parse valid study content from the model."
    if last_error:
        message = f"{message} ({last_error})"
    raise ContentGenerationError(message) from last_error


async def generate_study_items_from_markdown(
    body_markdown: str,
    settings: Settings,
    title_hint: str | None = None,
) -> GeneratedStudyItems:
    AI_RATE_LIMIT.check()

    last_error: Exception | None = None
    for attempt in range(2):
        try:
            prompt = build_markdown_generation_prompt(
                body_markdown,
                title_hint,
                retry=attempt > 0,
            )
            raw = await generate_json(prompt, settings)
            return parse_generated_study_items(raw)
        except (ContentGenerationError, ValidationError, json.JSONDecodeError, ValueError) as exc:
            last_error = exc
        except OllamaUnavailableError:
            raise

    message = "Could not parse valid study items from the model."
    if last_error:
        message = f"{message} ({last_error})"
    raise ContentGenerationError(message) from last_error
