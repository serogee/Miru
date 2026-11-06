# Miru client

React + TypeScript frontend built with Vite, Tailwind CSS and React Router. Only the homepage is implemented. Application destinations are blank white pages; there is no backend, authentication, questionnaire, scoring, persistence or mock API.

## Development

Use Node 24. From this directory:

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
- `src/pages/`: the homepage and a component returning no content for all other routes.
- `src/styles/`: homepage presentation and complex parallax registration. `src/style.css` imports Tailwind and defines the shared theme.
- `src/assets/images/home/`: forest, clearing, pond, reflection and separate grass layers.
- `src/assets/characters/mimu/`: seated Mimu, instruction sprites, closing illustration and the four featured forms only.
- `src/assets/icons/`: original logo and favicon SVGs. Shared inline SVG symbols preserve the reference's icons.
- `src/assets/fonts/`: local DM Sans, Fraunces regular/italic and their SIL Open Font Licenses.

Import artwork through Vite, as the existing components do. Font and favicon URLs are also processed by Vite. Only files requiring fixed public URLs should go in `public/`; none are required now. Preserve image dimensions, transparent edges, aspect ratios and independent parallax layers.

## Behavior

`/` presents Miru and Mimu. Check-in buttons navigate to `/checkin-test`, login links to `/login`, and the forms link to `/mimu`. `/register`, `/about`, `/privacy`, `/contact` and unknown URLs also render blank white pages with no header or footer. Registration has no new homepage control. Existing section anchors and mobile navigation remain functional.

Forest speeds are 0.22× / 0.43× / 0.66×; the campsite moves at 0.5×. The six grass layers move at 0.78× / 0.83× / 0.87× / 0.91× / 0.95× / 1×. Geometry is cached between layout changes, updates are coalesced with animation frames, and offscreen work pauses. Reduced motion or `?static` produces zero scroll offsets. The hero waits for fonts, image decoding and its final measurement before revealing its scene.

The source reference is in the repository's ignored `.local/v2/`, which remains unchanged. It is not a runtime dependency. Original modal, questionnaire and full forms-guide code is excluded.

## Tests

```sh
npm run test:e2e:install
npm run test
npm run test:e2e
```

Vitest runs Node-based controller tests without a DOM simulation dependency. They cover speeds, grass/pond registration, frame coalescing, cached measurement, visibility, motion preferences, startup, reflection clipping and teardown. Use `npm run test:watch` during changes.

Playwright builds the client, starts its own preview on `http://127.0.0.1:4173`, then checks Chromium, Firefox and WebKit with one worker and no retries. Keep that port free. It checks application/resource errors, direct route loading and refresh, history remounting, keyboard/mobile navigation, scroll speeds and responsive/reload geometry. Reinstall browsers after upgrading Playwright. Browser-level screenshots and traces are saved for failures; representative Chromium page captures are also saved by the responsive test.

Reports are ignored under `playwright-report/` and `test-results/`. View them with `npx playwright show-report`. On Linux, install browser system dependencies with `npx playwright install --with-deps chromium firefox webkit` if needed.

A Windows environment that restricts the default browser cache can use a writable local folder. From the repository root in PowerShell, set `$env:PLAYWRIGHT_BROWSERS_PATH = Join-Path (Get-Location).Path '.local/playwright'` before browser installation and checks. Use the same setting for both commands.

Automated browser checks do not prove a frame-rate target, physical-device behavior, Lighthouse scores, or screen-reader compatibility. The root README documents future architecture and project commands.

Firefox 157 on this Windows host stalls on `page.setViewportSize`, even before the application loads. Fixed-size browser contexts cover all seven layout sizes without that command. The separate live-resize test is explicitly skipped for Firefox 157 on Windows and remains enabled for Chromium, WebKit and Linux CI. WebKit's platform Tab-to-links policy is handled by focusing the skip link before testing keyboard activation.
