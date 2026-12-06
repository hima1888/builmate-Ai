# BuildMate AI: AI-Powered Student Project Mentor

BuildMate AI helps students go from a project idea to a working build and a confident viva. It
pairs a ChatGPT-style chat with study tools that know the student's profile, projects and files.

| Layer    | Stack                                                                    |
| -------- | ------------------------------------------------------------------------ |
| Frontend | React 19, Vite, TypeScript, Tailwind CSS v4, Motion (Framer Motion), Lucide |
| Backend  | Python 3.11+, FastAPI, Pydantic, SQLAlchemy (async), Alembic, Uvicorn    |
| AI       | Google Gemini (`gemini-3.5-flash-lite`, free tier) via the official `google-genai` Python SDK, streamed over Server-Sent Events |
| Data     | PostgreSQL on Supabase, Supabase Auth, Supabase Storage                  |
| Hosting  | Vercel (frontend), Render or any Docker host (backend)                   |

## Features

**Chat**
- New chat, history grouped by date, server-side search over titles *and* message text.
- Rename, delete, and move a chat into a project.
- Streaming replies with a live caret, stop (Esc), regenerate, edit-and-resend, copy.
- Markdown with tables and syntax-highlighted code blocks (with a copy button).
- Attach up to 5 files per message: PDF, DOCX, TXT, code files or images (paste, drop or pick).
- Keyboard shortcuts:

  | Shortcut                | Action                                            |
  | ----------------------- | ------------------------------------------------- |
  | Ctrl+Shift+O            | New chat                                          |
  | Ctrl+B                  | Toggle the sidebar                                |
  | Ctrl+K                  | Search chats                                      |
  | /                       | Focus the message box                             |
  | Enter or Ctrl+Enter     | Send (which one is set in Settings)               |
  | Esc                     | Stop the reply that is streaming                  |

**Nine student tools.** Each is a chat mode with its own instructions:

1. Project idea generator
2. Programming learning assistant
3. Code generator (Python, Java, C, C++, JavaScript, HTML, CSS, SQL)
4. Debugging assistant
5. Documentation generator
6. Exam and viva preparation
7. PDF / DOCX / TXT analyser
8. MCQ quizzes with scoring and explanations (structured output)
9. Personalised week-by-week learning roadmap (structured output)

**Workspace**
- **Dashboard:** stats, the tools, recent chats and 14-day activity.
- **Projects:** each has a status, notes (autosaved), files, its chats, and one-click actions such as abstract, architecture, README and viva questions. Project details are added to the AI's context.
- **Quizzes:** generate from a topic or an uploaded document. Answers stay hidden until you submit.
- **Roadmaps:** a week-by-week timeline with progress tracking.
- **Profile:** level, skills, interests, institution. Used to tailor every answer.
- **Settings:** theme (dark, light or system), answer length, explanation level, reply language, send key, password change, and a usage view (requests and tokens).
- **Accounts:** sign-up, sign-in (email or Google), sign-out, forgot and reset password, protected routes.

## Project layout

```
BuildMate-AI/
├── frontend/                React app
│   ├── src/app/             routes
│   ├── src/pages/           Landing, Login/Signup/Reset, Dashboard, Chat, Projects, Workspace,
│   │                        Roadmaps, Quizzes, History, Profile, Settings
│   ├── src/components/      chat (Composer, MessageBubble, CodeBlock…), layout, ui
│   ├── src/features/        auth, chat store, conversations, modes
│   ├── src/services/        React Query hooks for the API
│   └── vercel.json
├── backend/                 FastAPI app
│   ├── app/api/v1/          endpoints: me, chat, conversations, projects, files, quizzes, roadmaps
│   ├── app/services/ai/     Gemini client (streaming, retries, structured output) and mode prompts
│   ├── app/services/        chat, generation, file processing, storage
│   ├── app/models/          SQLAlchemy models
│   ├── alembic/             database migrations
│   ├── tests/               pytest suite (48 tests)
│   └── Dockerfile
└── render.yaml              Render blueprint for the backend
```

## How it fits together

```
Browser (React) ──Supabase Auth (sign-in, JWT)──▶ Supabase
      │
      │  Authorization: Bearer <user JWT>
      ▼
FastAPI ── verifies the JWT ──▶ Postgres (every query filtered by the user's id)
      │                  └───▶ Storage (called *as the user*, private per-user folder)
      └── GEMINI_API_KEY ────▶ Gemini (streamed back to the browser over SSE)
```

The Gemini API key exists only on the backend. The browser only ever holds the Supabase
publishable key and the signed-in user's own token.

---

## Credentials: what you need and where it goes

There are **six values**, and they go in two files. Both files already exist with empty
placeholders and are ignored by git.

| Variable | File | Where to get it |
| --- | --- | --- |
| `GEMINI_API_KEY` | `backend/.env` | [aistudio.google.com/apikey](https://aistudio.google.com/apikey) → Create API key (free tier, no card needed) |
| `SUPABASE_URL` | `backend/.env` | Supabase dashboard → Project Settings → API → Project URL (`https://<ref>.supabase.co`) |
| `SUPABASE_PUBLISHABLE_KEY` | `backend/.env` | Supabase dashboard → Project Settings → API Keys → **Publishable** key (`sb_publishable_…`) |
| `DATABASE_URL` | `backend/.env` | Supabase dashboard → **Connect** → *Transaction pooler* URI (port 6543). Change the start from `postgresql://` to `postgresql+asyncpg://` and put in your database password |
| `VITE_SUPABASE_URL` | `frontend/.env.local` | Same Project URL as above |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | `frontend/.env.local` | Same publishable key as above |

> Never use the Supabase **secret** / `service_role` key anywhere in this project. BuildMate
> does not need it. Never add the Gemini key to any `VITE_` variable: those reach the browser.

Example `DATABASE_URL` shape (placeholders, not real values):
`postgresql+asyncpg://postgres.<project-ref>:<db-password>@aws-0-<region>.pooler.supabase.com:6543/postgres`

If your database password contains special characters such as `@`, `#` or `/`, URL-encode them.

## 1. Supabase setup

1. Create a project at [supabase.com/dashboard](https://supabase.com/dashboard).
2. **Authentication → URL Configuration**
   - *Site URL*: `http://localhost:5173` (change to your Vercel URL when you deploy).
   - *Redirect URLs*: add `http://localhost:5173/dashboard` and `http://localhost:5173/reset-password`
     (plus the same two paths on your Vercel domain later).
3. Optional, for Google sign-in: **Authentication → Sign In / Providers → Google**, enable it and
   add your Google OAuth client ID and secret.
4. The migration in step 2 below creates the tables, enables Row Level Security on them, and
   creates the private `uploads` storage bucket with per-user policies.

**If the migration prints** `BuildMate: could not set up the uploads bucket`, some projects
don't let the database role manage Storage. Open **SQL Editor** in the dashboard and run:

```sql
insert into storage.buckets (id, name, public, file_size_limit)
values ('uploads', 'uploads', false, 10485760)
on conflict (id) do nothing;

create policy "buildmate uploads select own" on storage.objects for select to authenticated
  using (bucket_id = 'uploads' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "buildmate uploads insert own" on storage.objects for insert to authenticated
  with check (bucket_id = 'uploads' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "buildmate uploads delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'uploads' and (storage.foldername(name))[1] = (select auth.uid())::text);
```

## 2. Backend (local)

> **Windows PowerShell:** if `npm` or `Activate.ps1` fails with *"running scripts is disabled"*,
> use `npm.cmd`, or allow local scripts once with `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.

```powershell
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt
```

Fill in `backend/.env` (see the credentials table), then create the database tables:

```powershell
alembic upgrade head
```

Start the API on http://localhost:8000. While `APP_ENV=development`, the interactive docs are at
`/docs`:

```powershell
uvicorn app.main:app --reload --port 8000
```

## 3. Frontend (local)

```powershell
cd frontend
npm install
npm run dev
```

Open http://localhost:5173. In development Vite forwards `/api` to the backend on port 8000, so
no CORS setup is needed and `VITE_API_BASE_URL` stays empty.

## 4. Tests and checks

```powershell
# backend: 50 tests (SQLite + fake AI, so they need no credentials), lint
cd backend
pytest
ruff check app tests

# frontend: types, lint, production build
cd frontend
npm run typecheck
npm run lint
npm run build
```

The backend tests cover:
- Auth checks and data isolation between users.
- Chat streaming, regenerate and edit.
- Search, projects, conversations and moving chats.
- Uploads: PDF, DOCX, TXT and images, plus rejection of bad files.
- Quiz generation and scoring, and roadmaps.
- Usage tracking, rate limiting, error mapping, and UTC timestamps.

---

## Deployment

### GitHub

The repository already has a `.gitignore` that keeps `.env`, `.env.local`, `node_modules`,
`.venv` and local databases out of git. Before your first push, check that no secrets are staged:

```powershell
git status
git diff --cached --name-only
```

Neither `backend/.env` nor `frontend/.env.local` should appear in that list.

### Backend on Render (or any Docker host)

**Render (Blueprint):**
1. Push the repo to GitHub.
2. In Render: **New → Blueprint**, pick the repo. `render.yaml` creates the `buildmate-api` web service.
3. When asked, enter `GEMINI_API_KEY`, `DATABASE_URL`, `SUPABASE_URL`,
   `SUPABASE_PUBLISHABLE_KEY` and `CORS_ORIGINS` (your Vercel URL, for example
   `https://buildmate-ai.vercel.app`).
4. Run the migrations once against your Supabase database from your own machine, with
   `alembic upgrade head` in `backend/`. Run them again whenever a new migration is added.

**Docker** (Railway, Fly.io, Google Cloud Run, a VPS…):

```powershell
docker build -t buildmate-api ./backend
docker run --env-file backend/.env -p 8000:8000 buildmate-api
```

The image runs as a non-root user and respects the `$PORT` variable that hosts set.

> **Note:** the per-user rate limiter keeps its counters in memory. That is fine for a single
> instance. If you scale to several instances, each one counts separately.

### Frontend on Vercel

1. In Vercel: **Add New → Project**, import the repo, and set **Root Directory** to `frontend`.
   `vercel.json` sets the build, SPA routing and security headers.
2. Environment variables (Production and Preview):
   - `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`: same as local.
   - `VITE_API_BASE_URL`: your backend URL, for example `https://buildmate-api.onrender.com`.
3. Deploy. Then add the Vercel domain to:
   - the backend's `CORS_ORIGINS`;
   - Supabase **Site URL** and **Redirect URLs** (`/dashboard` and `/reset-password`).

---

## API reference

All endpoints are under `/api/v1`. Every endpoint except `/health` requires
`Authorization: Bearer <Supabase access token>`.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/health` | Liveness check |
| GET | `/me` | Profile and settings (created on first call) |
| PUT | `/me/profile` | Update profile |
| PUT | `/me/settings` | Update settings |
| GET | `/me/usage?days=14` | Requests and tokens per day and per feature |
| GET | `/me/dashboard` | Dashboard numbers |
| POST | `/chat/stream` | Send, regenerate or edit a message; streams the reply (SSE: `meta`, `delta`, `done`, `error`) |
| GET | `/conversations?q=&project_id=&limit=` | List or search chats |
| GET / PATCH / DELETE | `/conversations/{id}` | Read, rename or move, delete a chat |
| GET / POST | `/projects` | List or create projects |
| GET / PATCH / DELETE | `/projects/{id}` | Read (with counts), update, delete |
| POST | `/files` | Upload a file (multipart: `file`, optional `project_id`) |
| GET | `/files?project_id=` | List files |
| GET / DELETE | `/files/{id}` | File details, delete |
| GET | `/files/{id}/content` | Download your own file |
| GET / POST | `/quizzes` | List quizzes, generate a quiz |
| GET / DELETE | `/quizzes/{id}` | Read (answers hidden until submitted), delete |
| POST | `/quizzes/{id}/submit` | Submit answers, get the score and explanations |
| GET / POST | `/roadmaps` | List roadmaps, generate a roadmap |
| GET / DELETE | `/roadmaps/{id}` | Read, delete |
| PATCH | `/roadmaps/{id}/weeks/{week}` | Mark a week done or not done |

## Security

- **Gemini key:** backend only, read from the environment. It is never sent to the browser or logged.
- **Free tier data use:** Google's free tier may use requests to improve its products. Don't send private personal data through the AI features.
- **Sign-in:** every API request is checked against the user's Supabase JWT, and every database query is filtered by that user's id.
- **Database:** Row Level Security is on for every table, and the public `anon` / `authenticated` roles have no table grants. The Supabase Data API therefore can't read the tables, and only the backend can.
- **Files:**
  - Stored in a private bucket under the user's own folder, and Storage is called with the user's token.
  - Uploads are checked by type and file signature, have a size limit, and get cleaned filenames.
  - Encrypted PDFs are rejected.
- **Rate limits:** per user, for chat, generation and uploads. Exceeding one returns `429` with a `Retry-After` header.
- **HTTP:** CORS is limited to the origins you list, and security headers are set on API and site responses. In production `/docs` and `/openapi.json` are switched off.

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| "Connect Supabase to continue" screen | `frontend/.env.local` is missing the `VITE_SUPABASE_*` values. Restart `npm run dev` after editing it. |
| "Can't reach the BuildMate server" | The backend isn't running on port 8000, or `VITE_API_BASE_URL` is wrong in production. |
| `503` "database is not configured" | `DATABASE_URL` is empty in `backend/.env`. |
| `401` on every request | `SUPABASE_URL` in `backend/.env` doesn't match the project the frontend signs in to. |
| File uploads fail with `502` / `503` | Check `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`, and that the `uploads` bucket and its policies exist (see Supabase setup). |
| AI replies fail with an auth error | `GEMINI_API_KEY` is missing or invalid. |
| "free usage limit" message | The Gemini free tier's per-minute or daily limit was reached; wait, or enable billing in Google AI Studio. |
| Password-reset or Google sign-in lands on the wrong page | Add `/dashboard` and `/reset-password` to Supabase Redirect URLs. |
