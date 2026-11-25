# Miru

Miru is a weekly reflection demo with Mimu, a blue slime companion. The main
React app includes the original campsite homepage, the Quiet Focus questionnaire,
the Forest Clearing dashboard, profile and account pages, and the form guide.
New pages use Tailwind CSS 4 and the existing local fonts and artwork.

## Run locally

Use Node 24. After cloning, the only manual step is filling in the two env files.
Run this from the repository root:

```sh
npm run dev
```

It creates `client/.env` and `server/.env` from their `.env.example` files if
they are missing, checks that every required value is filled in (and that both
files point at the same Supabase project), installs dependencies only if they are
missing, checks that ports 5173/5187 are free, and then starts the API and the
client. It prints `Ready — open http://localhost:5173/` once the API responds, and
`Ctrl+C` stops both servers including their child processes.

Fill in the generated files before the first run:

- `client/.env`: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`
- `server/.env`: `AI_API_KEY`, `AI_MODEL` (optional), `SUPABASE_URL`, `SUPABASE_ANON_KEY`

The Supabase URL and anon key must be the same in both files. The Gemini key stays
only in `server/.env`; never put it in a `VITE_` variable. Both `.env` files
are git-ignored.

One-time Supabase setup (not automated): run `supabase/schema.sql` in the SQL
editor, enable the Google provider, and add `http://localhost:5173` to the allowed
redirect URLs.

To scaffold and validate the env files without starting servers:

```sh
npm run dev:check
```

If a port is already in use, `npm run dev` names it instead of starting a duplicate
server. Stop the existing process first (Ctrl+C in its terminal, or `Stop-Process`
on its PID).

Advanced/manual commands still work: install with `npm ci`, `npm ci --prefix
server`, `npm ci --prefix client`, then run `npm run s:dev` and `npm run
c:dev` in separate terminals. The API listens on `127.0.0.1:5187`; Vite proxies
`/api/v1` and `/media` to it. Root `s:*` commands operate on `server/`;
`c:*` commands operate on `client/`. For a production-mode local preview, run
`s:build`, `s:start`, `c:build`, and `c:preview`. Deployment is not configured.
The previous `ds:*` command names remain available as compatibility aliases.

Keep the backend's local `.env` and `.data/` when moving it into `server/`.
Existing `DEMO_*` settings, cookie names, API paths and port defaults stay the
same. Update the value of `DEMO_ROOT` only if it contains the former directory
path.

## Pages

| Route                              | Behavior                                                                         |
| ---------------------------------- | -------------------------------------------------------------------------------- |
| `/`                                | Original campsite homepage with parallax and reflections                         |
| `/login`, `/register`              | Google demo chooser; registration redirects to login                             |
| `/welcome`                         | Optional profile after the first actual sign-in                                  |
| `/checkin`                         | Server questionnaire, draft and result calculation                               |
| `/dashboard`                       | Guest results; signed-in history, weekly trends, comparison and editable samples |
| `/settings`                        | Week start and motion preferences                                                |
| `/account-settings`                | Profile editing and local demo data removal                                      |
| `/mimu-forms`, `/mimu-forms/:code` | Sixteen forms and traits; medium artwork shown                                   |
| `/checkin-test`, `/mimu`           | Compatibility redirects for existing homepage links                              |
| `/about`, `/privacy`, `/contact`   | Information about this local demo                                                |
| Other paths                        | Recovery page                                                                    |

Direct links and refresh work through Vite. A future host must serve the client
entry point for app routes and proxy API/media paths to the service.

## Data

The demo server owns questions, scoring, BMI-for-age rules, versioned releases,
selected artwork, check-in drafts and result calculation. The browser requests
display data and individual artwork rather than downloading private rules, WHO
tables or all 48 appearances. Supabase now owns per-user data: profiles,
preferences and saved weekly results.

Supabase Auth provides real Google sign-in. Each Google account maps to one
Supabase user id, and every per-user table is tied to that id with Row Level
Security so users only see their own data. Anonymous callers get no rows. The
`anon`/publishable key is the only key used in the browser; the `service_role`
key is never used client-side.

The active assessment has 28 questions and 16 form codes. Movement, Food & drinks
and Access add three independent context letters, giving weekly codes such as
`RPTE-MRA` without changing appearance. Each form code has three actual
artwork builds at a fixed stature. Date of birth determines age at measurement;
height and weight choose the build separately from the weekly code. Incomplete
or unsupported measurement profiles use a labeled default. These are demo
artwork rules, not clinical interpretations.

Guests answer directly and see their result before logging in. Pressing Save
while signed out preserves the draft in `localStorage`, opens Google sign-in,
and returns to the unsaved result for review and an explicit Save. History,
Trends and Compare require sign-in. Saved weeks keep their original
questionnaire version and measurement context. Saved results and unsaved
previews can export selected answers/results without private profile data.

Per-user data lives in Supabase tables `profiles`, `user_settings` and
`weekly_checkins` (schema in `supabase/schema.sql`). Saved weeks are upserted on
`(user_id, week_start)`, so re-saving a week updates it instead of duplicating.
Questionnaire drafts and calculation stay on the demo server in ignored
`server/.data/state.json` and its HTTP-only cookie only for local session
continuity. Use development data only.

### AI wellbeing suggestions

Signed-in users can get short AI-generated wellbeing suggestions on the result
page, inside the existing AI card. Guests see a sign-in prompt there instead;
the questionnaire and guest result are unchanged.

The call goes through `POST /api/v1/ai/suggestions` on the demo server. The
Google Gemini API key stays on the server (`AI_API_KEY`); it is never exposed to
the client. The browser sends only the form code, the three context letters
with their meanings, coarse category bands, and a server-used minor flag. It
never sends name, email, date of birth, height, weight, BMI, artwork, the
weekly note or raw answers. The server verifies the Supabase access token,
applies rate limits, builds a constrained system prompt, and validates the
model response before returning plain text. Nothing is stored. The model is a
non-clinical reflection aid, not a diagnosis, and crisis or out-of-scope input
gets a safe, caring response; a static fallback is shown when the service is
unavailable or a response is blocked.

The AI card is a placeholder unless `AI_API_KEY` is set. Configure:

1. Copy `server/.env.example` to `server/.env` and set `AI_API_KEY`
   (Google AI Studio free-tier key). `AI_MODEL` defaults to
   `gemini-flash-lite-latest`.
2. Set `SUPABASE_URL` and `SUPABASE_ANON_KEY` to the same values as the client
   so the server can verify signed-in users.
3. Restart the demo server. Without a key, the card shows safe static ideas.

No client environment variable is needed. The provider key and system prompt
are never sent to the browser.

#### Switching AI models

Vendor adapters live in `server/src/connectors/`. The app logic (prompts,
Mimu personality, input guards, output validators, rate limits and SSE streaming)
is the same for every connector. To switch to a registered model provider, edit
`server/.env`:

```
AI_CONNECTOR=gemini                  # connector id; defaults to gemini
AI_API_KEY=<that provider's key>     # server-only; never a VITE_ variable
AI_MODEL=<that provider's model id>  # gemini-flash-lite-latest is Gemini-specific
AI_TIMEOUT_MS=15000                  # optional
AI_BASE_URL=                         # optional, for local/Ollama-style endpoints
```

Then restart the demo server (`npm run dev` after `Ctrl+C`). To add a new vendor,
add one file under `server/src/connectors/` implementing `AIConnector`,
register its id in the registry, and set `AI_CONNECTOR` to it. If a new model
starts producing fallback replies, fix that adapter's request/response mapping —
the guardrails and personality deliberately stay unchanged.

### Supabase setup

1. Create a Supabase project.
2. In Google Cloud Console, create a Web OAuth client with redirect URI
   `https://<PROJECT_REF>.supabase.co/auth/v1/callback`.
3. In Supabase, enable Authentication > Providers > Google and paste the
   client ID and secret.
4. In Authentication > URL Configuration, set Site URL to `http://localhost:5173`
   (or your Vite port) and add `http://localhost:5173/**` to Redirect URLs.
5. Run `supabase/schema.sql` in the Supabase SQL editor.
6. Copy `client/.env.example` to `client/.env` and set `VITE_SUPABASE_URL` and
   `VITE_SUPABASE_ANON_KEY` to your project URL and anon/publishable key. The
   app throws a clear error at startup if either is missing.

Row Level Security can be checked against a local Supabase instance with
`supabase start` followed by `supabase db reset`; see `supabase/tests/rls.sql`
for a script that verifies user isolation and anonymous denial. This check is
optional and is not part of `npm run c:test` or `npm run s:test`.

See [assessment/API behavior](docs/assessment-demo.md),
[design sources](docs/page-designs.md), [save formatting](docs/formatting.md),
and [verification evidence](docs/verification.md).

## Validate

Keep all test files and test-only helpers inside a package's `tests` directory.
Client unit tests live in `client/tests/unit`, browser tests in `client/tests/e2e`,
and visual comparisons in `client/tests/visual`. Backend tests and their shared
fixture live in `server/tests`. Keep new tests in these directories.
Both TypeScript builds include the unit/backend tests in their type checks.

```sh
npm run format:changed
npm run format:check
npm run s:config:check
npm run s:test
npm run c:test
npm run c:test:e2e:install
npm run c:test:e2e
```

The browser command builds both applications and runs Chromium, Firefox and
WebKit against local services with a separate ignored data file. Linux may need
`npx playwright install --with-deps chromium firefox webkit` from `client/`.
Existing frozen-homepage visual comparison remains available through the client
visual-test command. CI installs root, demo and client dependencies and runs
configuration, engine, HTTP, unit and browser checks. Hosted CI is verified only
after it runs on GitHub.
