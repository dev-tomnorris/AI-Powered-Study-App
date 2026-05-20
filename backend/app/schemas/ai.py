from enum import StrEnum

from pydantic import BaseModel, Field

from app.schemas.seed import SeedTopic


class ExplainContextType(StrEnum):
    QUIZ = "quiz"
    FLASHCARD = "flashcard"


class ExplainRequest(BaseModel):
    context_type: ExplainContextType
    lesson_id: int = Field(gt=0)
    prompt: str = Field(min_length=1, max_length=2000)
    user_answer: str | None = Field(default=None, max_length=2000)
    correct_answer: str | None = Field(default=None, max_length=2000)
    question_id: int | None = Field(default=None, gt=0)


class ExplainResponse(BaseModel):
    explanation: str
    cached: bool = False


class GenerateContentRequest(BaseModel):
    topic_focus: str = Field(min_length=3, max_length=500)


class GenerateContentResponse(BaseModel):
    draft: SeedTopic
