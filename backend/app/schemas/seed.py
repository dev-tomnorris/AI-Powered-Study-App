import json

from pydantic import BaseModel, Field

from app.schemas.enums import QuizQuestionType


class SeedQuizQuestion(BaseModel):
    type: QuizQuestionType
    prompt: str
    options_json: str | None = None
    correct_answer: str
    explanation: str = ""


class SeedQuiz(BaseModel):
    title: str
    questions: list[SeedQuizQuestion] = Field(default_factory=list)


class SeedFlashcard(BaseModel):
    front: str
    back: str


class SeedLesson(BaseModel):
    title: str
    body_markdown: str = ""
    sort_order: int = 0
    flashcards: list[SeedFlashcard] = Field(default_factory=list)
    quizzes: list[SeedQuiz] = Field(default_factory=list)


class SeedTopic(BaseModel):
    title: str
    description: str = ""
    sort_order: int = 0
    lessons: list[SeedLesson] = Field(default_factory=list)


class SeedFile(BaseModel):
    topics: list[SeedTopic] = Field(default_factory=list)
