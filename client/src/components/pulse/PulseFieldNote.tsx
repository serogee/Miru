import { Sparkles } from 'lucide-react';
import { Link } from 'react-router';
import type { PulseOverviewResponse } from '../../../../shared/pulse';
import { Skeleton } from '../ui/primitives';

function windowCaption(windowLabel: PulseOverviewResponse['windowLabel']) {
    if (windowLabel === '7d') return 'Past 7 days';
    if (windowLabel === '30d') return 'Past 30 days';
    return 'Past 90 days';
}

export function PulseFieldNote({
    overview,
    loading,
    signedIn,
    windowChoice,
    onWindowChange,
}: {
    overview: PulseOverviewResponse | null;
    loading: boolean;
    signedIn: boolean;
    windowChoice: '7d' | '30d';
    onWindowChange: (next: '7d' | '30d') => void;
}) {
    return (
        <section
            aria-labelledby="pulse-field-note-heading"
            data-pulse-field-note
            className="rounded-xl border border-paper-border bg-paper p-5 text-paper-ink shadow-sm sm:p-7"
        >
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-paper-border bg-paper-accent px-3 py-1 text-xs font-semibold text-paper-accent-ink">
                        <Sparkles className="size-3.5" aria-hidden="true" />
                        Clearing Field Note
                    </span>
                    {overview?.status === 'ready' && (
                        <span className="text-xs text-paper-muted">
                            {windowCaption(overview.windowLabel)},{' '}
                            {overview.distinctUsers} people, {overview.entries}{' '}
                            check-ins
                        </span>
                    )}
                </div>

                <div
                    role="group"
                    aria-label="Field note window"
                    className="inline-flex rounded-lg border border-paper-border bg-paper-sunken p-0.5 text-xs"
                >
                    {(['7d', '30d'] as const).map((option) => {
                        const active = windowChoice === option;
                        return (
                            <button
                                key={option}
                                type="button"
                                aria-pressed={active}
                                onClick={() => onWindowChange(option)}
                                className={`min-h-9 cursor-pointer rounded-md px-3 py-1.5 font-medium transition-colors ${
                                    active
                                        ? 'bg-paper-primary text-paper-primary-ink'
                                        : 'text-paper-muted hover:text-paper-ink'
                                }`}
                            >
                                {option === '7d' ? '7 days' : '30 days'}
                            </button>
                        );
                    })}
                </div>
            </div>

            {loading ? (
                <div className="mt-5 space-y-3" role="status" aria-busy="true">
                    <span className="sr-only">
                        Loading Clearing Field Note...
                    </span>
                    <Skeleton className="h-7 w-3/4" />
                    <Skeleton className="h-4 w-full" />
                    <Skeleton className="h-4 w-5/6" />
                    <div className="mt-4 grid gap-3 sm:grid-cols-2">
                        <Skeleton className="h-20 w-full rounded-lg" />
                        <Skeleton className="h-20 w-full rounded-lg" />
                    </div>
                </div>
            ) : !overview || overview.status === 'insufficient' ? (
                <div className="mt-5 rounded-lg border border-paper-subtle bg-paper-raised p-4">
                    <h2
                        id="pulse-field-note-heading"
                        className="font-display text-xl font-normal tracking-[-0.025em] text-paper-ink"
                    >
                        The clearing is still gathering its voice.
                    </h2>
                    <p className="mt-2 text-sm leading-relaxed text-paper-muted">
                        To protect privacy, the shared field note appears once
                        at least 10 people have shared anonymous check-ins.
                    </p>
                </div>
            ) : (
                <>
                    <h2
                        id="pulse-field-note-heading"
                        className="mt-4 font-display text-2xl font-normal leading-snug tracking-[-0.03em] text-paper-ink sm:text-[28px]"
                    >
                        {overview.headline}
                    </h2>
                    <p className="mt-2.5 max-w-3xl text-sm leading-relaxed text-paper-muted">
                        {overview.summary}
                    </p>

                    {overview.highlights.length > 0 && (
                        <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                            {overview.highlights.map((item, idx) => (
                                <li
                                    key={`${item.tag}-${idx}`}
                                    className="rounded-lg border border-paper-subtle bg-paper-raised p-3.5"
                                >
                                    <p className="text-[11px] font-semibold uppercase tracking-wider text-paper-accent-ink">
                                        {item.tag}
                                    </p>
                                    <p className="mt-1.5 text-xs leading-relaxed text-paper-ink">
                                        {item.text}
                                    </p>
                                </li>
                            ))}
                        </ul>
                    )}

                    {overview.gentleLine && (
                        <p className="mt-4 text-xs leading-relaxed text-paper-muted">
                            {overview.gentleLine}
                        </p>
                    )}

                    {overview.personalTieIn ? (
                        <div className="mt-4 rounded-lg border border-paper-border bg-paper-accent px-4 py-3 text-xs leading-relaxed text-paper-ink">
                            <span className="font-semibold text-paper-accent-ink">
                                Your place in the clearing:{' '}
                            </span>
                            {overview.personalTieIn}
                        </div>
                    ) : !signedIn ? (
                        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-paper-subtle bg-paper-sunken/70 px-4 py-3 text-xs text-paper-muted">
                            <span>
                                Take a check-in or log in to see how your latest
                                7-day reflection sits alongside the clearing.
                            </span>
                            <Link
                                to="/checkin"
                                className="font-semibold text-paper-accent-ink underline underline-offset-4 hover:text-paper-ink"
                            >
                                Start a check-in
                            </Link>
                        </div>
                    ) : null}

                    <p className="mt-4 border-t border-paper-subtle pt-3 text-[11px] leading-relaxed text-paper-muted">
                        {overview.source === 'ai'
                            ? 'Written by Mimu AI from anonymous, k-anonymized group counts only, never from personal notes or profiles. Shared reflection only, not medical advice.'
                            : 'Summarized from anonymous, k-anonymized group counts only, never from personal notes or profiles. Shared reflection only, not medical advice.'}
                    </p>
                </>
            )}
        </section>
    );
}
