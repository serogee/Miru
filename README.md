# Miru

Miru is a weekly reflection demo with Mimu, a blue slime companion. The main
React app includes the original campsite homepage, the Quiet Focus questionnaire,
the Forest Clearing dashboard, profile and account pages, and the form guide.
New pages use Tailwind CSS 4 and the existing local fonts and artwork.

## Run locally

Use Node 24. Install dependencies from the repository root:

```sh
npm ci
npm ci --prefix demo-server
npm ci --prefix client
```

Start the API and client in separate terminals:

```sh
npm run ds:dev
npm run c:dev
```

The API listens on `127.0.0.1:5187`. Vite proxies `/api/v1` and `/media` to it.
If the webpage opens but the questionnaire says the demo service is unavailable,
start `npm run ds:dev` in a second terminal. `c:dev` starts only the client.
Choose Try again after the service is ready; the intended week and any existing
draft answers remain available.

Root `ds:*` commands operate on `demo-server/`; `c:*` commands operate on
`client/`. For a production-mode local preview, run `ds:build`, `ds:start`,
`c:build`, and `c:preview`. Deployment is not configured.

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

The server owns questions, scoring, BMI-for-age rules, versioned releases,
selected artwork, profiles, drafts, history, revisions and exports. The browser
requests display data and individual artwork rather than downloading private
rules, WHO tables or all 48 appearances.

The active assessment has 28 questions and 16 form codes. Movement, Food & drinks
and Access add three independent context letters, giving weekly codes such as
`RPTE-MRA` without changing appearance. Each form code has three actual
artwork builds at a fixed stature. Date of birth determines age at measurement;
height and weight choose the build separately from the weekly code. Incomplete
or unsupported measurement profiles use a labeled default. These are demo
artwork rules, not clinical interpretations.

Guests answer directly and see their result before logging in. Only the first
actual sign-in opens optional profile setup; returning accounts skip it. Login
and profile edits preserve the draft and return to an unsaved result for review
and explicit Save. History, Trends and Compare require sign-in. Saved weeks keep
their original questionnaire and measurement context. Saved results and unsaved
previews can export selected answers/results without private profile data.

Data is stored atomically in ignored `demo-server/.data/state.json`. HTTP-only
cookies identify local demo sessions. Google OAuth, production authentication,
a database, and AI descriptions/recommendations are not connected. Either preview
login choice seeds 12 private sample weeks once for that account. They appear
alongside personal weeks and can be edited or deleted. Use development data only.

See [assessment/API behavior](docs/assessment-demo.md),
[design sources](docs/page-designs.md), [save formatting](docs/formatting.md),
and [verification evidence](docs/verification.md).

## Validate

Keep all test files and test-only helpers inside a package's `tests` directory.
Client unit tests live in `client/tests/unit`, browser tests in `client/tests/e2e`,
and visual comparisons in `client/tests/visual`. Backend tests and their shared
fixture live in `demo-server/tests`. Keep new tests in these directories.
Both TypeScript builds include the unit/backend tests in their type checks.

```sh
npm run format:changed
npm run format:check
npm run ds:config:check
npm run ds:test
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
