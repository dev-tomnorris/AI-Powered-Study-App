from pydantic import BaseModel, Field


class FlashcardAttemptCreate(BaseModel):
    flashcard_id: int = Field(gt=0)
    correct: bool


class FlashcardSessionStats(BaseModel):
    correct: int
    total: int
    has_session: bool


class QuizAnswerItem(BaseModel):
    question_id: int = Field(gt=0)
    answer: str


class QuizSubmitRequest(BaseModel):
    quiz_id: int = Field(gt=0)
    answers: list[QuizAnswerItem]


class QuestionResult(BaseModel):
    question_id: int
    correct: bool
    user_answer: str
    correct_answer: str
    explanation: str


class QuizSubmitResponse(BaseModel):
    quiz_id: int
    lesson_id: int
    correct_count: int
    total_count: int
    score_percent: float
    results: list[QuestionResult]


class WeakAreaItem(BaseModel):
    kind: str
    topic_id: int
    topic_title: str
    lesson_id: int | None
    lesson_title: str | None
    reasons: list[str]
    review_lesson_id: int | None
