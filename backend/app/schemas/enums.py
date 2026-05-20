from enum import StrEnum


class QuizQuestionType(StrEnum):
    MULTIPLE_CHOICE = "multiple_choice"
    SHORT_ANSWER = "short_answer"


class StudyEntityType(StrEnum):
    QUIZ = "quiz"
    FLASHCARD = "flashcard"
