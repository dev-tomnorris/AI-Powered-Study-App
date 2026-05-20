from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import get_db
from app.models import Lesson
from app.schemas.ai import (
    ExplainRequest,
    ExplainResponse,
    GenerateContentRequest,
    GenerateContentResponse,
)
from app.services.content_generator import ContentGenerationError, generate_content_draft
from app.services.ollama import OllamaUnavailableError, explain_with_cache

router = APIRouter(prefix="/api/ai", tags=["ai"])


@router.post("/explain", response_model=ExplainResponse)
async def explain_study_item(
    payload: ExplainRequest,
    db: Session = Depends(get_db),
) -> ExplainResponse:
    lesson = db.get(Lesson, payload.lesson_id)
    if lesson is None:
        raise HTTPException(status_code=404, detail="Lesson not found")

    settings = get_settings()
    try:
        explanation, cached = await explain_with_cache(payload, lesson, settings, db)
    except OllamaUnavailableError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc

    return ExplainResponse(explanation=explanation, cached=cached)


@router.post("/generate-content", response_model=GenerateContentResponse)
async def generate_content(
    payload: GenerateContentRequest,
) -> GenerateContentResponse:
    settings = get_settings()
    try:
        draft = await generate_content_draft(payload.topic_focus, settings)
    except OllamaUnavailableError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except ContentGenerationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    return GenerateContentResponse(draft=draft)
