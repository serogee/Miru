# Miru client

Blank frontend foundation for Miru, built with Vite, TypeScript, and Tailwind CSS. The page starts empty with the browser tab title `Miru`.

## Development

From this directory, run:

```sh
npm install
npm run dev
```

## Production

```sh
npm run build
npm run preview
```

The build checks TypeScript and writes production assets to `dist/`.

Tailwind CSS is configured through `@tailwindcss/vite` in `vite.config.ts` and imported in `src/style.css`. Add future UI through `src/main.ts` and style it with Tailwind utility classes.

## Tests

Use Node 24 for local checks to match CI. From this directory, run:

```sh
npm run test:e2e:install
npm run test
npm run test:e2e
```

`npm run test:watch` starts Vitest in watch mode. Unit tests belong in
`src/**/*.test.ts` and explicitly import test functions from `vitest`. They use
the Node environment; DOM simulation and coverage thresholds are not configured.
No unit tests exist yet. `passWithNoTests` permits the empty suite; remove that
option when the first meaningful unit test is added. Do not add placeholder tests.

Browser tests belong in `tests/e2e/`. The smoke test loads the home page, checks
the `Miru` title, and reports application errors and failed JavaScript or CSS
requests. It runs in desktop Chromium, Firefox, and WebKit without requiring the
page to stay blank. WebKit coverage does not replace tests on actual Safari devices.

`npm run test:e2e` builds the client before running Playwright. Playwright starts
and stops the preview server at `http://127.0.0.1:4173`. Keep that port free:
tests deliberately do not reuse an existing server. Tests use one worker and
no retries. Re-run browser installation after upgrading Playwright.

Open the latest HTML report with:

```sh
npx playwright show-report
```

Reports are in `playwright-report/`. Failed tests retain screenshots and traces
under `test-results/`; open a trace from the HTML report or use
`npx playwright show-trace` with the trace file path. These generated files,
Vitest artifacts, and coverage output are ignored by Git.

On a Linux machine without browser dependencies, install them with
`npx playwright install --with-deps chromium firefox webkit`. GitHub Actions
performs this step automatically before running the tests.
