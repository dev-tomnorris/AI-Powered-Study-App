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
    GenerateFromMarkdownRequest,
    GenerateFromMarkdownResponse,
)
from app.services.content_generator import (
    MAX_MARKDOWN_LENGTH,
    ContentGenerationError,
    generate_content_draft,
    generate_study_items_from_markdown,
)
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


def _resolve_source_markdown(payload: GenerateFromMarkdownRequest, db: Session) -> str:
    if payload.lesson_id is not None:
        lesson = db.get(Lesson, payload.lesson_id)
        if lesson is None:
            raise HTTPException(status_code=404, detail="Lesson not found")
        if payload.body_markdown and payload.body_markdown.strip():
            source = payload.body_markdown.strip()
        else:
            source = lesson.body_markdown.strip()
    else:
        source = (payload.body_markdown or "").strip()

    if not source:
        raise HTTPException(status_code=422, detail="Markdown source is empty")
    if len(source) > MAX_MARKDOWN_LENGTH:
        raise HTTPException(
            status_code=422,
            detail=f"Markdown exceeds maximum length of {MAX_MARKDOWN_LENGTH} characters",
        )
    return source


@router.post("/generate-from-markdown", response_model=GenerateFromMarkdownResponse)
async def generate_from_markdown(
    payload: GenerateFromMarkdownRequest,
    db: Session = Depends(get_db),
) -> GenerateFromMarkdownResponse:
    source_markdown = _resolve_source_markdown(payload, db)
    settings = get_settings()
    try:
        draft = await generate_study_items_from_markdown(
            source_markdown,
            settings,
            payload.title_hint,
        )
    except OllamaUnavailableError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except ContentGenerationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    return GenerateFromMarkdownResponse(draft=draft, source_markdown=source_markdown)
