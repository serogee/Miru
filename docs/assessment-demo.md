# Assessment and demo API

## Data ownership

`shared/contracts.ts` contains public Zod schemas and types. The client HTTP
connector (`client/src/integrations/connectors/http.ts`) validates responses
through the `ApplicationServices` boundary and attaches either the `miru-demo`
cookie (demo mode) or the caller's Supabase Bearer token (live mode). Pages and
components never query Supabase PostgREST directly.

The Node 24 TypeScript/Fastify service (`server/src/server.ts`) wires five
feature modules (`features/catalog.ts`, `features/account.ts`,
`features/checkins.ts`, `features/history.ts`, `features/ai.ts`) over
`store/types.ts` (`store/json.ts` for demo mode and `store/supabase.ts` for live
mode), `auth/resolve.ts`, and `connectors/` (`stub` and `gemini`). Pure domain
helpers (`assessment.ts`, `dates.ts`, `errors.ts`, `mimu-context.ts`) carry no
HTTP status codes or transport/database imports.

The homepage does not bootstrap the API. Public catalog routes (`/api/v1/forms`)
and anonymous live `/api/v1/account` reads perform zero store writes. A check-in
session returns only the pinned release's display questions, choice IDs,
categories, draft and week dates. Weights, percentages, code bands and WHO
tables remain private. In live mode, signed-in check-in drafts and previews are
persisted in Supabase `checkin_sessions` via the caller's JWT under RLS with
`expires_at` TTL cleanup; canonical `weekly_checkins` saves use the sole
isolated service-role write path in `store/supabase.ts`. Dashboard history is
paged; answers and details load on demand. The gallery loads 16 public metadata
records, and images load individually.

## Configuration

The active draft and immutable release are `miru-weekly-demo-7`. Earlier
releases remain available for existing snapshots, drafts and retakes. Release 4
adds question help. Release 5 updates the context letters and meanings. Release
6 adds optional `subInfo` text to the choices with day ranges. Scoring, thresholds,
BMI rules and artwork carry over from release 5. Release 7 sets artwork version
`mimu-builds-2`. Questions, scoring and body rules carry over from release 6.
Every Mimu is now drawn by the shared pixel doll rig (`shared/mimu-rig/`) from
the result's form code and build, so saved results and pinned drafts from every
release still draw. The `artwork` entries in published forms documents keep
their alt text and stay unchanged; their sprite files were removed.

| Document             | Owns                                                                                  |
| -------------------- | ------------------------------------------------------------------------------------- |
| `questions.json`     | Stable IDs, display order, help, choices, optional choice details and scoring weights |
| `rules.json`         | Dimension membership, weighted mean, letter bands and disclosure                      |
| `context-rules.json` | Independent context membership, coverage, pair letters and meanings                   |
| `body-rules.json`    | Ages, month conversion, z-score cutoffs, variant mapping and fallback                 |
| `forms.json`         | Codes, names, descriptions, traits and three artwork references per code              |
| `reference.json`     | Versioned WHO monthly LMS numbers and attribution                                     |
| `manifest.json`      | Release ID and document references                                                    |

Questions and rules are separate so wording and policy can change independently;
the manifest publishes them as one validated combination. To change policy,
copy the draft to a new directory, choose a new release ID, update affected
document versions, and preserve IDs for unchanged questions and choices. Changed
artwork needs a new media path.

```sh
npm run s:config:check -- config/drafts/your-new-draft
npm run s:config:publish -- config/drafts/your-new-draft
npm run s:config:check
```

Publication checks IDs, references, weighted dimensions, complete binary bands,
all 16 codes/48 appearances and reference coverage. It hashes documents,
validates a staged release, then atomically installs it and updates
`config/active.json`. Existing release IDs cannot be overwritten. Runtime
verifies document hashes. Retain old releases while saved results or drafts
refer to them. There is no admin editor or executable formula language.

Validated immutable releases are cached in the running service. Requests read
the small active pointer to detect a new release; unchanged artwork is not
rehashed for every profile or check-in request. Media reads still verify their
published hash.

## Calculation and DOB

The seed retains the prototype's 28 questions: Rest, Feelings, Pressure, Energy,
Movement, Food & drinks, and Access. Five frequency choices use
0/25/50/75/100 points and weight 1. Rest 2-4, Feelings 2/4, Pressure 3 and Energy
2/4 have explicit reversed arrays. Release 2 also reverses Movement 3 (tiring)
and Food & drinks 3 (difficulty eating). `Not sure` contributes to neither numerator
nor denominator.

Each dimension uses its configured weighted mean. Four 50-point boundaries
include 50 in the high band, producing R/P/T/E. Code selection uses unrounded
means. All-uncertain dimensions have no percentage or letter, producing a partial
result without a full code. Seven category summaries retain numeric coverage.
These are provisional demo mappings disclosed in results and editable in JSON.

The four-letter `code` still selects one of 16 forms. Three independent context
dimensions add a `contextCode` and a combined `weeklyCode`, such as `RPTE-MFA`.
They never enter catalog lookup, body selection or artwork selection.

| Context dimension | Below 50               | At least 50        |
| ----------------- | ---------------------- | ------------------ |
| Movement          | H: Hard                | M: Manageable      |
| Food & drinks     | I: Interrupted routine | F: Flowing routine |
| Access            | B: Barriers            | A: Available       |

These six letters are distinct from the form alphabet. Earlier releases retain
their M/T, R/D and A/L pairs, including historical `MRA`, `MDA` and `TRL` codes.
Their equivalent new codes are `MFA`, `MIA` and `HFB`. Pair legends and meanings
come from each result's snapshot, including comparisons, Trends and exports.
Existing accounts keep their seeded weeks; new accounts seed from the active
release. No endpoint or public schema changes are needed.

Each context mean needs at least one contributing numeric answer by default.
Weights, minimum coverage, bands, letters and meanings are configured in
`context-rules.json`. Missing coverage produces `?` and a null percentage/meaning.
`contextDimensions` snapshots retain pair legends and numeric coverage. A complete
form can have a suffix such as `M??`; an unresolved form keeps a null form/weekly
code and retains its context separately. There are 128 complete weekly-code
patterns and still only 16 forms and 48 artworks. Legacy results show
“Context not recorded”; reading or exporting them does not recalculate them.

The profile stores optional DOB, WHO reference sex, original measurement units,
measurement date and measured/estimated/unknown provenance. Real calendar dates
are required. Future dates and measurements before birth are rejected. Server
conversion preserves the entered units in the stored profile.

Age uses calendar days from birth to measurement, without a midpoint assumption.
Days / 30.4375 selects the interpolated monthly L/M/S values before BMI-for-age
z is calculated, including the WHO extreme-z adjustment. Completed years enforce
the configured 13-through-17 support window. Other ages or incomplete data use
the fallback with an explicit reason. The initial artwork rule is z below -2 →
slender, -2 through +1 → medium, above +1 → fuller. Body-shape and stature
questions are unused. Build cannot change the four-letter form code or the
three-letter context code.

The numeric table comes from
[WHO AnthroPlus commit 7cfcdb3](https://github.com/WorldHealthOrganization/anthroplus/blob/7cfcdb39026e9a55de55732bc3cf14c82261bcf7/data-raw/growthstandards/bfawho2007.txt).
The calculation is checked against WHO example z-scores. This is a numeric data
extract; no R implementation is copied and runtime needs no WHO network call.

## Sessions and privacy

Weeks use Asia/Manila dates, initially Monday through Sunday. Preferences apply
to new sessions only. Drafts pin release, profile revision and week dates.
Refresh restores a server draft; failed writes retain local selected answers.
Submit/save use separate idempotency keys. Draft writes and retake saves check
revisions. One saved entry is allowed per owner/week. Retakes use the original
assessment, profile and week, replace that entry and retain its old snapshot.
Profile or configuration edits never recalculate history.

Guest previews survive refresh and can be adopted by the demo account. Sign-out
separates guest and saved-account ownership. Returning demo entry restores that
local account. Expired private requests return typed 401 errors; an account
request rotates the cookie while retaining the returning-account reference.
This is local demo behavior, not production authentication.

Guests enter the questionnaire directly. Only the first actual sign-in visits
`/welcome`, where profile details are optional. A browser-session pending flag
tracks this first-login flow separately from optional field completeness and
stored setup acknowledgement. A later sign-in skips setup even if the previous
visit ended before setup was completed. Account settings remain available for
later edits. Compatibility aliases preserve their query and hash.

Signing in after answering preserves the selected week, answers, note and
questionnaire release. When the current profile differs, the client requests
a separate unsaved session and recalculates a replacement preview. The original
preview remains unchanged. Saved previews and retakes are never rebased. Saving
the replacement remains an explicit action after review. A build change is
labeled on the replacement preview. No login or profile action auto-saves it.

Saved-record listing, reads, answers, exports and deletes require sign-in and
ownership, including samples. Guests retain access to their own preview,
Answers, result details and Export, while History, Trends and Compare show login
prompts. The guest dashboard makes no saved-history requests. Signing out clears
the rendered private history and selected saved record immediately.

## Editable sample history

`config/demo-samples.json` is private versioned recipe data, separate from
assessment releases. Twelve synthetic past weeks are calculated with the normal
engine and three synthetic measurement profiles. Either preview-login choice
seeds them once per owner, excluding the current week, owned saved weeks and
pending draft weeks. A persisted seed-version marker prevents duplicate samples
or restoring deleted samples on later login or server restart.

Samples belong to the account, appear in one history list, and are labeled
Sample week or Edited sample week. Update pins the original release and
synthetic profile, checks the revision, retains the old snapshot and sets
`sampleEdited`. Delete uses the same ownership/revision checks as personal weeks.
Old global examples remain private legacy storage and are no longer served.

A guest preview that overlaps an existing sample shows an explicit replacement
choice. Save accepts optional `replaceSample: { id, expectedRevision }`, includes
it in the idempotency fingerprint, and atomically checks ownership, date and
revision. The replacement retains the sample ID and old revision, and becomes
a personal record. Existing personal-week conflicts use the Update flow.

## Result presentation

The overview shows the weekly code beside Mimu's name and seven percentage rows.
Context meanings are in result details. Answers group numbered questions and
responses into seven categories, with a separate note and collapsed version
details. About this example includes portrait, dates, provenance, Form and build,
Weekly context and How results are determined.

Trends opens with Rest selected in one weekly SVG chart. The seven category
controls keep stable colors and support independent comparisons; the week readout
and table follow that selection. Closing and reopening resets to Rest, without a
stored preference. Trends includes a selectable
week readout, legend toggles and a data table. Values use snapshot percentages;
the browser never recalculates answers. Loaded history is paginated in groups of
12 and the selected unsaved preview replaces the same date once in the chart.
Lines stop at missing weeks, unresolved values, incompatible question/scoring
or context versions, and sample/personal boundaries. Dates and source labels
remain explicit. Context letters never appear in the form gallery.

App-authored display and export labels use pipes or hyphens. Legacy separators
are normalized in outgoing presentation data without changing immutable release
bytes or stored snapshots. User-entered notes and names are preserved.

Full DOB appears only in profile responses and private profile storage. Results
retain derived age and profile revision. Account summaries, display sessions,
history and exports omit DOB. Exports also omit measurements, derived measurement
age and AI content. Notes remain user-entered text. Request-body logging is off.
Clear-data deletes the current guest/demo owner's profile, drafts, saved weeks,
retained revisions, owned samples and save keys. Deleting a week
removes its retained revisions. Malformed storage is preserved and reported.

Adopting a guest preview transfers its ownership and removes the unused guest
owner. Clearing that demo account therefore also removes the adopted profile
data rather than leaving an orphaned birth date.

## HTTP surface

JSON routes use `/api/v1`. Errors return `{ error: { code, message, retryable,
fieldErrors? } }`. The connector handles offline, abort and timeout states.
Cookies are HTTP-only and SameSite=Lax; the supported setup uses the same-origin
Vite proxy.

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

`MIRU_BACKEND_MODE` (`demo` | `live`), `AI_CONNECTOR` (`stub` | `gemini`),
`DEMO_PORT`, `DEMO_ROOT`, and `DEMO_DATA_FILE` configure local runtime behavior.
`DEMO_SCENARIO=unavailable` simulates failure. Tests also inject delays, rate
limits and timeouts through `createApp`, without client fixture switches.
`VITE_API_BASE_URL` overrides the relative connector base when needed. Server
exports label live records as `Miru weekly check-in` (`demo: false`) and demo
records as `Miru demo check-in` (`demo: true`).

## Question explanations and navigation preferences

Release miru-weekly-demo-4 uses questionnaire 1.2.0-demo.1 and document schema 2.
All 28 public questions include neutral help text in the existing session response.
Schema 1 remains supported with null help and category guidance in the dialog.
Existing drafts and retakes stay pinned. Calculation documents and artwork hashes
are unchanged. Trends retain their questionnaire-version boundary.

Preferences include autoAdvance, defaulting true for new and legacy owners, and
bodyProportion (`original`, `chibi`, `lanky`, `stubby` or `sprout`), defaulting
to `original`. Older updates that omit either preserve the stored choice. The
body proportion changes only how the pixel doll rig draws Mimu for that owner;
it never changes the weekly form, build or saved results. Live accounts store it
in `user_settings.body_proportion`, added by migration `20261128000000`. First login retains guest
preferences; returning owners use their own preferences; logout starts a fresh guest.
Draft writes are serialized against the latest revision. Manual navigation waits
behind an active write and cancels pending automatic navigation when pressed,
including the pointer-down portion of a click. A 400ms selection delay
saves the chosen answer and optionally advances once. Finish remains explicit,
revision checked and idempotent. Next leaves missing answers blank; Finish fills
all remaining blanks as Not sure before its revision-checked save and submit.
Explicit Not sure selects that response immediately and follows the auto-move
preference. Exit now retains saved answers and can discard
pending changes; Save draft and exit flushes the latest answers and note.
Late preference responses cannot restore account UI after the questionnaire
unmounts, including when the user subsequently signs out.

MIRU_TEST_API_PORT and MIRU_TEST_CLIENT_PORT isolate browser tests from the public
demo API and preview. Test persistence is isolated by API port.
MIRU_API_TARGET configures Vite's API proxy without changing its default.
