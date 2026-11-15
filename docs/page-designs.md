# Main-app design sources

The approved prototype and all-designs gallery are design references, not runtime
dependencies. The unfinished pasted brief was reconciled with the assessment
plan. New pages are rewritten in Tailwind, without copying prototype stylesheets.
The reference gallery is
`.local/route-designs/qa/all-designs/Miru-every-page-design.html`; source files
are in the separate prototype repository's `src/`. They remain unchanged.

| Main page         | Selected prototype reference                                             | Implementation                                                                                     |
| ----------------- | ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| Homepage          | Existing main `HomePage`                                                 | Preserve composition, parallax, art and links                                                      |
| Questionnaire     | `redesigns.tsx`, `CheckinStudy`, `/designs/checkin/focus`                | Quiet Focus: one question, categories, 28 segments, anchored Back/Next, scrollable content         |
| Dashboard         | `redesigns.tsx`, `DashboardStudy`, `/designs/dashboard/forest`           | Forest Clearing: history, grounded Mimu, cream results, separate AI-unavailable panel, tools below |
| Login/register    | `account.tsx`, `AccountEntry`                                            | Cream Google demo card with Mimu overlapping upper-right; registration redirects                   |
| Welcome           | `account.tsx`, `FirstVisit`                                              | Extend the profile style with DOB and measurements                                                 |
| Preferences       | `account.tsx`, `Settings`                                                | Week start/motion; remove manual default form                                                      |
| Account settings  | `account.tsx` account view                                               | Profile editing and server data controls                                                           |
| Form guide/detail | `forms.tsx`                                                              | Sixteen filtered forms, medium portraits and traits                                                |
| Recovery          | Prototype `main.tsx`                                                     | Working routes to clearing/home                                                                    |
| Dialogs           | Selected `DashboardStudy`, `dashboard-panels.tsx`, `mimu-comparison.tsx` | Native modal answers, trends, compare, export and deletion backed by API data                      |

Old `checkin.tsx` informs week/save/update/exit behavior only. There is no design
picker, alternate dashboard, or prototype local-storage migration in main.

The week chooser saves the current draft before switching to a current or past
week. Retake dates remain fixed. Short screens scroll the question content while
the navigation footer stays visible.

## Design read and reasons

A calm weekly reflection app in the approved woodland/cream language:
Energy 1 / Rhythm 2 / Motion 1.

- Forest continues the campsite identity; cream separates readable reflection content from the scene.
- Ink and mint provide readable text and the primary action accent.
- Existing DM Sans supports small labels; Fraunces supplies the reflective headings.
- Sidebar context and a fixed footer keep orientation and navigation visible while questionnaire content scrolls.
- The clearing and contact shadow ground the selected character; portraits are not stretched.
- Separate result and AI panels communicate their different data/status.
- Seven muted progress colors identify categories, not health judgments.
- Miru's pixel artwork and logo continue its identity. Hover/focus feedback is the only new motion.
- Native dialogs provide focus containment, Escape and return focus.
- Two-tone primary-action focus rings remain visible on both cream and forest surfaces; field boundaries and progress indicators meet 3:1 contrast.

Layout, spacing, colors and responsive states use Tailwind utilities. Numeric
result-bar widths are the only per-result inline style. Existing homepage
registration CSS stays isolated. New routes and schemas are lazy-loaded.

The 16 existing portraits are medium builds. Thirty-two separate variants were
created with one built-in image-generation call per code/build. Targeted cleanup
removed background artifacts found during visual review. Prompts are recorded
in `demo-server/media/prompts/`, and generated source files were retained. All
48 appearances were reviewed together at display size, with separate files and
hashes.
