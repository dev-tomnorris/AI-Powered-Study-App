import json
from datetime import UTC, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Flashcard, Lesson, Quiz, StudyAttempt, Topic
from app.schemas.enums import StudyEntityType
from app.schemas.study import WeakAreaItem

QUIZ_ATTEMPT_LIMIT = 5
QUIZ_WEAK_THRESHOLD = 70.0
FLASHCARD_AGAIN_WINDOW = timedelta(days=7)
FLASHCARD_AGAIN_MIN_COUNT = 2


def _quiz_score_percent(attempt: StudyAttempt) -> float | None:
    if not attempt.payload_json:
        return 100.0 if attempt.correct else 0.0
    try:
        payload = json.loads(attempt.payload_json)
        if "score_percent" in payload:
            return float(payload["score_percent"])
    except (json.JSONDecodeError, TypeError, ValueError):
        pass
    return 100.0 if attempt.correct else 0.0


def _lesson_quiz_attempt_scores(lesson_id: int, db: Session) -> list[float]:
    quiz_ids = list(db.scalars(select(Quiz.id).where(Quiz.lesson_id == lesson_id)))
    if not quiz_ids:
        return []

    attempts = list(
        db.scalars(
            select(StudyAttempt)
            .where(
                StudyAttempt.entity_type == StudyEntityType.QUIZ.value,
                StudyAttempt.entity_id.in_(quiz_ids),
            )
            .order_by(StudyAttempt.created_at.desc())
            .limit(QUIZ_ATTEMPT_LIMIT)
        )
    )
    return [score for attempt in attempts if (score := _quiz_score_percent(attempt)) is not None]


def _flashcard_again_count(lesson_id: int, db: Session, now: datetime) -> int:
    flashcard_ids = list(db.scalars(select(Flashcard.id).where(Flashcard.lesson_id == lesson_id)))
    if not flashcard_ids:
        return 0

    since = now - FLASHCARD_AGAIN_WINDOW
    attempts = list(
        db.scalars(
            select(StudyAttempt).where(
                StudyAttempt.entity_type == StudyEntityType.FLASHCARD.value,
                StudyAttempt.entity_id.in_(flashcard_ids),
                StudyAttempt.correct.is_(False),
                StudyAttempt.created_at >= since,
            )
        )
    )
    return len(attempts)


def _lesson_weak_reasons(lesson_id: int, db: Session, now: datetime) -> list[str]:
    reasons: list[str] = []

    quiz_scores = _lesson_quiz_attempt_scores(lesson_id, db)
    if quiz_scores:
        average = sum(quiz_scores) / len(quiz_scores)
        if average < QUIZ_WEAK_THRESHOLD:
            reasons.append(
                f"Quiz average {average:.0f}% over last {len(quiz_scores)} attempt(s) (below {QUIZ_WEAK_THRESHOLD:.0f}%)"
            )

    again_count = _flashcard_again_count(lesson_id, db, now)
    if again_count >= FLASHCARD_AGAIN_MIN_COUNT:
        reasons.append(
            f"{again_count} flashcard 'Again' marks in the last {FLASHCARD_AGAIN_WINDOW.days} days"
        )

    return reasons


def get_weak_areas(db: Session) -> list[WeakAreaItem]:
    now = datetime.now(UTC)
    topics = list(db.scalars(select(Topic).order_by(Topic.sort_order, Topic.id)))
    weak_items: list[WeakAreaItem] = []

    for topic in topics:
        lessons = list(
            db.scalars(
                select(Lesson)
                .where(Lesson.topic_id == topic.id)
                .order_by(Lesson.sort_order, Lesson.id)
            )
        )

        for lesson in lessons:
            reasons = _lesson_weak_reasons(lesson.id, db, now)
            if not reasons:
                continue

            weak_items.append(
                WeakAreaItem(
                    kind="lesson",
                    topic_id=topic.id,
                    topic_title=topic.title,
                    lesson_id=lesson.id,
                    lesson_title=lesson.title,
                    reasons=reasons,
                    review_lesson_id=lesson.id,
                )
            )

    weak_items.sort(
        key=lambda item: (item.topic_title.lower(), (item.lesson_title or "").lower())
    )
    return weak_items
