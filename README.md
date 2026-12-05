# Miru

Miru is a wellbeing reflection app featuring **Mimu**, a blue slime companion.
It pairs a daily check-in (using a 7-day recall window and age-matched PROMIS v1
short forms) with an interactive campsite homepage, the Quiet Focus
questionnaire, the Forest Clearing dashboard, a flowing history timeline, the
Camp Pack wardrobe, a 16-form guide, and optional AI suggestions and chat.

Built with React, TypeScript, Tailwind CSS 4, Fastify, and optional Supabase +
Gemini backends.

## Features

- **Daily check-ins with 7-day recall**: Record one entry per local day
  (`entry_date`) with server-side time-zone resolution, past-entry edit locks,
  explicit midnight-rollover handling for unsaved drafts, and one opt-in
  check-in reminder (`.ics` calendar export).
- **Age-matched PROMIS v1 scoring**: Defaults to the verified `miru-weekly-v1`
  release pair (`miru-weekly-v1-pediatric` for ages 13–17 and
  `miru-weekly-v1-adult` for ages 18+), scoring T-scores, standard errors
  (`± SE`), official HealthMeasures cut-point bands, and `Near the cut` cues in
  Result Details and exports.
- **16 Mimu forms, undecided melting form & pixel rig**: Maps the 4 core domains
  to 16 forms (or preserves undecided letters as a shape code with the melting
  form) plus 3 independent context letters (e.g. `RPTE-MFA`), rendered locally
  by `shared/mimu-rig/` across `slender`, `medium`, and `fuller` builds.
- **Forest Clearing dashboard & History timeline**: History grouped dynamically
  by your chosen week start, a dedicated `/history` flowing timeline with modal
  stepping, `ReflectionTrends` on a real date axis (with dotted segments across
    > 7-day gaps), 7-day meaningful-shift comparison (`ComparePanel`), Week in
    > Review recaps, a dismissible Welcome Back banner, and reflection/full-account
    > exports.
- **Dew ledger, Camp Pack wardrobe & badges**: Earn Dew from check-ins and
  weekly recaps, track check-in badges, and unlock/equip cosmetics for Mimu on
  `/camp-pack` with Dew balance synced across the header, Camp Pack, recaps, and
  mobile menu.
- **Mimu AI companion**: Optional personalized suggestions and multi-turn chat
  with strict server-side target ownership checks, under-18 safety flags, input
  and output guardrails, rate limiting, and graceful static fallbacks.
- **Site-wide theming & unified navigation**: Shared `SiteHeader` with
  Light / Dark / System theme switching in the header menus and Settings across
  the homepage, dashboard, Camp Pack, history, and info pages.

## Run locally

Use Node 24. Run from the repository root:

```sh
npm run dev
```

This creates `client/.env` and `server/.env` from their `.env.example` files if
missing, validates configuration for the active backend mode, installs
dependencies if needed, checks that ports `5173` and `5187` are free, and starts
both the API and client. It prints `Ready — open http://localhost:5173/` once
the API responds; `Ctrl+C` stops both servers and their child processes.

To scaffold and validate env files without starting servers:

```sh
npm run dev:check
```

If a port is already in use, `npm run dev` names the conflicting port instead of
starting a duplicate server. Stop the existing process first (`Ctrl+C` in its
terminal, or `Stop-Process` on its PID).

### Manual / production-mode local commands

Install packages individually if needed with `npm ci`, `npm ci --prefix server`,
and `npm ci --prefix client`, then run `npm run s:dev` and `npm run c:dev` in
separate terminals. The API listens on `127.0.0.1:5187` and Vite proxies
`/api/v1` to it.

Root `s:*` scripts operate on `server/`; `c:*` scripts operate on `client/`.
For a production-mode local preview, run `npm run s:build`, `npm run s:start`,
`npm run c:build`, and `npm run c:preview`.

### Backend modes (`demo` vs `live`)

Miru runs in two explicit modes configured in `server/.env`:

- **Demo mode (default, zero credentials required)**:
  `MIRU_BACKEND_MODE=demo` and `AI_CONNECTOR=stub`. Runs locally with no
  Supabase keys and no Gemini API key, using `server/.data/state.json` storage,
  demo preview sign-in, and the built-in stub AI connector.
- **Live mode (Supabase + Gemini)**:
  `MIRU_BACKEND_MODE=live` and `AI_CONNECTOR=gemini`. Requires:
    - `client/.env`: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`
    - `server/.env`: `SUPABASE_URL`, `SUPABASE_ANON_KEY`,
      `SUPABASE_SERVICE_ROLE_KEY`, `AI_API_KEY`, and optional `AI_MODEL`,
      `AI_FALLBACK_MODELS`, `DATABASE_URL`

`SUPABASE_URL` and `SUPABASE_ANON_KEY` must match between `client/.env` and
`server/.env`. Keep `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, and
`AI_API_KEY` strictly in `server/.env` — never in `VITE_` variables. Both `.env`
files are git-ignored. Live mode fails fast at startup if required server
credentials are missing.

## Architecture

Miru uses a three-boundary, feature-split structure shared across `demo` and
`live` modes:

1. **Shared boundary (`shared/`)**:
    - `contracts.ts`: Single Zod schema and TypeScript contract boundary for
      accounts, profiles, preferences, check-in sessions, previews, reflections,
      recaps, badges, wallet/wardrobe, exports, and AI targets.
    - `dates.ts`, `dimensions.ts`, `presentation.ts`: Shared date/week helpers,
      T-score orientation helpers, and presentation utilities.
    - `mimu-rig/`: Shared pixel-art Mimu renderer (including cosmetics and
      melting form) used client- and server-side.
2. **Client (`client/src/`)**:
    - Pages and components (`pages/`, `components/`, `app/AppRoutes.tsx`) talk
      only to Miru's API via `useServices()` (`ApplicationServices`). They never
      query Supabase PostgREST directly.
    - `integrations/connectors/http.ts` sends the `miru-demo` cookie in demo mode
      and attaches the caller's Supabase Bearer token in live mode.
    - `lib/auth.ts` and lazy `lib/supabase.ts` handle live Google OAuth sign-in
      and stay dormant when `VITE_SUPABASE_*` is unset.
    - `lib/theme.ts`, `components/ui/SiteHeader.tsx`, and
      `components/ui/ThemeControls.tsx` manage unified navigation and site-wide
      Light / Dark / System theming.
3. **Server (`server/src/`)**:
    - Thin composition root `server.ts` wires error mapping, hooks, and eight
      feature modules: `features/catalog.ts`, `features/account.ts`,
      `features/checkins.ts`, `features/history.ts`, `features/recaps.ts`,
      `features/wardrobe.ts`, `features/badges.ts`, and `features/ai.ts`.
    - Persistence sits behind `store/types.ts` with `store/json.ts` (demo) and
      `store/supabase.ts` (live), startup SQL migrations in `db/migrate.ts`,
      auth resolution in `auth/resolve.ts`, versioned scoring calculators in
      `calculators/`, and AI connectors (`gemini`, `stub`) in `connectors/`.
    - Pure domain modules (`assessment.ts`, `dates.ts`, `errors.ts`,
      `mimu-context.ts`) carry zero HTTP, Fastify, Supabase, or filesystem
      dependencies.

Import boundaries for both client UI files and pure server modules are enforced
by `npm run boundaries:check` and run in CI.

## Pages

| Route                              | Behavior                                                                                             |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `/`                                | Campsite homepage with parallax, themed header menu, and reflections overview                        |
| `/login`, `/register`              | Google sign-in / demo chooser; registration redirects to login                                       |
| `/welcome`                         | Optional profile setup after first sign-in                                                           |
| `/checkin`                         | Quiet Focus questionnaire, draft persistence, midnight rollover, and result preview                  |
| `/dashboard`                       | Guest results; signed-in history, `ReflectionTrends`, 7-day compare, recaps, and editable samples    |
| `/history`                         | Flowing history timeline with modal entry stepping                                                   |
| `/camp-pack`                       | Camp Pack wardrobe to unlock cosmetics with Dew and customize Mimu's default outfit                  |
| `/settings`                        | Time zone, week start, opt-in check-in reminder (`.ics`), reduced motion, theme, and Mimu body shape |
| `/account-settings`                | Profile editing, full JSON account export download, and local demo data removal                      |
| `/mimu-forms`, `/mimu-forms/:code` | Sixteen forms and traits with medium artwork                                                         |
| `/checkin-test`, `/mimu`           | Compatibility redirects for legacy links                                                             |
| `/about`, `/privacy`, `/contact`   | Themed project overview, privacy guide, and contact email composer                                   |
| `/references`                      | Active instruments, HealthMeasures manuals, cut points, and Miru design choices                      |
| Other paths                        | Recovery (404) page                                                                                  |

Direct links and refresh work through Vite. Any host must serve the client entry
point for SPA routes and proxy `/api/v1/*` to the API service.

## Data & assessment engine

Miru's server owns questions, scoring calculators, BMI-for-age rules, versioned
releases, check-in calculation, canonical saves, edit locks, Dew/wardrobe/badge
state, and AI safety guardrails. The browser requests display data through
`/api/v1` rather than downloading private rules or WHO tables, draws every Mimu
locally with `shared/mimu-rig/`, and never queries Supabase PostgREST directly.

### Live persistence & Row Level Security

In live mode, Supabase Auth provides Google sign-in and Postgres Row Level
Security enforces per-user isolation across `profiles`, `user_settings`,
`checkin_sessions`, `weekly_checkins`, and retention/progression tables (Dew
ledger, wardrobe, badges, and recaps):

- All reads, profile/settings updates, live check-in drafts/previews
  (`checkin_sessions`), and allowed deletes execute through Miru's server using
  the **caller's own Bearer JWT** so RLS remains active.
- `weekly_checkins` RLS allows `SELECT` and `DELETE` for `auth.uid() = user_id`
  only; direct client `INSERT` and `UPDATE` are blocked. Canonical server-scored
  writes go through the isolated `writeCanonicalCheckin` path in
  `server/src/store/supabase.ts` using `SUPABASE_SERVICE_ROLE_KEY`. Retention
  tables restrict direct client deletes as well.
- Check-ins are keyed by `(user_id, entry_date)` with optimistic `revision`
  checks. Past entries are locked from editing (`403 editLocked`), and unsaved
  drafts crossing local midnight return `409 midnightRollover` so the user can
  explicitly choose to save for today, update today's entry, or discard.
- `checkin_sessions` rows are created lazily when a signed-in user starts a
  check-in (keeping anonymous catalog and account reads DB-write-free) and expire
  via `expires_at` TTL cleanup.

### Assessment configuration

The active assessment has 28 questions and 16 form codes (plus the undecided
melting form when any dimension is tied or incomplete). Movement, Food & drinks,
and Access add three independent context letters (such as `RPTE-MFA`) without
changing appearance. Each form has three builds (`slender`, `medium`, `fuller`)
drawn by `shared/mimu-rig/`. Date of birth determines age at measurement; height
and weight choose the build separately using WHO BMI-for-age z-scores for ages
13–17 (z below `-2` → slender, `-2` through `+1` → medium, above `+1` → fuller;
numeric table extracted from
[WHO AnthroPlus commit 7cfcdb3](https://github.com/WorldHealthOrganization/anthroplus/blob/7cfcdb39026e9a55de55732bc3cf14c82261bcf7/data-raw/growthstandards/bfawho2007.txt)).
Incomplete or unsupported profiles use a labeled default. These are artwork
rules, not clinical interpretations.

Assessment content and scoring rules live as immutable JSON releases under
`server/config/` (active pointer in `server/config/active.json`, defaulting to
the age-matched PROMIS pair `miru-weekly-v1`: `miru-weekly-v1-pediatric` for
ages 13–17 and `miru-weekly-v1-adult` for ages 18+; override optionally via
`MIRU_RELEASE_ID`, e.g. `miru-weekly-demo-8`):

| Document             | Owns                                                                                  |
| -------------------- | ------------------------------------------------------------------------------------- |
| `questions.json`     | Stable IDs, display order, stems, help, choices, citations, and scoring values        |
| `rules.json`         | Dimension membership, scoring method (`promis-sum-t@1` or `weighted-mean`), and bands |
| `context-rules.json` | Independent context membership, coverage, pair letters, visibility, and meanings      |
| `body-rules.json`    | Ages, month conversion, z-score cutoffs, variant mapping, and fallback                |
| `forms.json`         | Codes, names, descriptions, traits, and form metadata                                 |
| `reference.json`     | Versioned WHO monthly LMS numbers and attribution                                     |
| `references.json`    | Instrument citations, HealthMeasures scoring table sources, and scoring notes         |
| `manifest.json`      | Release ID and document SHA-256 references                                            |

To validate or publish a draft release:

```sh
npm run s:config:check -- config/drafts/your-new-draft
npm run s:config:publish -- config/drafts/your-new-draft
npm run s:config:check
```

### HTTP API (`/api/v1`)

All JSON routes are served under `/api/v1` and return typed errors in the shape
`{ error: { code, message, retryable, fieldErrors? } }`:

| Routes                                                           | Purpose                                                        |
| ---------------------------------------------------------------- | -------------------------------------------------------------- |
| `GET /account`, `POST /auth/preview`, `POST /auth/signout`       | Demo identity & account state                                  |
| `GET/PUT /profile`, `PUT /preferences`                           | Profile revisions and preferences (theme, time zone, reminder) |
| `POST /profile/skip`                                             | Acknowledge setup without saving optional fields               |
| `GET /account/export`, `POST /account/clear`                     | Full JSON account export and demo data removal                 |
| `POST /checkins`, `GET /checkins/:id`, `PUT /checkins/:id/draft` | Start, resume, or update a check-in draft                      |
| `POST /checkins/:id/profile`                                     | Create an unsaved session with the current profile             |
| `POST /checkins/:id/submit`                                      | Calculate an unsaved preview                                   |
| `GET /checkins/:id/previews/:previewId` and `/answers`           | Restore preview or read answers                                |
| `POST /checkins/:id/previews/:previewId/export`                  | Export selected preview data without saving                    |
| `POST /checkins/:id/save`                                        | Save or update today's entry (with rollover/edit checks)       |
| `GET /reflections`, `GET /reflections/:id` and `/answers`        | Signed-in, owned personal/sample history                       |
| `DELETE /reflections/:id`, `POST /reflections/:id/export`        | Revision-checked delete and selected text/JSON export          |
| `POST /recaps/:weekStart/open`                                   | Open a Week in Review recap and claim recap Dew                |
| `GET /wallet`, `POST /wardrobe/unlock`, `PUT /wardrobe/default`  | Dew balance/ledger and Camp Pack cosmetic unlocks/outfit       |
| `GET /badges`                                                    | Earned and available check-in badges                           |
| `POST /ai/suggestions`, `POST /ai/chat`                          | Server-owned target AI suggestions and SSE chat                |
| `GET /forms`, `GET /forms/:code`, `GET /references`              | Public form catalog and release-aware references               |
| `GET /health`                                                    | Health check                                                   |

Guests answer directly and view their result before signing in. Pressing Save
while signed out preserves the draft in `localStorage`, opens sign-in, and
returns to the unsaved result for review and an explicit Save. History, Trends,
Compare, Recaps, Badges, and Camp Pack require sign-in. Saved entries keep their
original questionnaire release and measurement context. Saved results, unsaved
previews, and full account data can be exported cleanly.

## AI wellbeing suggestions and chat

Signed-in users (both live Google accounts and signed-in demo sessions) can
request short habit-level suggestions and follow-up chat inside the AI card.
Guests see a sign-in prompt there instead; the questionnaire and guest result
are unaffected.

Calls go through `POST /api/v1/ai/suggestions` and `POST /api/v1/ai/chat`. The
browser sends only a server-owned target identifier
(`{ kind: 'preview', checkinId, previewId }` or `{ kind: 'reflection', id }`)
plus chat user turns. The server verifies caller identity and target ownership,
derives the under-18 safety flag server-side (from stored
`ageAtMeasurementYears` on saved reflections or the caller's profile on
previews), resolves form copy from the stored snapshot or server catalog,
applies rate limits, and validates model output before returning plain text.
Nothing is stored. The model is a non-clinical reflection aid, not a diagnosis,
and crisis or out-of-scope input receives a safe, caring response; a static
fallback is shown when the provider is unavailable or a response is blocked.

### Switching AI models

Vendor adapters live in `server/src/connectors/`. Prompts, Mimu personas, input
guards, output validators, rate limits, and SSE framing are shared across every
connector. Configure in `server/.env`:

```sh
AI_CONNECTOR=stub                    # stub (default in demo) or gemini
AI_API_KEY=<provider key>            # required for gemini; server-only
AI_MODEL=<model id>                  # optional; defaults per connector
AI_FALLBACK_MODELS=                  # optional comma-separated fallback models (e.g. gemini-2.5-flash)
AI_TIMEOUT_MS=15000                  # optional request timeout in ms
AI_BASE_URL=                         # optional custom/local endpoint URL
```

## Supabase setup and migrations

1. Create a Supabase project.
2. In Google Cloud Console, create a Web OAuth client with redirect URI
   `https://<PROJECT_REF>.supabase.co/auth/v1/callback`.
3. In Supabase, enable **Authentication > Providers > Google** and paste the
   client ID and secret.
4. In **Authentication > URL Configuration**, set Site URL to
   `http://localhost:5173` (or your deployed origin) and add
   `http://localhost:5173/**` to Redirect URLs.
5. Apply database schema/migrations (two options):
    - **Automatic on startup (recommended for Cloud Run)**: set `DATABASE_URL`
      in `server/.env` (or Cloud Run env vars) to your Supabase **Session
      Pooler** URI (`Project Settings > Database > Connect > Session pooler`).
      When `MIRU_BACKEND_MODE=live` and `DATABASE_URL` is set, Miru runs
      `supabase/migrations/` automatically on startup inside per-migration
      transactions under a Postgres advisory lock, tracks versions in private
      `miru_internal.schema_migrations`, rejects stale servers against a newer
      DB, and automatically adopts an existing `schema.sql` baseline up to its
      embedded version marker. You can also run the runner manually via
      `npm run db:migrate`.
    - **Manual / Supabase CLI**: for a fresh project run `supabase/schema.sql`,
      or for an existing project mark the baseline applied and push:
        ```sh
        supabase migration repair --status applied 20261115000000
        supabase db push
        ```
6. Configure `client/.env` (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`) and
   `server/.env` (`MIRU_BACKEND_MODE=live`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`,
   `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, `AI_CONNECTOR=gemini`,
   `AI_API_KEY`, and optional `AI_MODEL` / `AI_FALLBACK_MODELS`).

Row Level Security can be verified against a local Supabase instance with
`supabase start`, `supabase db reset`, and `supabase/tests/rls.sql` (checking
per-user isolation on `weekly_checkins` and `checkin_sessions`, direct
`INSERT`/`UPDATE` denial on `weekly_checkins`, restricted deletes on retention
tables, and anonymous denial). This check is optional and is not part of
`npm run c:test` or `npm run s:test`.

## Deploy (Google Cloud Run + Vercel)

- **Backend (`Dockerfile`)**: Multi-stage Node 24 container serving `/api/v1/*`
  and `/health`. On Cloud Run (`K_SERVICE` + `PORT=8080`), the server
  automatically binds `0.0.0.0:8080`, enables Fastify `trustProxy`, and runs
  pending migrations from `DATABASE_URL` on boot. Configure live env vars on the
  Cloud Run service (`MIRU_BACKEND_MODE=live`, `AI_CONNECTOR=gemini`,
  `AI_MODEL`, optional `AI_FALLBACK_MODELS=gemini-2.5-flash`, `AI_API_KEY`,
  optional `AI_BASE_URL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`,
  `SUPABASE_SERVICE_ROLE_KEY`, and `DATABASE_URL`). Use `--max-instances=1` so
  guest check-in previews during Google OAuth redirects and in-memory AI rate
  limits remain on one instance.
- **Frontend (`vercel.json`)**: Builds `client/dist` from the repository root
  (so `client/` shares `shared/` and root `zod`) with immutable `/assets/*`
  caching, SPA routing, and a same-origin `/api/v1/*` rewrite pointing to the
  Cloud Run API URL.

## Validate & test

Formatting is enforced with Prettier (`.prettierrc.json`). Run
`npm run format:changed` to format modified files against `HEAD` or
`npm run format:check` to verify without writing (`FORMAT_BASE` can be set to
check across multiple commits).

Keep all test files and test-only helpers inside a package's `tests` directory:
client unit tests in `client/tests/unit`, browser tests in `client/tests/e2e`,
visual comparisons in `client/tests/visual`, and backend tests in
`server/tests`. Both TypeScript builds include unit/backend tests in their type
checks.

```sh
npm run format:changed
npm run format:check
npm run boundaries:check
npm run s:config:check
npm run s:test
npm run c:test
npm run c:test:e2e:install
npm run c:test:e2e
```

`npm run c:test:e2e` builds both applications and runs Chromium, Firefox, and
WebKit against local services using a separate ignored data file. On Linux, you
may need `npx playwright install --with-deps chromium firefox webkit` from
`client/`. CI installs root, server, and client dependencies and runs
formatting, boundary, configuration, server, client unit, and browser checks.
