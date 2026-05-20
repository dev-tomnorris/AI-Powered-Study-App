import json
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.schemas.enums import QuizQuestionType


class TopicBase(BaseModel):
    title: str = Field(min_length=1, max_length=255)
    description: str = ""
    sort_order: int = 0


class TopicCreate(TopicBase):
    pass


class TopicUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=255)
    description: str | None = None
    sort_order: int | None = None


class TopicRead(TopicBase):
    model_config = ConfigDict(from_attributes=True)

    id: int


class LessonBase(BaseModel):
    title: str = Field(min_length=1, max_length=255)
    body_markdown: str = ""
    sort_order: int = 0


class LessonCreate(LessonBase):
    topic_id: int


class LessonCreateBody(LessonBase):
    pass


class LessonUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=255)
    body_markdown: str | None = None
    sort_order: int | None = None


class LessonRead(LessonBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    topic_id: int


class FlashcardBase(BaseModel):
    front: str = Field(min_length=1)
    back: str = Field(min_length=1)


class FlashcardCreate(FlashcardBase):
    lesson_id: int


class FlashcardCreateBody(FlashcardBase):
    pass


class FlashcardUpdate(BaseModel):
    front: str | None = Field(default=None, min_length=1)
    back: str | None = Field(default=None, min_length=1)


class FlashcardRead(FlashcardBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    lesson_id: int


class QuizBase(BaseModel):
    title: str = Field(min_length=1, max_length=255)


class QuizCreate(QuizBase):
    lesson_id: int


class QuizCreateBody(QuizBase):
    pass


class QuizUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=255)


class QuizRead(QuizBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    lesson_id: int


def _validate_mcq_options(options_json: str | None, question_type: QuizQuestionType) -> None:
    if question_type != QuizQuestionType.MULTIPLE_CHOICE:
        return
    if not options_json:
        raise ValueError("options_json is required for multiple_choice questions")
    try:
        options = json.loads(options_json)
    except json.JSONDecodeError as exc:
        raise ValueError("options_json must be valid JSON array") from exc
    if not isinstance(options, list) or len(options) < 2:
        raise ValueError("multiple_choice questions require at least 2 options")


class QuizQuestionBase(BaseModel):
    type: QuizQuestionType
    prompt: str = Field(min_length=1)
    options_json: str | None = None
    correct_answer: str = Field(min_length=1)
    explanation: str = ""

    @model_validator(mode="after")
    def validate_question_rules(self) -> "QuizQuestionBase":
        _validate_mcq_options(self.options_json, self.type)
        return self


class QuizQuestionCreate(QuizQuestionBase):
    quiz_id: int


class QuizQuestionCreateBody(QuizQuestionBase):
    pass


class QuizQuestionUpdate(BaseModel):
    type: QuizQuestionType | None = None
    prompt: str | None = Field(default=None, min_length=1)
    options_json: str | None = None
    correct_answer: str | None = Field(default=None, min_length=1)
    explanation: str | None = None


class QuizQuestionRead(QuizQuestionBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    quiz_id: int


class StudyAttemptBase(BaseModel):
    entity_type: str
    entity_id: int
    correct: bool
    payload_json: str | None = None


class StudyAttemptCreate(StudyAttemptBase):
    pass


class StudyAttemptRead(StudyAttemptBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    created_at: datetime
