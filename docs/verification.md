# Implementation verification

## Mimu body shape preference, 2026-11-28

Added a `bodyProportion` preference (`original`, `chibi`, `lanky`, `stubby`,
`sprout`, default `original`) and a "Mimu body shape" picker on `/settings`
that previews each shape. `MimuDoll` draws every Mimu with the account's chosen
proportion; weekly forms, builds and saved results do not change. Live accounts
store the choice in `user_settings.body_proportion` through the additive
migration `20261128000000_add_body_proportion.sql`, which the server applies on
startup; `supabase/schema.sql` mirrors it. Older preference updates that omit
the field keep the stored choice, and unknown shapes are rejected.

Verified via `format:check`, `boundaries:check`, `s:config:check`, `s:build`,
`c:build`, server tests, client unit tests (the rig and the preference accept
the same proportions), the migration and `schema.sql` applied to PGlite with
matching `user_settings` columns, a rerun of the migration, and its check
constraint, a contact sheet of all five proportions, Chromium end-to-end tests
(including saving a shape and seeing a form redraw), and three-browser GitHub
Actions CI. Deploy the Cloud Run server before the client reaches production so
the column exists before clients send the new field.

## Retired Mimu sprite images, 2026-11-28

Removed the generated Mimu sprites (`server/media/v1`, `server/media/v2` and
their prompts) and the four homepage card images, now that the pixel doll rig
draws every Mimu. The API no longer serves `/media/*`, and the Vite proxy,
Vercel rewrite and Docker image no longer carry media. Release loading and
publishing check documents only. New results and public forms carry a `rig`
and no `artwork`, and responses leave out the legacy sprite reference of older
saved weeks. Published releases stay byte-for-byte unchanged and still load.

Verified via `format:check`, `boundaries:check`, `s:config:check`, `s:build`,
`c:build`, server tests (every published release loads and draws its forms with
the rig, and `/media/*` returns 404), client unit tests, Chromium end-to-end
tests, and three-browser GitHub Actions CI. The Cloud Run image must be
redeployed to drop the media route in production.

## Mimu pixel doll rig, 2026-11-28

Added the shared pixel doll rig (`shared/mimu-rig/`), a pure renderer that
draws every Mimu form, build, body proportion and pose on a 64×96 grid with no
DOM or network access. Results and forms now carry a `rig` descriptor
(`code`, `build`, `alt`) that the server fills on read, so saved weeks from
every release draw from their own code and build. Portraits, the homepage
featured Mimu, the dashboard, the clearing, the form catalog and form pages
draw locally through `MimuDoll`, which animates blinking, waving and the
unassigned slime only when motion is allowed. `artwork` stays on stored
results for now and becomes optional in the contracts.

Verified via `format:check`, `boundaries:check` (which now keeps the rig free
of DOM, Node and Supabase imports), `s:config:check`, `s:build`, `c:build`,
unit tests (1,020 rig renders across forms, builds, proportions and poses),
Chromium end-to-end tests, a 4× contact sheet of every still
(`npm run mimu:sheet -- --proportions`), and three-browser GitHub Actions CI.
Interactive VS Code Save remains outside automated CI.

## Homepage featured Mimu forms on v2 artwork, 2026-11-27

Replaced the four homepage "Meet Mimu" portraits
(`client/src/assets/characters/mimu/{sunny-rpce,sleepy-spcd,stormy-sltd,ember-rlte}.png`)
with their `server/media/v2/*-medium.png` counterparts so the homepage matches
the active `miru-weekly-demo-7` release (`artVersion` `mimu-builds-2`), and
updated `FeaturedMimu.tsx` alt text to the release's v2 descriptions. The
unassigned portrait stays on `v1/unassigned.png`, since no v2 version exists.

Verified via `format:check`, `boundaries:check`, `s:config:check`, `c:build`,
unit tests, and three-browser GitHub Actions CI.

## Cloud Run container and Vercel frontend deployment config, 2026-11-27

Added a multi-stage Node 24 `Dockerfile` and `.dockerignore` for deploying
Miru's Fastify API to Google Cloud Run (non-root `node` user, writable
`/app/server/.data` for guest previews, bundled `server/dist`, `server/config`,
`server/media`, and `supabase/migrations`), added `K_SERVICE` detection for
`0.0.0.0` binding and Fastify `trustProxy` in `server/src/main.ts`, and added a
root `vercel.json` for deploying the Vite client on Vercel with immutable
`/assets/*` caching and SPA rewrites.

Verified via `format:check`, `boundaries:check`, `s:config:check`, `s:build`,
`c:build`, unit tests, and three-browser GitHub Actions CI. Interactive VS Code
Save and live Cloud Run/Vercel builds remain outside automated CI.

## Automatic SQL migrations and Render single-service hosting, 2026-11-27

Added a transactional Postgres SQL migration runner (`server/src/db/migrate.ts`,
`npm run db:migrate`) that runs automatically on startup in `live` mode when
`DATABASE_URL` is configured: acquires a session advisory lock, tracks applied
versions in private `miru_internal.schema_migrations`, adopts an existing
`schema.sql` baseline when `public.profiles` is already present, executes each
unapplied file from `supabase/migrations/` in its own transaction, rejects
downgrades against a newer database, and closes its `pg` connection before
serving traffic.

Added single-service Render deployment support (`render.yaml`,
`server/src/features/static.ts`, `PORT`/`0.0.0.0` binding, and `trustProxy` in
`server/src/main.ts` and `server/src/server.ts`) so one Render Web Service can
serve the built Vite client (`client/dist/` with SPA fallback) alongside
`/api/v1/*`, `/media/*`, and `/health`.

Verified via `format:check`, `boundaries:check`, `s:config:check`, `s:build`,
`c:build`, unit tests (including `server/tests/migrate.test.ts` and static/SPA
route tests), and three-browser GitHub Actions CI. Interactive VS Code Save and
live Render/Supabase deployment verification remain outside automated CI.

## Architecture cleanup, server split, and security hardening, 2026-11-27

Implemented across four sequential pull requests on `main`:

1. AI safeguards and stub connector: narrowed `isBlockedText` diagnosis
   negation handling to explicit disclaimers, removed HTML double-escaping from
   `validateResponse`, split `none`/`partial`/`classified` AI states, ignored
   untrusted client prompt fields, added `auth/resolve.ts` and user-JWT profile
   reads in `store/supabase.ts`, and added the zero-key `stub` connector.
2. Server-authoritative live saves and zero-credential demo mode: added
   `supabase/migrations/` baseline and `weekly_checkins` write-restriction
   migrations, isolated `SUPABASE_SERVICE_ROLE_KEY` to canonical check-in writes
   in `store/supabase.ts`, enforced preview ownership across users, calculated
   live BMI-for-age using real Supabase profiles, switched AI endpoints to
   server-owned `{ target }` references, made `client/src/lib/supabase.ts` lazy,
   and enabled zero-credential `MIRU_BACKEND_MODE=demo` + `AI_CONNECTOR=stub`.
3. Unified client boundary: moved AI suggestions and SSE chat into
   `ApplicationServices` and `integrations/connectors/http.ts`, consolidated
   account/auth state inside `ServicesProvider`, migrated all pages and routes
   off direct Supabase queries, retired `client/src/lib/{data,history,ai,session,export}.ts`,
   made server exports mode-aware, and added `npm run boundaries:check` in CI.
4. Feature-split server and Supabase live drafts: split `server/src/server.ts`
   into `features/{context,catalog,account,checkins,history,ai}.ts` and
   `store/{types,json,supabase}.ts`, removed HTTP status codes from pure domain
   modules (`errors.ts`, `assessment.ts`, `dates.ts`), added the additive
   `checkin_sessions` migration with RLS and TTL cleanup, and verified live
   draft/preview persistence across server restarts and write-free anonymous
   catalog/account reads.

Verification covers `format:check`, `boundaries:check`, `s:config:check`,
server unit/HTTP/contract tests, client unit tests, production builds,
zero-credential `dev:check`, and Chromium/Firefox/WebKit Playwright suites in
GitHub Actions CI. Interactive VS Code Save and manual execution of
`supabase/tests/rls.sql` against a local Docker Supabase instance remain
unexercised in automated runs.

## Backend directory and npm command names, 2026-11-25

The backend lives in `server/`. Root commands use `s:*`, with the previous
`ds:*` names retained as compatibility aliases. Startup, CI, Playwright, ignore
rules and documentation use the new directory. Backend package metadata uses
`miru-server`. Environment-variable names, cookies, public API contracts, port
defaults, artwork, assessment files and existing local data are unchanged.

Configuration validation, all 57 backend tests and the server build passed.
The environment checker creates files under the new path and validates matching
settings. Playwright discovers all 234 browser tests. The compiled server starts
and binds successfully, but live HTTP requests are blocked by `EACCES` in this
session. Client tests and build could not pass because Supabase and UI-test
dependencies are unavailable; installing them was blocked by filesystem
permissions. Browser execution and hosted CI remain unverified. Prettier 3.7.4
passes repeated stability checks. Interactive VS Code Save was not exercised.

## Recolored assessment artwork, 2026-11-25

The active catalog is `miru-weekly-demo-7`, with all 48 assigned appearances
under `media/v2/` and the corrected `sptd-slender.png` filename. Earlier
catalogs and the unassigned portrait retain their original artwork. Questions,
scoring, context and body rules have the same document hashes as release 6.

Configuration validation passed against the original PNG bytes and their
dimensions. All 28 backend tests and the server build passed. Regression tests
cover all 16 forms and three builds, unchanged calculations, legacy artwork,
form-guide references and media responses for every recolor. Prettier 3.7.4
passed its repeated stability check. Interactive VS Code Save was not exercised.

## Dashboard tools and result header, 2026-11-18

The result header uses Mimu's name as its heading. The date range carries the
unsaved, sample or saved status, and the info icon shares the code's row at the
right edge. Desktop tools sit between the footer actions. The phone tools stay
in the results panel. The footer and tool buttons have no background or border.
Demo sign-in, the form guide link and the Trends pagination action also align
right inside their dialogs. On short desktop layouts, tighter spacing keeps
the statistics, AI card and footer actions clear of each other.

Both production builds and all 22 client unit tests passed. The earlier
Chromium run passed 25 cases across eight dashboard sizes, guest and sample
flows, save revisions, the profile rebuild notice, Trends and exports. The
follow-up passed 12 focused Chromium checks on retry and four WebKit checks.
After the spacing adjustment, all six desktop and landscape layout checks
passed across Chromium and WebKit, including clearance above the footer.
The isolated Firefox desktop check also passed after earlier startup and
headless rendering failures. Desktop, landscape and phone screenshots were
inspected. The question-help test pauses the clock while opening the dialog and
confirms the answer saves without advancing. Prettier 3.7.4 was stable on repeat
runs. Interactive VS Code Save remains unverified.

## Questionnaire controls and modal actions, 2026-11-18

About this question retains one header close control, Escape and focus return.
Reset and mobile History use unboxed named Lucide icons with 44px targets;
Exit uses a leading LogOut icon. Completed progress segments keep a colored rim
with a much darker forest inset, while the current-question outline remains
distinct. Shared modal action rows and modal form submits align right.

All 22 client tests and the client build pass. All 20 affected Chromium cases
pass across assessment, questionnaire flow and seven questionnaire layouts,
including every question at each layout. Seven flow confirmations also pass
after adding icon, single-close, progress-darkness and right-alignment checks.
Desktop and phone captures were inspected. Completed fill brightness is checked
below 65% of its original tone; the category rim and text progress remain visible.
Formatting is stable. Firefox/WebKit coverage for this update, physical devices,
screen readers and interactive VS Code Save remain unverified at this checkpoint.

## Test directory layout, 2026-11-17

All test files and test-only helpers live under package `tests` directories.
The three client unit files moved to `client/tests/unit`, and the four backend
test files plus their fixture moved to `server/tests`. Imports, Vitest
discovery, the backend test command and TypeScript includes follow the new paths.
The builds continue to type-check these tests. README records the convention.

All 22 client and 25 backend tests pass from their new locations. Both production
builds and repeated formatting checks pass. No assertions were removed. Browser
discovery is unchanged before and after: 210 end-to-end cases in 14 files and
33 visual cases in one file. Browser suites were listed rather than executed for
this file-layout change; hosted CI and interactive VS Code Save remain unverified.

## Pinned homepage navigation, 2026-11-17

The homepage header stays fixed at the viewport top with a solid forest
background. Existing 90px desktop and 77px mobile heights retain the hero's
initial placement. Homepage-only Tailwind scroll padding leaves 16px of clearance
below the header for section anchors.

The client build and repeated formatting checks pass. All 12 affected browser
cases pass in Chromium, Firefox and WebKit, including the final confirmation
after making the background solid. Existing tests now check pinned geometry,
settled anchor clearance, keyboard skip navigation, a mobile menu reopened after
scrolling, menu dismissal and desktop/phone responsive composition. Desktop and
phone screenshots were inspected. The desktop capture waits for footer scrolling
to settle before capture. There were no test failures. Interactive VS Code Save
and physical devices remain unverified.

## Subtitle background footprint, 2026-11-17

The hero subtitle uses a cloned inline forest background with a small soft edge
instead of a single ellipse up to 720px wide. Each wrapped line gets its own
background; Tailwind retains the existing text styling and scene layout.
The client build and repeated formatting checks pass. All nine existing
responsive cases pass at 1440x900, 390x844 and 320x700 in Chromium, Firefox and
WebKit. Desktop and phone screenshots were inspected: the fade follows the text
and the controls remain visible. No new tests or assets were added. Interactive
VS Code Save and physical devices remain unverified.

## Context clarity, Trends and form filters, 2026-11-17

Implemented on `feat/questionnaire-choice-flow`, continuing from `dc9be15`.
Local assessment release 5 changes the context pairs to M/H, F/I and A/B with
context version 2.0.0-demo.1. Other document and artwork hashes match release 4.
The API contracts are unchanged. Old results, seeded samples, drafts, retakes
and exports retain their original release and recorded pair meanings.

- All 25 backend tests pass, including 128 weekly combinations, threshold and
  unknown boundaries, unchanged scores/artwork, pinned history and exports,
  and new-account sample seeding without reseeding existing accounts.
- All 22 client unit tests pass, including context-version graph boundaries.
  Both production builds and active configuration validation pass.
- All 36 distinct affected browser cases pass across the final run and follow-up:
  12 each in Chromium, Firefox and WebKit. The final run passes 30 before a new
  WebKit phone assertion stops it. Gallery interactions and contrast pass; the
  assertion incorrectly requires content width to equal viewport width even when
  WebKit reserves 12px for its vertical scrollbar. The corrected check compares
  scroll width with client width and separately verifies viewport size. All six
  remaining WebKit filter/Trends cases pass. This is combined targeted coverage,
  not one all-green full-suite run or a hosted CI result.
- All six Chromium/Firefox filter confirmations also pass with the corrected
  overflow assertion. Repeated cases are not added to the 36-case coverage count.
- The earlier Trends round passes all 12 cases across three engines; three
  Chromium confirmations also pass after removing inactive legend dimming.
- The pre-fix filter regression failed as expected: selected hover text contrast
  measured 1.1895:1. Its screenshot confirms the label blending into the page.
  Local Tailwind states replace the shared current-color hover fill.

Browser click-throughs cover all four filter choices, 16/8 result counts,
selected and unselected hover contrast of at least 4.5:1, focus, Space activation,
emulated phone taps, stable dimensions and 44px minimum targets. Trends covers
Rest-only initialization, seven available controls, independent comparisons,
week selection, matching readout/table columns, no categories and reopening.
The six assessment scenarios per engine also cover guest drafts, refresh,
failures, save, exports, retakes, profile units, sign-out and data controls.

The changed panels were inspected at 320x568, 844x390 and 1440x900. Phone,
landscape and desktop filter screenshots show the fix; Trends keeps readable
inactive labels, one initial line and a single-category table that fits its
container. Reports and captures are ignored under
`.local/implementation/context-*`.

The approved woodland/cream direction, typography and Energy 1 / Rhythm 2 /
Motion 1 remain the visual basis. Mint and a border identify selection without
dimming actionable labels. Existing artwork, semantic buttons, pressed states,
focus outlines, loading/error states and reduced-motion behavior are retained.
No new illustration, theme, dependency, statistic or external service was added.

The delivery gate for the changed surfaces passes code inspection and recorded
click-through: controls perform their named actions, focus/pressed states remain
available, readable colors and stable targets hold across the tested layouts,
and result data comes from versioned snapshots. The established woodland identity
and purposeful selection styling remain intact. The verification limits below
apply to this gate as well.

User settings, formatter configuration, Git attributes and project scripts were
reinspected. Project and installed VS Code Prettier are both 3.7.4, with four
spaces, single quotes, HTML two spaces and LF. No applicable workspace settings,
EditorConfig, or import/fix save actions were found. Repeated formatting checks
are stable; immutable release bytes are excluded after publication.

Interactive VS Code Save, unobserved editor profiles/extensions, physical
devices, screen-reader sessions, OS text enlargement, the full browser suite and
hosted CI were not exercised for this update. No push, merge or GitHub release
was made.

## CI browser coverage, 2026-11-17

The first PR run completed all 165 browser tests successfully, but reached the
15-minute job limit immediately afterward and could not upload its report.
Client CI now runs Chromium, Firefox and WebKit in separate matrix jobs, each
with the same configuration, unit, build and browser checks. Fail-fast is
disabled so every engine can finish, and each uploads a separately named report.
No test assertion, retry count or coverage is removed.

## Homepage contrast and service recovery, 2026-11-17

Implemented on `fix/hero-contrast-checkin-service`. The homepage subtitle uses
cream medium-weight text, a dark text shadow and a localized forest fade. Look
around has a filled forest surface and a cream border. These Tailwind changes
retain the existing scene, art, parallax and responsive layout.

The reported check-in error came from a stopped demo API: the live Vite proxy
returned an empty HTTP 502 response. Untyped 502, 503 and 504 responses now show
a service-unavailable message. Retry refreshes failed account initialization
before reopening the intended check-in, without losing saved answers or notes.
The unavailable-service view links home rather than offering unrelated sign-in
or week-selection controls. Typed application errors keep their recovery details.
The configured API was restarted; the live proxy returned HTTP 200 for account
and check-in requests with all 28 questions, seven categories and release 3.

- Both production builds pass, as do all 20 client and 21 server unit tests.
- Active configuration validates 28 questions and 48 appearances.
- The final affected browser run passes all 33 cases across Chromium, Firefox
  and WebKit, including service recovery, draft preservation, homepage entry,
  Back navigation and seven responsive viewport sizes.
- An earlier draft-recovery assertion looked for the note editor on the first
  question. The corrected check advances and verifies the persisted note and
  answer through the API; the product did not need a change for that assertion.
- One batched visual review found the initial subtitle fade clipped at its
  bounds. The fade was corrected, then confirmed on desktop and phone captures.
  Exact frozen homepage pixel parity is not claimed for the requested contrast
  changes; the scene geometry and existing motion checks still pass.
- Available VS Code settings and Prettier 3.7.4 are applied with repeat-pass
  stability. Interactive editor Save, physical devices and screen-reader
  sessions remain unverified. The automatic layout scanner is unavailable
  because its engine is not installed.

## Mobile result panel and short screens, 2026-11-16

Implemented on `feat/mobile-result-panel`, following the full-background fix.
Mobile shows the page title, Mimu name/code and a large grounded portrait. A
bottom pull-up panel holds Results, AI status and tools; it opens by tap, upward
drag or Arrow Up and closes by downward drag, Arrow Down or Escape. Focus returns
to the panel handle. The page and main panel remain fixed; expanded panel
contents can scroll. The mobile header uses the shorter Check in label and
reduced padding, while retaining a 44-pixel minimum target height.

Results and AI stay in one column at every size. On short screens, all four
boxed tool buttons sit in one row beneath Mimu in the left column. The portrait
keeps its original sizing, with limited foot overlap allowed. Tool buttons stay
above the artwork and remain clickable. Review, delete, update and information
controls also have visible containers.

The client TypeScript/Vite build and all 15 unit tests pass. Browser coverage now
includes 320-by-568, 360-by-640 and 390-by-844 mobile layouts, the five existing
tablet/desktop/short layouts, and phone chart navigation. Assertions check
grounding, no page/main scrolling, drag/tap/keyboard behavior, focus restoration,
result/AI alignment, contained tools, compact header width and export privacy.

The 27-case browser run passed 26 cases; one WebKit worker exited before its
1280-by-600 case began. Seven follow-up cases passed, including that case and
the updated short-screen row. After the final ground-line adjustment, all six
short-screen cases passed with unchanged portrait size, a single clickable row
and at most eight pixels of foot overlap. All 27 available cases pass across
combined runs; this is not a single clean full-suite run.

The initial review found a conflicting padding utility on the mobile action;
the responsive override now takes effect. The automatic layout scanner remains
unavailable because its engine is not installed. Formatting uses the inspected
VS Code settings and project Prettier 3.7.4 with repeat-pass stability. Interactive
VS Code Save, hosted CI, physical touch devices and screen-reader sessions remain
unverified. No artwork, backend rules, push or merge is involved in this update.

## Full dashboard campsite correction, 2026-11-16

Implemented on `fix/dashboard-camp-background`, after the guest-results update.
The campsite now covers the full dashboard behind its content, matching the
forest layer. It keeps its aspect ratio and bottom anchor rather than being
clipped inside the character column. Phone layouts also place the compact Mimu
and contact shadow on the ground beneath the tools. Dark tool/action surfaces
keep controls readable over the detailed grass.

The client TypeScript/Vite build passes. Layout checks verify full-viewport
background bounds and sample the actual ground artwork beneath Mimu's feet,
alongside the existing fixed-frame, control, focus and export assertions.
All 18 viewport/engine cases pass across Chromium, Firefox and WebKit. The first
cross-browser run passed 12 cases; its six Firefox failures came from comparing
fractional rendered dimensions with integer window dimensions. Comparing the
background with its actual dashboard frame fixes the assertion; all six Firefox
cases then passed without a product change. This is combined-run evidence.
One batched visual review covered desktop, tablet, phone and short landscape;
the tool backing was added from that review, followed by one desktop/phone
confirmation pass.

Prettier 3.7.4 and the available VS Code settings remain in use. The automatic
layout scanner could not run because its engine is not installed or cached;
browser geometry and direct visual inspection provide the layout evidence.
Interactive VS Code Save, hosted CI, physical devices and screen-reader sessions
remain unverified. No new artwork, push, merge or release package is involved.

## Guest results and sample history, 2026-11-16

Implemented on `feat/guest-results-demo-history`, based on `435b2c3`. This
approved update supersedes the earlier guest profile gate, separate example
history and per-question trend list described in the dated records below.

- Server: all 21 calculation, configuration, session and HTTP tests pass. These
  cover guest/private access, account ownership, 12 samples per owner, reserved
  draft weeks, all three sample builds, edit/delete persistence after restart,
  revision conflicts, explicit replacement, retained provenance and idempotency.
  Existing tests cover all 128 weekly codes, BMI rules, privacy and pinned retakes.
- Client: all 15 unit tests pass, including raw graph values, preview deduplication,
  missing weeks/values, incompatible versions and sample/personal boundaries.
  Client TypeScript/Vite and demo TypeScript/esbuild builds pass.
- Configuration: active release 3 validates 28 questions and 48 appearances.
  Manifest comparison finds only the forms document changed from release 2;
  scoring, questions, context, reference, BMI and every artwork hash are identical.
  Published releases 1 and 2 remain byte-for-byte unchanged.
- Broad browser run: 139 passed, one failed and one skipped across Chromium,
  Firefox and WebKit, with no retries. The failure was the unchanged homepage's
  768-by-1024 WebKit readiness wait, after successful asset responses and without
  a page error. All new flows and all six fixed dashboard/questionnaire sizes
  passed. The skip is the existing Windows Firefox live-resize limitation.
- Final affected checks: 21 passed in all three engines, including late-response
  isolation, first-login build changes without an automatic save, replacement
  failure/retry, sample edits/deletes, explicit guest replacement, chart controls
  and the 320-by-568 graph/readout/table. The isolated WebKit homepage case then
  passed without changing its assertions or source. Across combined runs, all
  152 available browser cases passed; this is not a single clean full-suite run.
- Visual review: one batched desktop, phone and short-landscape review covered
  the larger ground/portrait scene, fixed overview, grouped Answers, About this
  example and weekly graph. The graph legend was compacted before confirmation.
  The one confirmation pass checked the final desktop graph and phone readout.
  Main/page scrolling and control overlap checks retain explicit assertions.
- Late history/save/delete responses are ignored after logout or unmount. Logout
  clears private history, selection, dialogs and busy state. Failed actions stay
  in their current dialog so retry remains available without stacked dialogs.
- Formatting: available VS Code settings, project Prettier 3.7.4, language
  overrides and save actions were inspected. Repeat formatting is stable;
  no configured import/fix action was found. Interactive editor Save is unverified.

### Delivery review

- The approved woodland/cream direction and Energy 1 / Rhythm 2 / Motion 1 remain
  intact. Homepage source, parallax styles, logo and existing artwork are unchanged.
- Tailwind handles page composition and responsive states. Lucide identifies
  controls and categories; the graph uses native SVG geometry.
- Sample and edited-sample labels identify illustrative data. Percentages and
  letters come from server snapshots, and AI remains explicitly unavailable.
- Seven graph colors meet at least 4.67:1 contrast on cream. The week selector,
  readouts and data table provide alternatives to pointer inspection. Native
  dialogs retain focus, Escape and opener-focus restoration.
- The latest app-authored copy uses pipes or hyphens. Outgoing legacy labels are
  normalized without rewriting historical releases or user-entered notes/names.
- Loading, empty, guest, partial, failure, sign-in and signed-in states have
  working actions. Profile changes return to review without saving automatically.

Hosted CI, interactive VS Code Save, physical devices and screen-reader sessions
remain unverified. No push, merge or release package is part of this update.

## Profile and context update, 2026-11-16

This update is implemented on `feat/profile-context-flow`, after the earlier
questionnaire layout commits. The approved design references remain the same;
later profile-first, fixed-frame and independent-context requirements supersede
the prototype's simplified data behavior.

- Server: 19 calculation, configuration, session, privacy and HTTP tests passed.
  These include all 128 weekly codes, unchanged form/artwork selection, inverse
  items, raw cutoffs, configurable coverage, unknown context, legacy releases,
  setup acknowledgement, profile replacement, preview export and pinned retakes.
- Client: 12 controller tests and both production builds passed. Active release
  `miru-weekly-demo-2` validates 28 questions and 48 appearances; old published
  files and artwork are unchanged.
- Final affected browser checks: 30 passed in Chromium, Firefox and WebKit.
  These cover all six fixed dashboard sizes, seven statistics, control/card
  overlap, dialog focus, preview export selection/privacy, guest profile/save
  replacement, alias/week preservation, first/returning setup, mixed-version
  response trends, comparisons, guide filters/copy and profile data controls.
- Visual review: gallery, detail, welcome, preferences and recovery were captured
  at 1440px and 320px with no horizontal overflow. Dashboard snapshots cover
  desktop, tablet, phone and short landscape. The review corrected heading/card
  overlap and added explicit overlap assertions, beyond document scroll checks.
- Contrast: inactive woodland progress shades at 80% opacity have calculated
  contrast of at least 3.31:1 against `#092f33`; active shades are at least 4.35:1.
- Save settings: user/workspace/formatter settings were inspected. Prettier
  3.7.4 applies the configured settings and repeat-pass stability is checked.
  No configured import/fix save action was found. Interactive VS Code Save
  remains unverified.

The optional design-context command could not run because its engine was not
installed or cached. Existing project design references were read directly.
Hosted CI, physical devices and screen-reader sessions are outside local checks.
The existing Firefox 157 live-resize test is unavailable on this Windows host;
fixed viewport contexts remain supported.

The broad run passed 95 cases and skipped the known Firefox resize case. Its
three failures were the same 844×390 statistics/action overlap in each engine;
it stopped before 33 remaining cases. The corrected layout passes all six sizes
in all engines in the final affected run above. An expanded Trends check also
exposed an incorrect test selector; the selector was corrected and the complete
affected set passed without retries. Question/scoring version grouping was
reviewed against the actual snapshot keys and verified using distinct versions.

Supplementary WebKit checks passed the remaining questionnaire and homepage
behaviors, but two wide homepage runs reached the default five-second readiness
timeout before the existing scene was revealed. Traces contained successful
asset responses and no page error. The test helpers now await the same fonts and
hero image decoding as the application before asserting the ready class. The
homepage implementation and all motion/geometry assertions remain unchanged.
Both affected widths and the homepage smoke check then passed in all engines:
nine checks, no retries. Across the broad and focused runs, all 131 available
browser cases passed; the one known Firefox/Windows live-resize case is skipped.
This is combined evidence, not a separate final full-suite run.

### Delivery Gate update

- R-03 / C-4 PASS: responsive main frames have explicit row/control/overlap bounds; gallery, account and recovery width captures fit both reviewed sizes.
- R-04 PASS: Lucide icons identify actual categories, tools and controls; original brand and pixel characters remain unchanged.
- R-17 / R-38 / C-5 PASS: statistics come from versioned response calculations; samples and unsaved results are labeled.
- R-20 / R-29 / R-31 PASS: the woodland/cream palette, reflective type and grounded character follow the recorded Miru references and reasons in page-designs.md.
- R-23 PASS: no new logo, portrait or artwork was generated; existing media and the requested icon library are reused.
- R-25 PASS: existing text colors retain their tested contrast; the revised progress colors have the measured contrast above.
- R-26 / R-27 / C-2 PASS: server and browser flows exercise setup, answer persistence, save/update/delete, preview and saved exports, data controls, forms, retry and empty/error states.
- R-32 / R-39 PASS: native controls retain labels and focus states; dialogs close with Escape and return focus; thumbnails no longer nest retry buttons inside history buttons.
- R-33 PASS: the application ships ordinary source components and configuration; no runtime source/CSS patcher is introduced.
- R-34 / R-37 / Liveliness PASS: the approved fixed woodland theme and Energy 1 / Rhythm 2 / Motion 1 remain consistent with the original design read.
- R-35 / R-40 PASS: both production builds pass; media dimensions and viewport/portrait spaces are reserved, with no unmeasured performance claim.
- C-1 / C-3 PASS: form/context groups clarify different calculations; the independent AI status panel, guide cards and profile controls each serve their content.
- Remaining Hard/Purpose/Quality gates PASS: no new promotional claims, testimonials, FAQ, generic decoration, theme toggle, template animation, dead navigation or unsupported service is presented as real.

No changes from this update were pushed or merged.

## Earlier implementation evidence, 2026-11-15

Verified locally on 2026-11-15 with Node 24, the project lockfiles, Prettier
3.7.4, and the installed Playwright Chromium, Firefox and WebKit engines.

## Evidence

| Check                             | Result                                                                                                                                                                                                                                         |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Server calculation and HTTP tests | 16 passed, including all 16 codes, uncertain responses, WHO examples, BMI boundaries, DOB dates, unit conversion, immutable publication, release/profile pinning, ownership, idempotency, expired-session recovery and adopted-profile removal |
| Existing client controller tests  | 12 passed                                                                                                                                                                                                                                      |
| Production builds                 | Client TypeScript/Vite and demo TypeScript/esbuild passed                                                                                                                                                                                      |
| Published configuration           | 28 questions, 16 codes, 48 appearances validated with document/media hashes                                                                                                                                                                    |
| Artwork                           | 49 PNGs, including the unassigned portrait, decoded with alpha; all 48 appearances reviewed in code/build contact sheets                                                                                                                       |
| Final affected-flow rerun         | 9 passed across all three engines: guest draft/refresh/calculate/sign-in/save/export/retake, phone category selection and fixed footer, direct route/refresh/artwork loading                                                                   |
| Final profile-control rerun       | 3 passed: imperial rounding, empty unit selection, profile persistence, measurement clearing, dialog close, returning demo entry, sign-out and failed-artwork retry                                                                            |
| Other app behavior                | Uncertain results, retryable write failures, examples, trends, comparison, form filters/details, preferences, account clearing, week switching and deletion passed in all three engines in focused runs                                        |
| Homepage visual matrix            | 9 passed: 1440×900, 768×1024 and 390×844 in all three engines, with rest/scroll/interaction states; zero differing pixels at the existing 0.01 threshold and unchanged geometry/style assertions                                               |
| Formatting                        | Changed files checked against the original base; repeated formatting produces no additional edits. Published/configuration/prompt JSON also checked explicitly                                                                                 |

The earlier full browser run found a WebKit opener-focus issue and transient
navigation/resource failures. Follow-up checks also found a session-initialization
race. Those issues were corrected and their affected cases rerun. The route
checks now decode artwork before leaving a page rather than treating cancelled
image transfers as corrupt files. This record combines the full and targeted
runs; it does not claim a separate final full-suite run.

The visual harness reproduced an automatic-margin discrepancy against an
identical build. A full render now primes offscreen layout before measuring.
The A/A control and subsequent frozen-reference matrix pass without relaxing
pixel, bounds, text-run or computed-style assertions.

## Delivery Gate

- R-01 PASS: the existing pixel-art halo and forest scene serve Miru's approved identity; no generic UI glow or gradient was added.
- R-02 PASS: no em dashes in newly authored UI text; existing reference content is preserved.
- R-03 PASS: route review at 1440, 390 and 320 pixels and the phone questionnaire check found no horizontal overflow.
- R-04 PASS: existing Mimu artwork/logo and category indicators have product-specific purposes.
- R-05 PASS: Quiet Focus and Forest Clearing follow the selected task layouts, rather than a generic landing template.
- R-06 PASS: existing DM Sans labels and Fraunces headings retain the approved typography.
- R-07 PASS: no decorative grid or dot-pattern background was added.
- R-08 PASS: navigation symbols communicate movement or dismissal; arrows are not repeated decoration.
- R-09 PASS: sample and unsaved labels disclose actual data status.
- R-10 PASS: no glassmorphism treatment was added.
- R-11 PASS: restrained rectangular controls and small panel radii follow the reference.
- R-12 PASS: elevation is limited to the modal/menu layers.
- R-13 PASS: artwork halo is separate from controls; cards and buttons have no glow.
- R-14 PASS: repeated form cards represent a catalog; result and AI-status panels have different purposes.
- R-15 PASS: actions name their behavior, including Save profile, New check-in, Download export and Clear my demo data.
- R-16 PASS: new interface copy contains no unsupported marketing claims.
- R-17 PASS: no fabricated usage or performance statistics are shown.
- R-18 PASS: no testimonials were invented.
- R-19 PASS: new motion is limited to interaction feedback and respects reduced-motion settings.
- R-20 PASS: the forest palette, reflective typography and Mimu artwork retain Miru's identity.
- R-21 PASS: the fixed woodland/cream theme follows the approved design direction.
- R-22 PASS: illustrations are the requested Mimu forms and existing campsite assets.
- R-23 PASS: page composition and generated build variants were authorized by the approved plan.
- R-24 PASS: main navigation and recovery links reach implemented routes; existing aliases redirect.
- R-25 PASS: measured new text pairs range from 6.06:1 upward; field boundaries measure 3.71:1 and inactive progress indicators 3.37:1. Primary actions have two-tone focus rings.
- R-26 PASS: controls connect to navigation, selections, API operations or closable dialogs; unavailable AI features are explicitly described.
- R-27 PASS: loading, empty, partial-result, API-error and artwork-error states are implemented and exercised.
- R-28 PASS: no generic FAQ content was added.
- R-29 PASS: forest, cream and mint retain the core palette; category colors are documented orientation cues.
- R-30 PASS: the implementation follows Miru's own approved prototype.
- R-31 PASS: major layout, palette, type, spacing and illustration reasons are recorded in page-designs.md.
- R-32 PASS: native controls have visible focus; Escape closes dialogs and returns focus, including pointer-opened WebKit dialogs.
- R-33 PASS: UI source was edited directly with apply_patch; scripts generated data or checked and formatted files rather than patching UI strings.
- R-34 PASS: the approved fixed theme is consistent across the implemented pages and dialog states.
- R-35 PASS: both apps were built, the control flows above were exercised, and the frozen homepage comparison passed.
- R-36 PASS: demo authentication, AI availability and persistence are described accurately; no security or compliance certification is claimed.
- R-37 PASS: the woodland/cream direction and Energy 1 / Rhythm 2 / Motion 1 were declared before UI work.
- R-38 PASS: examples are labeled, stored separately and calculated with the same engine as ordinary results.
- R-39 PASS: controls use native semantics, visible labels, pointer affordances and state feedback; images have alt text, pages have landmarks/titles, and zoom is not blocked.
- R-40 PASS: media dimensions, fixed character/navigation areas and loading feedback are provided; no unmeasured performance score is claimed.
- Liveliness PASS: each screen has a clear task focus, structural spacing, mint action accent and the repeated Mimu/reflective-type identity; the declared calm dials are maintained.
- C-1 PASS: major choices have written reasons in the design record.
- C-2 PASS: the reviewed interactive controls perform their named behavior.
- C-3 PASS: sections serve the questionnaire, result, history, account or catalog content.
- C-4 PASS: the tested desktop, phone, keyboard, loading and failure states remain usable.
- C-5 PASS: fixtures and feature limits are disclosed and claims have the evidence above.

## Limits

The existing Firefox 157 live-viewport-resize check remains skipped on this
Windows host because that engine stalls on the command even with a blank page.
Fixed-size Firefox contexts still cover the layouts; Chromium and WebKit cover
live resize. The untouched full-suite cases are not repeatedly rerun after each
targeted fix.

An interactive Save inside VS Code, hosted GitHub Actions, physical mobile
devices and assistive-technology sessions were not exercised. Formatter versions,
available settings and repeat-pass stability were checked directly; this is not
a claim of exact behavior from unobserved editor profiles or extensions.

At the time of this earlier verification, no push, merge, tag, deployment or
release package had been made by the implementation task.

## Questionnaire choices and navigation, 2026-11-17

Implemented on `feat/questionnaire-choice-flow`, from `3cddbea`. The final user
amendments take precedence over the earlier placement and completion rules:
short half-logo slimes with centered labels, smaller About this question below
the choices, a clickable week container, Previous/Not sure/Next in that order,
and explicit Finish converting remaining blanks to Not sure. Next leaves skips
blank. The UI uses Tailwind and Lucide; the custom sprite is an inline SVG.

Active release 4 supplies all 28 explanations. Older releases remain immutable
and drafts/retakes stay pinned. Backend tests compare all 16 form calculations,
context statistics, body results and artwork against release 3. Preference tests
cover legacy updates, defaults and owner boundaries. The questionnaire-version
boundary remains visible in trends.

### Checks and evidence

- Active configuration validates. All 23 backend tests and 21 client unit tests pass.
- Both TypeScript/production builds pass.
- Chromium full run: 62 passed and one homepage asset request failed with
  `ERR_NO_BUFFER_SPACE`. Its isolated retry passed in the nine-case follow-up,
  which also covers the new queue and late-preference regressions.
- Firefox full run: 62 passed and the existing Windows-only live-resize case
  skipped. All eight affected interaction/privacy follow-ups pass.
- WebKit full corrected run: 64 passed and one rapid-choice test exceeded its
  intended clock window. The test now explicitly pauses its fake clock; all
  three engines pass the same assertions. The earlier 14-case WebKit follow-up
  also passes, including the previously failing guest and Not sure flows.
- Across full runs and affected follow-ups, all 194 unique runnable browser
  cases have passing evidence; one existing Firefox case remains skipped.
  This is combined coverage, not a single all-green full-suite run.
- Every question is checked at 320x568, 390x844, 768x1024, 844x390, 960x430,
  1280x600 and 1440x900 in all three engines. Assertions cover label centering,
  short sprites, horizontal choices, help placement, footer order and overflow.
- Desktop, short-landscape and phone captures were inspected. Failure/retry,
  fast corrections, explicit skips, Finish, reset, notes, week changes, saved
  preferences, keyboard focus and dialog/dropdown dismissal are covered.

WebKit exposed a real pointer timing race: autosave could disable Next between
pointer-down and click. Manual navigation now cancels pending auto-move on press
and queues behind an active write using the latest confirmed revision. A held
request regression verifies one navigation and the retained answer. A separate
held preference-response test verifies that exit/logout cannot restore stale
signed-in UI. These fixes preserve the assertions and browser coverage.

Local browser runs use separate API/preview ports and API-port-specific data.
The public phone preview on ports 5173/5187 was left running. Parallel local
engine runs were stopped after resource/startup timeouts; final checks ran
sequentially. Detailed logs and captures are retained under ignored
`.local/implementation/questionnaire-*` paths.

### Save formatting

The inspected user settings and installed VS Code extension select Prettier
3.7.4; the project pins the same version. Four spaces, single quotes, HTML two
spaces, default wrapping/trailing commas and LF are retained. No additional
workspace/EditorConfig override or configured import/fix save action was found.
The changed-file formatter and check were repeated against base `3cddbea`,
including already committed feature files, with stable output. Published
configuration bytes remain excluded after their hashes are established.

### Anti Slop delivery gate for the changed UI

- R-02 PASS: new question explanations and controls contain no em-dash copy or middle-dot separators.
- R-03 PASS: every prompt fits the seven tested viewports; labels and controls stay inside the fixed frame.
- R-17 PASS: result statistics continue to come from the versioned calculation engine.
- R-18 PASS: no testimonials or customer identities were added.
- R-23 PASS: the user explicitly requested the derived pixel slime and its shorter revision.
- R-24 PASS: existing route/link coverage passes; week and help are functional buttons.
- R-25 PASS: cream text on forest measures 12.80:1 and supporting text 9.48:1; the five outline contrasts are 4.35, 5.03, 5.66, 6.75 and 10.43:1.
- R-26 PASS: browser flows exercise answer, navigation, Finish, reset, exit, help, week, note, preference and dropdown controls.
- R-27 PASS: pending saves, initial loading, failures, retained selections and Retry are tested.
- R-28 PASS: explanations address the actual 28 questionnaire prompts; no generic FAQ was introduced.
- R-32 PASS: native radios, Space, Tab, Escape, heading focus and dialog focus restoration are covered.
- R-33 PASS: behavior is implemented in source TSX/TypeScript/JSON; no runtime source patcher is shipped.
- R-34 PASS: no theme toggle was introduced; the existing woodland theme remains consistent.
- R-35 PASS: both builds and the recorded browser click-throughs run successfully, subject to the explicit combined-run evidence above.
- R-36 PASS: no security, compliance, customer or measured-performance claims were added.
- R-37 PASS: the approved woodland direction and Energy 1 / Rhythm 2 / Motion 1 remain the design basis.
- R-38 PASS: demo examples retain their labels, ownership and provenance checks.
- R-39 PASS: controls retain native semantics, names, focus, disabled/loading states and 44px targets; zoom is not disabled.
- R-40 PASS: sprite dimensions are explicit, lists/dialogs are bounded, and no unmeasured performance score is claimed.
- R-01/R-07/R-10/R-12/R-13 PASS: no decorative gradients, grids, glass, repeated shadows or glows were added.
- R-04/R-06 PASS: Lucide follows the user's icon choice; DM Sans and Fraunces preserve the established brand roles.
- R-08/R-09 PASS: no decorative arrows/badges were added; the small help pill identifies an available explanation.
- R-14/R-19/R-22 PASS: equal answer targets are functional, sprites derive from the requested logo, and no template animation was added.
- Liveliness PASS: the question remains the focal point, spacing separates task areas, mint identifies the primary action and pixel Mimu shapes repeat the product identity.
- C-1 PASS: placement, colors, shapes and later user amendments have written reasons in the design record.
- C-2 PASS: all changed controls perform their named actions in browser tests.
- C-3 PASS: the composition serves one question, its responses and navigation.
- C-4 PASS: tested viewport, keyboard, pending, error and privacy states remain usable.
- C-5 PASS: test counts, combined-run limits and demo provenance are disclosed.
- R-05/R-11/R-15/R-16/R-20/R-21/R-29/R-30/R-31 PASS: the task layout, varied control shapes, specific labels, existing type/palette and intentional equal answer geometry follow the documented direction.

Interactive VS Code Save, unobserved editor profiles/extensions, physical phones,
screen-reader sessions, OS text enlargement and hosted GitHub Actions were not
exercised. Direct formatter/version/configuration checks do not establish exact
behavior for unavailable editor settings or extensions. No push, merge or release
package was requested for this implementation.
