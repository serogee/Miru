import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import {
    CalendarCheck2,
    Check,
    Cookie,
    Database,
    ShieldCheck,
    SlidersHorizontal,
    Sparkles,
    Trash2,
    UserRound,
    X,
} from 'lucide-react';
import { useServices } from '../app/Services';
import { useResolvedTheme } from '../lib/theme';
import {
    Header,
    primary,
    quiet,
    SeatedMimu,
    title,
} from '../components/ui/primitives';

const SECTIONS = [
    { id: 'summary', label: '1. The short version' },
    { id: 'saved-data', label: '2. What Miru saves' },
    { id: 'mimu-ai', label: '3. What Mimu AI sees' },
    { id: 'browser-storage', label: '4. Browser storage & cookies' },
    { id: 'your-controls', label: '5. Your controls & exports' },
] as const;

type SectionId = (typeof SECTIONS)[number]['id'];

const SAVED_ITEMS = [
    {
        icon: CalendarCheck2,
        title: 'Check-ins & temporary drafts',
        detail: 'Your 28 check-in answers, optional check-in note, and calculated Mimu result. Unfinished drafts are kept temporarily with an expiration time until saved or cleared.',
    },
    {
        icon: UserRound,
        title: 'Optional profile details',
        detail: 'Display name, date of birth, reference sex, height, and weight. Date of birth and measurements are used only to personalize Mimu’s build and under-18 AI safety rules. They never appear in results or exports.',
    },
    {
        icon: SlidersHorizontal,
        title: 'Preferences',
        detail: 'Your chosen week start day, reduced motion toggle, auto-advance toggle, theme choice, Mimu body shape, daily reminder settings, and Clearing Pulse sharing preference.',
    },
] as const;

const SENT_TO_AI = [
    'Mimu form code & context letters',
    'Coarse bands (low / mid / high)',
    'An under-18 safety flag & messages you type in chat',
] as const;

const NEVER_SENT_TO_AI = [
    'Name, email, or user ID',
    'Date of birth, height, weight, or BMI',
    'Your check-in notes',
] as const;

export function PrivacyPage() {
    const { isDemo, account } = useServices();
    const theme = useResolvedTheme(account?.preferences.theme);
    const [activeId, setActiveId] = useState<SectionId>('summary');

    useEffect(() => {
        if (typeof IntersectionObserver !== 'function') return;
        const elements = SECTIONS.map((section) =>
            document.getElementById(section.id),
        ).filter((node): node is HTMLElement => node !== null);
        if (!elements.length) return;

        const observer = new IntersectionObserver(
            (entries) => {
                const visible = entries
                    .filter((entry) => entry.isIntersecting)
                    .sort(
                        (a, b) =>
                            a.boundingClientRect.top - b.boundingClientRect.top,
                    )[0];
                if (visible?.target.id) {
                    setActiveId(visible.target.id as SectionId);
                }
            },
            { rootMargin: '-18% 0px -65% 0px', threshold: 0 },
        );
        for (const element of elements) observer.observe(element);
        return () => observer.disconnect();
    }, []);

    const sectionCardClass = 'scroll-mt-28 p-5 sm:p-8';
    const headingClass =
        'font-display text-2xl tracking-[-0.03em] text-paper-ink';
    const sectionIconClass = 'size-5 shrink-0 text-paper-accent-ink';
    const bodyMutedClass = 'mt-3 text-sm leading-relaxed text-paper-muted';

    return (
        <>
            <Header />
            <main
                id="main"
                tabIndex={-1}
                data-privacy-theme={theme}
                className="mx-auto w-full max-w-[1060px] px-5 py-8 sm:px-8 sm:py-12"
            >
                <section
                    aria-label="Privacy overview"
                    className="flex items-start justify-between gap-4 sm:gap-8"
                >
                    <div className="min-w-0 flex-1">
                        <span className="inline-flex items-center gap-2 rounded-full border border-chrome-border bg-chrome-raised px-3 py-1 text-xs font-medium text-chrome-soft">
                            <span
                                aria-hidden="true"
                                className="size-2 rounded-full bg-mint"
                            />
                            {isDemo ? 'Demo mode' : 'Live account mode'}
                        </span>
                        <h1 className={title + ' mt-3'}>
                            {isDemo
                                ? 'About your demo data.'
                                : 'About your data.'}
                        </h1>
                        <p className="mt-3 max-w-xl text-sm leading-relaxed text-chrome-muted">
                            Plain words on what Miru keeps, what Mimu AI sees,
                            and how you stay in control.
                        </p>
                    </div>
                    <SeatedMimu className="h-24 w-24 shrink-0 sm:h-32 sm:w-32 md:h-36 md:w-36" />
                </section>

                <div
                    aria-label="Privacy highlights"
                    className="mt-5 grid gap-3 text-xs text-cream sm:grid-cols-3"
                >
                    <div className="flex h-full items-center gap-2.5 rounded-xl border border-chrome-border bg-chrome-raised px-4 py-3.5">
                        <ShieldCheck
                            className="size-4 shrink-0 text-mint"
                            aria-hidden="true"
                        />
                        <span>No ads or tracking scripts</span>
                    </div>
                    <div className="flex h-full items-center gap-2.5 rounded-xl border border-chrome-border bg-chrome-raised px-4 py-3.5">
                        <Sparkles
                            className="size-4 shrink-0 text-mint"
                            aria-hidden="true"
                        />
                        <span>
                            AI never sees your name, DOB, or measurements
                        </span>
                    </div>
                    <div className="flex h-full items-center gap-2.5 rounded-xl border border-chrome-border bg-chrome-raised px-4 py-3.5">
                        <Trash2
                            className="size-4 shrink-0 text-mint"
                            aria-hidden="true"
                        />
                        <span>Export or clear your data anytime</span>
                    </div>
                </div>

                <nav
                    aria-label="Jump to section"
                    className="mt-6 flex gap-2 overflow-x-auto pb-1 lg:hidden"
                >
                    {SECTIONS.map((section) => {
                        const active = activeId === section.id;
                        return (
                            <a
                                key={section.id}
                                href={`#${section.id}`}
                                onClick={() => setActiveId(section.id)}
                                className={`inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-full border px-3.5 py-2 text-xs font-medium transition-colors ${
                                    active
                                        ? 'border-mint bg-mint text-ink'
                                        : 'border-chrome-border bg-chrome-raised text-chrome-soft hover:border-mint hover:text-cream'
                                }`}
                            >
                                {section.label}
                            </a>
                        );
                    })}
                </nav>

                <div className="mt-6 grid items-start gap-8 lg:mt-8 lg:grid-cols-[210px_minmax(0,1fr)]">
                    <aside className="hidden lg:sticky lg:top-[114px] lg:block">
                        <nav aria-label="On this page">
                            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-chrome-muted">
                                On this page
                            </p>
                            <ul className="grid gap-1">
                                {SECTIONS.map((section) => {
                                    const active = activeId === section.id;
                                    return (
                                        <li key={section.id}>
                                            <a
                                                href={`#${section.id}`}
                                                onClick={() =>
                                                    setActiveId(section.id)
                                                }
                                                className={`block border-l-2 py-2 pl-3 text-xs leading-snug transition-colors ${
                                                    active
                                                        ? 'border-mint font-semibold text-cream'
                                                        : 'border-chrome-border text-chrome-muted hover:border-chrome-edge hover:text-cream'
                                                }`}
                                            >
                                                {section.label}
                                            </a>
                                        </li>
                                    );
                                })}
                            </ul>
                        </nav>
                        <div className="mt-6 rounded-xl border border-chrome-border bg-chrome-raised p-4">
                            <p className="text-xs font-semibold text-cream">
                                Quick actions
                            </p>
                            <div className="mt-2 grid gap-1">
                                <Link
                                    className="inline-flex min-h-11 items-center text-xs text-mint underline-offset-4 hover:underline"
                                    to="/account-settings"
                                >
                                    Account settings
                                </Link>
                                <Link
                                    className="inline-flex min-h-11 items-center text-xs text-chrome-muted underline-offset-4 hover:text-cream hover:underline"
                                    to="/"
                                >
                                    Back to Miru
                                </Link>
                            </div>
                        </div>
                    </aside>

                    <article className="divide-y divide-paper-border/70 rounded-xl border border-paper-border bg-paper text-paper-ink shadow-sm">
                        <section
                            id="summary"
                            aria-labelledby="heading-summary"
                            className={sectionCardClass}
                        >
                            <h2 id="heading-summary" className={headingClass}>
                                1. The short version
                            </h2>
                            <p className={bodyMutedClass}>
                                {isDemo
                                    ? 'You are viewing the local development demo of Miru. It works without external login credentials and keeps demo data on this demo server.'
                                    : 'Miru is a personal reflection space, not a medical service or health record. We only store what is needed to save your check-ins and preferences.'}
                            </p>
                            <ul className="mt-4 grid gap-2 text-sm leading-relaxed text-paper-ink">
                                <li className="flex items-start gap-2.5">
                                    <Check
                                        className="mt-0.5 size-4 shrink-0 text-paper-accent-ink"
                                        aria-hidden="true"
                                    />
                                    <span>
                                        You can answer the check-in and view
                                        your Mimu form as a guest without
                                        signing in.
                                    </span>
                                </li>
                                <li className="flex items-start gap-2.5">
                                    <Check
                                        className="mt-0.5 size-4 shrink-0 text-paper-accent-ink"
                                        aria-hidden="true"
                                    />
                                    <span>
                                        We do not run third-party analytics,
                                        advertising pixels, or behavioral
                                        trackers. Clearing Pulse uses only
                                        first-party, anonymous group summaries
                                        (at least 10 people) that you can opt
                                        out of anytime in{' '}
                                        <Link
                                            to="/settings"
                                            className="font-semibold text-paper-accent-ink underline underline-offset-4"
                                        >
                                            Preferences
                                        </Link>
                                        .
                                    </span>
                                </li>
                                <li className="flex items-start gap-2.5">
                                    <Check
                                        className="mt-0.5 size-4 shrink-0 text-paper-accent-ink"
                                        aria-hidden="true"
                                    />
                                    <span>
                                        You can export, delete individual
                                        entries, or clear all of your data
                                        whenever you want.
                                    </span>
                                </li>
                            </ul>
                        </section>

                        <section
                            id="saved-data"
                            aria-labelledby="heading-saved-data"
                            className={sectionCardClass}
                        >
                            <div className="flex items-center gap-2">
                                <Database
                                    className={sectionIconClass}
                                    aria-hidden="true"
                                />
                                <h2
                                    id="heading-saved-data"
                                    className={headingClass}
                                >
                                    2. What Miru saves
                                </h2>
                            </div>
                            <p className={bodyMutedClass}>
                                {isDemo
                                    ? 'In demo mode, test accounts store data locally on the demo server rather than in Google or Supabase.'
                                    : 'In live mode, signing in with Google through Supabase creates your account using your Google email, name, and avatar. Your records are protected by per-user Row-Level Security so only your account can access them.'}
                            </p>
                            <dl className="mt-4 grid gap-3 text-sm">
                                {SAVED_ITEMS.map((item) => {
                                    const Icon = item.icon;
                                    return (
                                        <div
                                            key={item.title}
                                            className="flex items-start gap-3.5 rounded-lg border border-paper-subtle border-l-4 border-l-paper-accent-ink bg-paper-raised p-3.5"
                                        >
                                            <span
                                                aria-hidden="true"
                                                className="mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-paper-accent text-paper-accent-ink"
                                            >
                                                <Icon className="size-4" />
                                            </span>
                                            <div className="min-w-0">
                                                <dt className="font-semibold text-paper-ink">
                                                    {item.title}
                                                </dt>
                                                <dd className="mt-1 text-xs leading-relaxed text-paper-muted">
                                                    {item.detail}
                                                </dd>
                                            </div>
                                        </div>
                                    );
                                })}
                            </dl>
                        </section>

                        <section
                            id="mimu-ai"
                            aria-labelledby="heading-mimu-ai"
                            className={sectionCardClass}
                        >
                            <div className="flex items-center gap-2">
                                <Sparkles
                                    className={sectionIconClass}
                                    aria-hidden="true"
                                />
                                <h2
                                    id="heading-mimu-ai"
                                    className={headingClass}
                                >
                                    3. What Mimu AI sees
                                </h2>
                            </div>
                            <p className={bodyMutedClass}>
                                Signed-in users can request gentle suggestions
                                and chat with Mimu on the dashboard. Requests
                                are routed through Miru’s server, so your
                                browser never talks directly to the AI model
                                provider.
                            </p>
                            <div className="mt-4 grid gap-3 sm:grid-cols-2">
                                <div className="rounded-lg border border-paper-border bg-paper-accent p-4">
                                    <h3 className="text-xs font-semibold uppercase tracking-wider text-paper-accent-ink">
                                        Sent to Mimu AI
                                    </h3>
                                    <ul className="mt-2 grid gap-1.5 text-xs leading-relaxed text-paper-ink">
                                        {SENT_TO_AI.map((item) => (
                                            <li
                                                key={item}
                                                className="flex items-start gap-2"
                                            >
                                                <Check
                                                    className="mt-0.5 size-3.5 shrink-0 text-paper-accent-ink"
                                                    aria-hidden="true"
                                                />
                                                <span>{item}</span>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                                <div className="rounded-lg border border-paper-warn-border bg-paper-warn p-4">
                                    <h3 className="text-xs font-semibold uppercase tracking-wider text-paper-warn-ink">
                                        Never sent to Mimu AI
                                    </h3>
                                    <ul className="mt-2 grid gap-1.5 text-xs leading-relaxed text-paper-warn-ink">
                                        {NEVER_SENT_TO_AI.map((item) => (
                                            <li
                                                key={item}
                                                className="flex items-start gap-2"
                                            >
                                                <X
                                                    className="mt-0.5 size-3.5 shrink-0 text-paper-warn-ink"
                                                    aria-hidden="true"
                                                />
                                                <span>{item}</span>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            </div>
                            <p className="mt-3 text-xs leading-relaxed text-paper-muted">
                                Chat transcripts are never stored in Miru’s
                                database. Saved-entry threads stay only in your
                                current browser tab’s sessionStorage (excluding
                                crisis exchanges) and clear on sign-out or when
                                you clear data. Generated suggestions may be
                                cached temporarily in server memory so switching
                                past entries stays fast. On{' '}
                                <Link
                                    to="/pulse"
                                    className="font-semibold text-paper-accent-ink underline underline-offset-4"
                                >
                                    Clearing Pulse
                                </Link>
                                , Mimu AI summarizes only anonymous, grouped
                                counts across at least 10 opted-in people (with
                                small drift cells under 5 people hidden) and
                                never sees individual check-ins, notes, or
                                profiles. You can opt your check-ins out anytime
                                in{' '}
                                <Link
                                    to="/settings"
                                    className="font-semibold text-paper-accent-ink underline underline-offset-4"
                                >
                                    Preferences
                                </Link>
                                .
                            </p>
                        </section>

                        <section
                            id="browser-storage"
                            aria-labelledby="heading-browser-storage"
                            className={sectionCardClass}
                        >
                            <div className="flex items-center gap-2">
                                <Cookie
                                    className={sectionIconClass}
                                    aria-hidden="true"
                                />
                                <h2
                                    id="heading-browser-storage"
                                    className={headingClass}
                                >
                                    4. Browser storage &amp; cookies
                                </h2>
                            </div>
                            <p className={bodyMutedClass}>
                                Miru uses only essential browser storage to keep
                                your session working, never ad cookies or
                                third-party analytics.
                            </p>
                            <ul className="mt-4 grid gap-2.5 text-xs leading-relaxed text-paper-muted">
                                <li>
                                    <strong className="text-paper-ink">
                                        localStorage:
                                    </strong>{' '}
                                    Saves an unsaved guest draft briefly so it
                                    survives sign-in redirects, your theme
                                    choice, and your Supabase sign-in session in
                                    live mode.
                                </li>
                                <li>
                                    <strong className="text-paper-ink">
                                        sessionStorage:
                                    </strong>{' '}
                                    Caches AI suggestions and non-crisis chat
                                    threads for saved entries during your
                                    browser tab session (cleared on sign-out or
                                    clearing data) and remembers where to return
                                    after login.
                                </li>
                                <li>
                                    <strong className="text-paper-ink">
                                        Cookies:
                                    </strong>{' '}
                                    Uses a single essential{' '}
                                    <code className="rounded border border-paper-subtle bg-paper-sunken px-1 py-0.5 font-mono text-[11px] text-paper-accent-ink">
                                        miru-demo
                                    </code>{' '}
                                    HttpOnly cookie (24-hour expiry) for guest
                                    check-in previews and demo sessions.
                                </li>
                            </ul>
                        </section>

                        <section
                            id="your-controls"
                            aria-labelledby="heading-your-controls"
                            className={sectionCardClass}
                        >
                            <h2
                                id="heading-your-controls"
                                className={headingClass}
                            >
                                5. Your controls &amp; exports
                            </h2>
                            <p className={bodyMutedClass}>
                                You can export any check-in as plain text or
                                JSON from your dashboard. Exports leave out your
                                date of birth, body measurements, and AI
                                replies. You can delete any individual saved
                                entry on your dashboard, or wipe your profile,
                                preferences, and saved check-ins from{' '}
                                <Link
                                    to="/account-settings"
                                    className="font-semibold text-paper-accent-ink underline underline-offset-4"
                                >
                                    Account settings
                                </Link>
                                .
                            </p>
                            <div className="mt-6 flex flex-wrap items-center gap-3">
                                <Link
                                    className={primary}
                                    to="/account-settings"
                                >
                                    Manage or clear my data
                                </Link>
                                <Link className={quiet} to="/dashboard">
                                    My clearing
                                </Link>
                                <Link className={quiet} to="/">
                                    Back to Miru
                                </Link>
                            </div>
                        </section>
                    </article>
                </div>
            </main>
        </>
    );
}
