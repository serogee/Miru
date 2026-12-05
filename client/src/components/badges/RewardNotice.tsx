import { Droplet } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { Reward } from '../../lib/rewards';
import { badgeArt } from './BadgeShelf';

const CLOSE_AFTER_MS = 9000;

/**
 * Says what a saved check-in earned. It closes itself after 9 seconds, and
 * the countdown pauses while the pointer or keyboard focus is on it.
 */
export function RewardNotice({
    reward,
    onClose,
}: {
    reward: Reward;
    onClose: () => void;
}) {
    const [paused, setPaused] = useState(false);
    const remaining = useRef(CLOSE_AFTER_MS);
    const close = useRef(onClose);
    close.current = onClose;

    useEffect(() => {
        if (paused) return;
        const startedAt = Date.now();
        const timer = window.setTimeout(
            () => close.current(),
            remaining.current,
        );
        return () => {
            window.clearTimeout(timer);
            remaining.current -= Date.now() - startedAt;
        };
    }, [paused]);

    return (
        <div
            data-reward-notice
            role="status"
            onMouseEnter={() => setPaused(true)}
            onMouseLeave={() => setPaused(false)}
            onFocus={() => setPaused(true)}
            onBlur={() => setPaused(false)}
            className="miru-toast pointer-events-auto relative w-full max-w-[340px] overflow-hidden rounded border border-chrome-edge bg-chrome-notice px-3.5 py-3 text-xs text-cream shadow-[0_6px_20px_rgba(4,30,32,0.35)]"
        >
            <div className="flex items-start gap-3">
                <ul className="min-w-0 flex-1 space-y-1.5 leading-relaxed">
                    {reward.dew.map((line) => (
                        <li
                            key={line.label}
                            className="flex items-center gap-2"
                        >
                            <Droplet
                                className="size-3.5 shrink-0 text-mint"
                                aria-hidden="true"
                            />
                            <span>
                                +{line.amount} Dew {line.label}
                            </span>
                        </li>
                    ))}
                    {reward.badges.map((badge) => (
                        <li key={badge.id} className="flex items-center gap-2">
                            <img
                                src={badgeArt(badge.id, true)}
                                width={32}
                                height={32}
                                alt=""
                                className="size-6 shrink-0 [image-rendering:pixelated]"
                            />
                            <span>New badge: {badge.name}</span>
                        </li>
                    ))}
                </ul>
                <button
                    type="button"
                    aria-label="Dismiss"
                    className="-mr-1 -mt-1 rounded px-1.5 text-base leading-none text-cream/70 hover:text-cream"
                    onClick={onClose}
                >
                    ×
                </button>
            </div>
            <span
                aria-hidden="true"
                className="miru-toast-timer absolute inset-x-0 bottom-0 h-0.5 bg-mint/70"
            />
        </div>
    );
}
