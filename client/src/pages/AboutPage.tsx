import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { Calendar, Heart, ShieldCheck, Sparkles } from 'lucide-react';
import { useServices } from '../app/Services';
import { MimuDoll } from '../components/mimu/MimuDoll';
import { Header, SeatedMimu, title } from '../components/ui/primitives';
import clearingBanner from '../assets/images/home/clearing-base-wide.webp';

type Contributor = {
    handle: string;
    role: string;
    bio: string;
    avatarUrl: string;
    profileUrl: string;
    initials: string;
};

const CONTRIBUTORS: readonly Contributor[] = [
    {
        handle: '@serogee',
        role: 'Lead',
        bio: 'Built the core app, check-in flow, pixel doll rig, AI safeguards, and deployment pipeline.',
        avatarUrl:
            'https://avatars.githubusercontent.com/u/102843209?v=4&s=192',
        profileUrl: 'https://github.com/serogee',
        initials: 'SG',
    },
    {
        handle: '@lazyroldy',
        role: 'AI & Backend',
        bio: 'Built Google sign-in, Supabase storage, Mimu AI chat and connectors, and the themed info pages.',
        avatarUrl:
            'https://avatars.githubusercontent.com/u/230352210?v=4&s=192',
        profileUrl: 'https://github.com/lazyroldy',
        initials: 'LR',
    },
    {
        handle: '@FrnzV',
        role: 'Art, Flow & QA',
        bio: 'Crafted Mimu color palettes, shaped website flow, and led heavy testing across the app.',
        avatarUrl:
            'https://avatars.githubusercontent.com/u/199024500?v=4&s=192',
        profileUrl: 'https://github.com/FrnzV',
        initials: 'FV',
    },
];

const MANIFESTO = [
    {
        num: '01',
        icon: Heart,
        title: 'Reflections, not diagnoses',
        body: 'Miru is a personal reflection tool, never a medical test, score, or health record.',
    },
    {
        num: '02',
        icon: Sparkles,
        title: 'No best Mimu to earn',
        body: 'All 16 Mimu forms are valid snapshots of your past 7 days. Rested, sleepy, or taking it slow all belong.',
    },
    {
        num: '03',
        icon: ShieldCheck,
        title: 'Your data stays yours',
        body: 'Zero ad trackers, no streak guilt, and clear boundaries on what Mimu AI ever sees.',
    },
] as const;

type StackItem = {
    name: string;
    icon: ReactNode;
};

const BUILT_WITH: readonly StackItem[] = [
    {
        name: 'React',
        icon: (
            <svg
                viewBox="0 0 24 24"
                className="size-5 fill-current stroke-none"
                aria-hidden="true"
            >
                <circle cx="12" cy="12" r="2.1" />
                <g fill="none" stroke="currentColor" strokeWidth="1.35">
                    <ellipse cx="12" cy="12" rx="10" ry="4.2" />
                    <ellipse
                        cx="12"
                        cy="12"
                        rx="10"
                        ry="4.2"
                        transform="rotate(60 12 12)"
                    />
                    <ellipse
                        cx="12"
                        cy="12"
                        rx="10"
                        ry="4.2"
                        transform="rotate(120 12 12)"
                    />
                </g>
            </svg>
        ),
    },
    {
        name: 'TypeScript',
        icon: (
            <svg
                viewBox="0 0 24 24"
                className="size-5 fill-current stroke-none"
                aria-hidden="true"
            >
                <path d="M3 3h18a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Zm2.2 8.2v1.6h2.7V19h1.9v-6.2h2.7v-1.6H5.2Zm11.3-.2c-1.7 0-2.9.9-2.9 2.3 0 1.3.8 1.9 2.3 2.4l.7.2c.8.3 1.2.6 1.2 1.1 0 .6-.6 1-1.5 1-1 0-1.8-.4-2.4-1.1l-.9 1.3c.8.8 2 1.3 3.4 1.3 2 0 3.3-1 3.3-2.6 0-1.3-.8-2-2.4-2.5l-.7-.2c-.8-.3-1.1-.5-1.1-1 0-.5.5-.8 1.2-.8.7 0 1.3.3 1.8.8l.9-1.2c-.7-.7-1.7-1-2.9-1Z" />
            </svg>
        ),
    },
    {
        name: 'Tailwind CSS',
        icon: (
            <svg
                viewBox="0 0 24 24"
                className="size-5 fill-current stroke-none"
                aria-hidden="true"
            >
                <path d="M12 6c-2.67 0-4.33 1.33-5 4 1-1.33 2.17-1.83 3.5-1.5.76.19 1.31.74 1.91 1.35.98 1 2.12 2.15 4.59 2.15 2.67 0 4.33-1.33 5-4-1 1.33-2.17 1.83-3.5 1.5-.76-.19-1.3-.74-1.91-1.35C15.61 7.15 14.47 6 12 6Zm-5 6c-2.67 0-4.33 1.33-5 4 1-1.33 2.17-1.83 3.5-1.5.76.19 1.31.74 1.91 1.35.98 1 2.12 2.15 4.59 2.15 2.67 0 4.33-1.33 5-4-1 1.33-2.17 1.83-3.5 1.5-.76-.19-1.3-.74-1.91-1.35C10.61 13.15 9.47 12 7 12Z" />
            </svg>
        ),
    },
    {
        name: 'Vite',
        icon: (
            <svg
                viewBox="0 0 24 24"
                className="size-5 fill-current stroke-none"
                aria-hidden="true"
            >
                <path
                    d="M21.4 4.2 12.6 20.6a.7.7 0 0 1-1.2 0L2.6 4.2a.7.7 0 0 1 .7-1l8.7 1.6 8.7-1.6a.7.7 0 0 1 .7 1Z"
                    opacity="0.28"
                />
                <path d="M16.1 2.5 9.5 3.8a.4.4 0 0 0-.3.4l-.4 6.9a.4.4 0 0 0 .5.4l1.8-.4a.4.4 0 0 1 .5.5l-.5 2.7a.4.4 0 0 0 .5.5l1.1-.3a.4.4 0 0 1 .5.5l-.8 4.1c-.1.4.4.6.6.3l5.5-10.9a.4.4 0 0 0-.4-.6l-1.9.4a.4.4 0 0 1-.5-.5l1.3-4.7a.4.4 0 0 0-.5-.6Z" />
            </svg>
        ),
    },
    {
        name: 'Fastify',
        icon: (
            <svg
                viewBox="0 0 24 24"
                className="size-5 fill-current stroke-none"
                aria-hidden="true"
            >
                <path d="M21.5 5.5 19 8H10.5l-1.3 2.5h8.3L15 13H7.9l-1.8 3.5H11L8.5 19H2.5L7.6 9.2 9.4 5.5h12.1ZM4.5 9.5l-1.5 2h3l1.5-2h-3Zm-2 3.5L1 15h3l1.5-2h-3Z" />
            </svg>
        ),
    },
    {
        name: 'Supabase',
        icon: (
            <svg
                viewBox="0 0 24 24"
                className="size-5 fill-current stroke-none"
                aria-hidden="true"
            >
                <path
                    d="M13.3 21.4c-.6.7-1.8.3-1.8-.6V13.8h7.4c1.3 0 2 1.5 1.2 2.5l-6.8 5.1Z"
                    opacity="0.55"
                />
                <path d="M10.7 2.6c.6-.7 1.8-.3 1.8.6v7H5.1c-1.3 0-2-1.5-1.2-2.5l6.8-5.1Z" />
                <path d="M13.3 21.4c-.6.7-1.8.3-1.8-.6V13.8h7.4c1.3 0 2 1.5 1.2 2.5l-6.8 5.1Z" />
            </svg>
        ),
    },
    {
        name: 'Google Gemini',
        icon: (
            <svg
                viewBox="0 0 24 24"
                className="size-5 fill-current stroke-none"
                aria-hidden="true"
            >
                <path d="M12 2c.6 5.2 4.8 9.4 10 10-5.2.6-9.4 4.8-10 10-.6-5.2-4.8-9.4-10-10 5.2-.6 9.4-4.8 10-10Z" />
            </svg>
        ),
    },
];

const DOT_GRID_DARK = {
    backgroundImage:
        'radial-gradient(circle at 50% 45%, rgba(198, 230, 168, 0.14), transparent 70%), radial-gradient(rgba(198, 230, 168, 0.22) 1px, transparent 1px)',
    backgroundSize: '100% 100%, 10px 10px',
} as const;

const DOT_GRID_LIGHT = {
    backgroundImage:
        'radial-gradient(circle at 50% 45%, rgba(45, 98, 84, 0.1), transparent 70%), radial-gradient(rgba(21, 61, 60, 0.16) 1px, transparent 1px)',
    backgroundSize: '100% 100%, 10px 10px',
} as const;

function ContributorAvatar({
    member,
    isDark,
}: {
    member: Contributor;
    isDark: boolean;
}) {
    const [failed, setFailed] = useState(false);

    if (!failed) {
        return (
            <img
                src={member.avatarUrl}
                alt={`${member.handle} GitHub avatar`}
                width={64}
                height={64}
                loading="lazy"
                referrerPolicy="no-referrer"
                onError={() => setFailed(true)}
                className={`size-16 rounded-lg border object-cover shadow-sm ${
                    isDark ? 'border-[#496b60]' : 'border-[#b6c59b]'
                }`}
            />
        );
    }

    return (
        <span
            aria-label={`${member.handle} initials`}
            className={`flex size-16 items-center justify-center rounded-lg border font-mono text-base font-semibold ${
                isDark
                    ? 'border-[#496b60] bg-[#124347] text-mint'
                    : 'border-[#b6c59b] bg-[#faf9ed] text-[#264b3f]'
            }`}
        >
            {member.initials}
        </span>
    );
}

export function AboutPage() {
    const { isDemo, account } = useServices();
    const theme = account?.preferences.theme ?? 'light';
    const isDark = theme === 'dark';

    const cardSurface = isDark
        ? 'border-[#496b60] bg-[#0d373b] text-cream'
        : 'border-[#b6c59b] bg-cream text-ink';
    const mutedText = isDark ? 'text-[#c4d7c7]' : 'text-[#385247]';
    const valueText = isDark ? 'text-cream' : 'text-ink';

    return (
        <>
            <Header />
            <main
                id="main"
                tabIndex={-1}
                data-about-theme={theme}
                className="mx-auto w-full max-w-[1000px] px-5 py-8 sm:px-8 sm:py-11"
            >
                <section
                    aria-label="About the project"
                    className="grid items-start gap-8 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]"
                >
                    <div>
                        <span className="inline-flex items-center gap-2 rounded-full border border-[#496b60] bg-[#0d373b] px-3 py-1 font-mono text-xs text-mint">
                            <span
                                aria-hidden="true"
                                className="size-2 rounded-full bg-mint"
                            />
                            // miru / about
                        </span>
                        <h1 className={title + ' mt-3.5'}>
                            About the project.
                        </h1>
                        <p className="mt-4 text-sm leading-relaxed text-[#d6e6d3]">
                            Miru is a personal reflection space with Mimu, a
                            blue slime companion. We built it as a gentler
                            alternative to noisy wellness dashboards and
                            streak-driven trackers.
                        </p>
                        <p className="mt-3 text-sm leading-relaxed text-[#c4d7c7]">
                            {isDemo
                                ? 'You are exploring the local development demo. Whenever you check in, 28 questions about your past 7 days across rest, feelings, pressure, and energy shape a Mimu form for that day.'
                                : 'Whenever you check in, you pause for 28 questions about your past 7 days across rest, feelings, pressure, and energy. Your answers shape a Mimu form for that day, kept private and always yours to export or clear.'}
                        </p>
                        <div className="mt-5 flex flex-wrap gap-2.5 text-xs">
                            <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#496b60] bg-[#0d373b] px-3 py-1.5 text-[#d6e6d3]">
                                <Sparkles
                                    className="size-4 shrink-0 text-mint"
                                    aria-hidden="true"
                                />
                                16 Mimu Forms
                            </span>
                            <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#496b60] bg-[#0d373b] px-3 py-1.5 text-[#d6e6d3]">
                                <Calendar
                                    className="size-4 shrink-0 text-mint"
                                    aria-hidden="true"
                                />
                                28 check-in questions
                            </span>
                            <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#496b60] bg-[#0d373b] px-3 py-1.5 text-[#d6e6d3]">
                                <ShieldCheck
                                    className="size-4 shrink-0 text-mint"
                                    aria-hidden="true"
                                />
                                Zero Ad Trackers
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
                                DOSSIER #001
                            </span>
                            <div className="absolute bottom-2 right-4">
                                <SeatedMimu className="h-28 w-auto drop-shadow-[0_6px_10px_rgba(0,0,0,0.5)]" />
                            </div>
                            <p className="absolute bottom-3 left-3 font-display text-lg text-cream">
                                Mimu Clearing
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
                                    Project Notes
                                </span>
                                <span
                                    className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                                        isDark
                                            ? 'bg-[#124347] text-mint'
                                            : 'bg-[#e3edda] text-[#264b3f]'
                                    }`}
                                >
                                    {isDemo
                                        ? 'Demo preview'
                                        : 'v1.0 Reflection'}
                                </span>
                            </div>
                            <dl className="mt-3 grid gap-2 text-xs">
                                <div className="flex items-center justify-between gap-3">
                                    <dt className={mutedText}>Focus</dt>
                                    <dd
                                        className={`font-semibold ${valueText}`}
                                    >
                                        7-day reflection
                                    </dd>
                                </div>
                                <div className="flex items-center justify-between gap-3">
                                    <dt className={mutedText}>Companion</dt>
                                    <dd
                                        className={`font-semibold ${valueText}`}
                                    >
                                        Mimu (16 forms)
                                    </dd>
                                </div>
                                <div className="flex items-center justify-between gap-3">
                                    <dt className={mutedText}>Stance</dt>
                                    <dd
                                        className={`font-semibold ${valueText}`}
                                    >
                                        Non-medical
                                    </dd>
                                </div>
                                <div className="flex items-center justify-between gap-3">
                                    <dt className={mutedText}>Privacy</dt>
                                    <dd
                                        className={`font-semibold ${valueText}`}
                                    >
                                        No ads or trackers
                                    </dd>
                                </div>
                            </dl>
                        </div>
                    </aside>
                </section>

                <section className="mt-11" aria-labelledby="crew-heading">
                    <div>
                        <p className="font-mono text-xs uppercase tracking-wider text-mint">
                            // THE CREW
                        </p>
                        <h2
                            id="crew-heading"
                            className="mt-0.5 font-display text-2xl tracking-[-0.03em] text-cream"
                        >
                            Meet the team
                        </h2>
                    </div>

                    <article
                        className={`mt-4 flex flex-col items-start gap-4 rounded-xl border-2 p-5 shadow-md sm:flex-row sm:items-center sm:gap-5 ${
                            isDark
                                ? 'border-mint/70 bg-[#0d373b] bg-gradient-to-r from-[#0d373b] via-[#104246] to-[#0d373b] text-cream'
                                : 'border-[#2d6254] bg-gradient-to-r from-[#faf9ed] via-[#f4f3df] to-[#eaf0dc] text-ink ring-1 ring-[#2d6254]/15'
                        }`}
                    >
                        <div
                            style={isDark ? DOT_GRID_DARK : DOT_GRID_LIGHT}
                            className={`flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-xl border ${
                                isDark
                                    ? 'border-mint/50 bg-[#07282c]'
                                    : 'border-[#9db494] bg-[#e3edda]'
                            }`}
                        >
                            <MimuDoll
                                rig={{
                                    code: null,
                                    build: 'medium',
                                    alt: 'Animated blue Mimu mascot.',
                                }}
                                animated
                                className="h-[180px] w-[120px] shrink-0 -translate-y-[42px]"
                            />
                        </div>
                        <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono text-sm font-semibold">
                                    @mimu
                                </span>
                                <span
                                    className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                                        isDark
                                            ? 'border-mint/60 bg-[#124347] text-mint'
                                            : 'border-[#9db494] bg-[#e3edda] text-[#264b3f]'
                                    }`}
                                >
                                    Team Mascot
                                </span>
                            </div>
                            <p
                                className={`mt-2 text-sm leading-relaxed ${mutedText}`}
                            >
                                Sits quietly by the pond and mirrors your past 7
                                days.
                            </p>
                        </div>
                        <span
                            className={`hidden shrink-0 rounded-lg border px-3 py-1.5 font-mono text-[11px] sm:inline-flex ${
                                isDark
                                    ? 'border-[#496b60] bg-[#07282c]/80 text-mint'
                                    : 'border-[#b6c59b] bg-[#faf9ed] text-[#2d6254]'
                            }`}
                        >
                            16 pixel forms
                        </span>
                    </article>

                    <div className="mt-4 grid gap-4 md:grid-cols-3">
                        {CONTRIBUTORS.map((member) => (
                            <article
                                key={member.handle}
                                className={`flex flex-col gap-4 rounded-xl border p-5 shadow-sm ${cardSurface}`}
                            >
                                <div className="flex items-center gap-3.5">
                                    <div
                                        style={
                                            isDark
                                                ? DOT_GRID_DARK
                                                : DOT_GRID_LIGHT
                                        }
                                        className={`flex size-20 shrink-0 items-center justify-center rounded-xl border p-1.5 ${
                                            isDark
                                                ? 'border-[#496b60]/80 bg-[#07282c]'
                                                : 'border-[#b6c59b] bg-[#e8edd9]'
                                        }`}
                                    >
                                        <ContributorAvatar
                                            member={member}
                                            isDark={isDark}
                                        />
                                    </div>
                                    <div className="min-w-0">
                                        <a
                                            href={member.profileUrl}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="block truncate font-mono text-xs font-semibold underline-offset-4 hover:underline"
                                        >
                                            {member.handle}
                                        </a>
                                        <span
                                            className={`mt-1.5 inline-block rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                                                isDark
                                                    ? 'border-[#496b60] bg-[#124347] text-[#d6e6d3]'
                                                    : 'border-[#c6d3ae] bg-[#e8edd9] text-[#385247]'
                                            }`}
                                        >
                                            {member.role}
                                        </span>
                                    </div>
                                </div>
                                <p
                                    className={`text-xs leading-relaxed ${mutedText}`}
                                >
                                    {member.bio}
                                </p>
                            </article>
                        ))}
                    </div>
                </section>

                <section className="mt-11" aria-labelledby="manifesto-heading">
                    <div>
                        <p className="font-mono text-xs uppercase tracking-wider text-mint">
                            // PRINCIPLES
                        </p>
                        <h2
                            id="manifesto-heading"
                            className="mt-0.5 font-display text-2xl tracking-[-0.03em] text-cream"
                        >
                            Our manifesto
                        </h2>
                    </div>
                    <div className="mt-4 grid gap-4 sm:grid-cols-3">
                        {MANIFESTO.map((item) => {
                            const Icon = item.icon;
                            return (
                                <article
                                    key={item.num}
                                    className={`rounded-xl border border-t-4 p-5 shadow-sm ${cardSurface} ${
                                        isDark
                                            ? 'border-t-mint'
                                            : 'border-t-[#2d6254]'
                                    }`}
                                >
                                    <div className="flex items-center justify-between gap-2">
                                        <span
                                            aria-hidden="true"
                                            className={`inline-flex size-8 items-center justify-center rounded-full ${
                                                isDark
                                                    ? 'bg-[#1a565b] text-mint'
                                                    : 'bg-[#d9e5cf] text-[#264b3f]'
                                            }`}
                                        >
                                            <Icon className="size-4" />
                                        </span>
                                        <span
                                            className={`font-mono text-xs font-semibold ${
                                                isDark
                                                    ? 'text-mint'
                                                    : 'text-[#2d6254]'
                                            }`}
                                        >
                                            {item.num}
                                        </span>
                                    </div>
                                    <h3 className="mt-3 text-sm font-semibold">
                                        {item.title}
                                    </h3>
                                    <p
                                        className={`mt-1.5 text-xs leading-relaxed ${mutedText}`}
                                    >
                                        {item.body}
                                    </p>
                                </article>
                            );
                        })}
                    </div>
                </section>

                <section
                    aria-label="Built with"
                    className={`mt-9 flex flex-wrap items-center justify-between gap-4 rounded-xl border px-5 py-4 ${cardSurface}`}
                >
                    <span
                        className={`font-mono text-xs ${
                            isDark ? 'text-mint' : 'text-[#2d6254]'
                        }`}
                    >
                        // BUILT WITH
                    </span>
                    <ul
                        className="flex flex-wrap items-center gap-2.5"
                        aria-label="Technologies used to build Miru"
                    >
                        {BUILT_WITH.map((tech) => (
                            <li key={tech.name} className="group relative">
                                <span
                                    tabIndex={0}
                                    role="img"
                                    aria-label={tech.name}
                                    title={tech.name}
                                    className={`inline-flex size-10 items-center justify-center rounded-lg border transition-colors ${
                                        isDark
                                            ? 'border-[#496b60] bg-[#124347] text-mint hover:border-mint hover:bg-[#1a565b]'
                                            : 'border-[#c6d3ae] bg-[#e8edd9] text-[#264b3f] hover:border-[#2d6254] hover:bg-[#d9e5cf]'
                                    }`}
                                >
                                    {tech.icon}
                                </span>
                                <span
                                    aria-hidden="true"
                                    className={`pointer-events-none absolute -top-8 left-1/2 -translate-x-1/2 whitespace-nowrap rounded px-2 py-0.5 font-mono text-[11px] opacity-0 shadow-sm transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 ${
                                        isDark
                                            ? 'border border-[#496b60] bg-[#07282c] text-cream'
                                            : 'bg-ink text-cream'
                                    }`}
                                >
                                    {tech.name}
                                </span>
                            </li>
                        ))}
                    </ul>
                </section>

                <footer className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-[#496b60]/70 pt-5 text-xs text-[#c4d7c7]">
                    <span>
                        Made with care for quieter days by{' '}
                        <strong className="font-semibold text-cream">
                            miru.
                        </strong>
                    </span>
                    <nav
                        className="flex flex-wrap gap-5"
                        aria-label="About page links"
                    >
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
