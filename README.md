# AI-Powered Study App

Local study app for programming, languages, and engineering concepts: **topics → lessons → flashcards → quizzes → weak-area tracking → AI explanations** (Ollama).

Monorepo layout:

- `backend/` — FastAPI API
- `frontend/` — React + TypeScript (Vite), polished vanilla-CSS UI (design tokens, global nav, responsive layout)

## Frontend UI

The study UI uses **vanilla CSS** with token-based theming in `frontend/src/index.css` and component styles in `frontend/src/App.css` (no Tailwind/component library). Highlights:

- **Global nav** — Topics, Weak areas, and Generate on every page; skip-to-content link for keyboard users
- **Browse flow** — Topic/lesson cards, lesson content panel (plain markdown in `<pre>`), study-mode links
- **Study flow** — Flashcard flip animation, quiz option cards, weak-area review list
- **Admin flow** — Wider layout (`48rem`) on edit and generate routes; scrollable preview tables on small screens
- **Theming** — Teal accent, system font stack, light/dark via `prefers-color-scheme`, `prefers-reduced-motion` support
- **Branding** — Custom favicon at `frontend/public/favicon.svg`

Run `npm run build` and `npm run lint` in `frontend/` after UI changes. There are no automated frontend visual tests yet.

## Prerequisites

- **Node.js** 18+ (for the frontend)
- **Python** 3.11+ (for the backend)
- **Ollama** (optional until Phase 8; install from [ollama.com](https://ollama.com))

Recommended Ollama model for later AI phases:

```powershell
ollama pull llama3.2
```

Set `OLLAMA_MODEL=llama3.2` in `.env` (see `.env.example`).

## First-time setup

From the repository root:

```powershell
# Copy environment template
Copy-Item .env.example .env

# Backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r backend\requirements.txt
pip install -r backend\requirements-dev.txt

# Frontend
cd frontend
npm install
cd ..
```

## Run locally (two terminals on Windows)

Use **two separate terminals**, both starting from the repo root unless noted.

### Terminal 1 — API

```powershell
cd "C:\path\to\AI-Powered-Study-App"
.\.venv\Scripts\Activate.ps1
cd backend
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Verify: [http://127.0.0.1:8000/api/health](http://127.0.0.1:8000/api/health) should return `{"status":"ok"}`.

API docs: [http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs)

### Terminal 2 — Frontend

```powershell
cd "C:\path\to\AI-Powered-Study-App\frontend"
npm run dev
```

Open the URL Vite prints (usually [http://127.0.0.1:5173](http://127.0.0.1:5173)). The dev server proxies `/api` to the backend on port 8000.

## Environment variables

See [.env.example](.env.example):

| Variable | Purpose |
|----------|---------|
| `DATABASE_URL` | SQLite path (used from Phase 2) |
| `OLLAMA_BASE_URL` | Ollama HTTP API (Phase 8+) |
| `OLLAMA_MODEL` | Model name, e.g. `llama3.2` |
| `CORS_ORIGINS` | Allowed frontend origins for the API |

## Database (Phase 2)

On API startup, tables are created in `backend/data/study.db` (path resolved from `DATABASE_URL`, default `sqlite:///./data/study.db`). If the database has no topics, sample content is loaded from `backend/seed/sample_content.json` (one Python basics topic with a lesson, 3 flashcards, and 1 quiz).

## Read API (Phase 3)

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/topics` | List topics |
| GET | `/api/topics/{id}` | Topic detail |
| GET | `/api/lessons?topic_id={id}` | Lessons for a topic |
| GET | `/api/lessons/{id}` | Lesson detail |
| GET | `/api/lessons/{id}/flashcards` | Flashcards for a lesson |
| GET | `/api/lessons/{id}/quizzes` | Quizzes for a lesson |

Interactive docs: [http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs)

## Content CRUD (Phase 5)

Write endpoints (local-only, no auth): `POST`/`PATCH`/`DELETE` for topics, lessons, flashcards, quizzes, and quiz questions. See `/docs` under the **admin** tag.

In the UI:

- **Topics** page — form to add a topic
- **Topic detail** page — form to add a lesson
- **Lesson** page — link to **Edit flashcards & quizzes** (`/lessons/:id/edit`)

Quiz questions: multiple-choice requires at least 2 options (422 if invalid).

## Flashcard study (Phase 6)

- `POST /api/study/flashcard-attempt` — body: `{ "flashcard_id", "correct" }` (`correct: false` = “Again”)
- `GET /api/lessons/{id}/flashcard-session-stats` — last session correct/total (30-minute gap defines sessions)

UI route: `/lessons/:lessonId/flashcards/study`

## Quiz and weak areas (Phase 7)

- `POST /api/study/quiz-submit` — body: `{ "quiz_id", "answers": [{ "question_id", "answer" }] }` (MCQ answers use option index)
- `GET /api/weak-areas` — lessons flagged when quiz average &lt; 70% (last 5 attempts) or ≥2 flashcard “Again” in 7 days

UI routes: `/lessons/:lessonId/quizzes/:quizId`, `/weak-areas`

## AI explanations (Phase 8)

- `POST /api/ai/explain` — contextual help for quiz questions and flashcard backs (Ollama)
- Requires [Ollama](https://ollama.com) running locally with the model in `.env` (default `llama3.2`)
- Rate limit: 30 requests/hour; responses cached in SQLite (`ai_cache` table)

Study UI includes **Explain** on flipped flashcards and quiz results. If Ollama is down, a friendly error is shown and other features keep working.

## AI content generation (Phase 9)

### Topic focus (invent content from a prompt)

- `POST /api/ai/generate-content` — body: `{ "topic_focus": "Python list comprehensions" }`
- Returns a draft topic (1 lesson, up to 5 flashcards, up to 5 quiz questions) for preview
- UI route: `/generate` → **From topic focus** tab — edit the draft, then **Save to library** (uses existing CRUD) or **Discard**

The model invents lesson markdown and study items from the topic string.

### Generate from markdown (grounded flashcards and quizzes)

- `POST /api/ai/generate-from-markdown` — body: `{ "body_markdown": "..." }` and/or `{ "lesson_id": 1 }`, optional `title_hint`
- Returns `{ "draft": { "suggested_title", "flashcards", "quizzes" }, "source_markdown": "..." }` — **no model-generated lesson body**
- Prompt instructs the model to derive study items only from the source text (grounding is best-effort; always review the preview)
- **Output caps (markdown):** up to 30 flashcards and 20 quiz questions; targets scale with source length and table row count (ideal for cheat sheets)
- **Markdown limit:** 12,000 characters (enforced in API and UI)
- **Requires Ollama** — same setup and 30 requests/hour rate limit as explanations and topic-focus generation

**Three input paths:**

| Path | Where | Save behavior |
|------|-------|---------------|
| **File upload** | `/generate` → **From markdown** → Choose file (`.md`, `.txt`; client-side read, no server upload) | Creates new topic + lesson; `body_markdown` is your source text unchanged |
| **Paste** | `/generate` → **From markdown** → textarea | Same as file upload |
| **Existing lesson** | `/lessons/:id/edit` → **Generate from lesson notes**, or link from lesson page | Appends flashcards/quizzes to the lesson; existing items are kept |

On `/generate` (markdown mode), the preview shows read-only source markdown and editable flashcards/quiz tables. On save, the lesson body matches your uploaded or pasted source — not model output.

On the content editor, generation uses the lesson's stored `body_markdown`. Empty lesson notes show a message instead of calling the API. Regenerating appends new items (does not replace existing flashcards or quizzes).

Shares the same Ollama setup and hourly rate limit as explanations.

## Automated tests (Phase 10)

Backend tests use **pytest** and FastAPI `TestClient` with an in-memory SQLite database. **Ollama is not required** — AI routes are mocked.

From the repo root (with the venv activated):

```powershell
pip install -r backend\requirements-dev.txt
cd backend
pytest
```

Quick run: `pytest -q`

Coverage includes:

- Health check
- Topic/lesson/flashcard CRUD and MCQ validation (422)
- Quiz scoring (MCQ index + normalized short answer)
- Quiz submit, flashcard attempts, weak-area rules and API
- AI explain/generate and generate-from-markdown (mocked success and 503 when Ollama unavailable)

## Manual test plan

Use this checklist after setup (two terminals: API + frontend). Mark each item pass/fail.

### Happy path (Ollama optional)

- [ ] Open the app at `http://127.0.0.1:5173` — home loads without console errors
- [ ] **Topics** — sample “Python Basics” topic appears (fresh DB with seed)
- [ ] Open topic → lesson → see flashcards and quiz links
- [ ] **Flashcard study** — flip card, mark Know / Again; session stats update
- [ ] **Quiz** — answer MCQ and short answer; see score and per-question results
- [ ] **Weak areas** — after a low quiz score or two “Again” on a card, lesson appears on `/weak-areas`
- [ ] **Edit content** — add a topic, lesson, or flashcard via forms; changes appear after refresh
- [ ] **Generate** (`/generate`) — with Ollama running: preview draft, edit, **Save to library**; topic shows in browse

### Generate from markdown (Ollama required)

- [ ] **`/generate` → From markdown → paste** — paste notes (under 12,000 chars), generate, preview flashcards/quiz, **Save to library**
- [ ] **Pass-through body** — after save, open the new lesson and confirm `body_markdown` matches your pasted source (not model-rewritten text)
- [ ] **`/generate` → From markdown → file upload** — upload a `.md` file, generate, preview, save; lesson body matches file contents
- [ ] **Char limit** — paste or upload content over 12,000 characters; Generate is disabled in UI (or API returns 422)
- [ ] **Existing lesson** — open a lesson with markdown notes → **Edit flashcards & quizzes** → **Generate from lesson notes** → preview → **Add to lesson**
- [ ] **Append-only** — after adding generated items to an existing lesson, original flashcards/quizzes are still present
- [ ] **Empty lesson notes** — lesson with no `body_markdown` shows a clear message; generate is not offered on the editor

### Ollama-off path (core app still works)

- [ ] Stop Ollama (or use wrong `OLLAMA_BASE_URL`) — browse, flashcards, quizzes, weak areas still work
- [ ] **Explain** on a quiz/flashcard shows a clear error (503), not a crash
- [ ] **Generate** shows the same graceful failure; other pages unaffected
- [ ] **Generate from markdown** (`/generate` or content editor) shows the same graceful 503 failure when Ollama is down

### With Ollama running

- [ ] `ollama pull llama3.2` (or your chosen model) matches `OLLAMA_MODEL` in `.env`
- [ ] `ollama serve` (or desktop app) — **Explain** returns text; repeat request may be cached
- [ ] **Generate** returns a draft within caps (1 lesson, 5 cards, 5 questions)
- [ ] **Generate from markdown** returns flashcards/quiz only (no invented lesson body in preview); source markdown panel matches input; cheat-sheet tables produce many items (up to 30 cards / 20 questions)

### UI polish (manual — browser at 320px+ width recommended)

- [ ] **Favicon & title** — tab shows AI Study App icon (teal book), not Vite default
- [ ] **Global nav** — Topics / Weak areas / Generate links work; active route is highlighted
- [ ] **Skip link** — Tab to “Skip to content” jumps focus to main page content
- [ ] **Focus rings** — Tab through links, buttons, and form fields; `:focus-visible` outline is visible
- [ ] **Topics → lesson browse** — Hero intro, topic cards, lesson panel, study links render without horizontal overflow
- [ ] **Flashcard study** — Progress bar updates; card flips; Know/Again buttons work; session complete screen shows score
- [ ] **Quiz** — MCQ options show hover/selected state; results show score card and correct/incorrect badges
- [ ] **Weak areas** — Review cards use warm warning styling (not harsh red); Review lesson link works
- [ ] **Edit content** (`/lessons/:id/edit`) — Manage list rows separate content from Delete; forms match add-topic styling
- [ ] **Generate** (`/generate`) — Preview tables scroll horizontally on narrow viewports; Save / Discard actions work; mode toggle switches between topic focus and markdown
- [ ] **Content editor generate** — `/lessons/:id/edit#generate-from-notes` scrolls to generate section; lesson page link works when notes exist
- [ ] **Dark mode** — Spot-check light and dark system themes for readable contrast

## Troubleshooting

| Issue | What to try |
|-------|-------------|
| Frontend cannot reach API | Use `127.0.0.1` consistently (not `localhost` in one place and `127.0.0.1` in another). Match `CORS_ORIGINS` in `.env` to the URL Vite prints. API: `127.0.0.1:8000`, frontend: `127.0.0.1:5173`. |
| CORS errors in browser | Add your exact frontend origin to `CORS_ORIGINS` (comma-separated, no spaces unless intentional). Restart uvicorn after changing `.env`. |
| Empty library / stale seed | Delete `backend\data\study.db` and restart the API to recreate tables and reload `backend/seed/sample_content.json`. |
| `pytest` fails locally | Run from `backend/` with venv active; install `requirements-dev.txt`. Tests do not need Ollama. |
| Explain / Generate always fails | Install [Ollama](https://ollama.com), run `ollama pull llama3.2`, ensure `OLLAMA_BASE_URL=http://127.0.0.1:11434` and the model name matches. |
| Markdown generate over limit | Source text must be ≤ 12,000 characters. Shorten notes or split into multiple lessons manually. |
| Generated items don't match notes | Grounding is prompt-based only — review and edit the preview before saving. |
| AI rate limit hit | 30 requests/hour per process; restart API to reset during dev, or wait. |
| Wrong working directory | Start uvicorn from `backend/` so `data/study.db` resolves correctly. |
| `DATABASE_URL` looks wrong | Default `sqlite:///./data/study.db` is resolved under `backend/data/` regardless of cwd. Absolute paths and `backend/...` prefixes are also supported (see `backend/app/config.py`). Legacy repo-root paths still work when prefixed with `backend/`. |

## Known limitations (MVP)

- **Single-user, local-only** — no authentication; admin write APIs are open on your machine.
- **Weak-area thresholds** — quiz average &lt; 70% over last 5 attempts; ≥2 flashcard “Again” in 7 days (constants in `backend/app/services/weak_areas.py`).
- **Ollama optional** — explain/generate need a local daemon and model; other features work without it.
- **Markdown generation grounding** — flashcards/quizzes are prompted to follow source text only; hallucination is still possible. Lesson body is never rewritten by the model (pass-through on save).
- **Markdown length** — 12,000 character cap on generate-from-markdown input; no automatic chunking or multi-lesson split.
- **Append-only on existing lessons** — regenerating into a lesson adds duplicate items unless you delete unwanted cards/questions manually.
- **Lesson editor** — plain textarea for markdown body (no live preview in v1).
- **Seeding** — sample content loads only when the DB has zero topics; delete `backend/data/study.db` for a fresh seed (file is gitignored).
- **Test gaps** — no automated test for file-based seed/bootstrap; rely on manual checklist + integration tests for API behavior.

## Project status

- **Phase 1 (done):** Monorepo scaffold, health check, Vite proxy, placeholder home UI
- **Phase 2 (done):** SQLAlchemy models, Pydantic schemas, SQLite bootstrap, sample seed
- **Phase 3 (done):** Read-only browse APIs for topics, lessons, flashcards, quizzes
- **Phase 4 (done):** React Router browse UI (topics → lessons → lesson detail)
- **Phase 5 (done):** In-app content CRUD forms and admin write APIs
- **Phase 6 (done):** Flashcard study mode with attempt logging and session stats
- **Phase 7 (done):** Quiz scoring, weak-area dashboard, review links
- **Phase 8 (done):** Ollama explanations with caching and rate limits
- **Phase 9 (done):** AI batch content generation with preview-before-save
- **Phase 10 (done):** pytest suite (mocked AI), README test plan and troubleshooting
- **Markdown generation (done):** Generate flashcards/quizzes from markdown (file, paste, or existing lesson) via `/api/ai/generate-from-markdown`
- **UI polish (done):** Token-based design system, global nav, browse/study/admin route styling, responsive and a11y pass, custom favicon
