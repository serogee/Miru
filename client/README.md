# Miru client

React + TypeScript frontend built with Vite, Tailwind CSS and React Router. The main app includes the original homepage and the approved questionnaire, dashboard, profile, account and form-guide pages. The local HTTP demo server supplies questions, calculations, results and history. See the root README and `docs/assessment-demo.md` for setup and data ownership.

## Development

Use Node 24. From this directory:

Install root and demo-server dependencies as described in the root README first.
Run `npm run ds:dev` from the root alongside the client for API-backed pages.

```sh
npm ci
npm run dev
```

```sh
npm run build
npm run preview
```

The build runs TypeScript and writes fingerprinted assets to `dist/`. A production static host needs an SPA rewrite to `index.html` for client routes; do not rewrite valid asset requests.

## Source organization

- `src/components/home/`: navigation, campsite, explanation cards, featured Mimu, closing invitation and footer.
- `src/hooks/parallax.ts`: typed controller adapted from the original v2; `useHomeParallax.ts` connects its cleanup to React.
- `src/pages/`: homepage, questionnaire, dashboard, account and form-guide views.
- `src/app/`: lazy-loaded route tree and injected application services.
- `src/integrations/`: public service interface and validated HTTP connector.
- `src/components/ui/`: Tailwind primitives and native modal dialogs.
- `src/components/home/presentation.ts`: complete shared Tailwind utility strings for buttons and containers. Component-specific utility groups remain beside their markup.
- `src/styles/parallax.css`: the intentional custom-CSS boundary for scene geometry, shared artwork coordinates, sprite crops, masks, reflections, grass seams, and scroll transforms. Ordinary hero copy and controls use Tailwind.
- `src/style.css`: Tailwind import, theme tokens, local font declarations, and global base rules. The old presentation stylesheet has been removed.
- `src/assets/images/home/`: forest, clearing, pond, reflection and separate grass layers.
- `src/assets/characters/mimu/`: seated Mimu, instruction sprites, closing illustration and the four featured forms only.
- `src/assets/icons/`: original logo and favicon SVGs. Shared inline SVG symbols preserve the reference's icons.
- `src/assets/fonts/`: local DM Sans, Fraunces regular/italic and their SIL Open Font Licenses.

Import artwork through Vite, as the existing components do. Font and favicon URLs are also processed by Vite. Only files requiring fixed public URLs should go in `public/`; none are required now. Preserve image dimensions, transparent edges, aspect ratios and independent parallax layers.

## Behavior

`/` preserves Miru's homepage. Existing check-in and form links redirect to `/checkin` and `/mimu-forms`. Login opens the local Google demo chooser; registration redirects there. The dashboard, settings, profile and recovery routes are implemented in main. Existing section anchors and mobile navigation remain functional.

Forest speeds are 0.22× / 0.43× / 0.5×; the campsite moves at 0.5×. The six grass layers move at 0.78× / 0.83× / 0.87× / 0.91× / 0.95× / 1×. Geometry is cached between layout changes, updates are coalesced with animation frames, and offscreen work pauses. Reduced motion or `?static` produces zero scroll offsets. The hero waits for fonts, image decoding and its final measurement before revealing its scene. Phones up to 480px wide use a frame of `max(700px, 100svh)` and the existing 86% campsite anchor; tablet layout remains separate.

## Styling conventions

Use Tailwind utilities for component presentation. Keep exact pixel values, fractional weights, line heights, shadows, and media boundaries when matching the current page. The explicit media variants preserve inclusive boundaries and overlapping width/height rules; do not replace them with approximate default breakpoints. Utility groups contain complete class names so Tailwind can discover every candidate. Dynamically selected semantic classes identify artwork and form variants; they do not construct utility names.

Keep controller selectors, data attributes, custom-property names, and transform composition stable. Add scene registration and clipping calculations only to the dedicated scene stylesheet. Avoid using `@apply` to recreate a general component stylesheet. Global element defaults remain in the base layer so component utilities can override them.

The original hover rules also apply on touch-capable contexts. Preserve that behavior with arbitrary `:hover` variants rather than introducing Tailwind's hover-capability media gate. Preserve active, disabled, and reduced-motion precedence when these states overlap.

Preserve meaningful JSX text runs around inline typography when formatting markup. Splitting one text node into separate whitespace expressions can change text shaping by a fraction of a pixel even when computed font styles match.

The homepage source reference in ignored `.local/v2/` remains unchanged. New page references come from `.local/route-designs/`; see `docs/page-designs.md`. Neither reference is a runtime dependency.

## Tests

```sh
npm run test:e2e:install
npm run test
npm --prefix ../demo-server run build
npm run test:e2e
```

Vitest runs Node-based tests without a DOM simulation dependency. Controller tests cover speeds, grass/pond registration, frame coalescing, cached measurement, visibility, motion preferences, startup, reflection clipping and teardown. Weekly graph tests cover raw snapshot values, preview deduplication and gaps for missing values, dates, incompatible versions and sample boundaries. Use `npm run test:watch` during changes.

Playwright builds the client and starts a preview on port 4173 and the compiled demo API on 5187, then checks Chromium, Firefox and WebKit with one worker and no retries. Keep both ports free. It covers direct guest check-ins, first-login profile routing, explicit saves, draft restoration, saved/preview export selection, immutable retakes, sample editing/deletion/replacement, weekly chart controls, uncertain answers, failure recovery, profile/preferences and form navigation, alongside the existing homepage checks. Questionnaire and dashboard matrices cover 320×568, 844×390, 960×430, 768×1024, 1280×600 and 1440×900, including control visibility and overlap checks. Root `c:test:e2e` builds the server automatically. Reinstall browsers after upgrading Playwright. Screenshots and traces are saved for failures.

Reports are ignored under `playwright-report/` and `test-results/`. View them with `npx playwright show-report`. On Linux, install browser system dependencies with `npx playwright install --with-deps chromium firefox webkit` if needed.

A Windows environment that restricts the default browser cache can use a writable local folder. From the repository root in PowerShell, set `$env:PLAYWRIGHT_BROWSERS_PATH = Join-Path (Get-Location).Path '.local/playwright'` before browser installation and checks. Use the same setting for both commands.

Automated browser checks do not prove a frame-rate target, physical-device behavior, Lighthouse scores, or screen-reader compatibility. The root README documents future architecture and project commands.

Firefox 157 on this Windows host stalls on `page.setViewportSize`, even before the application loads. Fixed-size browser contexts cover all seven layout sizes without that command. The separate live-resize test is explicitly skipped for Firefox 157 on Windows and remains enabled for Chromium, WebKit and Linux CI. WebKit's platform Tab-to-links policy is handled by focusing the skip link before testing keyboard activation.

## Visual parity checks

Freeze the production build of the revision you intend to preserve **before editing its styles**. From `client/`, copy it to a fresh ignored directory and serve that copy in a separate terminal:

```powershell
npm run build
New-Item -ItemType Directory -Path ../.local -Force | Out-Null
Copy-Item -LiteralPath dist -Destination ../.local/visual-reference-dist -Recurse
npm run preview -- --outDir ../.local/visual-reference-dist --host 127.0.0.1 --port 4181 --strictPort
```

Preserve an existing reference directory; choose a new destination when it already exists. After implementing the candidate, run from `client/`:

```powershell
$env:MIRU_REFERENCE_URL = 'http://127.0.0.1:4181'
npm run test:visual
```

The reference URL defaults to port 4181. The visual suite starts the candidate preview on port 4182 and uses separate ignored `test-results-visual/` and `playwright-report-visual/` directories. It reads the reference and does not update source-controlled snapshots. Each reference screenshot is captured during the comparison using the same browser and environment as the candidate.

Finish the candidate build before running comparisons. Do not rebuild the shared `dist/` directory while either browser suite is active: Vite replaces its files during a build, which can cause temporary asset 404s unrelated to application behavior.

The matrix covers nine desktop, laptop, tablet, and phone viewports, including short and tall phones. It compares full pages at rest and hero viewports while scrolling. Representative desktop, tablet, and phone layouts also check all four card focus states, button hover/focus, navigation, and reduced motion. Separate checks cover touch-context hover, every existing breakpoint boundary, and the desktop height threshold. Element bounds must agree within 0.5 CSS pixels; selected computed styles, rendered pseudo-elements, and text runs must match exactly. Screenshots allow zero differing pixels with a 0.01 color threshold to exclude the single-pixel rasterization noise observed between unchanged baseline captures. No scene regions are masked out. Initial candidate screenshots are saved for inspection. Real-device performance and hosted CI remain separate verification.

For this migration, available VS Code settings select Prettier 3.7.4 from the installed extension, four-space indentation, single quotes, semicolons, trailing commas, an 80-column print width, and LF endings. No repository formatter override or configured import/fix action was found. Changed files are formatted with those settings and checked for a stable second formatting pass; this does not claim an interactive VS Code Save was exercised.
