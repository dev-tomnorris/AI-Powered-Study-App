import json


def test_create_topic_lesson_and_flashcard(client) -> None:
    topic_response = client.post(
        "/api/topics",
        json={"title": "New Topic", "description": "desc", "sort_order": 0},
    )
    assert topic_response.status_code == 201
    topic_id = topic_response.json()["id"]

    lesson_response = client.post(
        f"/api/topics/{topic_id}/lessons",
        json={"title": "New Lesson", "body_markdown": "# Hi", "sort_order": 0},
    )
    assert lesson_response.status_code == 201
    lesson_id = lesson_response.json()["id"]

    card_response = client.post(
        f"/api/lessons/{lesson_id}/flashcards",
        json={"front": "Front", "back": "Back"},
    )
    assert card_response.status_code == 201

    list_response = client.get(f"/api/lessons/{lesson_id}/flashcards")
    assert list_response.status_code == 200
    assert len(list_response.json()) == 1


def test_delete_topic_removes_topic_and_lessons(client) -> None:
    topic_response = client.post(
        "/api/topics",
        json={"title": "Temporary", "description": "", "sort_order": 0},
    )
    topic_id = topic_response.json()["id"]
    lesson_response = client.post(
        f"/api/topics/{topic_id}/lessons",
        json={"title": "Lesson", "body_markdown": "", "sort_order": 0},
    )
    lesson_id = lesson_response.json()["id"]

    delete_response = client.delete(f"/api/topics/{topic_id}")
    assert delete_response.status_code == 204
    assert client.get(f"/api/topics/{topic_id}").status_code == 404
    assert client.get(f"/api/lessons/{lesson_id}").status_code == 404


def test_invalid_mcq_question_rejected(client, seeded_lesson: dict[str, int]) -> None:
    response = client.post(
        f"/api/quizzes/{seeded_lesson['quiz_id']}/questions",
        json={
            "type": "multiple_choice",
            "prompt": "Bad MCQ",
            "options_json": json.dumps(["only one"]),
            "correct_answer": "only one",
            "explanation": "",
        },
    )
    assert response.status_code == 422


def test_invalid_question_type_rejected(client, seeded_lesson: dict[str, int]) -> None:
    response = client.post(
        f"/api/quizzes/{seeded_lesson['quiz_id']}/questions",
        json={
            "type": "invalid_type",
            "prompt": "x",
            "correct_answer": "y",
            "explanation": "",
        },
    )
    assert response.status_code == 422
