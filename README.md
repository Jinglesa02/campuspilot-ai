# CampusPilot AI

CampusPilot AI is a role-aware campus assistant built with React, Tailwind CSS, Express, Supabase PostgreSQL, Supabase Auth/Storage, and Google Gemini.

## Features

- Student, faculty, and administrator authentication and role-based access
- Gemini-backed chat with conversation history and agent modes
- PDF, DOCX, and TXT document processing with pgvector RAG retrieval
- Attendance summaries and target calculations
- Daily and weekly timetable views
- Examination schedules and AI practice-question generation
- Announcements, notifications, learning analytics, faculty tools, and admin user management
- Responsive desktop, tablet, and mobile UI

## Project structure

- `frontend/`: React and Tailwind application
- `backend/`: Express API, Gemini orchestration, authentication, and RAG services
- `database/schema.sql`: PostgreSQL and pgvector schema
- `database/policies.sql`: Supabase Row Level Security policies
- `documentation/`: setup and architecture documentation
- `tests/`: Vitest unit and API tests

## Prerequisites

- Node.js 20 or newer
- A Supabase project
- A Google Gemini API key

## Supabase setup

1. Create a Supabase project.
2. In the SQL Editor, run `database/schema.sql`.
3. Run `database/policies.sql`.
4. Enable `pgvector` when prompted if it is not available.
5. Create a private Storage bucket named `campus-documents`.
6. Create a Supabase Auth user for testing or register through the application.

The backend registration endpoint uses the Supabase service-role key and creates a profile. Supabase Auth sign-ups also create a profile through the `on_auth_user_created` trigger.

## Local environment

Copy `.env.example` to `.env` and provide credentials.

```bash
cp .env.example backend/.env
```

Set the frontend environment variables in `frontend/.env.local`:

```text
VITE_SUPABASE_URL=...
VITE_SUPABASE_ANON_KEY=...
VITE_API_BASE_URL=http://localhost:4000/api/v1
```

Set the backend variables in `backend/.env`:

```text
PORT=4000
SUPABASE_URL=...
SUPABASE_SERVICE_ROLE_KEY=...
GEMINI_API_KEY=...
GEMINI_MODEL=gemini-3-flash-preview
EMBEDDING_MODEL=text-embedding-004
FRONTEND_URL=http://localhost:5173
```

Never place the Supabase service-role key or Gemini API key in frontend environment variables.

## Run locally

Install and start the backend:

```bash
cd backend
npm install
npm run dev
```

In another terminal, start the frontend:

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`.

## Test

```bash
cd backend
npm test
cd ../frontend
npm run build
```

## API

The API is available at `/api/v1`. Protected endpoints require `Authorization: Bearer <Supabase access token>`.

Core endpoint groups:

- `/auth/*`
- `/chat/*`
- `/attendance/*`
- `/timetable/*`
- `/exams/*`
- `/documents/*`
- `/notifications/*`
- `/admin/*`

## Deployment

### Frontend (Vercel)

1. Import the GitHub repository into Vercel.
2. Set the project root directory to `frontend/`.
3. Use the default Vite build command and `dist` output directory.
4. Set `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and `VITE_API_BASE_URL`.
5. Set `VITE_API_BASE_URL` to `https://<your-render-service>.onrender.com/api/v1`.
6. Deploy. `frontend/vercel.json` keeps client-side routes working on refresh.

### Backend (Render or equivalent)

1. Create a new Render Web Service from the GitHub repository, or use the included `render.yaml` Blueprint.
2. The service root is `backend/`; build with `npm ci` and start with `npm start`.
3. Set `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `GEMINI_API_KEY` as secret environment values.
4. Set `FRONTEND_URL` to the exact production Vercel origin (no trailing slash).
5. Verify `/api/health`.

The included Render configuration selects its free plan. Free web services may sleep while idle and have limited availability; do not enable paid upgrades without reviewing the provider’s billing screen.

### Supabase production

1. Apply `schema.sql` and `policies.sql`.
2. Create `campus-documents` Storage bucket and corresponding private policies.
3. Configure the production Supabase redirect URL.
4. Apply the latest `database/policies.sql` after `schema.sql`; it includes a restriction against authenticated users changing their own role.
5. Verify RLS with each role before accepting real data.
6. Add the deployed Vercel URL to Supabase Auth redirect URLs.
7. Keep separate development and production credentials.
