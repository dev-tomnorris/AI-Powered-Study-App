import json

from app.models import QuizQuestion
from app.services.quiz_scoring import normalize_text, score_question


def test_normalize_text_trims_and_lowercases() -> None:
    assert normalize_text("  Type  ") == "type"


def test_score_multiple_choice_by_index() -> None:
    question = QuizQuestion(
        id=1,
        quiz_id=1,
        type="multiple_choice",
        prompt="p",
        options_json=json.dumps(["alpha", "beta"]),
        correct_answer="beta",
        explanation="",
    )
    assert score_question(question, "1") is True
    assert score_question(question, "0") is False


def test_score_short_answer_case_insensitive() -> None:
    question = QuizQuestion(
        id=2,
        quiz_id=1,
        type="short_answer",
        prompt="p",
        options_json=None,
        correct_answer="type",
        explanation="",
    )
    assert score_question(question, " Type ") is True
    assert score_question(question, "class") is False
