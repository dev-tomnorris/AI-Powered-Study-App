import json

from app.models import QuizQuestion
from app.schemas.enums import QuizQuestionType


def normalize_text(value: str) -> str:
    return value.strip().lower()


def score_question(question: QuizQuestion, user_answer: str) -> bool:
    if question.type == QuizQuestionType.MULTIPLE_CHOICE.value:
        options: list[str] = []
        if question.options_json:
            try:
                parsed = json.loads(question.options_json)
                if isinstance(parsed, list):
                    options = [str(option) for option in parsed]
            except json.JSONDecodeError:
                options = []

        selected = user_answer
        if user_answer.isdigit():
            index = int(user_answer)
            if 0 <= index < len(options):
                selected = options[index]

        return selected.strip() == question.correct_answer.strip()

    normalized_user = normalize_text(user_answer)
    if normalized_user == normalize_text(question.correct_answer):
        return True

    return False
