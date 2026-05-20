from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Flashcard, Lesson
from app.schemas import FlashcardRead

router = APIRouter(prefix="/api/lessons", tags=["flashcards"])


@router.get("/{lesson_id}/flashcards", response_model=list[FlashcardRead])
def list_lesson_flashcards(lesson_id: int, db: Session = Depends(get_db)) -> list[Flashcard]:
    lesson = db.get(Lesson, lesson_id)
    if lesson is None:
        raise HTTPException(status_code=404, detail="Lesson not found")
    return list(
        db.scalars(
            select(Flashcard)
            .where(Flashcard.lesson_id == lesson_id)
            .order_by(Flashcard.id)
        )
    )
