import { useEffect, useState } from 'react';
import type { EarnedBadgeRecord } from '../../../../shared/contracts';
import { BADGE_CATALOGUE } from '../../../../shared/badges';
import { useServices } from '../../app/Services';

const art = import.meta.glob<string>('../../assets/badges/*.png', {
    eager: true,
    import: 'default',
});

/** Returns the 32px badge art for a badge id, earned or not yet earned. */
export function badgeArt(id: string, earned: boolean): string | undefined {
    return art[
        `../../assets/badges/${id}-${earned ? 'earned' : 'not-yet'}.png`
    ];
}

function formatDay(day: string) {
    return new Date(`${day}T12:00:00Z`).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        timeZone: 'UTC',
    });
}

/**
 * Every badge, earned or not. Badges not earned yet show as soft outlines
 * with how to earn them, never as progress that could feel like falling
 * behind.
 */
export function BadgeShelf({ className = '' }: { className?: string }) {
    const { api, signedIn } = useServices();
    const [earned, setEarned] = useState<EarnedBadgeRecord[] | null>(null);

    useEffect(() => {
        if (!signedIn || !api?.getBadges) return;
        const controller = new AbortController();
        api.getBadges(controller.signal)
            .then((response) => setEarned(response.earned))
            .catch(() => {
                if (!controller.signal.aborted) setEarned(null);
            });
        return () => controller.abort();
    }, [api, signedIn]);

    if (!signedIn || earned === null) return null;
    const byId = new Map(earned.map((badge) => [badge.id, badge]));
    return (
        <section
            data-badge-shelf
            aria-labelledby="badge-shelf-heading"
            className={`rounded-xl border border-paper-border bg-paper p-5 text-paper-ink sm:p-7 ${className}`}
        >
            <h2 id="badge-shelf-heading" className="font-display text-2xl">
                Badges
            </h2>
            <p className="mt-2 max-w-lg text-xs leading-relaxed text-paper-muted">
                Badges count the days you show up, in any order and at any pace.
                Nothing resets when you take a break.
            </p>
            <ul className="mt-5 grid grid-cols-1 gap-3 auto-rows-fr sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                {BADGE_CATALOGUE.map((badge) => {
                    const held = byId.get(badge.id);
                    return (
                        <li
                            key={badge.id}
                            data-badge={badge.id}
                            data-earned={held ? 'true' : 'false'}
                            className="flex h-full min-h-[124px] items-start gap-3 rounded-lg border border-paper-border/70 p-3"
                        >
                            <img
                                src={badgeArt(badge.id, Boolean(held))}
                                width={32}
                                height={32}
                                alt=""
                                className="size-10 shrink-0 object-contain [image-rendering:pixelated]"
                            />
                            <div className="flex h-full min-w-0 flex-1 flex-col text-xs leading-snug">
                                <p className="font-semibold">{badge.name}</p>
                                <p className="mt-1 text-paper-muted">
                                    {held ? badge.description : badge.howToEarn}
                                </p>
                                {held && (
                                    <p className="mt-auto pt-1.5 text-[11px] text-paper-muted">
                                        Earned {formatDay(held.earnedOn)}
                                    </p>
                                )}
                                <span className="sr-only">
                                    {held ? 'Earned.' : 'Not earned yet.'}
                                </span>
                            </div>
                        </li>
                    );
                })}
            </ul>
        </section>
    );
}
