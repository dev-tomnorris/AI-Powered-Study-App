import json
from unittest.mock import AsyncMock, patch

import pytest

from app.schemas.ai import GeneratedStudyItems
from app.schemas.seed import SeedFlashcard, SeedLesson, SeedQuiz, SeedQuizQuestion, SeedTopic
from app.services.content_generator import (
    MAX_MARKDOWN_LENGTH,
    MAX_MARKDOWN_FLASHCARDS,
    MAX_MARKDOWN_QUESTIONS,
    ContentGenerationError,
    _count_markdown_table_rows,
    _markdown_study_targets,
    build_markdown_generation_prompt,
    parse_generated_study_items,
)
from app.services.ollama import OllamaUnavailableError


def test_explain_returns_mocked_response(client, seeded_lesson: dict[str, int]) -> None:
    with patch(
        "app.routers.ai.explain_with_cache",
        new=AsyncMock(return_value=("Mock explanation", False)),
    ):
        response = client.post(
            "/api/ai/explain",
            json={
                "context_type": "quiz",
                "lesson_id": seeded_lesson["lesson_id"],
                "prompt": "What is a string?",
                "user_answer": "int",
                "correct_answer": "str",
                "question_id": seeded_lesson["mcq_id"],
            },
        )

    assert response.status_code == 200
    assert response.json()["explanation"] == "Mock explanation"
    assert response.json()["cached"] is False


def test_explain_returns_503_when_ollama_unavailable(
    client, seeded_lesson: dict[str, int]
) -> None:
    with patch(
        "app.routers.ai.explain_with_cache",
        new=AsyncMock(side_effect=OllamaUnavailableError("Ollama is not running")),
    ):
        response = client.post(
            "/api/ai/explain",
            json={
                "context_type": "flashcard",
                "lesson_id": seeded_lesson["lesson_id"],
                "prompt": "Front",
                "correct_answer": "Back",
            },
        )

    assert response.status_code == 503
    assert "Ollama" in response.json()["detail"]


def test_generate_content_returns_mocked_draft(client) -> None:
    draft = SeedTopic(
        title="Generated",
        description="Desc",
        lessons=[
            SeedLesson(
                title="Lesson",
                body_markdown="Body",
                flashcards=[SeedFlashcard(front="f", back="b")],
                quizzes=[
                    SeedQuiz(
                        title="Quiz",
                        questions=[
                            SeedQuizQuestion(
                                type="short_answer",
                                prompt="Q",
                                correct_answer="a",
                            )
                        ],
                    )
                ],
            )
        ],
    )

    with patch(
        "app.routers.ai.generate_content_draft",
        new=AsyncMock(return_value=draft),
    ):
        response = client.post(
            "/api/ai/generate-content",
            json={"topic_focus": "Python lists"},
        )

    assert response.status_code == 200
    body = response.json()
    assert body["draft"]["title"] == "Generated"
    assert len(body["draft"]["lessons"]) == 1


def test_generate_content_returns_503_when_ollama_unavailable(client) -> None:
    with patch(
        "app.routers.ai.generate_content_draft",
        new=AsyncMock(side_effect=OllamaUnavailableError("Ollama is not running")),
    ):
        response = client.post(
            "/api/ai/generate-content",
            json={"topic_focus": "Rust ownership"},
        )

    assert response.status_code == 503


def test_generate_from_markdown_returns_mocked_draft(client) -> None:
    source = "# Python lists\n\nA list stores ordered items."
    draft = GeneratedStudyItems(
        suggested_title="Python lists",
        flashcards=[SeedFlashcard(front="What is a list?", back="An ordered collection")],
        quizzes=[
            SeedQuiz(
                title="Quiz",
                questions=[
                    SeedQuizQuestion(
                        type="short_answer",
                        prompt="Mutable sequence type?",
                        correct_answer="list",
                    )
                ],
            )
        ],
    )

    with patch(
        "app.routers.ai.generate_study_items_from_markdown",
        new=AsyncMock(return_value=draft),
    ):
        response = client.post(
            "/api/ai/generate-from-markdown",
            json={"body_markdown": source},
        )

    assert response.status_code == 200
    body = response.json()
    assert body["source_markdown"] == source
    assert body["draft"]["suggested_title"] == "Python lists"
    assert len(body["draft"]["flashcards"]) == 1
    assert len(body["draft"]["quizzes"]) == 1
    assert "body_markdown" not in body["draft"]
    assert "lessons" not in body["draft"]


def test_generate_from_markdown_uses_lesson_body(client, seeded_lesson: dict[str, int]) -> None:
    draft = GeneratedStudyItems(
        suggested_title="Test Lesson",
        flashcards=[SeedFlashcard(front="Q", back="A")],
        quizzes=[],
    )

    with patch(
        "app.routers.ai.generate_study_items_from_markdown",
        new=AsyncMock(return_value=draft),
    ):
        response = client.post(
            "/api/ai/generate-from-markdown",
            json={"lesson_id": seeded_lesson["lesson_id"]},
        )

    assert response.status_code == 200
    assert response.json()["source_markdown"] == "Lesson body"


def test_generate_from_markdown_returns_404_for_invalid_lesson(client) -> None:
    response = client.post(
        "/api/ai/generate-from-markdown",
        json={"lesson_id": 99999},
    )

    assert response.status_code == 404
    assert response.json()["detail"] == "Lesson not found"


def test_generate_from_markdown_returns_422_for_empty_markdown(client) -> None:
    response = client.post(
        "/api/ai/generate-from-markdown",
        json={"body_markdown": "   "},
    )

    assert response.status_code == 422
    assert response.json()["detail"] == "Markdown source is empty"


def test_generate_from_markdown_returns_422_for_over_limit(client) -> None:
    response = client.post(
        "/api/ai/generate-from-markdown",
        json={"body_markdown": "x" * (MAX_MARKDOWN_LENGTH + 1)},
    )

    assert response.status_code == 422
    detail = response.json()["detail"]
    if isinstance(detail, list):
        assert any("12000" in str(item) for item in detail)
    else:
        assert "maximum length" in detail


def test_generate_from_markdown_returns_503_when_ollama_unavailable(client) -> None:
    with patch(
        "app.routers.ai.generate_study_items_from_markdown",
        new=AsyncMock(side_effect=OllamaUnavailableError("Ollama is not running")),
    ):
        response = client.post(
            "/api/ai/generate-from-markdown",
            json={"body_markdown": "# Notes\n\nSome content here."},
        )

    assert response.status_code == 503
    assert "Ollama" in response.json()["detail"]


def test_parse_generated_study_items_parses_valid_json() -> None:
    raw = """
    {
      "suggested_title": "Intro",
      "flashcards": [{"front": "F", "back": "B"}],
      "quizzes": [{
        "title": "Check",
        "questions": [{
          "type": "short_answer",
          "prompt": "P",
          "correct_answer": "A"
        }]
      }]
    }
    """
    items = parse_generated_study_items(raw)
    assert items.suggested_title == "Intro"
    assert len(items.flashcards) == 1
    assert items.quizzes[0].questions[0].correct_answer == "A"


def test_parse_generated_study_items_rejects_invalid_json() -> None:
    with pytest.raises(ContentGenerationError, match="not valid JSON"):
        parse_generated_study_items("not json at all")


def test_generate_study_items_from_markdown_retries_on_malformed_json() -> None:
    import asyncio

    from app.config import get_settings
    from app.services.content_generator import generate_study_items_from_markdown

    valid = """
    {
      "suggested_title": "Retry ok",
      "flashcards": [{"front": "F", "back": "B"}],
      "quizzes": []
    }
    """
    with patch(
        "app.services.content_generator.generate_json",
        new=AsyncMock(side_effect=["not json", valid]),
    ):
        items = asyncio.run(generate_study_items_from_markdown("# Notes", get_settings()))

    assert items.suggested_title == "Retry ok"
    assert len(items.flashcards) == 1


def test_markdown_study_targets_scale_with_source_length() -> None:
    assert _markdown_study_targets("short") == (3, 2)
    assert _markdown_study_targets("x" * 800) == (6, 4)
    assert _markdown_study_targets("x" * 3000) == (10, 6)
    assert _markdown_study_targets("x" * 5000) == (MAX_MARKDOWN_FLASHCARDS, MAX_MARKDOWN_QUESTIONS)


def test_markdown_study_targets_scale_with_cheat_sheet_tables() -> None:
    cheat_sheet = """# Keybindings

## Core

| Action | Keybinding |
| ------ | ---------- |
| Close window | `SUPER + W` |
| Fullscreen | `SUPER + F` |

## Workspaces

| Action | Keybinding |
| ------ | ---------- |
| Workspace 1 | `SUPER + 1` |
| Next workspace | `SUPER + TAB` |
"""
    # Duplicate rows to simulate a dense cheat sheet
    rows = _count_markdown_table_rows(cheat_sheet)
    assert rows == 4
    dense = cheat_sheet + "\n".join(
        f"| Action {i} | `SUPER + {i}` |" for i in range(30)
    )
    assert _count_markdown_table_rows(dense) >= 30
    flashcards, questions = _markdown_study_targets(dense)
    assert flashcards >= 15
    assert questions >= 8


def test_build_markdown_generation_prompt_includes_cheat_sheet_hints() -> None:
    cheat_sheet = "# Bindings\n\n| Action | Keybinding |\n| --- | --- |\n"
    cheat_sheet += "\n".join(f"| Do thing {i} | `SUPER + {i}` |" for i in range(12))
    prompt = build_markdown_generation_prompt(cheat_sheet)
    assert "markdown tables" in prompt
    assert "cheat sheet" in prompt
    assert "Keybinding for:" in prompt


def test_build_markdown_generation_prompt_includes_scaled_targets() -> None:
    long_source = "# Notes\n\n" + ("Fact line.\n" * 400)
    prompt = build_markdown_generation_prompt(long_source)
    assert f"Target {MAX_MARKDOWN_FLASHCARDS} flashcards" in prompt
    assert f"{MAX_MARKDOWN_QUESTIONS} quiz questions" in prompt


def test_parse_generated_study_items_enforces_markdown_caps() -> None:
    flashcards = [{"front": f"Q{i}", "back": f"A{i}"} for i in range(35)]
    questions = [
        {
            "type": "short_answer",
            "prompt": f"P{i}",
            "correct_answer": f"a{i}",
        }
        for i in range(25)
    ]
    raw = json.dumps(
        {
            "suggested_title": "Big",
            "flashcards": flashcards,
            "quizzes": [{"title": "Quiz", "questions": questions}],
        }
    )
    items = parse_generated_study_items(raw)
    assert len(items.flashcards) == MAX_MARKDOWN_FLASHCARDS
    assert sum(len(quiz.questions) for quiz in items.quizzes) == MAX_MARKDOWN_QUESTIONS
