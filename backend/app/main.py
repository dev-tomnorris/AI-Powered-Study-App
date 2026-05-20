from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.db import init_db
from app.routers import admin_content, ai, flashcards, lessons, quizzes, study, topics

settings = get_settings()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


app = FastAPI(
    title="AI Study App API",
    version="0.1.0",
    description="Local study app API (MVP).",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(topics.router)
app.include_router(lessons.router)
app.include_router(flashcards.router)
app.include_router(quizzes.lesson_quizzes_router)
app.include_router(quizzes.quiz_questions_router)
app.include_router(admin_content.router)
app.include_router(study.router)
app.include_router(ai.router)


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}
