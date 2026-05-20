import json
from collections.abc import Generator
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.db import get_db
from app.main import app
from app.models import (
    Base,
    Flashcard,
    Lesson,
    Quiz,
    QuizQuestion,
    Topic,
)
from app.services.ollama import AI_RATE_LIMIT


@pytest.fixture(autouse=True)
def reset_rate_limiter() -> Generator[None, None, None]:
    AI_RATE_LIMIT.reset()
    yield
    AI_RATE_LIMIT.reset()


@pytest.fixture
def db_engine() -> Generator[Engine, None, None]:
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(bind=engine)
    yield engine
    engine.dispose()


@pytest.fixture
def session_factory(db_engine: Engine):
    return sessionmaker(bind=db_engine, autocommit=False, autoflush=False)


@pytest.fixture
def client(session_factory) -> Generator[TestClient, None, None]:
    def override_get_db() -> Generator[Session, None, None]:
        session = session_factory()
        try:
            yield session
        finally:
            session.close()

    app.dependency_overrides[get_db] = override_get_db
    with patch("app.main.init_db"):
        with TestClient(app) as test_client:
            yield test_client
    app.dependency_overrides.clear()


@pytest.fixture
def seeded_lesson(session_factory) -> dict[str, int]:
    session = session_factory()
    topic = Topic(title="Test Topic", description="For tests", sort_order=0)
    session.add(topic)
    session.flush()

    lesson = Lesson(
        topic_id=topic.id,
        title="Test Lesson",
        body_markdown="Lesson body",
        sort_order=0,
    )
    session.add(lesson)
    session.flush()

    flashcard = Flashcard(lesson_id=lesson.id, front="Q", back="A")
    session.add(flashcard)
    session.flush()

    quiz = Quiz(lesson_id=lesson.id, title="Test Quiz")
    session.add(quiz)
    session.flush()

    mcq = QuizQuestion(
        quiz_id=quiz.id,
        type="multiple_choice",
        prompt="Pick one",
        options_json=json.dumps(["alpha", "beta", "gamma"]),
        correct_answer="beta",
        explanation="beta is correct",
    )
    short = QuizQuestion(
        quiz_id=quiz.id,
        type="short_answer",
        prompt="Keyword?",
        options_json=None,
        correct_answer="type",
        explanation="type keyword",
    )
    session.add_all([mcq, short])
    session.commit()
    ids = {
        "topic_id": topic.id,
        "lesson_id": lesson.id,
        "flashcard_id": flashcard.id,
        "quiz_id": quiz.id,
        "mcq_id": mcq.id,
        "short_id": short.id,
    }
    session.close()
    return ids
