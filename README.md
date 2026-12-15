# VivaX — AI-Powered Laboratory Viva Examination Platform

VivaX is a full-stack laboratory viva examination platform with a **Supabase Auth + PostgreSQL** backend foundation, a **Spring Boot 3 (Java 17)** REST API deployed on **Render**, and a vanilla **HTML/CSS/JS** static frontend deployed on **Vercel**.

---

## Architecture

```
Browser (Vercel static site, frontend/)
   │  supabase-js (publishable key) ──▶ Supabase Auth (sign up, sign in, sign out, reset password)
   │  fetch + "Authorization: Bearer <Supabase access token>"
   ▼
Spring Boot API (Render, Docker) ── verifies Supabase JWT via JWKS, loads role from DB, enforces RBAC
   │  JDBC (Supabase session pooler)
   ▼
Supabase PostgreSQL (schema owned by supabase/migrations/0001_init.sql, RLS enabled on every table)
```

- **Supabase Auth** handles passwords, email confirmation, password recovery, and asymmetric JWT signing (`ES256` / `RS256` via JWKS).
- **Spring Boot** verifies every Bearer token against Supabase's JWKS endpoint, loads the authoritative role (`STUDENT` or `TEACHER`) from `public.profiles` (never trusting `user_metadata`), and exposes all domain endpoints.
- **Row Level Security (RLS)** is enabled on every table in `public`, blocking unauthorized client-side queries using the publishable key.

---

## Environment Variables

Copy `.env.example` to `.env` for local development.

| Where | Variable | Example / Notes |
|---|---|---|
| Vercel | `SUPABASE_URL` | `https://<project-ref>.supabase.co` |
| Vercel | `SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_...` (public by design; never use `sb_secret_...`) |
| Vercel | `API_BASE_URL` | `https://<render-service>.onrender.com/api` (or `http://localhost:8080/api` locally) |
| Render | `SPRING_PROFILES_ACTIVE` | `prod` (`dev` locally) |
| Render | `SUPABASE_URL` | `https://<project-ref>.supabase.co` |
| Render | `DB_URL` | `jdbc:postgresql://aws-0-<region>.pooler.supabase.com:5432/postgres?sslmode=require` |
| Render | `DB_USERNAME` | `postgres.<project-ref>` |
| Render | `DB_PASSWORD` | Your Supabase database password (secret) |
| Render | `DB_POOL_SIZE` | `5` (keep small for Supabase pooler limits) |
| Render | `CORS_ORIGINS` | `https://<vercel-domain>,http://localhost:3000` |
| Render | `CORS_ORIGIN_PATTERNS` | Optional, e.g. `https://ai-viva-assistant-*.vercel.app` |

---

## Supabase Setup

1. **JWT Signing Keys:** In Supabase Dashboard -> **Project Settings -> JWT Keys**, confirm asymmetric JWT signing keys are active (so `https://<project-ref>.supabase.co/auth/v1/.well-known/jwks.json` publishes keys).
2. **Authentication Providers & URLs:**
   - **Authentication -> Sign In / Providers -> Email**: enable Email, turn **Confirm email** ON, set minimum password length to **8**.
   - **Authentication -> URL Configuration**: set **Site URL** to your Vercel production URL and add Redirect URLs `https://<vercel-domain>/**` and `http://localhost:3000/**`.
   - **Authentication -> Email Templates**: customize Confirm Signup and Reset Password templates with VivaX branding. *(Note: Supabase's built-in email sender has low rate limits for testing; configure custom SMTP such as Resend or Brevo before opening to real users.)*
3. **Run SQL Migration & Seed:** In **SQL Editor**, run:
   1. `supabase/migrations/0001_init.sql`
   2. `supabase/seed.sql`
4. **Set / Rotate Teacher Invite Code:** Teacher sign-ups require a valid invite code checked against a bcrypt hash in `private.app_config`. Run this one-line SQL snippet in the Supabase SQL Editor (replace `YOUR_SECRET_INVITE_CODE`):

```sql
insert into private.app_config (key, value) values ('teacher_invite_code_hash', extensions.crypt('YOUR_SECRET_INVITE_CODE', extensions.gen_salt('bf'))) on conflict (key) do update set value = excluded.value, updated_at = now();
```

---

## Local Development

### 1. Backend (Spring Boot)

```bash
# Set env vars from .env (or export SUPABASE_URL, DB_URL, DB_USERNAME, DB_PASSWORD)
cd backend
mvn spring-boot:run -Dspring-boot.run.profiles=dev
# Verify: curl http://localhost:8080/api/health -> {"status":"UP",...}
```

Run tests (uses H2 in PostgreSQL compatibility mode):

```bash
cd backend
mvn -B clean verify
```

### 2. Frontend (Static Build + Serve)

```bash
cd frontend
node --env-file=../.env scripts/build.mjs
npx serve dist -l 3000
# Open http://localhost:3000
```

---

## Deployment

### Render (Backend)

1. Render -> **New +** -> **Blueprint** -> select this repository (reads `render.yaml`).
2. Fill in `SUPABASE_URL`, `DB_URL` (Session pooler port `5432`), `DB_USERNAME` (`postgres.<project-ref>`), `DB_PASSWORD`, and `CORS_ORIGINS`.
3. Deploy and verify `https://<your-service>.onrender.com/api/health` returns `{"status":"UP",...}`.

### Vercel (Frontend)

1. Vercel -> **Add New -> Project** -> import this GitHub repository.
2. Set **Root Directory** to `frontend` and **Framework Preset** to **Other** (`frontend/vercel.json` configures `node scripts/build.mjs` -> `dist` and security headers).
3. Add `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, and `API_BASE_URL` in Vercel Environment Variables and deploy.
4. Copy the Vercel production URL into Supabase **URL Configuration** and Render **`CORS_ORIGINS`**, then redeploy Render.

---

## Troubleshooting

- **Render Free-Tier Cold Starts:** Free Render services sleep after ~15 minutes of inactivity and take ~45–60 seconds to wake. The login page pings `/api/health` and displays `"Connecting to server…"` while waking, and `api.js` uses a 90-second timeout.
- **CORS Errors:** Ensure `CORS_ORIGINS` on Render matches the exact frontend origin (`https://your-app.vercel.app` with no trailing slash). For Vercel preview deployments, set `CORS_ORIGIN_PATTERNS` (e.g. `https://ai-viva-assistant-*.vercel.app`).
- **403 `"Profile not found"`:** The authenticated Supabase user does not have a matching row in `public.profiles`. Ensure `supabase/migrations/0001_init.sql` (including the `on_auth_user_created` trigger) was executed before signing up users.
