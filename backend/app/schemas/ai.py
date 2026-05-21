from enum import StrEnum

from pydantic import BaseModel, Field, model_validator

from app.schemas.seed import SeedFlashcard, SeedQuiz, SeedTopic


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


class GenerateFromMarkdownRequest(BaseModel):
    body_markdown: str | None = Field(default=None, max_length=12000)
    lesson_id: int | None = Field(default=None, gt=0)
    title_hint: str | None = Field(default=None, max_length=200)

    @model_validator(mode="after")
    def require_markdown_or_lesson(self) -> "GenerateFromMarkdownRequest":
        if self.body_markdown is None and self.lesson_id is None:
            raise ValueError("Either body_markdown or lesson_id is required")
        return self


class GeneratedStudyItems(BaseModel):
    suggested_title: str
    flashcards: list[SeedFlashcard] = Field(default_factory=list)
    quizzes: list[SeedQuiz] = Field(default_factory=list)


class GenerateFromMarkdownResponse(BaseModel):
    draft: GeneratedStudyItems
    source_markdown: str
