import { Link } from 'react-router';
import { Calendar, Heart, ShieldCheck, Sparkles } from 'lucide-react';
import { useServices } from '../app/Services';
import { Header, SeatedMimu, title } from '../components/ui/primitives';
import clearingBanner from '../assets/images/home/clearing-base-wide.webp';
import mimuHead from '../assets/characters/mimu/mimu-initial-head.png';
import mimuFamily from '../assets/characters/mimu/mimu-pixel-family.webp';

type CrewMember = {
    handle: string;
    role: string;
    bio: string;
    mascot?: boolean;
    sprite?: string;
};

const CREW: readonly CrewMember[] = [
    {
        handle: '@mimu',
        role: 'Team Mascot',
        bio: 'Sits quietly by the pond and mirrors your week.',
        mascot: true,
    },
    {
        handle: '@creator',
        role: 'Project Lead',
        bio: 'Shaping the weekly check-in flow and calm pacing.',
        sprite: 'left-[-200%] top-[-100%]',
    },
    {
        handle: '@design',
        role: 'Design & Art',
        bio: 'Crafting pixel forms, forest palettes, and cozy UI.',
        sprite: 'left-[-200%] top-0',
    },
    {
        handle: '@engineering',
        role: 'Engineering',
        bio: 'Building privacy-first storage and shared pixel rigs.',
        sprite: 'left-[-100%] top-0',
    },
];

const MANIFESTO = [
    {
        num: '01',
        icon: Heart,
        title: 'Reflections, not diagnoses',
        body: 'Miru is a personal weekly reflection tool—never a medical test, score, or health record.',
    },
    {
        num: '02',
        icon: Sparkles,
        title: 'No best Mimu to earn',
        body: 'All 16 Mimu forms are valid snapshots of a week. Rested, sleepy, or taking it slow all belong.',
    },
    {
        num: '03',
        icon: ShieldCheck,
        title: 'Your data stays yours',
        body: 'Zero ad trackers, no streak guilt, and clear boundaries on what Mimu AI ever sees.',
    },
] as const;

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

export function AboutPage() {
    const { isDemo, account } = useServices();
    const theme = account?.preferences.theme ?? 'light';
    const isDark = theme === 'dark';

    const cardSurface = isDark
        ? 'border-[#496b60] bg-[#0d373b] text-cream'
        : 'border-[#b6c59b] bg-cream text-ink';
    const mutedText = isDark ? 'text-[#c4d7c7]' : 'text-[#385247]';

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
                            Miru is a personal weekly reflection space with
                            Mimu, a blue slime companion. We built it as a
                            gentler alternative to noisy wellness dashboards and
                            streak-driven trackers.
                        </p>
                        <p className="mt-3 text-sm leading-relaxed text-[#c4d7c7]">
                            {isDemo
                                ? 'You are exploring the local development demo. Once a week, 28 quiet prompts across rest, feelings, pressure, and energy shape a Mimu form for that week.'
                                : 'Once a week, you pause for 28 quiet prompts across rest, feelings, pressure, and energy. Your answers shape a Mimu form for that week—kept private and always yours to export or clear.'}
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
                                28 Weekly Prompts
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

                    <aside className="overflow-hidden rounded-xl border border-[#b6c59b] bg-cream text-ink shadow-lg">
                        <div className="relative h-44 overflow-hidden border-b border-[#b6c59b] bg-[#07282c]">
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
                            <div className="flex items-center justify-between border-b border-[#b6c59b]/80 pb-2.5">
                                <span className="font-mono text-xs font-semibold uppercase tracking-wider text-[#2d6254]">
                                    Project Notes
                                </span>
                                <span className="rounded-full bg-[#e3edda] px-2.5 py-0.5 text-xs font-medium text-[#264b3f]">
                                    {isDemo
                                        ? 'Demo preview'
                                        : 'v1.0 Reflection'}
                                </span>
                            </div>
                            <dl className="mt-3 grid gap-2 text-xs">
                                <div className="flex items-center justify-between gap-3">
                                    <dt className="text-[#385247]">Focus</dt>
                                    <dd className="font-semibold text-ink">
                                        Weekly reflection
                                    </dd>
                                </div>
                                <div className="flex items-center justify-between gap-3">
                                    <dt className="text-[#385247]">
                                        Companion
                                    </dt>
                                    <dd className="font-semibold text-ink">
                                        Mimu (16 forms)
                                    </dd>
                                </div>
                                <div className="flex items-center justify-between gap-3">
                                    <dt className="text-[#385247]">Stance</dt>
                                    <dd className="font-semibold text-ink">
                                        Non-medical
                                    </dd>
                                </div>
                                <div className="flex items-center justify-between gap-3">
                                    <dt className="text-[#385247]">Privacy</dt>
                                    <dd className="font-semibold text-ink">
                                        No ads or trackers
                                    </dd>
                                </div>
                            </dl>
                        </div>
                    </aside>
                </section>

                <section className="mt-11" aria-labelledby="crew-heading">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <div>
                            <p className="font-mono text-xs uppercase tracking-wider text-mint">
                                // THE CREW
                            </p>
                            <h2
                                id="crew-heading"
                                className="mt-0.5 font-display text-2xl text-cream"
                            >
                                Meet the team
                            </h2>
                        </div>
                        <span className="font-mono text-xs text-[#9db8a8]">
                            4 slots · customizable
                        </span>
                    </div>
                    <div className="mt-4 grid gap-4 md:grid-cols-2">
                        {CREW.map((member) => (
                            <article
                                key={member.handle}
                                className={`flex items-center gap-4 rounded-xl border p-4 shadow-sm ${
                                    member.mascot
                                        ? isDark
                                            ? 'border-mint bg-[#0d373b] text-cream'
                                            : 'border-[#2d6254] bg-[#faf9ed] text-ink ring-1 ring-[#2d6254]/20'
                                        : cardSurface
                                }`}
                            >
                                <div
                                    style={
                                        isDark ? DOT_GRID_DARK : DOT_GRID_LIGHT
                                    }
                                    className={`flex size-24 shrink-0 items-center justify-center rounded-xl border p-2 ${
                                        isDark
                                            ? 'border-[#496b60]/80 bg-[#07282c]'
                                            : 'border-[#b6c59b] bg-[#e8edd9]'
                                    }`}
                                >
                                    {member.mascot ? (
                                        <img
                                            src={mimuHead}
                                            alt={`${member.handle} pixel portrait`}
                                            className="h-20 w-20 object-contain [image-rendering:pixelated]"
                                        />
                                    ) : (
                                        <div className="relative aspect-[2/3] w-14 overflow-hidden">
                                            <img
                                                src={mimuFamily}
                                                alt={`${member.handle} pixel portrait`}
                                                width={1254}
                                                height={1254}
                                                className={`absolute h-auto w-[300%] max-w-none [image-rendering:pixelated] ${member.sprite}`}
                                            />
                                        </div>
                                    )}
                                </div>
                                <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="font-mono text-xs font-semibold">
                                            {member.handle}
                                        </span>
                                        <span
                                            className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                                                member.mascot
                                                    ? isDark
                                                        ? 'border-mint/60 bg-[#124347] text-mint'
                                                        : 'border-[#9db494] bg-[#e3edda] text-[#264b3f]'
                                                    : isDark
                                                      ? 'border-[#496b60] bg-[#124347] text-[#d6e6d3]'
                                                      : 'border-[#c6d3ae] bg-[#e8edd9] text-[#385247]'
                                            }`}
                                        >
                                            {member.role}
                                        </span>
                                    </div>
                                    <p
                                        className={`mt-2 text-xs leading-relaxed ${mutedText}`}
                                    >
                                        {member.bio}
                                    </p>
                                </div>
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
                            className="mt-0.5 font-display text-2xl text-cream"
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
                    className={`mt-9 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-5 py-4 ${cardSurface}`}
                >
                    <span
                        className={`font-mono text-xs ${
                            isDark ? 'text-mint' : 'text-[#2d6254]'
                        }`}
                    >
                        // BUILT WITH
                    </span>
                    <p className={`text-xs ${mutedText}`}>
                        React · TypeScript · Tailwind CSS · Shared 64×96 Pixel
                        Rig · Privacy-First Architecture
                    </p>
                </section>

                <footer className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-[#496b60]/70 pt-5 text-xs text-[#c4d7c7]">
                    <span>
                        Made with care for quieter weeks ·{' '}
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
