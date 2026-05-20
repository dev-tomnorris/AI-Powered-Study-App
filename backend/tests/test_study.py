import json

from datetime import UTC, datetime, timedelta

from app.models import StudyAttempt
from app.schemas.enums import StudyEntityType
from app.services.weak_areas import get_weak_areas


def test_quiz_submit_scores_answers(client, seeded_lesson: dict[str, int]) -> None:
    response = client.post(
        "/api/study/quiz-submit",
        json={
            "quiz_id": seeded_lesson["quiz_id"],
            "answers": [
                {"question_id": seeded_lesson["mcq_id"], "answer": "1"},
                {"question_id": seeded_lesson["short_id"], "answer": "type"},
            ],
        },
    )
    assert response.status_code == 200
    body = response.json()
    assert body["correct_count"] == 2
    assert body["total_count"] == 2
    assert body["score_percent"] == 100.0
    assert all(item["correct"] for item in body["results"])


def test_quiz_submit_records_partial_score(client, seeded_lesson: dict[str, int]) -> None:
    response = client.post(
        "/api/study/quiz-submit",
        json={
            "quiz_id": seeded_lesson["quiz_id"],
            "answers": [
                {"question_id": seeded_lesson["mcq_id"], "answer": "0"},
                {"question_id": seeded_lesson["short_id"], "answer": "wrong"},
            ],
        },
    )
    assert response.status_code == 200
    body = response.json()
    assert body["correct_count"] == 0
    assert body["score_percent"] == 0.0


def test_flashcard_attempt_persists(client, seeded_lesson: dict[str, int]) -> None:
    response = client.post(
        "/api/study/flashcard-attempt",
        json={"flashcard_id": seeded_lesson["flashcard_id"], "correct": False},
    )
    assert response.status_code == 201
    assert response.json()["correct"] is False


def test_weak_areas_flags_low_quiz_average(
    session_factory, seeded_lesson: dict[str, int]
) -> None:
    db_session = session_factory()
    db_session.add(
        StudyAttempt(
            entity_type=StudyEntityType.QUIZ.value,
            entity_id=seeded_lesson["quiz_id"],
            correct=False,
            payload_json=json.dumps(
                {
                    "score_percent": 40.0,
                    "correct_count": 1,
                    "total_count": 2,
                    "lesson_id": seeded_lesson["lesson_id"],
                }
            ),
            created_at=datetime.now(UTC),
        )
    )
    db_session.commit()
    db_session.close()

    verify_session = session_factory()
    weak = get_weak_areas(verify_session)
    verify_session.close()
    lesson_items = [item for item in weak if item.lesson_id == seeded_lesson["lesson_id"]]
    assert len(lesson_items) == 1
    assert any("Quiz average" in reason for reason in lesson_items[0].reasons)


def test_weak_areas_flags_repeated_flashcard_again(
    session_factory, seeded_lesson: dict[str, int]
) -> None:
    db_session = session_factory()
    now = datetime.now(UTC)
    for offset in range(2):
        db_session.add(
            StudyAttempt(
                entity_type=StudyEntityType.FLASHCARD.value,
                entity_id=seeded_lesson["flashcard_id"],
                correct=False,
                created_at=now - timedelta(days=offset),
            )
        )
    db_session.commit()
    db_session.close()

    verify_session = session_factory()
    weak = get_weak_areas(verify_session)
    verify_session.close()
    lesson_items = [item for item in weak if item.lesson_id == seeded_lesson["lesson_id"]]
    assert len(lesson_items) == 1
    assert any("Again" in reason for reason in lesson_items[0].reasons)


def test_weak_areas_api(client, seeded_lesson: dict[str, int], session_factory) -> None:
    db_session = session_factory()
    db_session.add(
        StudyAttempt(
            entity_type=StudyEntityType.QUIZ.value,
            entity_id=seeded_lesson["quiz_id"],
            correct=False,
            payload_json=json.dumps({"score_percent": 0.0}),
            created_at=datetime.now(UTC),
        )
    )
    db_session.commit()
    db_session.close()

    response = client.get("/api/weak-areas")
    assert response.status_code == 200
    data = response.json()
    assert any(item["lesson_id"] == seeded_lesson["lesson_id"] for item in data)
