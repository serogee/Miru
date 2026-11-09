# Miru

Miru is a wellness reflection experience with Mimu, a blue slime companion. The current client reproduces the original forest-campsite homepage, including its layered parallax, water reflections, responsive navigation, explanation cards, four featured Mimu forms, and footer.

## Architecture and scope

```text
/
├── client/                 Independent Vite frontend
│   ├── src/assets/         Homepage artwork, characters, icons and licensed fonts
│   ├── src/components/home/
│   ├── src/hooks/          Parallax controller and React lifecycle hook
│   ├── src/pages/          Homepage and empty destination page
│   └── tests/e2e/          Cross-browser checks
├── package.json            Root convenience commands
└── README.md
```

The future server belongs in `backend/`. **The backend has not yet been implemented**, and that directory is intentionally not created. Authentication, questionnaires, scoring, saved reflections, results dashboards, API connections and persistence are outside this implementation.

The client uses React, TypeScript, Vite, Tailwind CSS and React Router. Tests use Vitest and Playwright. Mimu is the character; Miru is the application and browser title.

## Local development

Use Node 24 to match CI. Start from the client directory:

```sh
cd client
npm ci
npm run dev
```

For a production build and local preview:

```sh
npm run build
npm run preview
```

Existing root commands remain available: `npm run c:install`, `c:dev`, `c:build`, `c:preview`, `c:scripts`, `c:test`, `c:test:watch`, `c:test:e2e:install`, `c:test:e2e`, and `c:check`.

## Routes

| Route                            | Current behavior / future purpose                                  |
| -------------------------------- | ------------------------------------------------------------------ |
| `/`                              | Complete homepage                                                  |
| `/login`                         | Blank; future sign-in                                              |
| `/register`                      | Blank; future registration                                         |
| `/checkin-test`                  | Blank; temporary destination for the future wellness questionnaire |
| `/mimu`                          | Blank; future Mimu forms guide                                     |
| `/about`, `/privacy`, `/contact` | Blank; future project information                                  |

All non-homepage destinations, including unknown routes, are completely white and empty, with no homepage header/footer. Home links retain section anchors. Every check-in action routes to `/checkin-test`; out-of-scope source dialogs are replaced with navigation.

Vite development and preview support direct route loading. A future static host must serve `client/dist/index.html` for application routes while serving built assets normally. Deployment is not configured.

## Assets and motion

Original homepage assets are bundled under `client/src/assets/`: `images/home/` for independent scene/grass layers, `characters/mimu/` for homepage character art, `icons/` for original SVGs, and `fonts/` for local DM Sans and Fraunces plus their SIL licenses. Components and styles import assets through Vite; there are no external artwork substitutes or duplicated public copies.

The reference in ignored `.local/v2/` is preserved unchanged. Runtime files are copied into tracked client source, so the application does not depend on `.local/`. Homepage presentation uses Tailwind utilities beside the React markup, with shared button and container utility strings. Theme tokens, fonts, and base rules live in `client/src/style.css`. The intentional CSS exception is `client/src/styles/parallax.css`, which preserves artwork coordinates, sprite crops, masks, reflection clipping, and scene registration.

Parallax retains the current depth speeds, pond-anchored foreground and independent water reflections. The near trees and campsite both use a 0.5 scroll speed. Phone framing uses the stable viewport height with a 700px minimum; tablet composition remains separate. It pauses offscreen and respects reduced motion. `/?static` disables scroll offsets for inspection. Listeners, observers and animation frames are cleaned up when leaving the homepage.

## Validation

From `client/`:

```sh
npm run test:e2e:install
npm run test
npm run test:e2e
```

`npm run c:check` runs unit tests, the production build and the browser suite from the root. Browser tests use Chromium, Firefox and WebKit, cover blank routes, keyboard/mobile navigation, artwork loading, responsive geometry and parallax, and save reports under `client/playwright-report/`. On Linux, browser system dependencies may require `npx playwright install --with-deps chromium firefox webkit`.

For styling refactors, `npm run test:visual` from `client/` compares the candidate production build with a separately running, frozen reference. It checks full-page pixels, computed styles, pseudo-elements, breakpoint boundaries, scroll positions, and interaction states in all three browsers. See the client README for reference setup and artifact locations. The original page used for a migration comparison must come from the revision being preserved, rather than an older design archive.

GitHub Actions runs these checks on pushes and pull requests to `main`, and manual runs. Hosted CI is only verified after it runs on GitHub. Browser emulation does not establish real-device performance, physical Safari/iOS behavior, or screen-reader verification.

On this Windows host, Firefox 157 stalls on Playwright's live viewport resize command, including on blank pages. That single check is explicitly skipped for Firefox 157 on Windows. All seven fixed-size layouts still run in Firefox; Chromium and WebKit cover live resizing. The Linux CI suite retains the resize check.
