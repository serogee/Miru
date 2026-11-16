# Assessment and demo API

## Data ownership

`shared/contracts.ts` contains public Zod schemas and types. The client HTTP
connector validates responses through the `ApplicationServices` boundary. The
Node 24 TypeScript/Fastify service owns calculation and persistence.

The homepage does not bootstrap the API. Other pages establish a cookie before
concurrent reads. A session returns only the pinned release's display questions,
choice IDs, categories, draft and week dates. Weights, percentages, code bands
and WHO tables remain private. Dashboard history is paged; answers and details
load on demand. The gallery loads 16 public metadata records. Images load
individually. `DemoRepository` and the injectable configuration loader provide
boundaries for future database adapters. The JSON implementation supports one
local process, not multiple database clients.

## Configuration

The active draft and immutable release are `miru-weekly-demo-2`. The original
`miru-weekly-demo-1` release remains available for existing snapshots and retakes.

| Document             | Owns                                                                     |
| -------------------- | ------------------------------------------------------------------------ |
| `questions.json`     | Stable IDs, display order, choices, percentages and question weights     |
| `rules.json`         | Dimension membership, weighted mean, letter bands and disclosure         |
| `context-rules.json` | Independent context membership, coverage, pair letters and meanings      |
| `body-rules.json`    | Ages, month conversion, z-score cutoffs, variant mapping and fallback    |
| `forms.json`         | Codes, names, descriptions, traits and three artwork references per code |
| `reference.json`     | Versioned WHO monthly LMS numbers and attribution                        |
| `manifest.json`      | Release ID and document references                                       |

Questions and rules are separate so wording and policy can change independently;
the manifest publishes them as one validated combination. To change policy,
copy the draft to a new directory, choose a new release ID, update affected
document versions, and preserve IDs for unchanged questions and choices. Changed
artwork needs a new media path.

```sh
npm run ds:config:check -- config/drafts/your-new-draft
npm run ds:config:publish -- config/drafts/your-new-draft
npm run ds:config:check
```

Publication checks IDs, references, weighted dimensions, complete binary bands,
all 16 codes/48 appearances, reference coverage, PNG dimensions and paths. It
hashes documents and media, validates a staged release, then atomically installs
it and updates `config/active.json`. Existing release IDs cannot be overwritten.
Runtime verifies hashes. Retain old releases/media while saved results or drafts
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
dimensions add a `contextCode` and a combined `weeklyCode`, such as `RPTE-MRA`.
They never enter catalog lookup, body selection or artwork selection.

| Context dimension | Below 50     | At least 50          |
| ----------------- | ------------ | -------------------- |
| Movement          | T: Taxing    | M: Manageable        |
| Food & drinks     | D: Disrupted | R: Routine supported |
| Access            | L: Limited   | A: Available         |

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

Setup acknowledgement is stored separately from measurement completeness.
New sign-ins visit `/welcome` before their destination. Guests entering a
check-in can save optional details or explicitly continue without measurements;
the choice is not repeated each week. Returning acknowledged accounts resume
their destination. Compatibility aliases preserve their query and hash.

Signing in after answering preserves the selected week, answers, note and
questionnaire release. When the current profile differs, the client requests
a separate unsaved session and recalculates a replacement preview. The original
preview remains unchanged. Saved previews and retakes are never rebased. Saving
the replacement remains an explicit action.

Full DOB appears only in profile responses and private profile storage. Results
retain derived age and profile revision. Account summaries, display sessions,
history and exports omit DOB. Exports also omit measurements, derived measurement
age and AI content. Notes remain user-entered text. Request-body logging is off.
Clear-data deletes the current guest/demo owner's profile, drafts, saved weeks,
retained revisions and save keys; examples remain separate. Deleting a week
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
| `GET /reflections`, `GET /reflections/:id` and `/answers`        | Paged saved/example history                        |
| `DELETE /reflections/:id`, `POST /reflections/:id/export`        | Revision-checked delete and selected export        |
| `POST /account/clear`                                            | Remove local data                                  |
| `GET /forms`, `GET /forms/:code`                                 | Public catalog                                     |
| `GET /media/*`, `GET /health`                                    | Allowlisted media and health                       |

`DEMO_PORT`, `DEMO_ROOT`, `DEMO_DATA_FILE` configure local runtime paths.
`DEMO_SCENARIO=unavailable` simulates failure. Tests also inject delays, rate limits
and timeouts through `createApp`, without client fixture switches.
`VITE_API_BASE_URL` overrides the relative connector base when needed.
