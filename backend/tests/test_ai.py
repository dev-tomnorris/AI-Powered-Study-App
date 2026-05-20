from unittest.mock import AsyncMock, patch

from app.schemas.seed import SeedFlashcard, SeedLesson, SeedQuiz, SeedQuizQuestion, SeedTopic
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
