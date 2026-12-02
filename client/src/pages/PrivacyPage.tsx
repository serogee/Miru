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
        title: 'Weekly check-ins & temporary drafts',
        detail: 'Your 28 check-in answers, optional weekly note, and calculated Mimu result. Unfinished drafts are kept temporarily with an expiration time until saved or cleared.',
    },
    {
        icon: UserRound,
        title: 'Optional profile details',
        detail: 'Display name, date of birth, reference sex, height, and weight. Date of birth and measurements are used only to personalize Mimu’s build and under-18 AI safety rules. They never appear in results or exports.',
    },
    {
        icon: SlidersHorizontal,
        title: 'Preferences',
        detail: 'Your chosen week start day, reduced motion toggle, auto-advance toggle, light or dark theme, and Mimu body shape.',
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
    'Your weekly notes',
] as const;

export function PrivacyPage() {
    const { isDemo, account } = useServices();
    const theme = account?.preferences.theme ?? 'light';
    const isDark = theme === 'dark';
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

    const sectionCardClass = isDark
        ? 'scroll-mt-8 rounded-xl border border-[#496b60] bg-[#0d373b] p-5 text-cream shadow-sm sm:p-8'
        : 'scroll-mt-8 p-5 sm:p-8';

    const headingClass = isDark
        ? 'font-display text-2xl tracking-[-0.03em] text-cream'
        : 'font-display text-2xl tracking-[-0.03em] text-ink';

    const sectionIconClass = isDark
        ? 'size-5 shrink-0 text-mint'
        : 'size-5 shrink-0 text-[#2d6254]';

    const bodyMutedClass = isDark
        ? 'mt-3 text-sm leading-relaxed text-[#d6e6d3]'
        : 'mt-3 text-sm leading-relaxed';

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
                        <span className="inline-flex items-center gap-2 rounded-full border border-[#496b60] bg-[#0d373b] px-3 py-1 text-xs font-medium text-[#d6e6d3]">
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
                        <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#c4d7c7]">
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
                    <div className="flex h-full items-center gap-2.5 rounded-xl border border-[#496b60] bg-[#0d373b] px-4 py-3.5">
                        <ShieldCheck
                            className="size-4 shrink-0 text-mint"
                            aria-hidden="true"
                        />
                        <span>No ads or tracking scripts</span>
                    </div>
                    <div className="flex h-full items-center gap-2.5 rounded-xl border border-[#496b60] bg-[#0d373b] px-4 py-3.5">
                        <Sparkles
                            className="size-4 shrink-0 text-mint"
                            aria-hidden="true"
                        />
                        <span>
                            AI never sees your name, DOB, or measurements
                        </span>
                    </div>
                    <div className="flex h-full items-center gap-2.5 rounded-xl border border-[#496b60] bg-[#0d373b] px-4 py-3.5">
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
                                        : 'border-[#496b60] bg-[#0d373b] text-[#d6e6d3] hover:border-mint hover:text-cream'
                                }`}
                            >
                                {section.label}
                            </a>
                        );
                    })}
                </nav>

                <div className="mt-6 grid items-start gap-8 lg:mt-8 lg:grid-cols-[210px_minmax(0,1fr)]">
                    <aside className="hidden lg:sticky lg:top-8 lg:block">
                        <nav aria-label="On this page">
                            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#9db8a8]">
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
                                                        : 'border-[#496b60] text-[#c4d7c7] hover:border-[#8db39a] hover:text-cream'
                                                }`}
                                            >
                                                {section.label}
                                            </a>
                                        </li>
                                    );
                                })}
                            </ul>
                        </nav>
                        <div className="mt-6 rounded-xl border border-[#496b60] bg-[#0d373b] p-4">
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
                                    className="inline-flex min-h-11 items-center text-xs text-[#c4d7c7] underline-offset-4 hover:text-cream hover:underline"
                                    to="/"
                                >
                                    Back to Miru
                                </Link>
                            </div>
                        </div>
                    </aside>

                    <article
                        className={
                            isDark
                                ? 'grid gap-5'
                                : 'divide-y divide-[#b6c59b]/70 rounded-xl border border-[#b6c59b] bg-cream text-ink shadow-sm'
                        }
                    >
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
                                    : 'Miru is a personal weekly reflection space, not a medical service or health record. We only store what is needed to save your check-ins and preferences.'}
                            </p>
                            <ul
                                className={`mt-4 grid gap-2 text-sm leading-relaxed ${isDark ? 'text-[#d6e6d3]' : ''}`}
                            >
                                <li className="flex items-start gap-2.5">
                                    <Check
                                        className={`mt-0.5 size-4 shrink-0 ${isDark ? 'text-mint' : 'text-[#2d6254]'}`}
                                        aria-hidden="true"
                                    />
                                    <span>
                                        You can answer the weekly check-in and
                                        view your Mimu form as a guest without
                                        signing in.
                                    </span>
                                </li>
                                <li className="flex items-start gap-2.5">
                                    <Check
                                        className={`mt-0.5 size-4 shrink-0 ${isDark ? 'text-mint' : 'text-[#2d6254]'}`}
                                        aria-hidden="true"
                                    />
                                    <span>
                                        We do not run third-party analytics,
                                        advertising pixels, or behavioral
                                        trackers.
                                    </span>
                                </li>
                                <li className="flex items-start gap-2.5">
                                    <Check
                                        className={`mt-0.5 size-4 shrink-0 ${isDark ? 'text-mint' : 'text-[#2d6254]'}`}
                                        aria-hidden="true"
                                    />
                                    <span>
                                        You can export, delete individual weeks,
                                        or clear all of your data whenever you
                                        want.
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
                                            className={
                                                isDark
                                                    ? 'flex items-start gap-3.5 rounded-lg border border-[#496b60] bg-[#124347] p-3.5'
                                                    : 'flex items-start gap-3.5 rounded-lg border border-[#c6d3ae] border-l-4 border-l-[#2d6254] bg-[#faf9ed] p-3.5'
                                            }
                                        >
                                            <span
                                                aria-hidden="true"
                                                className={
                                                    isDark
                                                        ? 'mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-[#1a565b] text-mint'
                                                        : 'mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-[#d9e5cf] text-[#264b3f]'
                                                }
                                            >
                                                <Icon className="size-4" />
                                            </span>
                                            <div className="min-w-0">
                                                <dt
                                                    className={`font-semibold ${isDark ? 'text-cream' : 'text-ink'}`}
                                                >
                                                    {item.title}
                                                </dt>
                                                <dd
                                                    className={`mt-1 text-xs leading-relaxed ${isDark ? 'text-[#c4d7c7]' : 'text-[#385247]'}`}
                                                >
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
                                Signed-in users can request gentle weekly
                                suggestions and chat with Mimu on the dashboard.
                                Requests are routed through Miru’s server, so
                                your browser never talks directly to the AI
                                model provider.
                            </p>
                            {isDark ? (
                                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                                    <div className="rounded-lg border border-[#496b60] bg-[#124347] p-4">
                                        <h3 className="text-xs font-semibold uppercase tracking-wider text-mint">
                                            Sent to Mimu AI
                                        </h3>
                                        <ul className="mt-2 grid gap-1.5 text-xs leading-relaxed text-[#d6e6d3]">
                                            {SENT_TO_AI.map((item) => (
                                                <li
                                                    key={item}
                                                    className="flex items-start gap-2"
                                                >
                                                    <Check
                                                        className="mt-0.5 size-3.5 shrink-0 text-mint"
                                                        aria-hidden="true"
                                                    />
                                                    <span>{item}</span>
                                                </li>
                                            ))}
                                        </ul>
                                    </div>
                                    <div className="rounded-lg border border-[#7c5347] bg-[#2a2322] p-4">
                                        <h3 className="text-xs font-semibold uppercase tracking-wider text-[#f1b8a7]">
                                            Never sent to Mimu AI
                                        </h3>
                                        <ul className="mt-2 grid gap-1.5 text-xs leading-relaxed text-[#e8d5ce]">
                                            {NEVER_SENT_TO_AI.map((item) => (
                                                <li
                                                    key={item}
                                                    className="flex items-start gap-2"
                                                >
                                                    <X
                                                        className="mt-0.5 size-3.5 shrink-0 text-[#f1b8a7]"
                                                        aria-hidden="true"
                                                    />
                                                    <span>{item}</span>
                                                </li>
                                            ))}
                                        </ul>
                                    </div>
                                </div>
                            ) : (
                                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                                    <div className="rounded-lg border border-[#9db494] bg-[#e3edda] p-4">
                                        <h3 className="text-xs font-semibold uppercase tracking-wider text-[#264b3f]">
                                            Sent to Mimu AI
                                        </h3>
                                        <ul className="mt-2 grid gap-1.5 text-xs leading-relaxed text-[#213e36]">
                                            {SENT_TO_AI.map((item) => (
                                                <li
                                                    key={item}
                                                    className="flex items-start gap-2"
                                                >
                                                    <Check
                                                        className="mt-0.5 size-3.5 shrink-0 text-[#2d6254]"
                                                        aria-hidden="true"
                                                    />
                                                    <span>{item}</span>
                                                </li>
                                            ))}
                                        </ul>
                                    </div>
                                    <div className="rounded-lg border border-[#d6b7ad] bg-[#f4e7e2] p-4">
                                        <h3 className="text-xs font-semibold uppercase tracking-wider text-[#6d3b2b]">
                                            Never sent to Mimu AI
                                        </h3>
                                        <ul className="mt-2 grid gap-1.5 text-xs leading-relaxed text-[#4f342c]">
                                            {NEVER_SENT_TO_AI.map((item) => (
                                                <li
                                                    key={item}
                                                    className="flex items-start gap-2"
                                                >
                                                    <X
                                                        className="mt-0.5 size-3.5 shrink-0 text-[#8a3b3b]"
                                                        aria-hidden="true"
                                                    />
                                                    <span>{item}</span>
                                                </li>
                                            ))}
                                        </ul>
                                    </div>
                                </div>
                            )}
                            <p
                                className={`mt-3 text-xs leading-relaxed ${isDark ? 'text-[#c4d7c7]' : 'text-[#425c51]'}`}
                            >
                                Chat transcripts are never stored in Miru’s
                                database. Saved-week threads stay only in your
                                current browser tab’s sessionStorage (excluding
                                crisis exchanges) and clear on sign-out or when
                                you clear data. Generated weekly suggestions may
                                be cached temporarily in server memory so
                                switching past weeks stays fast.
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
                            <ul
                                className={`mt-4 grid gap-2.5 text-xs leading-relaxed ${isDark ? 'text-[#c4d7c7]' : 'text-[#385247]'}`}
                            >
                                <li>
                                    <strong
                                        className={
                                            isDark ? 'text-cream' : 'text-ink'
                                        }
                                    >
                                        localStorage:
                                    </strong>{' '}
                                    Saves an unsaved guest draft briefly so it
                                    survives sign-in redirects, plus your
                                    Supabase sign-in session in live mode.
                                </li>
                                <li>
                                    <strong
                                        className={
                                            isDark ? 'text-cream' : 'text-ink'
                                        }
                                    >
                                        sessionStorage:
                                    </strong>{' '}
                                    Caches AI suggestions and non-crisis chat
                                    threads for saved weeks during your browser
                                    tab session (cleared on sign-out or clearing
                                    data) and remembers where to return after
                                    login.
                                </li>
                                <li>
                                    <strong
                                        className={
                                            isDark ? 'text-cream' : 'text-ink'
                                        }
                                    >
                                        Cookies:
                                    </strong>{' '}
                                    Uses a single essential{' '}
                                    <code
                                        className={
                                            isDark
                                                ? 'rounded border border-[#496b60] bg-[#124347] px-1 py-0.5 font-mono text-[11px] text-mint'
                                                : 'rounded bg-[#e8edd9] px-1 py-0.5 font-mono text-[11px] text-ink'
                                        }
                                    >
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
                                week on your dashboard, or wipe your profile,
                                preferences, and saved check-ins from{' '}
                                <Link
                                    to="/account-settings"
                                    className={`font-semibold underline underline-offset-4 ${isDark ? 'text-mint' : 'text-[#215149]'}`}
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
