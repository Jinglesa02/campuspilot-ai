# CampusPilot AI

CampusPilot AI is a role-aware campus assistant built with React, Tailwind CSS, Express, Supabase PostgreSQL, Supabase Auth/Storage, and Google Gemini.

**Live website:** [https://campuspilot-ai-lemon.vercel.app/](https://campuspilot-ai-lemon.vercel.app/)

## Features

- Student, faculty, and administrator authentication and role-based access
- Gemini-backed chat with conversation history and agent modes
- PDF, DOCX, and TXT document processing with pgvector RAG retrieval
- Attendance summaries and target calculations
- User-editable timetable with guest local storage, account sync, conflict detection, imports, and calendar exports
- Examination schedules and AI practice-question generation
- Streaming chat with document citations, answer feedback, campus knowledge, reminders, notifications, learning analytics, faculty tools, and admin user management
- Responsive desktop, tablet, and mobile UI

## Project structure

- `frontend/`: React and Tailwind application
- `backend/`: Express API, Gemini orchestration, authentication, and RAG services
- `database/schema.sql`: PostgreSQL and pgvector schema
- `database/policies.sql`: Supabase Row Level Security policies
- `tests/`: Node.js built-in test runner tests

## Prerequisites

- Node.js 20 or newer
- A Supabase project
- A Google Gemini API key

## Supabase setup

1. Create a Supabase project.
2. In the SQL Editor, run `database/schema.sql`.
3. Run `database/policies.sql`.
4. Run `database/storage.sql` to create the private `campus-documents` Storage bucket.
5. Enable `pgvector` when prompted if it is not available.
6. Create a Supabase Auth user for testing or register through the application.

The backend registration endpoint uses the Supabase service-role key and creates a profile. Supabase Auth sign-ups also create a profile through the `on_auth_user_created` trigger.

## Local environment

Copy `.env.example` to `.env` and provide credentials.

```bash
cp .env.example backend/.env
```

Copy `frontend/.env.example` to `frontend/.env.local` and set the frontend variables:

```text
VITE_SUPABASE_URL=...
VITE_SUPABASE_ANON_KEY=...
VITE_API_BASE_URL=http://localhost:4000/api/v1
```

Set the backend variables in `backend/.env`:

```text
PORT=4000
SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_SERVICE_ROLE_KEY=...
GEMINI_API_KEY=...
GEMINI_MODEL=gemini-3-flash-preview
EMBEDDING_MODEL=gemini-embedding-001
FRONTEND_URL=http://localhost:5173
```

`SUPABASE_URL` is the **Project URL** shown in Supabase project settings. Use the same URL for `VITE_SUPABASE_URL`; do not use the PostgreSQL connection string or append `/rest/v1`. The backend connects through Supabase's API, so `DATABASE_URL` is not required or currently used.

Never place the Supabase service-role key or Gemini API key in frontend environment variables.

## Campus data and schedules

- Personal timetable entries for guests stay in that browser's `localStorage`; signed-in users use the `personal_timetable` table in Supabase and can sync across devices.
- Before enabling personal schedules, apply the current `database/schema.sql` and `database/policies.sql` in the Supabase SQL Editor. The API only reads/writes each authenticated user's rows.
- Optional official timetable templates are read from `frontend/public/data/timetable.json`. Populate the `entries` array with objects containing `branch`, `year`, `section`, `subject`, `day_of_week` (0=Sunday through 6=Saturday), `start_time`, `end_time`, plus optional `room`, `faculty`, `type`, `color`, and `notes`.
- The current base timetable includes the Department of Computer Science and Engineering **CSE / VI semester / C section** schedule shown for Academic Year 2026-27. It contains the regular lectures, WT lab, elective slots, BA/ES classes and labs, student activities, and Saturday add-on programs.
- Public campus events, FAQs, and department contacts are maintained in `backend/src/data/campus-knowledge.json`, in `events`, `faqs`, and `departmentContacts` arrays. Keep those entries public and verify contact details before publishing.
- Authenticated users can add deadline, event, or exam reminders. Browser alerts are opt-in and only fire while CampusPilot is open; the reminders are also visible in the in-app notifications panel.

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
- `/reminders/*`
- `/feedback`
- `/admin/*`

## Deployment

### Frontend (Vercel)

1. Import the GitHub repository into Vercel.
2. Set the project root directory to `frontend/`.
3. Use the default Vite build command and `dist` output directory.
4. Set the three frontend variables listed in `frontend/.env.example`: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and `VITE_API_BASE_URL`.
5. Set `VITE_API_BASE_URL` to `https://<your-render-service>.onrender.com/api/v1`.
6. Deploy. `frontend/vercel.json` keeps client-side routes working on refresh.

#### Custom domain

1. Add your domain in the Vercel project’s **Settings → Domains**.
2. Follow the DNS records Vercel provides at your domain registrar and wait for verification.
3. Use the verified HTTPS origin in Supabase Auth’s allowed redirect URLs and in the backend `FRONTEND_URL`.
4. Update the Open Graph image URLs in `frontend/index.html` if the canonical deployment hostname changes.

### Backend (Render or equivalent)

1. Create a new Render Web Service from the GitHub repository, or use the included `render.yaml` Blueprint.
2. The service root is `backend/`; build with `npm ci` and start with `npm start`.
3. Set `SUPABASE_URL` to the Supabase Project URL. Add `SUPABASE_SERVICE_ROLE_KEY` and `GEMINI_API_KEY` as secret environment values.
4. Set `FRONTEND_URL` to the exact production Vercel origin (no trailing slash).
5. Verify `/api/health`, then check `/api/v1/config/status` reports both `supabase` and `gemini` as `true`. A healthy process does not guarantee these integrations are configured.

The included Render configuration selects its free plan. Free web services may sleep while idle and have limited availability; do not enable paid upgrades without reviewing the provider’s billing screen.

### Supabase production

1. Apply `database/schema.sql` and the latest `database/policies.sql`; the policies include a restriction against authenticated users changing their own role.
2. Apply `database/storage.sql` to create the private document bucket.
3. Add the deployed Vercel URL to Supabase Auth redirect URLs.
4. Verify RLS with each role before accepting real data.
5. Keep separate development and production credentials.
