# Implementation verification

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

Nothing was pushed or merged. No Git tag, deployment or release package was created.
