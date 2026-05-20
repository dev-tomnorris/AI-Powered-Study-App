from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Lesson, Topic
from app.schemas import LessonRead

router = APIRouter(prefix="/api/lessons", tags=["lessons"])


@router.get("", response_model=list[LessonRead])
def list_lessons(
    topic_id: int | None = Query(default=None),
    db: Session = Depends(get_db),
) -> list[Lesson]:
    query = select(Lesson).order_by(Lesson.sort_order, Lesson.id)
    if topic_id is not None:
        topic = db.get(Topic, topic_id)
        if topic is None:
            raise HTTPException(status_code=404, detail="Topic not found")
        query = query.where(Lesson.topic_id == topic_id)
    return list(db.scalars(query))


@router.get("/{lesson_id}", response_model=LessonRead)
def get_lesson(lesson_id: int, db: Session = Depends(get_db)) -> Lesson:
    lesson = db.get(Lesson, lesson_id)
    if lesson is None:
        raise HTTPException(status_code=404, detail="Lesson not found")
    return lesson
