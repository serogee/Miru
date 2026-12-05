import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import type { MimuForm, Reflection } from '../../../shared/contracts';
import {
    formRig,
    resultRig,
    shapeCodeOf,
    undecidedShapeName,
} from '../../../shared/presentation';
import { asError, useServices } from '../app/Services';
import {
    Dialog,
    DialogActions,
    Loading,
    Notice,
    Page,
    Portrait,
    primary,
    secondary,
} from '../components/ui/primitives';
import { layoutTimeline, recallWindow } from '../lib/timeline';
import {
    ContextStrip,
    compareTScoreShifts,
    defaultCompareEntry,
    entryGapDays,
    MIN_COMPARE_DAYS,
} from './DashboardPanels';

const SHAPING = 'shaping';

function formatDay(day: string, long = false) {
    return new Date(`${day}T12:00:00Z`).toLocaleDateString(undefined, {
        weekday: long ? 'long' : undefined,
        month: 'short',
        day: 'numeric',
        year: long ? 'numeric' : undefined,
        timeZone: 'UTC',
    });
}

function shapeOf(record: Reflection) {
    return shapeCodeOf(record.result);
}

function nameOf(record: Reflection) {
    return undecidedShapeName(shapeOf(record)) ?? record.result.name;
}

/** Whether an entry belongs to the chosen form, or to Still taking shape. */
function matches(record: Reflection, filter: string | null) {
    if (!filter) return true;
    if (filter === SHAPING) return shapeOf(record).includes('?');
    return record.result.code === filter;
}

/**
 * The flowing history: every saved check-in on one vertical line, newest at
 * the top, with long gaps folded so a break never looks like a failure.
 */
export function HistoryPage() {
    const { api, signedIn, account } = useServices();
    const weekStartsOn = account?.preferences.weekStartsOn ?? 1;
    const [items, setItems] = useState<Reflection[]>([]);
    const [cursor, setCursor] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<Error | null>(null);
    const [forms, setForms] = useState<MimuForm[]>([]);
    const [filter, setFilter] = useState<string | null>(null);
    const [focused, setFocused] = useState<string | null>(null);
    const [openId, setOpenId] = useState<string | null>(null);

    useEffect(() => {
        if (!signedIn) {
            setLoading(false);
            return;
        }
        const controller = new AbortController();
        setLoading(true);
        api.listHistory({ limit: 50 }, controller.signal)
            .then((page) => {
                setItems(page.items);
                setCursor(page.nextCursor);
            })
            .catch((reason) => {
                if (!controller.signal.aborted) setError(asError(reason));
            })
            .finally(() => {
                if (!controller.signal.aborted) setLoading(false);
            });
        api.getForms(controller.signal)
            .then(setForms)
            .catch(() => {
                // The line still works without the forms strip.
            });
        return () => controller.abort();
    }, [api, signedIn]);

    async function loadEarlier() {
        if (!cursor) return;
        setLoading(true);
        try {
            const page = await api.listHistory({ cursor, limit: 50 });
            setItems((current) => [...current, ...page.items]);
            setCursor(page.nextCursor);
        } catch (reason) {
            setError(asError(reason));
        } finally {
            setLoading(false);
        }
    }

    const shown = useMemo(
        () => items.filter((record) => matches(record, filter)),
        [items, filter],
    );
    const timeline = useMemo(
        () => layoutTimeline(shown, weekStartsOn),
        [shown, weekStartsOn],
    );
    const met = new Set(items.map((record) => record.result.code));
    const anyShaping = items.some((record) => shapeOf(record).includes('?'));
    const order = timeline.items.map((item) => item.entry);
    const openIndex = order.findIndex((record) => record.id === openId);
    const open = openIndex >= 0 ? order[openIndex]! : null;
    const lit = order.find((record) => record.id === (focused ?? openId));
    const recall = lit ? recallWindow(lit.entryDate) : null;

    if (!signedIn)
        return (
            <Page heading="Your history" caption="Every check-in on one line.">
                <section className="mt-8 max-w-xl rounded-xl border border-paper-border bg-paper p-5 text-paper-ink sm:p-7">
                    <h2 className="font-display text-2xl">
                        Your history opens after sign-in.
                    </h2>
                    <Link
                        className={primary + ' mt-5'}
                        to="/login?returnTo=%2Fhistory"
                    >
                        Log in to continue
                    </Link>
                </section>
            </Page>
        );

    return (
        <Page
            heading="Your history"
            caption="Every check-in on one line, newest at the top. Breaks fold away, so there is nothing to catch up on."
        >
            {forms.length > 0 && (
                <section
                    aria-labelledby="met-heading"
                    className="mt-8 rounded-xl border border-chrome-border bg-chrome-raised p-4"
                >
                    <h2 id="met-heading" className="font-display text-xl">
                        Forms you've met
                    </h2>
                    <p className="mt-1 text-xs text-chrome-muted">
                        Choose a form to show only its check-ins.
                    </p>
                    <div
                        data-forms-met
                        className="mt-3 flex gap-2 overflow-x-auto pb-1"
                    >
                        {forms.map((form) => {
                            const known = met.has(form.code);
                            const active = filter === form.code;
                            return (
                                <button
                                    key={form.code}
                                    type="button"
                                    data-form-chip={form.code}
                                    aria-pressed={active}
                                    disabled={!known}
                                    title={known ? form.name : 'Not met yet'}
                                    onClick={() =>
                                        setFilter(active ? null : form.code)
                                    }
                                    className={`flex shrink-0 flex-col items-center rounded-lg border px-2 py-1.5 text-[11px] disabled:cursor-default ${active ? 'border-mint bg-chrome-notice' : 'border-chrome-border'}`}
                                >
                                    <Portrait
                                        rig={formRig(form)}
                                        className={`h-12 w-9 ${known ? '' : 'opacity-25 brightness-0 invert-[0.35]'}`}
                                    />
                                    <span className={known ? '' : 'sr-only'}>
                                        {known ? form.name : 'Not met yet'}
                                    </span>
                                </button>
                            );
                        })}
                        <button
                            type="button"
                            data-form-chip={SHAPING}
                            aria-pressed={filter === SHAPING}
                            disabled={!anyShaping}
                            onClick={() =>
                                setFilter(filter === SHAPING ? null : SHAPING)
                            }
                            className={`shrink-0 self-stretch rounded-lg border px-3 text-[11px] disabled:opacity-50 ${filter === SHAPING ? 'border-mint bg-chrome-notice' : 'border-chrome-border'}`}
                        >
                            Still taking shape
                        </button>
                    </div>
                </section>
            )}
            {error && <Notice error={error} />}
            {loading && !items.length ? (
                <Loading
                    message="Gathering your check-ins…"
                    shape="list"
                    count={5}
                />
            ) : !shown.length ? (
                <p className="mt-8 text-sm text-chrome-muted">
                    {items.length
                        ? 'No check-ins with this form yet.'
                        : 'Your saved check-ins will gather here.'}
                </p>
            ) : (
                <section
                    aria-label="Check-in timeline"
                    data-timeline
                    className="relative mx-auto mt-8 max-w-3xl"
                    style={{ height: timeline.height }}
                >
                    <span
                        aria-hidden="true"
                        className="absolute bottom-0 left-1/2 top-0 w-0.5 -translate-x-1/2 bg-chrome-border"
                    />
                    {recall && (
                        <span
                            data-recall-window
                            aria-hidden="true"
                            className="absolute left-1/2 w-1.5 -translate-x-1/2 rounded-full bg-mint/80"
                            style={{
                                top: timeline.yForDay(recall.to),
                                height:
                                    timeline.yForDay(recall.from) -
                                    timeline.yForDay(recall.to),
                            }}
                        />
                    )}
                    {timeline.gaps.map((gap) => (
                        <span
                            key={gap.top}
                            data-gap
                            className="absolute left-1/2 flex items-center"
                            style={{
                                top: gap.top,
                                height: gap.bottom - gap.top,
                            }}
                        >
                            <span
                                aria-hidden="true"
                                className="absolute inset-y-2 left-0 w-2 -translate-x-1/2 bg-forest [background-image:radial-gradient(circle,#6e8975_1px,transparent_1.5px)] [background-size:4px_6px]"
                            />
                            <span className="relative ml-3 whitespace-nowrap text-[11px] text-chrome-muted">
                                {gap.days} days
                            </span>
                        </span>
                    ))}
                    {timeline.weeks.map((week) => (
                        <span
                            key={week.weekStart}
                            data-week-label
                            className="absolute left-0 hidden -translate-y-1/2 whitespace-nowrap text-[11px] text-chrome-muted sm:block"
                            style={{ top: week.y }}
                        >
                            {formatDay(week.weekStart)} to{' '}
                            {formatDay(week.weekEnd)}
                        </span>
                    ))}
                    {timeline.items.map(({ entry, y, side }) => (
                        <div key={entry.id}>
                            <span
                                aria-hidden="true"
                                className={`absolute left-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 ${lit?.id === entry.id ? 'border-mint bg-mint' : 'border-chrome-muted bg-forest'}`}
                                style={{ top: y }}
                            />
                            <button
                                type="button"
                                data-timeline-entry={entry.id}
                                data-side={side}
                                onMouseEnter={() => setFocused(entry.id)}
                                onMouseLeave={() => setFocused(null)}
                                onFocus={() => setFocused(entry.id)}
                                onBlur={() => setFocused(null)}
                                onClick={() => setOpenId(entry.id)}
                                className={`absolute flex -translate-y-1/2 items-center gap-2 rounded-lg px-2 py-1 text-left text-xs hover:bg-chrome-notice ${side === 'left' ? 'right-[calc(50%+20px)] flex-row-reverse text-right' : 'left-[calc(50%+20px)]'}`}
                                style={{ top: y }}
                            >
                                <Portrait
                                    rig={resultRig(entry.result)}
                                    outfit={entry.outfit}
                                    className="h-14 w-10 shrink-0"
                                />
                                <span>
                                    <span className="block font-semibold">
                                        {formatDay(entry.entryDate)}
                                    </span>
                                    <span className="block text-chrome-muted">
                                        {nameOf(entry)}
                                        {entry.sample ? ' | Sample' : ''}
                                    </span>
                                </span>
                            </button>
                        </div>
                    ))}
                </section>
            )}
            {cursor && (
                <div className="mt-6 text-center">
                    <button
                        type="button"
                        className={secondary}
                        disabled={loading}
                        onClick={loadEarlier}
                    >
                        Load earlier check-ins
                    </button>
                </div>
            )}
            {open && (
                <EntryDialog
                    record={open}
                    older={order.slice(openIndex + 1)}
                    hasNewer={openIndex > 0}
                    hasOlder={openIndex < order.length - 1}
                    onStep={(step) =>
                        setOpenId(order[openIndex + step]?.id ?? openId)
                    }
                    onClose={() => setOpenId(null)}
                />
            )}
        </Page>
    );
}

function EntryDialog({
    record,
    older,
    hasNewer,
    hasOlder,
    onStep,
    onClose,
}: {
    record: Reflection;
    older: Reflection[];
    hasNewer: boolean;
    hasOlder: boolean;
    onStep: (step: -1 | 1) => void;
    onClose: () => void;
}) {
    const { api } = useServices();
    const bodyRef = useRef<HTMLDivElement>(null);
    const [note, setNote] = useState<string | null>(null);
    const other = defaultCompareEntry(record, older);
    const shift = other ? compareTScoreShifts(record, other) : null;
    const scored = record.result.dimensions.filter(
        (dim) => typeof dim.tScore === 'number',
    );
    useEffect(() => {
        const controller = new AbortController();
        setNote(null);
        api.getAnswers(record.id, controller.signal)
            .then((response) => {
                if (!controller.signal.aborted) {
                    const trimmed = response.note.trim();
                    setNote(trimmed ? trimmed : null);
                }
            })
            .catch(() => {
                if (!controller.signal.aborted) setNote(null);
            });
        return () => controller.abort();
    }, [api, record.id]);
    useEffect(() => {
        function handleKeyDown(event: KeyboardEvent) {
            if (event.metaKey || event.ctrlKey || event.altKey) return;
            const target = event.target as HTMLElement | null;
            if (
                target &&
                ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
            )
                return;
            if (event.key === 'ArrowLeft' && hasNewer) {
                event.preventDefault();
                onStep(-1);
                bodyRef.current?.focus({ preventScroll: true });
            } else if (event.key === 'ArrowRight' && hasOlder) {
                event.preventDefault();
                onStep(1);
                bodyRef.current?.focus({ preventScroll: true });
            }
        }
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [hasNewer, hasOlder, onStep]);
    return (
        <Dialog title={nameOf(record)} onClose={onClose}>
            <div ref={bodyRef} tabIndex={-1} data-entry-dialog>
                <div className="flex items-center gap-4">
                    <Portrait
                        rig={resultRig(record.result)}
                        outfit={record.outfit}
                        className="h-24 w-16 shrink-0"
                    />
                    <div className="text-sm">
                        <p className="font-semibold">
                            {formatDay(record.entryDate, true)}
                        </p>
                        <p className="text-xs">
                            Shape code {shapeOf(record)}
                            {record.sample ? ' | Sample entry' : ''}
                        </p>
                    </div>
                </div>
                {scored.length > 0 && (
                    <ul className="mt-4 grid gap-1 text-sm">
                        {scored.map((dim) => (
                            <li key={dim.id} className="flex justify-between">
                                <span>{dim.label}</span>
                                <span className="tabular-nums">
                                    T {Math.round(dim.tScore!)}
                                    {typeof dim.standardError === 'number'
                                        ? ` ± ${Math.round(dim.standardError)}`
                                        : ''}
                                </span>
                            </li>
                        ))}
                    </ul>
                )}
                <div className="mt-4 border-t border-paper-border pt-3">
                    <ContextStrip result={record.result} />
                </div>
                {note && (
                    <div
                        data-entry-note
                        className="mt-3 rounded border border-paper-border bg-paper-raised p-3 text-xs leading-relaxed"
                    >
                        <p className="font-semibold text-paper-muted">
                            Your note
                        </p>
                        <p className="mt-1 whitespace-pre-wrap">{note}</p>
                    </div>
                )}
                <div className="mt-4 text-xs leading-relaxed">
                    {!other || !shift ? (
                        <p>There is no earlier check-in to compare with yet.</p>
                    ) : shift.kind === 'too-close' ? (
                        <p>
                            The nearest earlier check-in is less than{' '}
                            {MIN_COMPARE_DAYS} days away, so their windows
                            overlap and are not compared.
                        </p>
                    ) : (
                        <>
                            <p>
                                Compared with {formatDay(other.entryDate)},{' '}
                                {entryGapDays(
                                    record.entryDate,
                                    other.entryDate,
                                )}{' '}
                                days earlier:
                            </p>
                            <ul className="mt-1">
                                {shift.rows.map((row) => (
                                    <li key={row.id}>
                                        {row.label}: {row.fromT} to {row.toT}
                                        {row.likelyRealShift
                                            ? ' (likely a real shift)'
                                            : ' (within the usual wobble)'}
                                    </li>
                                ))}
                            </ul>
                        </>
                    )}
                </div>
                <DialogActions>
                    <button
                        type="button"
                        className={secondary}
                        disabled={!hasNewer}
                        onClick={() => onStep(-1)}
                    >
                        Newer
                    </button>
                    <button
                        type="button"
                        className={secondary}
                        disabled={!hasOlder}
                        onClick={() => onStep(1)}
                    >
                        Older
                    </button>
                    <Link
                        className={primary}
                        to={`/dashboard?id=${encodeURIComponent(record.id)}`}
                    >
                        Open in the clearing
                    </Link>
                </DialogActions>
            </div>
        </Dialog>
    );
}
