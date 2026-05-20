import json
import re

from pydantic import ValidationError

from app.config import Settings
from app.schemas.content import QuizQuestionBase
from app.schemas.enums import QuizQuestionType
from app.schemas.seed import SeedFlashcard, SeedLesson, SeedQuiz, SeedQuizQuestion, SeedTopic
from app.services.ollama import AI_RATE_LIMIT, OllamaUnavailableError, generate_json

MAX_FLASHCARDS = 5
MAX_QUESTIONS = 5
MAX_LESSONS = 1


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
