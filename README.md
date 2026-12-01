# Miru

Miru is a weekly reflection demo with Mimu, a blue slime companion. The main
React app includes the original campsite homepage, the Quiet Focus questionnaire,
the Forest Clearing dashboard, profile and account pages, and the form guide.
New pages use Tailwind CSS 4 and the existing local fonts and artwork.

## Run locally

Use Node 24. Run this from the repository root:

```sh
npm run dev
```

It creates `client/.env` and `server/.env` from their `.env.example` files if
they are missing, validates configuration for the active backend mode, installs
dependencies only if they are missing, checks that ports 5173/5187 are free, and
starts the API and client. It prints `Ready — open http://localhost:5173/` once
the API responds, and `Ctrl+C` stops both servers including their child
processes.

### Backend modes (`demo` vs `live`)

Miru runs in two explicit modes configured in `server/.env`:

- **Demo mode (default, zero credentials required)**:
  `MIRU_BACKEND_MODE=demo` and `AI_CONNECTOR=stub`. Starts and runs locally with
  no Supabase keys and no Gemini API key, using local `server/.data/state.json`
  storage, demo preview sign-in, and the built-in stub AI connector.
- **Live mode (Supabase + Gemini)**:
  `MIRU_BACKEND_MODE=live` and `AI_CONNECTOR=gemini`. Requires:
    - `client/.env`: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`
    - `server/.env`: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `AI_API_KEY`, `AI_MODEL` (optional)

`SUPABASE_URL` and `SUPABASE_ANON_KEY` must match between `client/.env` and
`server/.env`. `SUPABASE_SERVICE_ROLE_KEY` and `AI_API_KEY` stay strictly in
`server/.env`; never put them in `VITE_` variables. Both `.env` files are
git-ignored. Live mode fails fast at startup if required server credentials are
missing.

To scaffold and validate the env files without starting servers:

```sh
npm run dev:check
```

## Architecture

Miru uses a three-boundary, feature-split structure shared across `demo` and
`live` modes:

1. **Shared contracts (`shared/contracts.ts`, `shared/presentation.ts`)**:
   Single Zod schema and TypeScript contract boundary for accounts, profiles,
   preferences, check-in sessions, previews, reflections, exports, and AI
   targets.
2. **Client (`client/src/`)**:
    - Pages and components (`pages/`, `components/`, `app/AppRoutes.tsx`) talk
      only to Miru's API via `useServices()` (`ApplicationServices`). They never
      query Supabase PostgREST directly.
    - `integrations/connectors/http.ts` sends the `miru-demo` cookie in demo mode
      and attaches the caller's Supabase Bearer token in live mode.
    - `lib/auth.ts` and lazy `lib/supabase.ts` handle live Google OAuth sign-in
      and stay dormant when `VITE_SUPABASE_*` is unset.
3. **Server (`server/src/`)**:
    - Thin composition root `server.ts` wires error mapping, hooks, and five
      feature modules: `features/catalog.ts`, `features/account.ts`,
      `features/checkins.ts`, `features/history.ts`, and `features/ai.ts`.
    - Persistence sits behind `store/types.ts` with `store/json.ts` (demo) and
      `store/supabase.ts` (live), auth resolution in `auth/resolve.ts`, and AI
      connectors (`gemini`, `stub`) in `connectors/`.
    - Pure domain modules (`assessment.ts`, `dates.ts`, `errors.ts`,
      `mimu-context.ts`) carry zero HTTP, Fastify, Supabase, or filesystem
      dependencies.

Import boundaries for both client UI files and pure server modules are enforced
by `npm run boundaries:check` and run in CI.

If a port is already in use, `npm run dev` names it instead of starting a duplicate
server. Stop the existing process first (Ctrl+C in its terminal, or `Stop-Process`
on its PID).

Advanced/manual commands still work: install with `npm ci`, `npm ci --prefix
server`, `npm ci --prefix client`, then run `npm run s:dev` and `npm run
c:dev` in separate terminals. The API listens on `127.0.0.1:5187`; Vite proxies
`/api/v1` to it. Root `s:*` commands operate on `server/`;
`c:*` commands operate on `client/`. For a production-mode local preview, run
`s:build`, `s:start`, `c:build`, and `c:preview`.

## Pages

| Route                              | Behavior                                                                         |
| ---------------------------------- | -------------------------------------------------------------------------------- |
| `/`                                | Original campsite homepage with parallax and reflections                         |
| `/login`, `/register`              | Google demo chooser; registration redirects to login                             |
| `/welcome`                         | Optional profile after the first actual sign-in                                  |
| `/checkin`                         | Server questionnaire, draft and result calculation                               |
| `/dashboard`                       | Guest results; signed-in history, weekly trends, comparison and editable samples |
| `/settings`                        | Week start, motion and Mimu body shape preferences                               |
| `/account-settings`                | Profile editing and local demo data removal                                      |
| `/mimu-forms`, `/mimu-forms/:code` | Sixteen forms and traits; medium artwork shown                                   |
| `/checkin-test`, `/mimu`           | Compatibility redirects for existing homepage links                              |
| `/about`, `/privacy`, `/contact`   | Information about this local demo                                                |
| Other paths                        | Recovery page                                                                    |

Direct links and refresh work through Vite. A future host must serve the client
entry point for app routes and proxy API paths to the service.

## Data

Miru's server owns questions, scoring, BMI-for-age rules, versioned releases,
check-in calculation, canonical saves, and AI safety guardrails. The browser
requests display data through `/api/v1` rather than downloading private rules or
WHO tables, draws every Mimu locally with the shared pixel doll rig, and never
queries Supabase PostgREST directly.

In live mode, Supabase Auth provides Google sign-in and Postgres Row Level
Security enforces per-user isolation across `profiles`, `user_settings`,
`checkin_sessions`, and `weekly_checkins`:

- All reads, profile/settings updates, live check-in drafts/previews
  (`checkin_sessions`), and deletes execute through Miru's server using the
  **caller's own Bearer JWT** so RLS remains active.
- `weekly_checkins` RLS allows `SELECT` and `DELETE` for `auth.uid() = user_id`
  only; direct client `INSERT` and `UPDATE` are blocked. Canonical server-scored
  writes go through the single isolated `writeCanonicalCheckin` path in
  `server/src/store/supabase.ts` using `SUPABASE_SERVICE_ROLE_KEY`.
- `checkin_sessions` rows are created lazily when a signed-in user starts a
  check-in (keeping anonymous catalog and account reads DB-write-free) and expire
  via `expires_at` TTL cleanup.

The active assessment has 28 questions and 16 form codes. Movement, Food & drinks
and Access add three independent context letters, giving weekly codes such as
`RPTE-MFA` without changing appearance. Each form code has three builds
(`slender`, `medium`, `fuller`) drawn by `shared/mimu-rig/`. Date of birth
determines age at measurement; height and weight choose the build separately
from the weekly code using WHO BMI-for-age z-scores for ages 13–17 (z below -2
-> slender, -2 through +1 -> medium, above +1 -> fuller; numeric table extracted
from
[WHO AnthroPlus commit 7cfcdb3](https://github.com/WorldHealthOrganization/anthroplus/blob/7cfcdb39026e9a55de55732bc3cf14c82261bcf7/data-raw/growthstandards/bfawho2007.txt)).
Incomplete or unsupported measurement profiles use a labeled default. These are
demo artwork rules, not clinical interpretations.

### Assessment configuration

Assessment content and scoring rules live as immutable JSON releases under
`server/config/` (active pointer in `server/config/active.json`):

| Document             | Owns                                                                                  |
| -------------------- | ------------------------------------------------------------------------------------- |
| `questions.json`     | Stable IDs, display order, help, choices, optional choice details and scoring weights |
| `rules.json`         | Dimension membership, weighted mean, letter bands and disclosure                      |
| `context-rules.json` | Independent context membership, coverage, pair letters and meanings                   |
| `body-rules.json`    | Ages, month conversion, z-score cutoffs, variant mapping and fallback                 |
| `forms.json`         | Codes, names, descriptions, traits and form metadata                                  |
| `reference.json`     | Versioned WHO monthly LMS numbers and attribution                                     |
| `manifest.json`      | Release ID and document references                                                    |

To validate or publish a new draft release:

```sh
npm run s:config:check -- config/drafts/your-new-draft
npm run s:config:publish -- config/drafts/your-new-draft
npm run s:config:check
```

### HTTP API (`/api/v1`)

All JSON routes are served under `/api/v1` and return typed errors in the shape
`{ error: { code, message, retryable, fieldErrors? } }`:

| Routes                                                           | Purpose                                            |
| ---------------------------------------------------------------- | -------------------------------------------------- |
| `GET /account`, `POST /auth/preview`, `POST /auth/signout`       | Demo identity                                      |
| `GET/PUT /profile`, `PUT /preferences`                           | Profile revisions and preferences                  |
| `POST /profile/skip`                                             | Acknowledge setup without saving optional fields   |
| `POST /checkins`, `GET /checkins/:id`, `PUT /checkins/:id/draft` | Start/resume/write draft                           |
| `POST /checkins/:id/profile`                                     | Create an unsaved session with the current profile |
| `POST /checkins/:id/submit`                                      | Calculate an unsaved preview                       |
| `GET /checkins/:id/previews/:previewId` and `/answers`           | Restore preview or read answers                    |
| `POST /checkins/:id/previews/:previewId/export`                  | Export selected preview data without saving        |
| `POST /checkins/:id/save`                                        | Save/replace week                                  |
| `GET /reflections`, `GET /reflections/:id` and `/answers`        | Signed-in, owned personal/sample history           |
| `DELETE /reflections/:id`, `POST /reflections/:id/export`        | Revision-checked delete and selected export        |
| `POST /account/clear`                                            | Remove account data                                |
| `POST /ai/suggestions`, `POST /ai/chat`                          | Server-owned target AI suggestions and SSE chat    |
| `GET /forms`, `GET /forms/:code`                                 | Public catalog                                     |
| `GET /health`                                                    | Health                                             |

Guests answer directly and see their result before logging in. Pressing Save
while signed out preserves the draft in `localStorage`, opens sign-in, and
returns to the unsaved result for review and an explicit Save. History, Trends
and Compare require sign-in. Saved weeks keep their original questionnaire
version and measurement context. Saved results and unsaved previews can export
selected answers/results without private profile data; server exports label
live records as `Miru weekly check-in` and demo records as `Miru demo check-in`.

### AI wellbeing suggestions and chat

Signed-in users (both live Google accounts and signed-in demo sessions) can
request short wellbeing suggestions and follow-up chat inside the AI card.
Guests see a sign-in prompt there instead; the questionnaire and guest result
are unchanged.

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

#### Switching AI models

Vendor adapters live in `server/src/connectors/`. The app logic (prompts, Mimu
personas, input guards, output validators, rate limits, and SSE streaming) is
shared across every connector. Configure in `server/.env`:

```
AI_CONNECTOR=stub                    # stub (default in demo) or gemini
AI_API_KEY=<provider key>            # required for gemini; server-only
AI_MODEL=<model id>                  # optional; defaults per connector
AI_TIMEOUT_MS=15000                  # optional
AI_BASE_URL=                         # optional, for local/Ollama-style endpoints
```

### Supabase setup and migrations

1. Create a Supabase project.
2. In Google Cloud Console, create a Web OAuth client with redirect URI
   `https://<PROJECT_REF>.supabase.co/auth/v1/callback`.
3. In Supabase, enable Authentication > Providers > Google and paste the
   client ID and secret.
4. In Authentication > URL Configuration, set Site URL to `http://localhost:5173`
   (or your Vite port) and add `http://localhost:5173/**` to Redirect URLs.
5. Apply database schema/migrations (two options):
    - **Automatic on startup (recommended for Render)**: set `DATABASE_URL` in
      `server/.env` (or Render env vars) to your Supabase **Session Pooler** URI
      (`Project Settings > Database > Connect > Session pooler`). When
      `MIRU_BACKEND_MODE=live` and `DATABASE_URL` is set, Miru runs
      `supabase/migrations/` automatically on startup inside per-migration
      transactions under a Postgres advisory lock, tracks versions in private
      `miru_internal.schema_migrations`, rejects stale servers against a newer
      DB, and automatically adopts an existing `schema.sql` baseline. You can
      also run the same runner manually via `npm run db:migrate`.
    - **Manual / Supabase CLI**: for a fresh project run `supabase/schema.sql`,
      or for an existing project mark the baseline applied and push:
        ```sh
        supabase migration repair --status applied 20261115000000
        supabase db push
        ```
6. Configure `client/.env` (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`) and
   `server/.env` (`MIRU_BACKEND_MODE=live`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`,
   `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, `AI_CONNECTOR=gemini`,
   `AI_API_KEY`).

### Deploy on Render (single Web Service)

`render.yaml` defines a single Render Node 24 Web Service that builds both the
API and the Vite client and serves `client/dist/` alongside `/api/v1/*` and
`/health`:

- **Build command**: `npm ci && npm ci --prefix server && npm ci --prefix client && npm run s:build && npm run c:build`
- **Start command**: `npm run s:start`
- **Health check**: `/health`
- **Automatic startup behavior**: when `PORT` or `RENDER` is set, the server
  binds to `0.0.0.0:$PORT`, enables Fastify `trustProxy`, runs pending
  migrations from `DATABASE_URL`, and serves `client/dist/` with SPA fallback.

### Deploy on Google Cloud Run (API) + Vercel (Frontend)

- **Backend (`Dockerfile`)**: Multi-stage Node 24 container serving `/api/v1/*`
  and `/health`. On Cloud Run (`K_SERVICE` + `PORT=8080`), the
  server automatically binds `0.0.0.0:8080`, enables Fastify `trustProxy`, and
  runs pending migrations from `DATABASE_URL` on boot. Use `--max-instances=1`
  so guest check-in previews during Google OAuth redirects and in-memory AI rate
  limits remain on one instance.
- **Frontend (`vercel.json`)**: Builds `client/dist` from the repository root
  (so `client/` shares `shared/` and root `zod`) with immutable `/assets/*`
  caching and SPA routing. After Cloud Run creates your service URL, add
  a same-origin rewrite ahead of the catch-all in `vercel.json`:
    ```json
    {
        "source": "/api/v1/:path*",
        "destination": "https://<YOUR-CLOUD-RUN-URL>/api/v1/:path*"
    }
    ```

Row Level Security can be verified against a local Supabase instance with
`supabase start`, `supabase db reset`, and `supabase/tests/rls.sql` (which
checks per-user isolation on `weekly_checkins` and `checkin_sessions`, direct
`INSERT`/`UPDATE` denial on `weekly_checkins`, and anonymous denial). This
check is optional and is not part of `npm run c:test` or `npm run s:test`.

## Validate

Formatting is enforced with Prettier (`.prettierrc.json`). Run
`npm run format:changed` to format modified files against `HEAD` or
`npm run format:check` to verify without writing (`FORMAT_BASE` can be set to
check across multiple commits).

Keep all test files and test-only helpers inside a package's `tests` directory.
Client unit tests live in `client/tests/unit`, browser tests in `client/tests/e2e`,
and visual comparisons in `client/tests/visual`. Backend tests and their shared
fixture live in `server/tests`. Keep new tests in these directories.
Both TypeScript builds include the unit/backend tests in their type checks.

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

The browser command builds both applications and runs Chromium, Firefox and
WebKit against local services with a separate ignored data file. Linux may need
`npx playwright install --with-deps chromium firefox webkit` from `client/`.
CI installs root, server, and client dependencies and runs configuration,
engine, HTTP, unit, and browser checks.
