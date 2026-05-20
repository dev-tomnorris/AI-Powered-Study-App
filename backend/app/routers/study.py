import json

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Flashcard, Lesson, Quiz, QuizQuestion, StudyAttempt
from app.schemas.enums import StudyEntityType
from app.schemas.study import (
    FlashcardAttemptCreate,
    FlashcardSessionStats,
    QuestionResult,
    QuizSubmitRequest,
    QuizSubmitResponse,
    WeakAreaItem,
)
from app.schemas.content import StudyAttemptRead
from app.services.flashcard_stats import get_last_flashcard_session_stats
from app.services.quiz_scoring import score_question
from app.services.weak_areas import get_weak_areas

router = APIRouter(prefix="/api", tags=["study"])


@router.post("/study/flashcard-attempt", response_model=StudyAttemptRead, status_code=201)
def record_flashcard_attempt(
    payload: FlashcardAttemptCreate,
    db: Session = Depends(get_db),
) -> StudyAttempt:
    flashcard = db.get(Flashcard, payload.flashcard_id)
    if flashcard is None:
        raise HTTPException(status_code=404, detail="Flashcard not found")

    attempt = StudyAttempt(
        entity_type=StudyEntityType.FLASHCARD.value,
        entity_id=payload.flashcard_id,
        correct=payload.correct,
        payload_json=None,
    )
    db.add(attempt)
    db.commit()
    db.refresh(attempt)
    return attempt


@router.get(
    "/lessons/{lesson_id}/flashcard-session-stats",
    response_model=FlashcardSessionStats,
)
def flashcard_session_stats(
    lesson_id: int,
    db: Session = Depends(get_db),
) -> FlashcardSessionStats:
    lesson = db.get(Lesson, lesson_id)
    if lesson is None:
        raise HTTPException(status_code=404, detail="Lesson not found")
    return get_last_flashcard_session_stats(lesson_id, db)


@router.post("/study/quiz-submit", response_model=QuizSubmitResponse)
def submit_quiz(
    payload: QuizSubmitRequest,
    db: Session = Depends(get_db),
) -> QuizSubmitResponse:
    quiz = db.get(Quiz, payload.quiz_id)
    if quiz is None:
        raise HTTPException(status_code=404, detail="Quiz not found")

    questions = list(
        db.scalars(
            select(QuizQuestion)
            .where(QuizQuestion.quiz_id == payload.quiz_id)
            .order_by(QuizQuestion.id)
        )
    )
    if not questions:
        raise HTTPException(status_code=400, detail="Quiz has no questions")

    answers_by_id = {item.question_id: item.answer for item in payload.answers}
    results: list[QuestionResult] = []
    correct_count = 0

    for question in questions:
        user_answer = answers_by_id.get(question.id, "")
        is_correct = score_question(question, user_answer)
        if is_correct:
            correct_count += 1
        results.append(
            QuestionResult(
                question_id=question.id,
                correct=is_correct,
                user_answer=user_answer,
                correct_answer=question.correct_answer,
                explanation=question.explanation,
            )
        )

    total_count = len(questions)
    score_percent = round((correct_count / total_count) * 100, 1)

    attempt = StudyAttempt(
        entity_type=StudyEntityType.QUIZ.value,
        entity_id=quiz.id,
        correct=score_percent >= 70.0,
        payload_json=json.dumps(
            {
                "score_percent": score_percent,
                "correct_count": correct_count,
                "total_count": total_count,
                "lesson_id": quiz.lesson_id,
            }
        ),
    )
    db.add(attempt)
    db.commit()

    return QuizSubmitResponse(
        quiz_id=quiz.id,
        lesson_id=quiz.lesson_id,
        correct_count=correct_count,
        total_count=total_count,
        score_percent=score_percent,
        results=results,
    )


@router.get("/weak-areas", response_model=list[WeakAreaItem])
def list_weak_areas(db: Session = Depends(get_db)) -> list[WeakAreaItem]:
    return get_weak_areas(db)
