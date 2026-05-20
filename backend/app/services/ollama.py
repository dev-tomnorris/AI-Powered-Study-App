import hashlib
import textwrap

import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import Settings
from app.models import AiCache, Lesson
from app.schemas.ai import ExplainContextType, ExplainRequest
from app.services.rate_limiter import InMemoryRateLimiter

MAX_PROMPT_LENGTH = 2000
OLLAMA_TIMEOUT_SECONDS = 60.0
GENERATE_TIMEOUT_SECONDS = 120.0
AI_RATE_LIMIT = InMemoryRateLimiter(max_requests=30, window_seconds=3600)
EXPLAIN_RATE_LIMIT = AI_RATE_LIMIT


class OllamaUnavailableError(Exception):
    """Raised when Ollama cannot be reached or times out."""


def build_cache_key(payload: ExplainRequest) -> str:
    parts = [
        payload.context_type.value,
        str(payload.lesson_id),
        str(payload.question_id or ""),
        payload.prompt,
        payload.user_answer or "",
        payload.correct_answer or "",
    ]
    digest = "|".join(parts)
    return hashlib.sha256(digest.encode("utf-8")).hexdigest()


def build_study_prompt(payload: ExplainRequest, lesson: Lesson | None) -> str:
    lesson_title = lesson.title if lesson else "Unknown lesson"
    context_label = "quiz question" if payload.context_type == ExplainContextType.QUIZ else "flashcard"

    lines = [
        "You are a helpful programming tutor. Explain clearly in 2-4 short paragraphs.",
        f"Context: {context_label} from lesson '{lesson_title}'.",
        f"Prompt: {payload.prompt}",
    ]
    if payload.user_answer:
        lines.append(f"Learner's answer: {payload.user_answer}")
    if payload.correct_answer:
        lines.append(f"Correct answer: {payload.correct_answer}")
    lines.append("Explain why the correct answer is right and clear up any confusion.")

    prompt = "\n".join(lines)
    if len(prompt) > MAX_PROMPT_LENGTH:
        prompt = prompt[:MAX_PROMPT_LENGTH]
    return prompt


def get_cached_explanation(cache_key: str, db: Session) -> str | None:
    cached = db.scalar(select(AiCache).where(AiCache.cache_key == cache_key))
    return cached.explanation if cached else None


def store_cached_explanation(cache_key: str, explanation: str, db: Session) -> None:
    existing = db.scalar(select(AiCache).where(AiCache.cache_key == cache_key))
    if existing:
        existing.explanation = explanation
    else:
        db.add(AiCache(cache_key=cache_key, explanation=explanation))
    db.commit()


async def _call_ollama(
    prompt: str,
    settings: Settings,
    *,
    timeout: float,
    json_mode: bool = False,
) -> str:
    url = f"{settings.ollama_base_url.rstrip('/')}/api/generate"
    body: dict = {
        "model": settings.ollama_model,
        "prompt": prompt,
        "stream": False,
    }
    if json_mode:
        body["format"] = "json"

    try:
        async with httpx.AsyncClient(timeout=timeout) as client:
            response = await client.post(url, json=body)
            response.raise_for_status()
            data = response.json()
    except httpx.TimeoutException as exc:
        raise OllamaUnavailableError(
            "Ollama request timed out. Check that the model is installed and responding."
        ) from exc
    except httpx.ConnectError as exc:
        raise OllamaUnavailableError(
            "Ollama is not running. Start it with `ollama serve` and pull the configured model."
        ) from exc
    except httpx.HTTPError as exc:
        raise OllamaUnavailableError(f"Ollama request failed: {exc}") from exc

    text = str(data.get("response", "")).strip()
    if not text:
        raise OllamaUnavailableError("Ollama returned an empty response.")
    return textwrap.dedent(text).strip()


async def generate_explanation(prompt: str, settings: Settings) -> str:
    return await _call_ollama(prompt, settings, timeout=OLLAMA_TIMEOUT_SECONDS)


async def generate_json(prompt: str, settings: Settings) -> str:
    return await _call_ollama(
        prompt,
        settings,
        timeout=GENERATE_TIMEOUT_SECONDS,
        json_mode=True,
    )


async def explain_with_cache(
    payload: ExplainRequest,
    lesson: Lesson | None,
    settings: Settings,
    db: Session,
) -> tuple[str, bool]:
    EXPLAIN_RATE_LIMIT.check()

    cache_key = build_cache_key(payload)
    cached = get_cached_explanation(cache_key, db)
    if cached:
        return cached, True

    prompt = build_study_prompt(payload, lesson)
    explanation = await generate_explanation(prompt, settings)
    store_cached_explanation(cache_key, explanation, db)
    return explanation, False
