<h1 align="center">
  <img src=".github/assets/miru-header.svg" alt="Miru" width="230" height="80" />
</h1>

<p align="center">
  <a href="#development">
    <img src="https://img.shields.io/badge/React_19-20232A?style=for-the-badge&amp;logo=react&amp;logoColor=61DAFB" alt="React 19" />
    <img src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&amp;logo=typescript&amp;logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Vite_8-646CFF?style=for-the-badge&amp;logo=vite&amp;logoColor=white" alt="Vite 8" />
    <img src="https://img.shields.io/badge/Tailwind_CSS_4-06B6D4?style=for-the-badge&amp;logo=tailwindcss&amp;logoColor=white" alt="Tailwind CSS 4" />
    <img src="https://img.shields.io/badge/Fastify_5-000000?style=for-the-badge&amp;logo=fastify&amp;logoColor=white" alt="Fastify 5" />
    <img src="https://img.shields.io/badge/Node.js_24-5FA04E?style=for-the-badge&amp;logo=nodedotjs&amp;logoColor=white" alt="Node.js 24" />
    <img src="https://img.shields.io/badge/Supabase-3ECF8E?style=for-the-badge&amp;logo=supabase&amp;logoColor=white" alt="Supabase" />
    <img src="https://img.shields.io/badge/Unmaintained-64748B?style=for-the-badge&amp;logo=github&amp;logoColor=white" alt="Unmaintained" />
  </a>
</p>

> [!IMPORTANT]
> **Archived Repository**
>
> Miru is no longer actively maintained and this repository has been archived as read-only. The source code remains available for reference (including local demo mode), with no further updates or support planned.

Miru is a quiet daily and weekly wellness reflection web app where your past-7-day check-ins shape **Mimu**, a shapeshifting pixel-art slime companion. It pairs HealthMeasures PROMIS short-form scoring with 16 Mimu forms, personal trend tracking, a cozy Camp Pack wardrobe, and anonymous community weather in **Clearing Pulse**.

**[Try Miru live](https://miru.serogee.dev)** · [Clearing Pulse](https://miru.serogee.dev/pulse) · [Mimu forms](https://miru.serogee.dev/mimu-forms) · [References](https://miru.serogee.dev/references)

> [!NOTE]
> Miru is a personal reflection space, not a medical, diagnostic, or emergency service.

## 📑 Contents

- [🚀 1. Quick start](#quick-start)
- [🖥️ 2. Demo](#demo)
- [✨ 3. Features](#features)
- [🔒 4. Privacy](#privacy)
- [🛠️ 5. Development](#development)
- [📜 6. Credits and license](#credits-and-license)
- [💬 7. Contact and support](#contact-and-support)

<a id="quick-start"></a>

## 🚀 1. Quick start

1. Open **[miru.serogee.dev](https://miru.serogee.dev)** and select **Start my check-in**.
2. Answer the 24-item check-in about your past 7 days (about 5 minutes) to meet today's Mimu form—no account required to preview your result.
3. Sign in with Google to save check-ins to your **Clearing**, track trends and weekly recaps, collect **Dew**, and try on cozy items in your **Camp Pack**.
4. Visit **[Clearing Pulse](https://miru.serogee.dev/pulse)** to see anonymous, k-anonymized mood weather across the community and how your week compares.

Guest previews work without signing in and expire after 24 hours. Signed-in accounts can edit today's check-in until local midnight, export entries anytime, and opt out of Clearing Pulse aggregation in **Settings**.

<a id="demo"></a>

## 🖥️ 2. Demo

|                                               Landing Clearing                                                |                                               My Clearing Dashboard                                                |
| :-----------------------------------------------------------------------------------------------------------: | :----------------------------------------------------------------------------------------------------------------: |
|              <img src=".github/assets/demo-home.jpg" alt="Miru landing clearing" width="440" />               | <img src=".github/assets/demo-dashboard.jpg" alt="Miru dashboard with Sunny Mimu and PROMIS scores" width="440" /> |
| Parallax pixel-art forest clearing with animated campfire, pond reflection, and instant guest check-in entry. |   Saved check-in timeline, procedural Mimu form, PROMIS T-score bars, context cards, Mimu's ideas, and exports.    |

|                                                  Clearing Pulse                                                  |                                                        Camp Pack                                                        |
| :--------------------------------------------------------------------------------------------------------------: | :---------------------------------------------------------------------------------------------------------------------: |
|         <img src=".github/assets/demo-pulse.jpg" alt="Clearing Pulse weather wave chart" width="440" />          | <img src=".github/assets/demo-camppack.jpg" alt="Camp Pack wardrobe with Sunny Mimu trying on cosmetics" width="440" /> |
| Anonymous community check-in weather with rolling PROMIS medians, You vs. Clearing radar, and 7-day drift flows. |     Desktop-sticky Mimu try-on stage, non-monetized Dew wallet, Pond Finds catalog, and Outfit of the Day controls.     |

<a id="features"></a>

## ✨ 3. Features

### Daily check-ins and PROMIS scoring

- Guided 7-day reflection built on HealthMeasures PROMIS short forms (`miru-weekly-v1`) across four core dimensions: **Rest** (`R`/`S`), **Feelings** (`P`/`L`), **Pressure** (`C`/`T`), and **Energy** (`E`/`D`).
- Age-aware scoring automatically selects adult (`18+`) or pediatric (`13-17`) PROMIS T-score lookup tables while keeping date of birth private.
- Three lightweight context cards—**Movement** (`M`/`H`), **Food & drinks** (`F`/`I`), and **Access** (`A`/`B`)—add everyday context without affecting your core form code.
- Guest previews let anyone try a check-in before signing in. Signed-in users can revisit and update today's check-in until local midnight, after which the day locks cleanly into history.

### 16 Mimu forms and pixel rig

- Every check-in maps deterministically to one of **16 Mimu forms** (such as Sunny `RPCE`, Cozy `RPCD`, Rainy `RLTD`, or Stormy `SLTD`) paired with its 3-letter context code.
- A shared procedural pixel-art rig renders Mimu across multiple customizable body shapes and layered cosmetics without relying on static sprite sheets.
- Public **[Mimu forms](https://miru.serogee.dev/mimu-forms)** field guide lets anyone explore all 16 forms (`/mimu-forms/:code`) and tracks which forms signed-in users have met.

### My Clearing, history, and weekly recaps

- **My Clearing (`/dashboard`)** groups saved check-ins by week with form cards, PROMIS T-score bars, answer review, trend lines, side-by-side comparison, and plain-text or JSON export.
- **History (`/history`)** provides a dedicated archive across past check-ins and met forms.
- **Weekly recaps** summarize completed weeks once they close and award bonus Dew when opened.

### Clearing Pulse

- **Clearing Pulse (`/pulse`)** surfaces anonymous community mood weather using k-anonymized aggregates (`>= 10` opted-in people overall and `>= 5` people per shared drift transition).
- **Clearing Field Note** generates a shared 6-hour cached AI summary grounded strictly in anonymous group counts—never personal notes or profiles—and switches to minor-safe wording for users under 18.
- **Clearing Weather Wave** plots rolling 3-day median PROMIS T-scores across `14d`, `30d`, and `90d` windows with `18+` and `13-17` norm toggles and a floating hover readout.
- **You vs. Clearing Radar** overlays your latest check-in against the 7-day community median (one entry per person).
- **7-Day Drift Flow** visualizes how check-in groups shift 7 days later with 1–4 trait filters via dimension-colored pills, a `Clearing` vs. `My drifts` toggle, floating hover tooltips showing both starting-group and ending-group shares, and an accessible data table fallback.

### Dew, Camp Pack, Outfit of the Day, and Badges

- Earn **Dew** naturally through daily check-ins (`+15`), welcome-back visits after a break (`+20`), and opening weekly recaps (`+25`). Dew never expires and is never sold.
- **Camp Pack (`/camp-pack`)** features a desktop-sticky Mimu try-on stage, free try-ons across Head, Face, and Neck accessories, **Outfit of the Day** (`PUT /api/v1/wardrobe/today`) separate from your default new-day look, and a **Pond Finds** unlock catalog.
- **Badges** celebrate reflection milestones and met Mimu forms on a uniform-height shelf without streak pressure.

### Mimu AI companion and safety

- Optional AI suggestions and in-app chat respond in the voice of your current Mimu form, grounded in your check-in's scores and context.
- Enforces age-aware guardrails for users under 18 and routes crisis language directly to human support resources instead of casual AI chat.
- Supports pluggable providers (`stub`, `gemini`, `openai-compatible`, `anthropic`) with configurable fallback models for transient upstream errors.

### Themes, accessibility, and navigation

- Four site-wide themes: **Light**, **Mixed** (default), **Dark**, and **System**.
- Sticky top navigation across all pages, reduced-motion and auto-advance toggles, first-paint skeleton loaders, and keyboard-accessible charts with tabular fallbacks.

<a id="privacy"></a>

## 🔒 4. Privacy

- **No ad trackers:** Miru does not run third-party analytics, advertising pixels, or behavioral trackers.
- **Clearing Pulse anonymity:** Clearing Pulse uses only first-party, anonymous, k-anonymized group summaries (`>= 10` people overall, `>= 5` per drift cell). You can opt out anytime with **"Don't include my check-ins in Clearing Pulse"** in **Settings**.
- **Private profile fields:** Date of birth and body measurements are used only for age-band scoring, Mimu build personalization, and under-18 AI safety rules. They never appear in check-in results, exports, or AI prompts.
- **AI data boundary:** Mimu AI receives only your check-in's Mimu form, dimension scores, context codes, and the current conversation turn—never your real name, email, date of birth, or measurements. Chat threads stay in your current tab's `sessionStorage` (excluding crisis exchanges) and clear when you sign out or close the tab.
- **Full data control:** Export individual check-ins or your full account data as plain text or JSON, delete individual entries from your Clearing, or wipe all saved data anytime in **Account settings**.

### Browser storage and cookies

| Storage           | What Miru stores                                                                                        | When it clears                                 |
| :---------------- | :------------------------------------------------------------------------------------------------------ | :--------------------------------------------- |
| `localStorage`    | Theme choice (`miru-theme-choice`), Supabase Auth session tokens (live mode), and local UI preferences. | On sign-out or when you clear site data.       |
| `sessionStorage`  | Active Mimu chat messages (excluding crisis exchanges) and transient guest/navigation state.            | On sign-out or when you close the browser tab. |
| `HttpOnly` cookie | Anonymous guest preview session or local demo session (24-hour expiry).                                 | After 24 hours or on sign-out.                 |

<a id="development"></a>

## 🛠️ 5. Development

### Repository layout

| Path        | Role                                                                                                                                                                                           |
| :---------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `client/`   | React 19 + TypeScript + Vite 8 + Tailwind CSS 4 SPA (`src/app`, `src/pages`, `src/components`, `src/lib`, `tests`).                                                                            |
| `server/`   | Fastify 5 + TypeScript API server with modular feature routes (`src/features/`), PROMIS scoring engine, AI connectors, and demo/live stores.                                                   |
| `shared/`   | Shared TypeScript contracts, dimension and PROMIS helpers, cosmetic/badge definitions, Clearing Pulse types, and procedural `mimu-rig` renderer.                                               |
| `supabase/` | SQL migrations (`migrations/`) and reference schema (`schema.sql`) for PostgreSQL with Row Level Security.                                                                                     |
| `scripts/`  | Local dev launcher (`dev.mjs`), workspace boundary checker (`check-boundaries.mjs`), changed-file Prettier helper (`format-changed.mjs`), and sprite sheet generator (`render-mimu-sheet.ts`). |
| `.github/`  | CI workflows (`workflows/client-ci.yml`) and README visual assets (`assets/`).                                                                                                                 |

### Requirements

- **Node.js 24+** and **npm** (checked by `scripts/dev.mjs`).
- **No external credentials** are needed for local demo mode.
- Optional for live mode and deployment: a **Supabase** project, **Google OAuth** credentials, a **Gemini** (or compatible) AI API key, **Google Cloud Run**, and **Vercel**.

### Run locally (zero-credential demo mode)

Install dependencies for the root workspace, client, and server:

```bash
npm install
npm run c:install
npm run s:install
```

Start both the Vite client and Fastify demo server with one command:

```bash
npm run dev
```

| Service               | Local URL                      |
| :-------------------- | :----------------------------- |
| Frontend (Vite)       | `http://localhost:5173`        |
| Backend API (Fastify) | `http://localhost:8787`        |
| Health check          | `http://localhost:8787/health` |

Verify ports, binaries, and installs without starting servers:

```bash
npm run dev:check
```

Or run each workspace individually in separate terminals:

```bash
npm run s:dev   # Fastify server on :8787 (demo mode by default)
npm run c:dev   # Vite dev server on :5173 (proxies /api to :8787)
```

---

### Backend modes and environment variables

Miru's server supports two modes controlled by `MIRU_BACKEND_MODE`:

- **`demo` (default):** Zero-credential local mode backed by an in-memory/file demo store, stub AI responses, synthetic Clearing Pulse data, and instant demo preview sign-in (`POST /api/v1/auth/preview`).
- **`live`:** Production mode backed by Supabase Auth (Google OAuth), Supabase Postgres with Row Level Security, and an external AI provider (or `stub`).

#### Server environment (`server/.env`)

Copy `server/.env.example` to `server/.env` and configure only what you need:

| Variable                        | Default                 | Description                                                                                                                                                             |
| :------------------------------ | :---------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `MIRU_BACKEND_MODE`             | `demo`                  | `demo` for local zero-credential mode, `live` for Supabase Auth + Postgres.                                                                                             |
| `PORT` / `HOST`                 | `8787` / `0.0.0.0`      | HTTP port and bind address.                                                                                                                                             |
| `MIRU_CORS_ORIGINS`             | `http://localhost:5173` | Comma-separated allowed frontend origins.                                                                                                                               |
| `AI_PROVIDER`                   | `stub`                  | `stub`, `gemini`, `openai-compatible`, or `anthropic`.                                                                                                                  |
| `AI_API_KEY`                    | —                       | Provider API key (leave blank for `stub`).                                                                                                                              |
| `AI_MODEL`                      | —                       | Primary model ID (e.g., `gemini-2.5-flash`).                                                                                                                            |
| `AI_FALLBACK_MODELS`            | —                       | Optional comma-separated fallback models for transient `429`/`5xx`/`404` responses.                                                                                     |
| `AI_TIMEOUT_MS` / `AI_BASE_URL` | `15000` / —             | Optional upstream timeout and custom base URL.                                                                                                                          |
| `SUPABASE_URL`                  | —                       | Required in `live` mode.                                                                                                                                                |
| `SUPABASE_ANON_KEY`             | —                       | Required in `live` mode (user-scoped RLS queries).                                                                                                                      |
| `SUPABASE_SERVICE_ROLE_KEY`     | —                       | Required in `live` mode (account clearing & Clearing Pulse aggregation).                                                                                                |
| `DATABASE_URL`                  | —                       | Optional Postgres URI for automatic startup migrations in `live` mode (use Supabase's IPv4 Session Pooler URI on Cloud Run).                                            |
| `MIRU_PULSE_DEMO_DATA`          | `auto`                  | Clearing Pulse demo data mode: `true` (always deterministic demo data), `false` (real DB only), or `auto` (demo data until at least 10 opted-in real users contribute). |

#### Client environment (`client/.env`)

Copy `client/.env.example` to `client/.env`:

| Variable                 | Default   | Description                                                                |
| :----------------------- | :-------- | :------------------------------------------------------------------------- |
| `VITE_API_BASE_URL`      | `/api/v1` | API base path (proxied by Vite in dev and by `vercel.json` in production). |
| `VITE_SUPABASE_URL`      | —         | Required in `live` mode; leave empty in `demo` mode.                       |
| `VITE_SUPABASE_ANON_KEY` | —         | Required in `live` mode; leave empty in `demo` mode.                       |

---

### Pages and API routes

#### Client pages

| Route                                                  | Purpose                                                                                                                 |
| :----------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------- |
| `/`                                                    | Landing clearing with parallax forest, live Clearing Pulse preview, and guest check-in entry.                           |
| `/checkin`                                             | Guided 24-item PROMIS v1 check-in and guest/signed-in result reveal.                                                    |
| `/dashboard`                                           | **My Clearing** — weekly timeline, active Mimu form, T-score bars, Mimu AI ideas/chat, trends, comparison, and exports. |
| `/pulse`                                               | **Clearing Pulse** — AI Field Note, Weather Wave, You vs. Clearing Radar, and 7-Day Drift Flow.                         |
| `/camp-pack`                                           | **Camp Pack** — sticky try-on Mimu, Dew wallet, Pond Finds catalog, Outfit of the Day, and Badges.                      |
| `/history`                                             | Chronological check-in archive and met forms overview.                                                                  |
| `/mimu-forms` & `/mimu-forms/:code`                    | Public field guide for all 16 Mimu forms.                                                                               |
| `/welcome`, `/login`, `/settings`, `/account-settings` | Sign-in, onboarding, preferences (theme, week start, reminders, Clearing Pulse opt-out), and exports/deletion.          |
| `/about`, `/privacy`, `/contact`, `/references`        | Project story, privacy policy, contact page, and PROMIS instrument references.                                          |

#### Server API highlights (`server/src/features/`)

| Module                    | Endpoints                                                                                                                                                                                                                      |
| :------------------------ | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `catalog.ts`              | `GET /health`, `GET /api/v1/questionnaire`, `GET /api/v1/forms`, `GET /api/v1/forms/:code`                                                                                                                                     |
| `account.ts`              | `GET /api/v1/account`, `POST /api/v1/auth/preview`, `POST /api/v1/auth/signout`, `GET/PUT /api/v1/profile`, `POST /api/v1/profile/skip`, `PUT /api/v1/preferences`, `GET /api/v1/account/export`, `POST /api/v1/account/clear` |
| `checkins.ts`             | `POST /api/v1/checkins`, `GET/PUT /api/v1/checkins/:id`, answer/submit/preview/save flows                                                                                                                                      |
| `history.ts`              | `GET /api/v1/met-forms`, `GET /api/v1/reflections`, `GET/DELETE /api/v1/reflections/:id`, export & reflection detail routes                                                                                                    |
| `pulse.ts`                | `GET /api/v1/pulse`, `GET /api/v1/pulse/drift`, `GET /api/v1/pulse/overview`                                                                                                                                                   |
| `wardrobe.ts`             | `GET /api/v1/wallet`, `POST /api/v1/wardrobe/unlock`, `PUT /api/v1/wardrobe/default`, `PUT /api/v1/wardrobe/today`                                                                                                             |
| `badges.ts` & `recaps.ts` | `GET /api/v1/badges`, `POST /api/v1/recaps/:weekStart/open`                                                                                                                                                                    |
| `ai.ts`                   | `POST /api/v1/ai/suggestions`, `POST /api/v1/ai/chat`                                                                                                                                                                          |

---

### Assessment configuration and pixel rig tools

Questionnaire releases and PROMIS lookup tables live under `server/config/`. The active default release is `miru-weekly-v1`.

```bash
npm run s:config:check     # Validate questionnaire schema, PROMIS tables, and form mappings
npm run s:config:publish   # Publish validated release snapshot
npm run mimu:sheet --      # Render procedural Mimu pixel sprite inspection sheets
```

---

### Full production setup (Supabase + Cloud Run + Vercel)

Miru deploys as a static frontend on **Vercel** (`client/`) proxying `/api/*` via `vercel.json` to a containerized **Fastify** API on **Google Cloud Run** (`Dockerfile`), backed by **Supabase** (Auth + Postgres).

#### Step 1: Google OAuth credentials

1. In [Google Cloud Console](https://console.cloud.google.com/), open **APIs & Services > Credentials** and create an **OAuth client ID** of type **Web application**.
2. Add your Supabase callback URI under **Authorized redirect URIs**:
   `https://<project-ref>.supabase.co/auth/v1/callback`
3. Add your production frontend origin (e.g., `https://miru.serogee.dev`) under **Authorized JavaScript origins**.
4. Copy the **Client ID** and **Client Secret**.

#### Step 2: Supabase Auth and Postgres

1. Create a Supabase project and enable **Authentication > Providers > Google** using the Client ID and Client Secret from Step 1.
2. Under **Authentication > URL Configuration**, set **Site URL** to your production URL and add redirect URLs for your production domain, preview deployments, and `http://localhost:5173/**`.
3. Copy `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and the **IPv4 Session Pooler** `DATABASE_URL`.
4. Apply the SQL migrations in `supabase/migrations/` (either automatically on server startup when `DATABASE_URL` is set, or manually via `npm run db:migrate`).

> [!CAUTION]
> Keep `SUPABASE_SERVICE_ROLE_KEY` and `DATABASE_URL` strictly on the server (Cloud Run secrets/env vars). Never expose them in `client/.env` or `VITE_*` variables.

#### Step 3: Deploy the Fastify backend to Cloud Run

1. Deploy from the repository root using the included `Dockerfile` (multi-stage Node 24 build targeting `server/dist/main.js`).
2. Set environment variables on the Cloud Run service:
    - `MIRU_BACKEND_MODE=live`
    - `MIRU_CORS_ORIGINS=https://miru.serogee.dev`
    - `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`
    - `AI_PROVIDER=gemini` (or `openai-compatible` / `anthropic`), `AI_API_KEY`, `AI_MODEL`, optional `AI_FALLBACK_MODELS`
    - `MIRU_PULSE_DEMO_DATA=auto` (switches automatically from demo weather to real community counts once 10+ opted-in users contribute)
3. Confirm `https://<your-cloud-run-url>/health` returns `{"status":"ok","mode":"live"}`.

> [!NOTE]
> Use Supabase's **Session Pooler** IPv4 connection string for `DATABASE_URL` on Cloud Run, since Cloud Run egress defaults to IPv4 while direct Supabase Postgres hosts may resolve to IPv6.

#### Step 4: Deploy the React frontend to Vercel

1. Import the repository into Vercel and verify `vercel.json` rewrites `/api/:path*` to your Cloud Run URL.
2. Configure the Vercel environment variables:
    - `VITE_API_BASE_URL=/api/v1`
    - `VITE_SUPABASE_URL`
    - `VITE_SUPABASE_ANON_KEY`
3. Deploy and attach your custom domain (if used).

#### Step 5: Verify end to end

1. Open `/` and confirm the landing clearing and Clearing Pulse preview load with zero console errors.
2. Complete a guest check-in, sign in with Google, save the result, and confirm it persists on `/dashboard`.
3. Visit `/pulse` and `/camp-pack`, verify theme switching and Clearing Pulse opt-out in `/settings`, and test an export in `/account-settings`.

---

### Validate and test

```bash
npm run dev:check          # Check local environment, ports, and installs
npm run boundaries:check   # Verify client/server/shared module boundaries
npm run s:config:check     # Validate assessment releases and PROMIS tables
npm run s:test             # Run all server unit and integration tests
npm run c:test             # Run client Vitest unit tests
npm run c:test:e2e         # Build server + client and run Playwright E2E suite
npm run c:build            # Type-check and build the client bundle
npm run s:build            # Type-check and bundle the server
npm run format:changed     # Format changed files with Prettier
npm run format:check       # Verify Prettier formatting without modifying files
```

<a id="credits-and-license"></a>

## 📜 6. Credits and license

Built by [serogee](https://github.com/serogee), [lazyroldy](https://github.com/lazyroldy), and [FrnzV](https://github.com/FrnzV).

Check-in scoring references public HealthMeasures **PROMIS®** short-form instruments (see the in-app [References](https://miru.serogee.dev/references) page for full citations). Third-party libraries, icons, and fonts retain their own licenses and notices.

No open-source `LICENSE` file has been added to this repository yet; all rights remain with the authors unless stated otherwise.

<a id="contact-and-support"></a>

## 💬 7. Contact and support

For bug reports, feature requests, or questions, [open a GitHub issue](https://github.com/serogee/Miru/issues), use the in-app [Contact page](https://miru.serogee.dev/contact), or email `miru.mimu.dev@gmail.com`.

When reporting a bug, include the page URL, browser and device, whether you were signed in or running locally in demo mode, reproduction steps, and what you expected versus what happened.
