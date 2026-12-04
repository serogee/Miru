import { useEffect } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router';
import { BookOpen, ExternalLink, Info, Scale, ShieldCheck } from 'lucide-react';
import { useResource, useServices } from '../app/Services';
import {
    Header,
    Loading,
    Notice,
    SeatedMimu,
    title,
} from '../components/ui/primitives';
import clearingBanner from '../assets/images/home/clearing-base-wide.webp';

const HEALTHMEASURES_RESOURCES = [
    {
        label: 'HealthMeasures Measure Library',
        href: 'https://healthmeasures.net/select-measures/measure-library/',
        summary:
            'Official repository of PROMIS pediatric and adult short forms.',
    },
    {
        label: 'Manual Scoring Resources',
        href: 'https://healthmeasures.net/implement/scoring/manual-scoring-resources/',
        summary:
            'Official raw-sum-to-T-score conversion tables and standard errors.',
    },
    {
        label: 'Score Cut Points',
        href: 'https://healthmeasures.net/interpret-scores/score-cut-points/',
        summary:
            'Published Feb 2025 age-specific pediatric and adult interpretation bands.',
    },
    {
        label: 'Meaningful Change',
        href: 'https://healthmeasures.net/interpret-scores/meaningful-change/',
        summary:
            'Guidance on interpreting T-score differences over time (typically 2-6 points).',
    },
    {
        label: 'T-Score Maps',
        href: 'https://healthmeasures.net/interpret-scores/t-score-maps/',
        summary:
            'Visual guides linking PROMIS T-scores to everyday item response levels.',
    },
] as const;

const OFFICIAL_PROMIS_PARTS = [
    {
        title: 'Verbatim 4a short-form items & 7-day recall stems',
        detail: 'Question prompts, response options, and recall stems follow the published PROMIS Pediatric and Adult 4a PDFs, including the top-category collapse (1, 2, 3, 4, 4) on Pediatric Sleep-Related Impairment item w029c_r.',
    },
    {
        title: 'Raw-sum-to-T-score & SE lookup tables',
        detail: 'Raw sums convert directly to standardized T-scores (reference average 50, SD 10) and standard errors (SE) from the official scoring manuals. Miru evaluates Mimu letters and cut-point bands on the rounded whole-number T-score (Math.round(T)) so displayed integers always match their letter and band.',
    },
    {
        title: 'Age-specific Score Cut Points (Feb 2025)',
        detail: 'Each domain uses its own published HealthMeasures chart without borrowing adult cut points for teens: pediatric Rest uses 54 / 59 / 65, pediatric Positive Affect and Psychological Stress use 30 / 40 / 60 / 70, pediatric Fatigue uses 55 / 60 / 70, and all four adult scales use 55 / 60 / 70.',
    },
    {
        title: 'Meaningful Change & T-Score Maps guidance',
        detail: 'HealthMeasures documents meaningful change as typically 2-6 T-score points across PROMIS domains and publishes T-Score Maps to anchor scores to concrete item responses.',
    },
] as const;

const MIRU_DESIGN_CHOICES = [
    {
        title: 'T 55 / T 45 Mimu letter split (0.5 SD) on rounded T-scores',
        why: 'Symptom scales bunch near the low end (for example, a single mild answer on Adult Depression lifts T above 50). Setting the split 0.5 SD from average (T 55 on higher-is-more-strain scales, T 45 on Positive Affect) keeps minor variation from flipping a Mimu letter, and evaluating both the letter and official cut-point band on Math.round(T) keeps displayed whole numbers consistent with the labels shown.',
    },
    {
        title: '"Near the cut" 1-SE cue in Result Details',
        why: 'Four-item short forms carry an SE of roughly 2.3 to 6.0 T points. When an unrounded T-score falls within 1 SE of the letter split (|T - cut| <= SE), Result Details adds a quiet "Near the cut" cue so you know a small wobble could cross the line, without adding noise to the overview or Mimu.',
    },
    {
        title: 'Daily check-ins with 7-day recall and dotted > 7-day trend gaps',
        why: 'You can check in on any day as an independent snapshot of your past 7 days, with no streaks or catch-up pressure. Only today’s local entry can be updated while past entries stay locked and deletable. Trends plot only days with an entry on a real date axis and draw dotted lines across gaps longer than 7 days to show those days were not recorded.',
    },
    {
        title: '4-point likely-shift cutoff',
        why: 'Four T-score points sits in the middle of HealthMeasures’ 2-6 point meaningful-change range while accounting for the ~3-5 point standard error of 4-item short forms, so Compare frames 4+ point shifts gently as "likely a real shift" rather than a certainty.',
    },
    {
        title: '7-day comparison rule',
        why: 'PROMIS 4a items ask about the past 7 days. Comparing entries fewer than 7 days apart overlaps most of the same recall window and turns daily wobble into noise, so Compare defaults to the most recent same-release entry at least 7 days apart and shows shift notes only when entries are at least 7 days apart.',
    },
    {
        title: 'Cut points shown only in Result Details & exports',
        why: 'Clinical words such as "Moderate" or "Severe" feel heavy on an everyday reflection overview or beside Mimu, especially for teens. Official bands are stored for every domain with a published chart, but kept inside Result Details and exports when you choose to view them.',
    },
    {
        title: 'Miru-original everyday context with hidden percentages',
        why: 'Keeping Movement, Food & drinks, and Access as Miru-original 7-day prompts preserves symmetry between teen and adult forms and presents everyday context as plain-English cues rather than graded scores.',
    },
    {
        title: 'Age-matched routing (13-17 vs. 18+) & unsaved guest age gate',
        why: 'Routing by age pairs each respondent with age-validated PROMIS forms while letting guests open a check-in without storing their age.',
    },
] as const;

export function ReferencesPage() {
    const { api, account } = useServices();
    const location = useLocation();
    const [params] = useSearchParams();
    const releaseId = params.get('release')?.trim() || undefined;
    const data = useResource(
        (signal) => api.getReferences(signal, releaseId),
        [api, releaseId],
    );
    const theme = account?.preferences.theme ?? 'light';
    const isDark = theme === 'dark';

    useEffect(() => {
        if (!data.value || !location.hash) return;
        const id = decodeURIComponent(location.hash.slice(1));
        if (!id) return;
        const target = document.getElementById(id);
        if (target && typeof target.scrollIntoView === 'function') {
            target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
    }, [data.value, location.hash]);

    const cardSurface = isDark
        ? 'border-[#496b60] bg-[#0d373b] text-cream'
        : 'border-[#b6c59b] bg-cream text-ink';
    const mutedText = isDark ? 'text-[#c4d7c7]' : 'text-[#385247]';
    const valueText = isDark ? 'text-cream' : 'text-ink';
    const chipSurface = isDark
        ? 'border-[#496b60] bg-[#124347] text-[#d6e6d3]'
        : 'border-[#c6d3ae] bg-[#e8edd9] text-[#385247]';

    return (
        <>
            <Header />
            <main
                id="main"
                tabIndex={-1}
                data-references-theme={theme}
                className="mx-auto w-full max-w-[1000px] px-5 py-8 sm:px-8 sm:py-11"
            >
                <section
                    aria-label="References and scoring overview"
                    className="grid items-start gap-8 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]"
                >
                    <div>
                        <span className="inline-flex items-center gap-2 rounded-full border border-[#496b60] bg-[#0d373b] px-3 py-1 font-mono text-xs text-mint">
                            <span
                                aria-hidden="true"
                                className="size-2 rounded-full bg-mint"
                            />
                            // miru / references
                        </span>
                        <h1 className={title + ' mt-3.5'}>
                            References &amp; scoring.
                        </h1>
                        <p className="mt-4 text-sm leading-relaxed text-[#d6e6d3]">
                            Miru is a personal weekly reflection tool, not a
                            medical or diagnostic service. Every weekly
                            reflection records the exact questionnaire release
                            and scoring method used when you completed it.
                        </p>
                        {releaseId ? (
                            <p
                                data-selected-release
                                className="mt-3 text-sm leading-relaxed text-[#c4d7c7]"
                            >
                                This page lists the instruments, scoring
                                manuals, rights-holder notices, and reflection
                                thresholds for the questionnaire release{' '}
                                <span className="font-mono text-cream">
                                    {releaseId}
                                </span>
                                .{' '}
                                <Link
                                    to="/references"
                                    className="text-mint underline underline-offset-4"
                                >
                                    See the current references
                                </Link>
                            </p>
                        ) : (
                            <p className="mt-3 text-sm leading-relaxed text-[#c4d7c7]">
                                This page lists the instruments, scoring
                                manuals, rights-holder notices, and reflection
                                thresholds currently active in Miru.
                            </p>
                        )}
                        <div className="mt-5 flex flex-wrap gap-2.5 text-xs">
                            <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#496b60] bg-[#0d373b] px-3 py-1.5 text-[#d6e6d3]">
                                <BookOpen
                                    className="size-4 shrink-0 text-mint"
                                    aria-hidden="true"
                                />
                                Versioned Releases
                            </span>
                            <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#496b60] bg-[#0d373b] px-3 py-1.5 text-[#d6e6d3]">
                                <Scale
                                    className="size-4 shrink-0 text-mint"
                                    aria-hidden="true"
                                />
                                T 55 / T 45 Reflection Cut
                            </span>
                            <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#496b60] bg-[#0d373b] px-3 py-1.5 text-[#d6e6d3]">
                                <ShieldCheck
                                    className="size-4 shrink-0 text-mint"
                                    aria-hidden="true"
                                />
                                Non-clinical Tool
                            </span>
                        </div>
                    </div>

                    <aside
                        className={`overflow-hidden rounded-xl border shadow-lg ${cardSurface}`}
                    >
                        <div
                            className={`relative h-44 overflow-hidden border-b bg-[#07282c] ${
                                isDark ? 'border-[#496b60]' : 'border-[#b6c59b]'
                            }`}
                        >
                            <img
                                src={clearingBanner}
                                alt=""
                                className="h-full w-full object-cover object-center opacity-85"
                            />
                            <div
                                aria-hidden="true"
                                className="absolute inset-0 bg-gradient-to-t from-[#07282c]/90 via-[#07282c]/20 to-transparent"
                            />
                            <span className="absolute left-3 top-3 rounded border border-[#496b60] bg-[#092f33]/90 px-2 py-0.5 font-mono text-xs font-medium text-mint">
                                SCORING GUIDE
                            </span>
                            <div className="absolute bottom-2 right-4">
                                <SeatedMimu className="h-28 w-auto drop-shadow-[0_6px_10px_rgba(0,0,0,0.5)]" />
                            </div>
                            <p className="absolute bottom-3 left-3 font-display text-lg text-cream">
                                Sources &amp; Math
                            </p>
                        </div>
                        <div className="p-4 sm:p-5">
                            <div
                                className={`flex items-center justify-between border-b pb-2.5 ${
                                    isDark
                                        ? 'border-[#496b60]/80'
                                        : 'border-[#b6c59b]/80'
                                }`}
                            >
                                <span
                                    className={`font-mono text-xs font-semibold uppercase tracking-wider ${
                                        isDark ? 'text-mint' : 'text-[#2d6254]'
                                    }`}
                                >
                                    {releaseId
                                        ? 'Selected Setup'
                                        : 'Active Setup'}
                                </span>
                                <span
                                    className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                                        isDark
                                            ? 'bg-[#124347] text-mint'
                                            : 'bg-[#e3edda] text-[#264b3f]'
                                    }`}
                                >
                                    {data.value?.mode === 'pair'
                                        ? 'Age-matched pair'
                                        : 'Single release'}
                                </span>
                            </div>
                            <dl className="mt-3 grid gap-2 text-xs">
                                <div className="flex items-center justify-between gap-3">
                                    <dt className={mutedText}>
                                        Reference average
                                    </dt>
                                    <dd
                                        className={`font-semibold ${valueText}`}
                                    >
                                        T 50 (SD 10)
                                    </dd>
                                </div>
                                <div className="flex items-center justify-between gap-3">
                                    <dt className={mutedText}>
                                        Miru letter split
                                    </dt>
                                    <dd
                                        className={`font-semibold ${valueText}`}
                                    >
                                        T 55 / T 45 (0.5 SD)
                                    </dd>
                                </div>
                                <div className="flex items-center justify-between gap-3">
                                    <dt className={mutedText}>
                                        Likely-shift rule
                                    </dt>
                                    <dd
                                        className={`font-semibold ${valueText}`}
                                    >
                                        4+ T points (&gt;= 7 days apart)
                                    </dd>
                                </div>
                                <div className="flex items-center justify-between gap-3">
                                    <dt className={mutedText}>
                                        Weekly context
                                    </dt>
                                    <dd
                                        className={`font-semibold ${valueText}`}
                                    >
                                        Miru-original labels
                                    </dd>
                                </div>
                                <div className="flex items-center justify-between gap-3">
                                    <dt className={mutedText}>Artwork build</dt>
                                    <dd
                                        className={`font-semibold ${valueText}`}
                                    >
                                        WHO 2007 (13-17) / Default
                                    </dd>
                                </div>
                            </dl>
                        </div>
                    </aside>
                </section>

                <section
                    className="mt-11"
                    aria-labelledby="instruments-heading"
                >
                    <div>
                        <p className="font-mono text-xs uppercase tracking-wider text-mint">
                            {releaseId
                                ? '// SELECTED QUESTIONNAIRE SOURCES'
                                : '// ACTIVE QUESTIONNAIRE SOURCES'}
                        </p>
                        <h2
                            id="instruments-heading"
                            className="mt-0.5 font-display text-2xl tracking-[-0.03em] text-cream"
                        >
                            Instruments &amp; attributions
                        </h2>
                    </div>

                    {data.loading ? (
                        <div className="mt-4">
                            <Loading message="Loading references…" />
                        </div>
                    ) : data.error ? (
                        <div className="mt-4">
                            <Notice error={data.error} onRetry={data.reload} />
                        </div>
                    ) : data.value ? (
                        <div className="mt-5 grid gap-8">
                            {data.value.groups.map((group) => (
                                <div
                                    key={group.releaseId}
                                    data-reference-group={group.releaseId}
                                    className="grid gap-4"
                                >
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div>
                                            <h3 className="font-display text-xl text-cream">
                                                {group.label}
                                            </h3>
                                            <p className="mt-0.5 font-mono text-xs text-[#c4d7c7]">
                                                Release: {group.releaseId}
                                            </p>
                                        </div>
                                        {group.ageRange && (
                                            <span className="rounded-full border border-[#496b60] bg-[#0d373b] px-3 py-1 text-xs font-medium text-mint">
                                                Ages {group.ageRange}
                                            </span>
                                        )}
                                    </div>

                                    {(group.placeholder || group.notice) && (
                                        <div
                                            role="note"
                                            data-placeholder-notice
                                            className={`flex items-start gap-3 rounded-xl border p-4 text-xs leading-relaxed ${
                                                isDark
                                                    ? 'border-[#8fa57e] bg-[#104246] text-cream'
                                                    : 'border-[#9db494] bg-[#eaf0dc] text-ink'
                                            }`}
                                        >
                                            <Info
                                                className="mt-0.5 size-4 shrink-0 text-[#2d6254]"
                                                aria-hidden="true"
                                            />
                                            <p>
                                                {group.notice ||
                                                    'This release uses placeholder preview questions while licensed instrument permissions are pending.'}
                                            </p>
                                        </div>
                                    )}

                                    {group.entries.length === 0 ? (
                                        <article
                                            className={`rounded-xl border p-5 text-xs leading-relaxed ${cardSurface}`}
                                        >
                                            <p className={mutedText}>
                                                No separate instrument citations
                                                are listed for this release yet.
                                            </p>
                                            <p className={`mt-2 ${mutedText}`}>
                                                {group.disclosure}
                                            </p>
                                        </article>
                                    ) : (
                                        <div className="grid gap-4 md:grid-cols-2">
                                            {group.entries.map((entry) => (
                                                <article
                                                    key={entry.id}
                                                    id={entry.id}
                                                    data-reference-entry={
                                                        entry.id
                                                    }
                                                    className={`flex scroll-mt-24 flex-col gap-3 rounded-xl border p-5 shadow-sm ${cardSurface}`}
                                                >
                                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                                        <span
                                                            className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${chipSurface}`}
                                                        >
                                                            {entry.domain}
                                                        </span>
                                                        <div className="flex flex-wrap gap-1.5">
                                                            {entry.ageRange && (
                                                                <span
                                                                    className={`rounded-full border px-2 py-0.5 font-mono text-[11px] ${chipSurface}`}
                                                                >
                                                                    Ages{' '}
                                                                    {
                                                                        entry.ageRange
                                                                    }
                                                                </span>
                                                            )}
                                                            {entry.version && (
                                                                <span
                                                                    className={`rounded-full border px-2 py-0.5 font-mono text-[11px] ${chipSurface}`}
                                                                >
                                                                    {
                                                                        entry.version
                                                                    }
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>

                                                    <h4 className="text-sm font-semibold leading-snug">
                                                        {entry.title}
                                                    </h4>

                                                    <dl className="grid gap-1.5 text-xs">
                                                        {entry.recallWindow && (
                                                            <div>
                                                                <dt
                                                                    className={`inline font-medium ${valueText}`}
                                                                >
                                                                    Recall
                                                                    window:{' '}
                                                                </dt>
                                                                <dd
                                                                    className={`inline ${mutedText}`}
                                                                >
                                                                    {
                                                                        entry.recallWindow
                                                                    }
                                                                </dd>
                                                            </div>
                                                        )}
                                                        {entry.tableSource && (
                                                            <div>
                                                                <dt
                                                                    className={`inline font-medium ${valueText}`}
                                                                >
                                                                    Scoring
                                                                    table:{' '}
                                                                </dt>
                                                                <dd
                                                                    className={`inline ${mutedText}`}
                                                                >
                                                                    {
                                                                        entry.tableSource
                                                                    }
                                                                </dd>
                                                            </div>
                                                        )}
                                                    </dl>

                                                    {entry.notes && (
                                                        <p
                                                            className={`text-xs leading-relaxed ${mutedText}`}
                                                        >
                                                            {entry.notes}
                                                        </p>
                                                    )}

                                                    <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-current/15 pt-3 text-[11px]">
                                                        <span
                                                            className={
                                                                mutedText
                                                            }
                                                        >
                                                            {entry.copyright}
                                                        </span>
                                                        {entry.url && (
                                                            <a
                                                                href={entry.url}
                                                                target="_blank"
                                                                rel="noreferrer"
                                                                className={`inline-flex items-center gap-1 font-medium underline underline-offset-4 ${
                                                                    isDark
                                                                        ? 'text-mint'
                                                                        : 'text-[#2d6254]'
                                                                }`}
                                                            >
                                                                Source
                                                                <ExternalLink
                                                                    className="size-3"
                                                                    aria-hidden="true"
                                                                />
                                                            </a>
                                                        )}
                                                    </div>
                                                </article>
                                            ))}
                                        </div>
                                    )}

                                    {group.scoringNotes.length > 0 && (
                                        <ul className="grid gap-1.5 pl-5 text-xs leading-relaxed text-[#c4d7c7] list-disc">
                                            {group.scoringNotes.map(
                                                (note, index) => (
                                                    <li key={index}>{note}</li>
                                                ),
                                            )}
                                        </ul>
                                    )}
                                </div>
                            ))}
                        </div>
                    ) : null}
                </section>

                <section className="mt-11" aria-labelledby="scoring-heading">
                    <div>
                        <p className="font-mono text-xs uppercase tracking-wider text-mint">
                            // HOW MIRU SCORES
                        </p>
                        <h2
                            id="scoring-heading"
                            className="mt-0.5 font-display text-2xl tracking-[-0.03em] text-cream"
                        >
                            T-scores, Mimu letters &amp; weekly context
                        </h2>
                    </div>

                    <div className="mt-4 grid gap-4 md:grid-cols-2">
                        <article
                            className={`rounded-xl border border-t-4 p-5 shadow-sm ${cardSurface} ${
                                isDark ? 'border-t-mint' : 'border-t-[#2d6254]'
                            }`}
                        >
                            <h3 className="text-sm font-semibold">
                                T-scores &amp; Miru’s 55 / 45 letter cut
                            </h3>
                            <p
                                className={`mt-2 text-xs leading-relaxed ${mutedText}`}
                            >
                                Standardized T-scores place the reference
                                population average at T 50 with a standard
                                deviation of 10. To assign Mimu’s four-letter
                                form code, Miru uses its own 0.5 SD reflection
                                threshold: T 55 for higher-is-more-strain
                                scales, and T 45 for higher-is-better Positive
                                Affect.
                            </p>
                            <p
                                className={`mt-2 text-xs leading-relaxed ${mutedText}`}
                            >
                                This 55 / 45 split is Miru’s own reflection
                                threshold rather than a clinical cut-off.
                                Official age-specific HealthMeasures cut-point
                                bands are stored for every domain with a
                                published chart and shown only in Result Details
                                and exports, never on the overview or Mimu.
                            </p>
                        </article>

                        <article
                            className={`rounded-xl border border-t-4 p-5 shadow-sm ${cardSurface} ${
                                isDark ? 'border-t-mint' : 'border-t-[#2d6254]'
                            }`}
                        >
                            <h3 className="text-sm font-semibold">
                                Teen (13-17) vs. Adult (18+) constructs
                            </h3>
                            <p
                                className={`mt-2 text-xs leading-relaxed ${mutedText}`}
                            >
                                When age-matched releases are active, two
                                domains measure age-appropriate constructs. On
                                the pediatric form (13-17), Feelings measures
                                Positive Affect (higher T-score means more
                                positive mood, mapping to P at T 45 or above)
                                and Pressure measures Psychological Stress
                                Experiences.
                            </p>
                            <p
                                className={`mt-2 text-xs leading-relaxed ${mutedText}`}
                            >
                                On the adult form (18+), Feelings measures
                                Emotional Distress-Depression (inverted so
                                scores below T 55 map to P and scores at or
                                above T 55 map to L) and Pressure measures
                                Emotional Distress-Anxiety.
                            </p>
                        </article>

                        <article
                            className={`rounded-xl border p-5 shadow-sm ${cardSurface}`}
                        >
                            <h3 className="text-sm font-semibold">
                                Miru-original weekly context
                            </h3>
                            <p
                                className={`mt-2 text-xs leading-relaxed ${mutedText}`}
                            >
                                Movement, Food &amp; drinks, and Access are
                                Miru-original weekly reflection prompts. They
                                add everyday context beside your Mimu form
                                without changing the four-letter form code or
                                artwork build. On current releases they display
                                as plain-English labels rather than numeric
                                percentages.
                            </p>
                        </article>

                        <article
                            className={`rounded-xl border p-5 shadow-sm ${cardSurface}`}
                        >
                            <h3 className="text-sm font-semibold">
                                Artwork build (WHO 2007 BMI-for-age)
                            </h3>
                            <p
                                className={`mt-2 text-xs leading-relaxed ${mutedText}`}
                            >
                                For ages{' '}
                                {data.value
                                    ? `${data.value.bodyReference.supportedAgeYears[0]}-${data.value.bodyReference.supportedAgeYears[1]}`
                                    : '13-17'}
                                , optional height, weight, date of birth, and
                                reference sex map to Mimu’s artwork build using{' '}
                                {data.value
                                    ? data.value.bodyReference.version
                                    : 'WHO 2007 BMI-for-age reference tables'}
                                . Ages 18+ or profiles without measurements use
                                the default medium build.
                            </p>
                            {data.value?.bodyReference.source && (
                                <a
                                    href={data.value.bodyReference.source}
                                    target="_blank"
                                    rel="noreferrer"
                                    className={`mt-2 inline-flex items-center gap-1 text-xs font-medium underline underline-offset-4 ${
                                        isDark ? 'text-mint' : 'text-[#2d6254]'
                                    }`}
                                >
                                    WHO reference source
                                    <ExternalLink
                                        className="size-3"
                                        aria-hidden="true"
                                    />
                                </a>
                            )}
                        </article>
                    </div>
                </section>

                <section
                    className="mt-11"
                    aria-labelledby="boundary-heading"
                    data-methodology-boundary
                >
                    <div>
                        <p className="font-mono text-xs uppercase tracking-wider text-mint">
                            // OFFICIAL PROMIS VS. MIRU CHOICES
                        </p>
                        <h2
                            id="boundary-heading"
                            className="mt-0.5 font-display text-2xl tracking-[-0.03em] text-cream"
                        >
                            Where official PROMIS ends &amp; Miru begins
                        </h2>
                        <p className="mt-2 max-w-3xl text-xs leading-relaxed text-[#c4d7c7]">
                            To make evaluation clear for readers and reviewers,
                            Miru separates published HealthMeasures / PROMIS
                            standards from Miru’s own reflection design choices
                            and documents why each choice was made.
                        </p>
                    </div>

                    <div className="mt-4 grid gap-4 lg:grid-cols-2">
                        <article
                            data-boundary-group="official-promis"
                            className={`rounded-xl border border-t-4 p-5 shadow-sm ${cardSurface} ${
                                isDark ? 'border-t-mint' : 'border-t-[#2d6254]'
                            }`}
                        >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <h3 className="text-sm font-semibold">
                                    Official PROMIS / HealthMeasures
                                </h3>
                                <span
                                    className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold ${chipSurface}`}
                                >
                                    Published standard
                                </span>
                            </div>
                            <dl className="mt-3 grid gap-3 text-xs leading-relaxed">
                                {OFFICIAL_PROMIS_PARTS.map((item) => (
                                    <div key={item.title}>
                                        <dt
                                            className={`font-semibold ${valueText}`}
                                        >
                                            {item.title}
                                        </dt>
                                        <dd className={`mt-0.5 ${mutedText}`}>
                                            {item.detail}
                                        </dd>
                                    </div>
                                ))}
                            </dl>
                        </article>

                        <article
                            data-boundary-group="miru-choices"
                            className={`rounded-xl border border-t-4 p-5 shadow-sm ${cardSurface} ${
                                isDark
                                    ? 'border-t-[#c6e6a8]'
                                    : 'border-t-[#6e8a62]'
                            }`}
                        >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <h3 className="text-sm font-semibold">
                                    Miru’s own design choices (and why)
                                </h3>
                                <span
                                    className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold ${chipSurface}`}
                                >
                                    Miru choice
                                </span>
                            </div>
                            <dl className="mt-3 grid gap-3 text-xs leading-relaxed">
                                {MIRU_DESIGN_CHOICES.map((item) => (
                                    <div key={item.title}>
                                        <dt
                                            className={`font-semibold ${valueText}`}
                                        >
                                            {item.title}
                                        </dt>
                                        <dd className={`mt-0.5 ${mutedText}`}>
                                            <span
                                                className={`font-medium ${valueText}`}
                                            >
                                                Why:{' '}
                                            </span>
                                            {item.why}
                                        </dd>
                                    </div>
                                ))}
                            </dl>
                        </article>
                    </div>
                </section>

                <section
                    className="mt-11"
                    aria-labelledby="healthmeasures-resources-heading"
                    data-healthmeasures-resources
                >
                    <div>
                        <p className="font-mono text-xs uppercase tracking-wider text-mint">
                            // HEALTHMEASURES RESOURCES &amp; PERMISSION
                        </p>
                        <h2
                            id="healthmeasures-resources-heading"
                            className="mt-0.5 font-display text-2xl tracking-[-0.03em] text-cream"
                        >
                            Official manuals, cut points &amp; attribution
                        </h2>
                    </div>

                    <div
                        role="note"
                        data-permission-note
                        className={`mt-4 flex items-start gap-3 rounded-xl border p-4 text-xs leading-relaxed ${
                            isDark
                                ? 'border-[#8fa57e] bg-[#104246] text-cream'
                                : 'border-[#9db494] bg-[#eaf0dc] text-ink'
                        }`}
                    >
                        <ShieldCheck
                            className={`mt-0.5 size-4 shrink-0 ${
                                isDark ? 'text-mint' : 'text-[#2d6254]'
                            }`}
                            aria-hidden="true"
                        />
                        <p>
                            PROMIS short forms and scoring manuals are used in
                            Miru under written confirmation from HealthMeasures
                            Support (4 Dec 2026) for non-commercial use,
                            including academic demonstration. If Miru is ever
                            commercialized, HealthMeasures Electronic
                            Administration Permission (HEAP) licensing applies.
                        </p>
                    </div>

                    <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {HEALTHMEASURES_RESOURCES.map((resource) => (
                            <a
                                key={resource.href}
                                href={resource.href}
                                target="_blank"
                                rel="noreferrer"
                                className={`group flex flex-col justify-between gap-2 rounded-xl border p-4 text-xs shadow-sm transition-colors ${cardSurface}`}
                            >
                                <div>
                                    <span className="flex items-center justify-between gap-2 font-semibold">
                                        <span>{resource.label}</span>
                                        <ExternalLink
                                            className={`size-3.5 shrink-0 ${
                                                isDark
                                                    ? 'text-mint'
                                                    : 'text-[#2d6254]'
                                            }`}
                                            aria-hidden="true"
                                        />
                                    </span>
                                    <p
                                        className={`mt-1.5 leading-relaxed ${mutedText}`}
                                    >
                                        {resource.summary}
                                    </p>
                                </div>
                            </a>
                        ))}
                    </div>
                </section>

                <footer className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-[#496b60]/70 pt-5 text-xs text-[#c4d7c7]">
                    <span>
                        Made with care for quieter weeks by{' '}
                        <strong className="font-semibold text-cream">
                            miru.
                        </strong>
                    </span>
                    <nav
                        className="flex flex-wrap gap-5"
                        aria-label="References page links"
                    >
                        <Link
                            to="/about"
                            className="inline-flex min-h-11 items-center underline-offset-4 hover:text-cream hover:underline"
                        >
                            About
                        </Link>
                        <Link
                            to="/privacy"
                            className="inline-flex min-h-11 items-center text-mint underline underline-offset-4"
                        >
                            Privacy
                        </Link>
                        <Link
                            to="/contact"
                            className="inline-flex min-h-11 items-center underline-offset-4 hover:text-cream hover:underline"
                        >
                            Contact
                        </Link>
                        <Link
                            to="/"
                            className="inline-flex min-h-11 items-center underline-offset-4 hover:text-cream hover:underline"
                        >
                            Back to Miru
                        </Link>
                    </nav>
                </footer>
            </main>
        </>
    );
}
