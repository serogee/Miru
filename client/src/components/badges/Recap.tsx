import { Droplet } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { Reflection } from '../../../../shared/contracts';
import {
    resultRig,
    shapeCodeOf,
    undecidedShapeName,
} from '../../../../shared/presentation';
import { DEW } from '../../../../shared/rewards';
import { asError, useServices } from '../../app/Services';
import { publishDewBalance } from '../../lib/dew';
import { recapShifts, type RecapWeek } from '../../lib/recap';
import {
    Dialog,
    DialogActions,
    Notice,
    Portrait,
    primary,
} from '../ui/primitives';

function formatDay(day: string) {
    return new Date(`${day}T12:00:00Z`).toLocaleDateString(undefined, {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        timeZone: 'UTC',
    });
}

/** Last week's recap notice. It stays until Open recap, Later or ×. */
export function RecapNotice({
    onOpen,
    onLater,
}: {
    onOpen: () => void;
    onLater: () => void;
}) {
    return (
        <div
            data-recap-notice
            role="status"
            className="miru-toast pointer-events-auto w-full max-w-[340px] rounded border border-chrome-edge bg-chrome-notice px-3.5 py-3 text-xs text-cream shadow-[0_6px_20px_rgba(4,30,32,0.35)]"
        >
            <div className="flex items-start gap-3">
                <p className="min-w-0 flex-1 leading-relaxed">
                    Last week is ready to look back on.
                </p>
                <button
                    type="button"
                    aria-label="Dismiss"
                    className="-mr-1 -mt-1 rounded px-1.5 text-base leading-none text-cream/70 hover:text-cream"
                    onClick={onLater}
                >
                    ×
                </button>
            </div>
            <div className="mt-2 flex gap-3">
                <button
                    type="button"
                    className="rounded bg-mint px-3 py-1.5 font-semibold text-ink"
                    onClick={onOpen}
                >
                    Open recap
                </button>
                <button
                    type="button"
                    className="px-1 underline-offset-4 hover:underline"
                    onClick={onLater}
                >
                    Later
                </button>
            </div>
        </div>
    );
}

/**
 * The week in review: the week's Mimus in order, any shift that passes the
 * usual threshold and one gentle prompt. Opening it awards the recap Dew
 * once per week. It never compares weeks or names a best one.
 */
export function RecapDialog({
    week,
    items,
    onOpened,
    onClose,
}: {
    week: RecapWeek;
    items: Reflection[];
    onOpened?: () => void;
    onClose: () => void;
}) {
    const { api } = useServices();
    const shifts = recapShifts(week, items);
    const [earned, setEarned] = useState<'pending' | 'earned' | 'held'>(
        'pending',
    );
    const [error, setError] = useState<Error | null>(null);
    const opened = useRef(false);
    useEffect(() => {
        // Open once per dialog, even when React runs effects twice.
        if (opened.current) return;
        opened.current = true;
        api.openRecap(week.weekStart)
            .then((result) => {
                publishDewBalance(result.wallet.balance);
                setEarned(result.awarded ? 'earned' : 'held');
                onOpened?.();
            })
            .catch((reason) => setError(asError(reason)));
    }, [api, onOpened, week.weekStart]);
    return (
        <Dialog title="Last week in review" onClose={onClose}>
            <div data-recap-dialog>
                <p className="text-xs">
                    {formatDay(week.weekStart)} to {formatDay(week.weekEnd)}
                </p>
                <ol className="mt-3 flex gap-3 overflow-x-auto pb-1">
                    {week.entries.map((entry) => (
                        <li
                            key={entry.id}
                            className="flex w-20 shrink-0 flex-col items-center text-center text-[11px]"
                        >
                            <Portrait
                                rig={resultRig(entry.result)}
                                outfit={entry.outfit}
                                className="h-16 w-12"
                            />
                            <span className="font-semibold">
                                {formatDay(entry.entryDate)}
                            </span>
                            <span>
                                {undecidedShapeName(
                                    shapeCodeOf(entry.result),
                                ) ?? entry.result.name}
                            </span>
                        </li>
                    ))}
                </ol>
                <div className="mt-3 text-xs leading-relaxed">
                    {shifts.length ? (
                        <>
                            <p>
                                Compared with {formatDay(shifts[0]!.since)},
                                these moved more than the usual wobble:
                            </p>
                            <ul className="mt-1 list-disc pl-5">
                                {shifts.map((shift) => (
                                    <li key={shift.label}>
                                        {shift.label}: {shift.fromT} to{' '}
                                        {shift.toT}
                                    </li>
                                ))}
                            </ul>
                        </>
                    ) : (
                        <p>
                            Nothing moved more than the usual wobble since a
                            check-in at least a week earlier.
                        </p>
                    )}
                </div>
                <p className="mt-4 font-display text-lg">{week.prompt}</p>
                {earned === 'earned' && (
                    <p
                        data-recap-dew
                        className="mt-3 flex items-center gap-2 text-xs"
                    >
                        <Droplet className="size-3.5" aria-hidden="true" />+
                        {DEW.recap} Dew for looking back on your week
                    </p>
                )}
                {error && <Notice error={error} />}
                <DialogActions>
                    <button type="button" className={primary} onClick={onClose}>
                        Done
                    </button>
                </DialogActions>
            </div>
        </Dialog>
    );
}
