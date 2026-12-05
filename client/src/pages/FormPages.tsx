import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { ArrowLeft, ArrowRight, Copy } from 'lucide-react';
import { useResource, useServices } from '../app/Services';
import { CategoryIcon } from '../components/ui/CategoryIcon';
import {
    Loading,
    Notice,
    Page,
    paper,
    Portrait,
    primary,
    quiet,
    secondary,
    SeatedMimu,
} from '../components/ui/primitives';
import {
    formRig,
    undecidedAlt,
    undecidedShapeName,
} from '../../../shared/presentation';
import type { MimuRig } from '../../../shared/contracts';

const FILTERS = [
    'All forms',
    'Rested',
    'Sleepy',
    'Taking it slow',
    'Still taking shape',
];
const SHAPING = 'Still taking shape';

/** Example shapes with one to four open letters. */
const OPEN_SHAPES = [
    { code: 'RPC?', caption: 'One letter is still open.' },
    { code: 'RP??', caption: 'Two letters are still open.' },
    { code: 'R???', caption: 'Three letters are still open.' },
    { code: '????', caption: 'Every letter is still open.' },
];

/** What each open letter changes, shown on its own. */
const OPEN_CUES = [
    { code: '?PCE', letter: 'Rest', cue: 'Small dot eyes' },
    { code: 'R?CE', letter: 'Feelings', cue: 'A wavy mouth' },
    { code: 'RP?E', letter: 'Pressure', cue: 'One shoulder shrugs' },
    { code: 'RPC?', letter: 'Energy', cue: 'Legs melt into a puddle' },
];

function shapeRig(code: string): MimuRig {
    return { code, build: 'medium', alt: undecidedAlt(code) };
}

function useMetFormCodes(): Set<string> {
    const { api, signedIn } = useServices();
    const [codes, setCodes] = useState<string[]>([]);
    useEffect(() => {
        if (!signedIn) {
            setCodes([]);
            return;
        }
        const controller = new AbortController();
        api.getMetForms(controller.signal)
            .then((loaded) => {
                if (!controller.signal.aborted) setCodes(loaded);
            })
            .catch(() => {
                if (!controller.signal.aborted) setCodes([]);
            });
        return () => controller.abort();
    }, [api, signedIn]);
    return new Set(codes);
}

export function FormsPage() {
    const { api } = useServices();
    const forms = useResource((signal) => api.getForms(signal), [api]);
    const metCodes = useMetFormCodes();
    const [filter, setFilter] = useState('All forms');
    const shaping = filter === SHAPING;
    const cards =
        forms.value?.filter(
            (f) =>
                filter === 'All forms' ||
                (filter === 'Rested' && f.code.startsWith('R')) ||
                (filter === 'Sleepy' && f.code.startsWith('S')) ||
                (filter === 'Taking it slow' && f.code.endsWith('D')),
        ) || [];
    return (
        <Page
            heading="Meet the Mimu forms."
            caption="A little sunny, a little sleepy, or a bit of everything. There are 16 forms to meet, and no best Mimu to earn."
        >
            <section
                className="mb-12 mt-6 grid gap-6 md:grid-cols-2"
                aria-label="The Mimu family"
            >
                <div className="self-center">
                    <a href="#all-forms" className={quiet}>
                        Look through the forms <ArrowRight className="size-4" />
                    </a>
                    <p className="mt-5 max-w-sm text-sm leading-relaxed text-chrome-muted">
                        The same blue heart. A different way of being. A form
                        reflects your past 7 days, and can change with your next
                        check-in.
                    </p>
                </div>
                <div className="flex h-48 items-end justify-center sm:h-60">
                    {['RPCE', 'RPCD', 'SPCD'].map((code) => {
                        const f = forms.value?.find((f) => f.code === code);
                        return (
                            f && (
                                <Portrait
                                    key={code}
                                    rig={formRig(f)}
                                    className="h-full w-1/3"
                                />
                            )
                        );
                    })}
                </div>
            </section>
            <section id="all-forms" aria-labelledby="gallery-title">
                <div className="flex flex-wrap items-end justify-between gap-3">
                    <h2
                        id="gallery-title"
                        className="font-display text-3xl sm:text-4xl"
                    >
                        A familiar <em className="text-mint">feeling.</em>
                    </h2>
                    <p role="status" className="text-xs">
                        {shaping
                            ? `${OPEN_SHAPES.length} shapes shown`
                            : `${cards.length} forms shown`}
                    </p>
                </div>
                <div
                    role="group"
                    aria-label="Filter Mimu forms"
                    className="my-6 flex flex-wrap gap-2"
                >
                    {FILTERS.map((label) => (
                        <button
                            key={label}
                            type="button"
                            aria-pressed={filter === label}
                            onClick={() => setFilter(label)}
                            className={
                                'inline-flex min-h-11 cursor-pointer items-center justify-center rounded-[4px] border px-4 py-2 text-xs font-medium active:translate-y-px focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cream ' +
                                (label === filter
                                    ? 'border-mint bg-mint text-ink hover:bg-mint-hover'
                                    : 'border-chrome-edge bg-forest text-cream hover:border-mint hover:bg-forest-light')
                            }
                        >
                            {label}
                        </button>
                    ))}
                </div>
                {shaping ? (
                    <ul className="grid gap-4 min-[480px]:grid-cols-2 lg:grid-cols-4">
                        {OPEN_SHAPES.map(({ code, caption }) => (
                            <li
                                key={code}
                                className={
                                    paper + ' flex h-full flex-col p-4 sm:p-5'
                                }
                            >
                                <span className="text-xs font-semibold">
                                    {code}
                                </span>
                                <Portrait
                                    rig={shapeRig(code)}
                                    animated
                                    className="my-2 h-44 w-full"
                                />
                                <h3 className="font-display text-2xl">
                                    {undecidedShapeName(code)}
                                </h3>
                                <p className="mt-3 text-sm leading-relaxed">
                                    {caption}
                                </p>
                            </li>
                        ))}
                    </ul>
                ) : forms.loading ? (
                    <Loading message="Loading the form guide…" shape="cards" />
                ) : forms.error ? (
                    <Notice error={forms.error} onRetry={forms.reload} />
                ) : (
                    <ul className="grid gap-4 min-[480px]:grid-cols-2 lg:grid-cols-4">
                        {cards.map((f) => (
                            <li key={f.code}>
                                <Link
                                    to={`/mimu-forms/${f.code.toLowerCase()}`}
                                    aria-label={`View ${f.name}`}
                                    className={
                                        paper +
                                        ' group flex h-full flex-col p-4 sm:p-5'
                                    }
                                >
                                    <span className="flex items-center justify-between gap-2 text-xs font-semibold">
                                        <span>{f.code}</span>
                                        {metCodes.has(f.code) && (
                                            <span
                                                data-met-form-tag
                                                className="rounded-full border border-paper-border bg-paper-accent px-2 py-0.5 text-[11px] font-medium text-paper-accent-ink"
                                            >
                                                You&apos;ve met this one
                                            </span>
                                        )}
                                    </span>
                                    <Portrait
                                        rig={formRig(f)}
                                        className="my-2 h-44 w-full transition-transform group-hover:-translate-y-1 motion-reduce:transform-none"
                                    />
                                    <h3 className="font-display text-2xl">
                                        {f.name}
                                    </h3>
                                    <p className="mb-5 mt-3 text-sm leading-relaxed">
                                        {f.description}
                                    </p>
                                    <span className="mt-auto inline-flex min-h-11 items-center gap-2 text-xs font-semibold underline-offset-4 group-hover:underline">
                                        View form{' '}
                                        <ArrowRight className="size-4" />
                                    </span>
                                </Link>
                            </li>
                        ))}
                    </ul>
                )}
            </section>
            <section
                id="still-taking-shape"
                aria-labelledby="still-taking-shape-title"
                className="mt-16"
            >
                <h2
                    id="still-taking-shape-title"
                    className="font-display text-3xl sm:text-4xl"
                >
                    Still <em className="text-mint">taking shape.</em>
                </h2>
                <p className="mt-4 max-w-2xl text-sm leading-relaxed text-chrome-muted">
                    When you answer Not sure, that letter stays open. Your Mimu
                    shows it as a ? in its code, turns a soft cyan and tilts its
                    head while it wonders. Nothing is missing from your
                    check-in, and the letter can settle next time.
                </p>
                <h3 className="mt-6 text-xs font-semibold uppercase tracking-wide text-chrome-muted">
                    From one open letter to all four
                </h3>
                <div
                    data-open-progression
                    className="mt-3 grid gap-4 min-[480px]:grid-cols-2 lg:grid-cols-4"
                >
                    {OPEN_SHAPES.map(({ code, caption }) => (
                        <div
                            key={code}
                            className={paper + ' flex flex-col p-4 sm:p-5'}
                        >
                            <span className="text-xs font-semibold">
                                {code}
                            </span>
                            <Portrait
                                rig={shapeRig(code)}
                                animated
                                className="my-2 h-40 w-full"
                            />
                            <p className="font-display text-xl">
                                {undecidedShapeName(code)}
                            </p>
                            <p className="mt-1 text-xs leading-relaxed text-paper-muted">
                                {caption}
                            </p>
                        </div>
                    ))}
                </div>
                <h3 className="mt-8 text-xs font-semibold uppercase tracking-wide text-chrome-muted">
                    What each open letter shows
                </h3>
                <div
                    data-open-cues
                    className="mt-3 grid gap-4 min-[480px]:grid-cols-2 lg:grid-cols-4"
                >
                    {OPEN_CUES.map(({ code, letter, cue }) => (
                        <div
                            key={code}
                            className={paper + ' flex flex-col p-4 sm:p-5'}
                        >
                            <span className="text-xs font-semibold">
                                {letter} is open: {code}
                            </span>
                            <Portrait
                                rig={shapeRig(code)}
                                animated
                                className="my-2 h-40 w-full"
                            />
                            <p className="text-sm font-semibold">{cue}</p>
                        </div>
                    ))}
                </div>
            </section>
            <section className="my-16 grid gap-6 md:grid-cols-2">
                <h2 className="font-display text-3xl leading-tight">
                    The same blue heart.
                    <br />
                    <em className="text-mint">A different way of being.</em>
                </h2>
                <div className="grid gap-4 text-sm leading-relaxed">
                    <p>
                        The four letters describe Rest, Feelings, Pressure and
                        Energy, in that order. Open or sleepy eyes, a smile or
                        soft frown, relaxed or raised shoulders, and a different
                        pace.
                    </p>
                    <p>
                        Each of the 16 forms has slender, medium and fuller
                        artwork. This guide shows medium builds. Your optional
                        measurement profile selects the build separately.
                    </p>
                    <Link
                        to="/checkin"
                        className={primary + ' justify-self-start'}
                    >
                        Start my check-in
                    </Link>
                </div>
            </section>
        </Page>
    );
}
export function FormDetailPage() {
    const { api } = useServices();
    const { code = '' } = useParams();
    const form = useResource(
        (signal) => api.getForm(code.toUpperCase(), signal),
        [api, code],
    );
    const metCodes = useMetFormCodes();
    const hasMet = Boolean(form.value && metCodes.has(form.value.code));
    const [copied, setCopied] = useState(false),
        [copyError, setCopyError] = useState(false);
    return (
        <Page heading={form.value?.name || 'Mimu form'}>
            <Link to="/mimu-forms" className={quiet + ' mt-5'}>
                <ArrowLeft className="size-4" />
                Back to all forms
            </Link>
            {form.loading ? (
                <Loading message="Loading this form…" shape="feature" />
            ) : form.error ? (
                <Notice error={form.error} onRetry={form.reload} />
            ) : (
                form.value && (
                    <div className="mt-6 grid items-center gap-8 md:grid-cols-2">
                        <div className="relative">
                            <span
                                aria-hidden="true"
                                className="absolute inset-x-[12%] bottom-[4%] h-10 rounded-[50%] bg-[#173e3b]"
                            />
                            <Portrait
                                rig={formRig(form.value)}
                                animated
                                className="relative mx-auto h-[min(56dvh,500px)] w-full max-w-sm"
                            />
                        </div>
                        <section className={paper}>
                            <p className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                                <span>
                                    {form.value.code} | Medium build shown
                                </span>
                                {hasMet && (
                                    <span
                                        data-met-form-tag
                                        className="rounded-full border border-paper-border bg-paper-accent px-2 py-0.5 text-[11px] font-medium text-paper-accent-ink"
                                    >
                                        You&apos;ve met this one
                                    </span>
                                )}
                            </p>
                            <h2 className="mt-3 font-display text-3xl">
                                {form.value.name}
                            </h2>
                            <p className="mt-4 text-sm leading-relaxed">
                                {form.value.description}
                            </p>
                            <dl className="mt-6 grid grid-cols-2 gap-4">
                                {form.value.traits.map((t, index) => (
                                    <div
                                        key={t.label}
                                        className="border-t border-paper-border pt-3 text-sm"
                                    >
                                        <dt className="mb-2 flex items-center gap-2 text-xs">
                                            <CategoryIcon
                                                id={
                                                    [
                                                        'rest',
                                                        'feelings',
                                                        'pressure',
                                                        'energy',
                                                    ][index]
                                                }
                                                className="size-4"
                                            />
                                            {t.label}
                                        </dt>
                                        <dd className="font-medium">
                                            {t.value}
                                        </dd>
                                    </div>
                                ))}
                            </dl>
                            <div className="mt-6 flex flex-wrap gap-3">
                                <Link className={primary} to="/checkin">
                                    Start my check-in
                                </Link>
                                {hasMet && (
                                    <Link
                                        className={secondary}
                                        data-try-form-outfits
                                        to={`/camp-pack?form=${encodeURIComponent(form.value.code)}`}
                                    >
                                        Try outfits on this form
                                    </Link>
                                )}
                                <button
                                    className={quiet}
                                    onClick={async () => {
                                        try {
                                            await navigator.clipboard.writeText(
                                                form.value!.code,
                                            );
                                            setCopied(true);
                                            setCopyError(false);
                                        } catch {
                                            setCopyError(true);
                                        }
                                    }}
                                >
                                    <Copy className="size-4" />
                                    {copied ? 'Code copied' : 'Copy form code'}
                                </button>
                            </div>
                            {copyError && (
                                <Notice>
                                    Select and copy the form code above.
                                </Notice>
                            )}
                        </section>
                    </div>
                )
            )}
        </Page>
    );
}
export function NotFoundPage() {
    return (
        <Page heading="This path is a little overgrown.">
            <div className="mt-7 flex flex-wrap items-center gap-8">
                <SeatedMimu className="h-64 w-48" />
                <div>
                    <p className="max-w-md text-sm leading-relaxed">
                        We could not find this page. Take a familiar path back.
                    </p>
                    <div className="mt-6 flex flex-wrap gap-3">
                        <Link className={primary} to="/dashboard">
                            Back to my clearing
                        </Link>
                        <Link className={secondary} to="/">
                            Homepage
                        </Link>
                    </div>
                </div>
            </div>
        </Page>
    );
}
