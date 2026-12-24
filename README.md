# VivaX — AI-Powered Laboratory Viva Examination Platform

VivaX is a full-stack laboratory viva examination platform with a **Supabase Auth + PostgreSQL** backend foundation, a **Spring Boot 3 (Java 17)** REST API deployed on **Render**, and a vanilla **HTML/CSS/JS (ES modules)** static frontend deployed on **Vercel** (and compatible with GitHub Pages).

---

## Architecture

```
Browser (Vercel static site / GitHub Pages, frontend/)
   │  supabase-js (publishable key) ──▶ Supabase Auth (sign up, sign in, sign out, reset password)
   │  fetch + "Authorization: Bearer <Supabase access token>"
   ▼
Spring Boot API (Render, Docker) ── verifies Supabase JWT via JWKS, loads role from DB, enforces RBAC
   │  ├─ JDBC (Supabase session pooler) ──▶ Supabase PostgreSQL (0001_init.sql, RLS enabled)
   │  └─ POST /api/ai/help (server-side) ──▶ Google Gemini API (AI_API_KEY)
```

- **Supabase Auth** handles passwords, email confirmation, password recovery, and asymmetric JWT signing (`ES256` / `RS256` via JWKS).
- **Spring Boot** verifies every Bearer token against Supabase's JWKS endpoint, loads the authoritative role (`STUDENT` or `TEACHER`) from `public.profiles` (never trusting `user_metadata`), and exposes all domain and AI Help endpoints.
- **Row Level Security (RLS)** is enabled on every table in `public`, blocking unauthorized client-side writes using the publishable key.

---

## Real Application Flow

Teachers do **not** assign tests to individual students:

1. **Subjects (`My Vivas → Manage Subjects`)**: Teachers add subjects (`Name` + `Code`, e.g. `Database Management Systems` / `CBB1402`).
2. **Question Bank (`Questions`)**: Teachers create MCQ or Written (`TEXT`) questions via **Add Question**, **+ New Question (MCQ / Text)**, or **Bulk Import from CSV** (`subject,question,expected_answer,difficulty,marks`).
3. **Create & Publish Viva (`My Vivas → + Create Viva`)**:
   - New vivas start in **DRAFT** status.
   - Teachers attach questions from their Question Bank, set optional **Start Time** / **End Time** and **Duration (Minutes)**, and click **Publish** (requires at least 1 question).
   - Once **PUBLISHED**, **every student** sees the viva in **Test List** during its window.
4. **Take Viva (`Test List → Start Viva`)**:
   - MCQs save immediately; written answers autosave every 15 seconds.
   - Server-validated timers auto-submit on expiry (`AUTO_SUBMITTED`).
5. **Review, Grade & Export (`Reports`)**:
   - Teachers filter/search submissions, enter **Marks Awarded** and **Feedback for Student**, save grades in-place, and **Export CSV** (formula-injection safe).

---

## Environment Variables

Copy `.env.example` to `.env` for local development.

| Where | Variable | Example / Notes |
|---|---|---|
| Vercel | `SUPABASE_URL` | `https://<project-ref>.supabase.co` |
| Vercel | `SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_...` (public by design; never `sb_secret_...`) |
| Vercel | `API_BASE_URL` | `https://<render-service>.onrender.com/api` (or `http://localhost:8080/api` locally) |
| Render | `SPRING_PROFILES_ACTIVE` | `prod` (`dev` locally) |
| Render | `SUPABASE_URL` | `https://<project-ref>.supabase.co` |
| Render | `DB_URL` | `jdbc:postgresql://aws-0-<region>.pooler.supabase.com:5432/postgres?sslmode=require` |
| Render | `DB_USERNAME` | `postgres.<project-ref>` |
| Render | `DB_PASSWORD` | Your Supabase database password (secret) |
| Render | `DB_POOL_SIZE` | `5` (keep small for Supabase pooler limits) |
| Render | `CORS_ORIGINS` | `https://ai-viva-assistant.vercel.app,https://rishanthdeveloper.github.io` |
| Render | `CORS_ORIGIN_PATTERNS` | Leave empty in prod; `http://localhost:*,http://127.0.0.1:*` in dev |
| Render | `AI_API_KEY` | Google Gemini API key (server-side only, never in frontend) |
| Render | `AI_MODEL` | `gemini-2.0-flash` |

---

## Supabase Setup & Teacher Invite Code

1. **JWT Signing Keys:** In Supabase Dashboard → **Project Settings → JWT Keys**, confirm asymmetric JWT signing keys are active.
2. **Authentication URLs:**
   - **Authentication → Sign In / Providers → Email**: enable Email, turn **Confirm email** ON, minimum password length **8**.
   - **Authentication → URL Configuration**: set **Site URL** to your frontend URL and add Redirect URLs (`https://ai-viva-assistant.vercel.app/**`, `https://rishanthdeveloper.github.io/AI-Viva-Assistant/frontend/**`, `http://localhost:*/**`).
3. **Run SQL Migration & Seed:** In **SQL Editor**, run:
   1. `supabase/migrations/0001_init.sql`
   2. `supabase/seed.sql`
4. **Set / Rotate Teacher Invite Code:** Teacher sign-ups are verified inside the database trigger `public.handle_new_user()` against a **bcrypt hash** in `private.app_config` (never stored in plain text or frontend code). Run in **SQL Editor**:

```sql
insert into private.app_config (key, value)
values (
    'teacher_invite_code_hash',
    extensions.crypt('YOUR_SECRET_INVITE_CODE', extensions.gen_salt('bf'))
)
on conflict (key) do update
set value = excluded.value,
    updated_at = now();
```

---

## Local Development

```bash
# Backend (Spring Boot)
cd backend
mvn spring-boot:run -Dspring-boot.run.profiles=dev
# Verify: curl http://localhost:8080/health -> {"status":"UP",...}

# Backend tests (H2 in PostgreSQL compatibility mode)
mvn -B clean verify

# Frontend (Static Build + Serve)
cd frontend
node --env-file=../.env scripts/build.mjs
npx serve dist -l 3000
```

---

## Deployment

### Render (Backend)
1. Render → **New +** → **Blueprint** → select this repository (reads `render.yaml`).
2. Fill in `SUPABASE_URL`, `DB_URL` (Session pooler port `5432`), `DB_USERNAME` (`postgres.<project-ref>`), `DB_PASSWORD`, and `AI_API_KEY`.
3. Deploy and verify `https://<your-service>.onrender.com/health` returns `{"status":"UP",...}`.

### Vercel (Frontend)
1. Vercel → **Add New → Project** → import this GitHub repository.
2. Set **Root Directory** to `frontend` and **Framework Preset** to **Other** (`frontend/vercel.json` runs `node scripts/build.mjs` → `dist` and sets CSP/security headers).
3. Add `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, and `API_BASE_URL` in Vercel Environment Variables and deploy.
4. Ensure `CORS_ORIGINS` on Render includes your Vercel domain (`https://ai-viva-assistant.vercel.app`).
