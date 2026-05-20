from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Flashcard, StudyAttempt
from app.schemas.enums import StudyEntityType
from app.schemas.study import FlashcardSessionStats

SESSION_GAP = timedelta(minutes=30)


def get_last_flashcard_session_stats(lesson_id: int, db: Session) -> FlashcardSessionStats:
    """Return correct/total for the most recent study session on this lesson's flashcards."""
    flashcard_ids = list(
        db.scalars(select(Flashcard.id).where(Flashcard.lesson_id == lesson_id))
    )
    if not flashcard_ids:
        return FlashcardSessionStats(correct=0, total=0, has_session=False)

    attempts = list(
        db.scalars(
            select(StudyAttempt)
            .where(
                StudyAttempt.entity_type == StudyEntityType.FLASHCARD.value,
                StudyAttempt.entity_id.in_(flashcard_ids),
            )
            .order_by(StudyAttempt.created_at.desc())
        )
    )
    if not attempts:
        return FlashcardSessionStats(correct=0, total=0, has_session=False)

    session_attempts = [attempts[0]]
    for attempt in attempts[1:]:
        previous = session_attempts[-1]
        if previous.created_at - attempt.created_at <= SESSION_GAP:
            session_attempts.append(attempt)
        else:
            break

    correct = sum(1 for attempt in session_attempts if attempt.correct)
    return FlashcardSessionStats(correct=correct, total=len(session_attempts), has_session=True)
