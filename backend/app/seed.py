import json
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Flashcard, Lesson, Quiz, QuizQuestion, Topic
from app.schemas.seed import SeedFile

SEED_PATH = Path(__file__).resolve().parent.parent / "seed" / "sample_content.json"


def load_seed_if_empty(session: Session) -> bool:
    """Load sample content when the database has no topics. Returns True if seeded."""
    existing_topic = session.scalars(select(Topic).limit(1)).first()
    if existing_topic is not None:
        return False

    if not SEED_PATH.is_file():
        return False

    raw = json.loads(SEED_PATH.read_text(encoding="utf-8"))
    seed = SeedFile.model_validate(raw)

    for topic_data in seed.topics:
        topic = Topic(
            title=topic_data.title,
            description=topic_data.description,
            sort_order=topic_data.sort_order,
        )
        session.add(topic)
        session.flush()

        for lesson_data in topic_data.lessons:
            lesson = Lesson(
                topic_id=topic.id,
                title=lesson_data.title,
                body_markdown=lesson_data.body_markdown,
                sort_order=lesson_data.sort_order,
            )
            session.add(lesson)
            session.flush()

            for card_data in lesson_data.flashcards:
                session.add(
                    Flashcard(
                        lesson_id=lesson.id,
                        front=card_data.front,
                        back=card_data.back,
                    )
                )

            for quiz_data in lesson_data.quizzes:
                quiz = Quiz(lesson_id=lesson.id, title=quiz_data.title)
                session.add(quiz)
                session.flush()

                for question_data in quiz_data.questions:
                    session.add(
                        QuizQuestion(
                            quiz_id=quiz.id,
                            type=question_data.type.value,
                            prompt=question_data.prompt,
                            options_json=question_data.options_json,
                            correct_answer=question_data.correct_answer,
                            explanation=question_data.explanation,
                        )
                    )

    session.commit()
    return True
