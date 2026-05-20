from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Lesson, Quiz, QuizQuestion
from app.schemas import QuizQuestionRead, QuizRead

lesson_quizzes_router = APIRouter(prefix="/api/lessons", tags=["quizzes"])
quiz_questions_router = APIRouter(prefix="/api/quizzes", tags=["quizzes"])


@lesson_quizzes_router.get("/{lesson_id}/quizzes", response_model=list[QuizRead])
def list_lesson_quizzes(lesson_id: int, db: Session = Depends(get_db)) -> list[Quiz]:
    lesson = db.get(Lesson, lesson_id)
    if lesson is None:
        raise HTTPException(status_code=404, detail="Lesson not found")
    return list(
        db.scalars(
            select(Quiz).where(Quiz.lesson_id == lesson_id).order_by(Quiz.id)
        )
    )


@quiz_questions_router.get("/{quiz_id}/questions", response_model=list[QuizQuestionRead])
def list_quiz_questions(quiz_id: int, db: Session = Depends(get_db)) -> list[QuizQuestion]:
    quiz = db.get(Quiz, quiz_id)
    if quiz is None:
        raise HTTPException(status_code=404, detail="Quiz not found")
    return list(
        db.scalars(
            select(QuizQuestion)
            .where(QuizQuestion.quiz_id == quiz_id)
            .order_by(QuizQuestion.id)
        )
    )
