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
| Questionnaire     | `redesigns.tsx`, `CheckinStudy`, `/designs/checkin/focus`                | Quiet Focus adapted: horizontal choices, Previous/Not sure/Next footer, fixed question; category sidebar scrolls                                  |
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
with a soft forest background that follows each wrapped subtitle line. Look
around uses a filled forest button and cream border so both remain readable over
the campsite.
The homepage header stays fixed at the viewport top with a solid forest
background so links remain readable over every section. Its existing desktop
and mobile heights stay unchanged, and homepage anchor offsets leave clearance
below the header without shifting the hero.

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
The form guide keeps all four filter controls visible. Selected filters use mint
with ink text and an explicit light-mint hover fill. Unselected filters keep a
forest fill, cream text and visible border. Local Tailwind styles avoid the
shared current-color hover fill that previously hid selected labels. Button
dimensions stay stable and native pressed/focus semantics remain available.
Answers groups numbered responses by category and separates the weekly note.
About this example adds provenance and readable explanation sections, with
technical versions collapsed.

Trends now uses one weekly line graph for seven categories, rather than the
earlier per-question response lists. Its colors are Rest `#21634A`, Feelings
`#356A8A`, Pressure `#9A4E3C`, Energy `#806A18`, Movement `#2F7773`, Food & drinks
`#76527D` and Access `#4F6470`. Every color has at least 4.67:1 contrast on cream.
Only Rest is selected when Trends opens, reducing initial clutter. Legend toggles
add comparisons; the week readout and table follow the selected categories. The
selection persists within the open panel and resets on reopening. A week selector
and data table provide alternatives to pointer inspection. Missing/incompatible
data and sample boundaries leave line gaps.
Inactive legend labels keep full text contrast; selection uses a border and fill
so the six initially inactive controls remain readable.

The forest and campsite ground cover the full dashboard background. The original
ground artwork keeps its aspect ratio, covers the viewport and stays anchored to
the bottom. The character column has no separate clipped background. Portrait
and contact shadow sit together on the visible ground. The result header shows
Mimu's name, the weekly code aligned with the top-right info icon, and the date
range followed by its status. Phones show a large Mimu with results and AI in a
bottom pull-up panel. Tap, drag, arrow keys and Escape control the panel. Only its
contents scroll. The mobile header uses a compact one-line Check in action.

Results and AI remain in one column. On desktop the footer places Answers,
Trends, Compare and Export between the left and right actions. Each tool has a
bordered forest button with a cream icon and label. Phones show the same tools
in the pull-up panel.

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
in `server/media/prompts/`, and generated source files were retained. All
48 appearances were reviewed together at display size, with separate files and
hashes.

## Questionnaire choice and navigation decisions

The question remains a left-aligned Fraunces heading with DM Sans supporting
text. The smaller About this question pill sits below the choices and opens a
compact cream dialog on every device. Its visible pill is smaller than its 44px
hit target. The dialog provides neutral clarification, restores trigger focus,
and cancels pending automatic navigation. Its header X is the single close
control; the duplicate bottom Close action is removed.

Five unboxed pixel slimes share one horizontal row. Their short stepped dome and
eyes come from the upper half of the brand mark. Slimes and labels share a
center line.
Each has the same size and neutral expression so answers do not imply a better
body or mood. Frequency outlines progress from #719681 through #83a273,
#96aa73 and #acb87c to #c6e6a8, independently of scoring direction. Selection adds
a fill and stronger label. Native radio inputs cover each complete graphic and
label and have a distinct keyboard focus outline.

The five prompts carried over from the original Miru check-in show their
original day ranges beneath the frequency labels. These prompts ask about
waking rested, finding good moments, feeling pressure, having everyday energy
and feeling connected.

Not sure is a selectable pill beside About this question. Previous and Next
share the bottom-right action group. Next leaves skipped answers blank. Finish
records any remaining skips as Not sure. The final question shows the skip
reminder opposite the optional weekly note pill, above the navigation footer.

The bordered forest control opens week selection. The date stays on one line in
the sidebar and sits above the category selector on phones. If the selected week
already has an entry, a dialog offers to update it directly or choose another
week. A new update draft keeps the original dates and existing note and starts
with blank choices. Reset and the mobile dashboard History control are unboxed
Lucide icons with named 44px targets. Exit keeps its label and forest button,
with the Lucide exit icon before the word. Completed question segments use a
light cream inset inside their category-colored rim. The current-question
outline remains distinct. Modal action groups and submit buttons align right.

Auto-next defaults on. Its compact switch shares the row below the choices with
question help and Not sure. A 400ms delay permits corrections, and only a
successful save advances. During the 400ms delay, a slim progress fill appears
beneath the chosen option and across the primary action button; selecting a
choice plays a subtle scale pop, unselected choices dim while saving, and
question navigation uses a short directional fade/slide (all disabled under
reduced motion). Every top progress-bar segment is selectable to jump directly
to that question. Enabling Auto-next affects future selections. On the
final answer, Auto-next opens a compact confirmation dialog asking whether to
proceed or stay to review; when Auto-next is off, the final answer stays for
explicit Finish. Safe-area padding protects the phone
footer.

Mobile and coarse-pointer dropdowns share a custom anchored listbox; desktop
mouse layouts retain native selects. Dates stay native. Keyboard highlighting is
separate from selection. Escape cancels; Tab and outside focus dismiss. Lists
flip and scroll within the viewport, and stay in their owning dialog layer.
