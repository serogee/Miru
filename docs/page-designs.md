# Main-app design sources

The approved prototype and all-designs gallery are design references, not runtime
dependencies. The unfinished pasted brief was reconciled with the assessment
plan. New pages are rewritten in Tailwind, without copying prototype stylesheets.
The reference gallery is
`.local/route-designs/qa/all-designs/Miru-every-page-design.html`; source files
are in the separate prototype repository's `src/`. They remain unchanged.

| Main page         | Selected prototype reference                                             | Implementation                                                                                                                                    |
| ----------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Homepage          | Existing main `HomePage`                                                 | Preserve composition, parallax, art and links                                                                                                     |
| Questionnaire     | `redesigns.tsx`, `CheckinStudy`, `/designs/checkin/focus`                | Quiet Focus: horizontal choices, Not sure below, fixed question and navigation; category sidebar scrolls                                          |
| Dashboard         | `redesigns.tsx`, `DashboardStudy`, `/designs/dashboard/forest`           | Fixed Forest Clearing: scrolling history portraits, grounded Mimu, seven icon/bar statistics split into form/context, separate AI panel and tools |
| Login/register    | `account.tsx`, `AccountEntry`                                            | Cream Google demo card with Mimu overlapping upper-right; registration redirects                                                                  |
| Welcome           | `account.tsx`, `FirstVisit`                                              | Extend the profile style with DOB and measurements                                                                                                |
| Preferences       | `account.tsx`, `Settings`, `SettingsLayout`                              | Side navigation, cream settings panel, week start/motion; remove manual default form                                                              |
| Account settings  | `account.tsx` account view                                               | Profile editing and server data controls                                                                                                          |
| Form guide/detail | `forms.tsx`                                                              | Family introduction, filter chips, cream description cards, medium portraits and two-by-two trait grid; 16 forms only                             |
| Recovery          | Prototype `main.tsx`                                                     | Working routes to clearing/home                                                                                                                   |
| Dialogs           | Selected `DashboardStudy`, `dashboard-panels.tsx`, `mimu-comparison.tsx` | Native modal answers, trends, compare, export and deletion backed by API data                                                                     |

Old `checkin.tsx` informs week/save/update/exit behavior only. There is no design
picker, alternate dashboard, or prototype local-storage migration in main.

The homepage keeps its scene and composition. Its subtitle now uses cream text
with a local forest fade, and Look around uses a filled forest button with a
cream border so both remain readable over the campsite.

The week chooser saves the current draft before switching to a current or past
week. Retake dates remain fixed. The questionnaire and dashboard fit the viewport
without scrolling their main panels or the document. Short landscape layouts
place statistics beside the scene and tools; phones use a compact portrait.
History, profile/settings pages, the gallery and dialogs can scroll as needed.

The latest approved flow opens optional profile setup only after the first
actual sign-in. Guests answer directly and inspect their own result, Answers,
details and Export; history tools show login prompts. Either preview login seeds
12 editable sample weeks once in the same account history, with no sample tab.
These decisions supersede the prototype's simplified local data and the earlier
profile-first guest flow.

The weekly code sits beside Mimu's name; seven overview rows show percentages.
Context meanings stay in details, while the form guide describes four-letter
forms only. Compare keeps portraits, dates, names, descriptions and context.
Answers groups numbered responses by category and separates the weekly note.
About this example adds provenance and readable explanation sections, with
technical versions collapsed.

Trends now uses one weekly line graph for seven categories, rather than the
earlier per-question response lists. Its colors are Rest `#21634A`, Feelings
`#356A8A`, Pressure `#9A4E3C`, Energy `#806A18`, Movement `#2F7773`, Food & drinks
`#76527D` and Access `#4F6470`. Every color has at least 4.67:1 contrast on cream.
Legend toggles, a week selector and a data table provide alternatives to pointer
inspection. Missing/incompatible data and sample boundaries leave line gaps.

The forest and campsite ground cover the full dashboard background. The original
ground artwork keeps its aspect ratio, covers the viewport and stays anchored to
the bottom. The character column has no separate clipped background. Portrait
and contact shadow sit together on the visible ground. Phones show the title,
name, code and a large Mimu, with results and AI in a bottom pull-up panel. The
panel supports tap, upward/downward drag, arrow keys and Escape; only its contents
scroll. The mobile header uses a compact one-line Check in action.

Results and AI always remain in one column. On short screens the four tool
buttons form a single row below Mimu in the left column, with slight foot overlap
allowed. Mimu keeps the original portrait sizing. Individual filled/bordered
button containers preserve contrast over the scene.

## Design read and reasons

A calm weekly reflection app in the approved woodland/cream language:
Energy 1 / Rhythm 2 / Motion 1.

- Forest continues the campsite identity; cream separates readable reflection content from the scene.
- Ink and mint provide readable text and the primary action accent.
- Existing DM Sans supports small labels; Fraunces supplies the reflective headings.
- Fixed frames keep the current question or reflection and primary controls visible; only history/category sidebars scroll inside them.
- The clearing and contact shadow ground the selected character; portraits are not stretched.
- Separate result and AI panels communicate their different data/status.
- Seven woodland progress shades identify question groups; inactive shades retain at least 3:1 contrast against the forest background.
- Named Lucide React icons identify category meanings and control actions; existing pixel artwork and the custom brand remain unchanged.
- Miru's pixel artwork and logo continue its identity. Hover/focus feedback is the only new motion.
- Native dialogs provide focus containment, Escape and return focus.
- Two-tone primary-action focus rings remain visible on both cream and forest surfaces; field boundaries and progress indicators meet 3:1 contrast.

Layout, spacing, colors and responsive states use Tailwind utilities. Numeric
result-bar widths and chart-series colors are data-driven inline styles. Existing homepage
registration CSS stays isolated. New routes and schemas are lazy-loaded.

The shared native scrollbar has a faded two-pixel pill that widens to eight pixels
on hover where custom scrollbar painting is supported. Firefox retains its native
thin scrollbar; forced-color modes retain system scrollbars.

The 16 existing portraits are medium builds. Thirty-two separate variants were
created with one built-in image-generation call per code/build. Targeted cleanup
removed background artifacts found during visual review. Prompts are recorded
in `demo-server/media/prompts/`, and generated source files were retained. All
48 appearances were reviewed together at display size, with separate files and
hashes.
