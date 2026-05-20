from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Flashcard, Lesson, Quiz, QuizQuestion, Topic
from app.schemas.content import (
    FlashcardCreateBody,
    FlashcardRead,
    FlashcardUpdate,
    LessonCreateBody,
    LessonRead,
    LessonUpdate,
    QuizCreateBody,
    QuizQuestionBase,
    QuizQuestionCreateBody,
    QuizQuestionRead,
    QuizQuestionUpdate,
    QuizRead,
    QuizUpdate,
    TopicCreate,
    TopicRead,
    TopicUpdate,
)
router = APIRouter(prefix="/api", tags=["admin"])


def _apply_update(model: object, data: dict) -> None:
    for key, value in data.items():
        if value is not None:
            setattr(model, key, value)


def _validate_question_fields(
    *,
    question_type: str,
    options_json: str | None,
    prompt: str,
    correct_answer: str,
    explanation: str,
) -> None:
    QuizQuestionBase.model_validate(
        {
            "type": question_type,
            "prompt": prompt,
            "options_json": options_json,
            "correct_answer": correct_answer,
            "explanation": explanation,
        }
    )


@router.post("/topics", response_model=TopicRead, status_code=201)
def create_topic(payload: TopicCreate, db: Session = Depends(get_db)) -> Topic:
    topic = Topic(**payload.model_dump())
    db.add(topic)
    db.commit()
    db.refresh(topic)
    return topic


@router.patch("/topics/{topic_id}", response_model=TopicRead)
def update_topic(
    topic_id: int,
    payload: TopicUpdate,
    db: Session = Depends(get_db),
) -> Topic:
    topic = db.get(Topic, topic_id)
    if topic is None:
        raise HTTPException(status_code=404, detail="Topic not found")
    _apply_update(topic, payload.model_dump(exclude_unset=True))
    db.commit()
    db.refresh(topic)
    return topic


@router.delete("/topics/{topic_id}", status_code=204)
def delete_topic(topic_id: int, db: Session = Depends(get_db)) -> None:
    topic = db.get(Topic, topic_id)
    if topic is None:
        raise HTTPException(status_code=404, detail="Topic not found")
    db.delete(topic)
    db.commit()


@router.post("/topics/{topic_id}/lessons", response_model=LessonRead, status_code=201)
def create_lesson(
    topic_id: int,
    payload: LessonCreateBody,
    db: Session = Depends(get_db),
) -> Lesson:
    topic = db.get(Topic, topic_id)
    if topic is None:
        raise HTTPException(status_code=404, detail="Topic not found")
    lesson = Lesson(topic_id=topic_id, **payload.model_dump())
    db.add(lesson)
    db.commit()
    db.refresh(lesson)
    return lesson


@router.patch("/lessons/{lesson_id}", response_model=LessonRead)
def update_lesson(
    lesson_id: int,
    payload: LessonUpdate,
    db: Session = Depends(get_db),
) -> Lesson:
    lesson = db.get(Lesson, lesson_id)
    if lesson is None:
        raise HTTPException(status_code=404, detail="Lesson not found")
    _apply_update(lesson, payload.model_dump(exclude_unset=True))
    db.commit()
    db.refresh(lesson)
    return lesson


@router.delete("/lessons/{lesson_id}", status_code=204)
def delete_lesson(lesson_id: int, db: Session = Depends(get_db)) -> None:
    lesson = db.get(Lesson, lesson_id)
    if lesson is None:
        raise HTTPException(status_code=404, detail="Lesson not found")
    db.delete(lesson)
    db.commit()


@router.post("/lessons/{lesson_id}/flashcards", response_model=FlashcardRead, status_code=201)
def create_flashcard(
    lesson_id: int,
    payload: FlashcardCreateBody,
    db: Session = Depends(get_db),
) -> Flashcard:
    lesson = db.get(Lesson, lesson_id)
    if lesson is None:
        raise HTTPException(status_code=404, detail="Lesson not found")
    flashcard = Flashcard(lesson_id=lesson_id, **payload.model_dump())
    db.add(flashcard)
    db.commit()
    db.refresh(flashcard)
    return flashcard


@router.patch("/flashcards/{flashcard_id}", response_model=FlashcardRead)
def update_flashcard(
    flashcard_id: int,
    payload: FlashcardUpdate,
    db: Session = Depends(get_db),
) -> Flashcard:
    flashcard = db.get(Flashcard, flashcard_id)
    if flashcard is None:
        raise HTTPException(status_code=404, detail="Flashcard not found")
    _apply_update(flashcard, payload.model_dump(exclude_unset=True))
    db.commit()
    db.refresh(flashcard)
    return flashcard


@router.delete("/flashcards/{flashcard_id}", status_code=204)
def delete_flashcard(flashcard_id: int, db: Session = Depends(get_db)) -> None:
    flashcard = db.get(Flashcard, flashcard_id)
    if flashcard is None:
        raise HTTPException(status_code=404, detail="Flashcard not found")
    db.delete(flashcard)
    db.commit()


@router.post("/lessons/{lesson_id}/quizzes", response_model=QuizRead, status_code=201)
def create_quiz(
    lesson_id: int,
    payload: QuizCreateBody,
    db: Session = Depends(get_db),
) -> Quiz:
    lesson = db.get(Lesson, lesson_id)
    if lesson is None:
        raise HTTPException(status_code=404, detail="Lesson not found")
    quiz = Quiz(lesson_id=lesson_id, **payload.model_dump())
    db.add(quiz)
    db.commit()
    db.refresh(quiz)
    return quiz


@router.patch("/quizzes/{quiz_id}", response_model=QuizRead)
def update_quiz(
    quiz_id: int,
    payload: QuizUpdate,
    db: Session = Depends(get_db),
) -> Quiz:
    quiz = db.get(Quiz, quiz_id)
    if quiz is None:
        raise HTTPException(status_code=404, detail="Quiz not found")
    _apply_update(quiz, payload.model_dump(exclude_unset=True))
    db.commit()
    db.refresh(quiz)
    return quiz


@router.delete("/quizzes/{quiz_id}", status_code=204)
def delete_quiz(quiz_id: int, db: Session = Depends(get_db)) -> None:
    quiz = db.get(Quiz, quiz_id)
    if quiz is None:
        raise HTTPException(status_code=404, detail="Quiz not found")
    db.delete(quiz)
    db.commit()


@router.post("/quizzes/{quiz_id}/questions", response_model=QuizQuestionRead, status_code=201)
def create_quiz_question(
    quiz_id: int,
    payload: QuizQuestionCreateBody,
    db: Session = Depends(get_db),
) -> QuizQuestion:
    quiz = db.get(Quiz, quiz_id)
    if quiz is None:
        raise HTTPException(status_code=404, detail="Quiz not found")
    question = QuizQuestion(
        quiz_id=quiz_id,
        type=payload.type.value,
        prompt=payload.prompt,
        options_json=payload.options_json,
        correct_answer=payload.correct_answer,
        explanation=payload.explanation,
    )
    db.add(question)
    db.commit()
    db.refresh(question)
    return question


@router.patch("/quiz-questions/{question_id}", response_model=QuizQuestionRead)
def update_quiz_question(
    question_id: int,
    payload: QuizQuestionUpdate,
    db: Session = Depends(get_db),
) -> QuizQuestion:
    question = db.get(QuizQuestion, question_id)
    if question is None:
        raise HTTPException(status_code=404, detail="Quiz question not found")
    _apply_update(question, payload.model_dump(exclude_unset=True))
    if payload.type is not None:
        question.type = payload.type.value
    _validate_question_fields(
        question_type=question.type,
        options_json=question.options_json,
        prompt=question.prompt,
        correct_answer=question.correct_answer,
        explanation=question.explanation,
    )
    db.commit()
    db.refresh(question)
    return question


@router.delete("/quiz-questions/{question_id}", status_code=204)
def delete_quiz_question(question_id: int, db: Session = Depends(get_db)) -> None:
    question = db.get(QuizQuestion, question_id)
    if question is None:
        raise HTTPException(status_code=404, detail="Quiz question not found")
    db.delete(question)
    db.commit()
