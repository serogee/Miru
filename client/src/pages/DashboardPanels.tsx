import { Select } from '../components/ui/Select';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import type {
    AnswersResponse,
    AssessmentResult,
    Reflection,
} from '../../../shared/contracts';
import { asError, useResource, useServices } from '../app/Services';
import {
    entryDateLabel,
    inputStyle,
    Loading,
    Notice,
    Portrait,
    primary,
    quiet,
} from '../components/ui/primitives';
import { CategoryIcon } from '../components/ui/CategoryIcon';
import { entryProvenance } from './ReflectionTrends';
import { resultRig, shapeCodeOf } from '../../../shared/presentation';

export const MEANINGFUL_TSCORE_CHANGE = 4;
export const MIN_COMPARE_DAYS = 7;

export function entryGapDays(a: string, b: string): number {
    const aMs = Date.parse(`${a}T00:00:00Z`);
    const bMs = Date.parse(`${b}T00:00:00Z`);
    if (!Number.isFinite(aMs) || !Number.isFinite(bMs)) return 0;
    return Math.round(Math.abs(aMs - bMs) / 86_400_000);
}

export function defaultCompareEntry(
    current: Reflection,
    options: Reflection[],
): Reflection | undefined {
    const eligible = options.find(
        (item) =>
            item.result.releaseId === current.result.releaseId &&
            entryGapDays(current.entryDate, item.entryDate) >= MIN_COMPARE_DAYS,
    );
    return eligible ?? options[0];
}

export type TScoreComparison =
    | { kind: 'too-close' }
    | {
          kind: 'ready';
          rows: Array<{
              id: string;
              label: string;
              fromT: number;
              toT: number;
              delta: number;
              likelyRealShift: boolean;
          }>;
      };

export function compareTScoreShifts(
    current: Reflection,
    other: Reflection,
): TScoreComparison | null {
    if (current.result.releaseId !== other.result.releaseId) return null;
    const rows: Array<{
        id: string;
        label: string;
        fromT: number;
        toT: number;
        delta: number;
        likelyRealShift: boolean;
    }> = [];
    for (const dim of current.result.dimensions) {
        const prior = other.result.dimensions.find((d) => d.id === dim.id);
        if (
            typeof dim.tScore !== 'number' ||
            typeof prior?.tScore !== 'number'
        ) {
            continue;
        }
        const toT = Math.round(dim.tScore);
        const fromT = Math.round(prior.tScore);
        const delta = toT - fromT;
        rows.push({
            id: dim.id,
            label: dim.label,
            fromT,
            toT,
            delta,
            likelyRealShift: Math.abs(delta) >= MEANINGFUL_TSCORE_CHANGE,
        });
    }
    if (rows.length === 0) return null;
    const currentMs = Date.parse(`${current.entryDate}T00:00:00Z`);
    const otherMs = Date.parse(`${other.entryDate}T00:00:00Z`);
    if (
        !Number.isFinite(currentMs) ||
        !Number.isFinite(otherMs) ||
        Math.abs(currentMs - otherMs) < MIN_COMPARE_DAYS * 86_400_000
    ) {
        return { kind: 'too-close' };
    }
    return { kind: 'ready', rows };
}

export function weeklyCodeLabel(result: AssessmentResult) {
    if (result.weeklyCode) return result.weeklyCode;
    const shape = shapeCodeOf(result);
    if (result.contextCode) return `${shape} | Context ${result.contextCode}`;
    return shape;
}
export function ContextStrip({ result }: { result: AssessmentResult }) {
    return result.contextDimensions.length ? (
        <dl className="mt-3 grid gap-3 text-xs">
            {result.contextDimensions.map((d) => (
                <div key={d.id} className="flex items-start gap-2">
                    <CategoryIcon id={d.id} className="size-4" />
                    <div>
                        <dt className="font-semibold">{d.label}</dt>
                        <dd className="mt-1">
                            {d.letter || '?'} |{' '}
                            {d.meaning || 'Not enough numeric answers'}
                        </dd>
                    </div>
                </div>
            ))}
        </dl>
    ) : (
        <p className="mt-3 text-xs">Context not recorded</p>
    );
}
export function ResultDetails({ record }: { record: Reflection }) {
    const { result } = record;
    const tScoreDimensions = result.dimensions.filter(
        (d) => typeof d.tScore === 'number',
    );
    return (
        <div className="grid gap-6 text-sm leading-relaxed">
            <div className="grid grid-cols-[90px_1fr] items-center gap-4 sm:grid-cols-[140px_1fr]">
                <Portrait
                    rig={resultRig(result)}
                    outfit={record.outfit}
                    className="h-32 w-full sm:h-44"
                />
                <div>
                    <p className="text-xs">
                        {entryDateLabel(record.entryDate)}
                    </p>
                    <h3 className="mt-2 font-display text-3xl">
                        {result.name}
                    </h3>
                    <p className="mt-2 text-xs font-semibold">
                        Check-in code: {weeklyCodeLabel(result)}
                    </p>
                    <p className="mt-2 text-xs">{entryProvenance(record)}</p>
                </div>
            </div>
            {record.sample && (
                <Notice>
                    {record.sampleEdited
                        ? 'You have edited this sample entry. It retains its original assessment and illustrative measurement profile.'
                        : 'This sample entry was created for your test account. Past entries are read-only and can be deleted to try the dashboard. Its answers and measurements are illustrative.'}
                </Notice>
            )}
            <section>
                <h3 className="font-display text-xl">Form and build</h3>
                <p className="mt-3">{result.description}</p>
                <dl className="mt-4 grid grid-cols-2 gap-4 border-y border-paper-border py-4 text-xs">
                    <div>
                        <dt>Form code</dt>
                        <dd className="mt-1 font-semibold">
                            {result.code || shapeCodeOf(result)}
                        </dd>
                    </div>
                    <div>
                        <dt>Artwork build</dt>
                        <dd className="mt-1 capitalize">
                            {result.body.variant}
                        </dd>
                    </div>
                </dl>
                <p className="mt-3 text-xs">
                    {record.sample
                        ? 'This sample uses illustrative measurements.'
                        : result.body.source === 'default'
                          ? 'Default artwork is shown.'
                          : 'This build comes from your measurement profile.'}{' '}
                    {result.body.reason}
                </p>
                {tScoreDimensions.length > 0 && (
                    <dl
                        data-tscore-details
                        className="mt-4 grid gap-2 border-t border-paper-border pt-4 text-xs"
                    >
                        {tScoreDimensions.map((d) => {
                            const rounded = Math.round(d.tScore!);
                            const se =
                                typeof d.standardError === 'number'
                                    ? ` (± ${Math.round(d.standardError)} SE)`
                                    : '';
                            return (
                                <div
                                    key={d.id}
                                    className="flex flex-wrap items-baseline justify-between gap-2"
                                >
                                    <dt className="font-semibold">{d.label}</dt>
                                    <dd className="tabular-nums">
                                        {`T ${rounded}${se} | average is 50`}
                                        {d.normBand ? ` | ${d.normBand}` : ''}
                                        {d.letter ? ` | ${d.letter}` : ''}
                                        {d.nearCut && (
                                            <span
                                                data-near-cut
                                                className="ml-1.5 inline-block rounded border border-paper-border bg-paper-accent px-1.5 py-0.5 text-[10px] font-medium text-paper-muted"
                                            >
                                                Near the cut
                                            </span>
                                        )}
                                    </dd>
                                </div>
                            );
                        })}
                    </dl>
                )}
            </section>
            <section>
                <h3 className="font-display text-xl">Everyday context</h3>
                <p className="mt-2 text-xs">
                    Movement, Food &amp; drinks and Access describe the past 7
                    days without changing Mimu’s form or build.
                </p>
                <ContextStrip result={result} />
                {result.contextDimensions.length > 0 && (
                    <details className="mt-3">
                        <summary className="min-h-11 cursor-pointer py-3 text-xs hover:underline">
                            Read the context pairs and answer coverage
                        </summary>
                        <ul className="grid gap-3 text-xs">
                            {result.contextDimensions.map((d) => (
                                <li key={d.id}>
                                    <strong>{d.label}</strong>
                                    <span className="mt-1 block">
                                        {d.pair
                                            .map(
                                                (p) =>
                                                    `${p.letter} - ${p.label}`,
                                            )
                                            .join(' / ')}
                                    </span>
                                    <span className="mt-1 block">
                                        {d.answered} of {d.total} numeric
                                        answers. A question mark means there are
                                        not enough numeric answers.
                                    </span>
                                </li>
                            ))}
                        </ul>
                    </details>
                )}
            </section>
            <section>
                <h3 className="font-display text-xl">
                    How results are determined
                </h3>
                <p className="mt-3">{result.disclosure}</p>
                {result.status === 'partial' && (
                    <p className="mt-3">
                        No complete form code is assigned because at least one
                        form category is unresolved.
                    </p>
                )}
            </section>
            <details className="border-t border-paper-border pt-2">
                <summary className="min-h-11 cursor-pointer py-3 text-xs hover:underline">
                    Assessment details
                </summary>
                <dl className="grid gap-2 break-words text-xs">
                    <div>
                        <dt>Assessment release</dt>
                        <dd>{result.releaseId}</dd>
                    </div>
                    <div>
                        <dt>Profile revision</dt>
                        <dd>{result.profileRevision}</dd>
                    </div>
                    {Object.entries(result.versions).map(([name, version]) => (
                        <div key={name}>
                            <dt className="capitalize">{name}</dt>
                            <dd>{version}</dd>
                        </div>
                    ))}
                    {result.methods &&
                        Object.keys(result.methods).length > 0 && (
                            <div>
                                <dt>Scoring methods</dt>
                                <dd>
                                    {Object.entries(result.methods)
                                        .map(
                                            ([dimension, method]) =>
                                                `${dimension}: ${method}`,
                                        )
                                        .join(', ')}
                                </dd>
                            </div>
                        )}
                </dl>
            </details>
            <div className="flex flex-wrap items-center justify-end gap-4">
                <Link
                    className={quiet}
                    to={`/references?release=${encodeURIComponent(result.releaseId)}`}
                >
                    Scoring &amp; references
                </Link>
                <Link className={quiet} to="/mimu-forms">
                    Read the form guide
                </Link>
            </div>
        </div>
    );
}

export function AnswersPanel({
    load,
    recordId,
    record,
}: {
    load: (signal: AbortSignal) => Promise<AnswersResponse>;
    recordId: string;
    record: Reflection;
}) {
    const data = useResource(load, [recordId]);
    if (data.loading)
        return <Loading message="Loading answers…" shape="list" count={5} />;
    if (data.error) return <Notice error={data.error} onRetry={data.reload} />;
    if (!data.value) return null;
    const answers = data.value.answers;
    const groups = [...new Set(answers.map((a) => a.categoryId || a.category))];
    const uncertain = answers.filter((a) => a.notSure).length;
    return (
        <div className="grid gap-6">
            <div className="border-b border-paper-border pb-4">
                <p className="text-sm">{entryDateLabel(record.entryDate)}</p>
                <p className="mt-2 text-xs">
                    {answers.length - uncertain} numeric answers | {uncertain}{' '}
                    Not sure
                </p>
                {record.sample && (
                    <p className="mt-2 text-xs">{entryProvenance(record)}</p>
                )}
            </div>
            {groups.map((id) => {
                const rows = answers.filter(
                    (a) => (a.categoryId || a.category) === id,
                );
                return (
                    <section
                        key={id}
                        aria-label={rows[0].category + ' answers'}
                    >
                        <h3 className="mb-3 flex items-center gap-2 font-display text-xl">
                            <CategoryIcon
                                id={rows[0].categoryId || ''}
                                className="size-5"
                            />
                            {rows[0].category}
                        </h3>
                        <ol className="divide-y divide-paper-subtle">
                            {rows.map((answer) => (
                                <li
                                    key={answer.questionId}
                                    className="grid gap-2 py-3 first:pt-0 sm:grid-cols-[1fr_130px] sm:gap-6"
                                >
                                    <p className="flex gap-3 text-sm leading-relaxed">
                                        <span className="w-5 shrink-0 text-xs tabular-nums text-paper-muted">
                                            {answers.indexOf(answer) + 1}
                                        </span>
                                        <span>{answer.question}</span>
                                    </p>
                                    <p
                                        className={`pl-8 text-sm font-semibold sm:pl-0 ${answer.notSure ? 'text-paper-muted' : ''}`}
                                    >
                                        {answer.choice}
                                    </p>
                                </li>
                            ))}
                        </ol>
                    </section>
                );
            })}
            <section className="rounded border border-paper-border bg-paper-sunken p-4">
                <h3 className="font-display text-xl">Check-in note</h3>
                <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed">
                    {data.value.note || 'No note added for this check-in.'}
                </p>
            </section>
            <details className="border-t border-paper-border pt-2">
                <summary className="min-h-11 cursor-pointer py-3 text-xs hover:underline">
                    Assessment details
                </summary>
                <p className="break-words text-xs">
                    Questionnaire release: {data.value.releaseId}
                </p>
            </details>
        </div>
    );
}

export function ComparePanel({
    current,
    items,
    hasEarlier = false,
    loadEarlier,
    busy = false,
}: {
    current: Reflection;
    items: Reflection[];
    hasEarlier?: boolean;
    loadEarlier?: () => Promise<void>;
    busy?: boolean;
}) {
    const options = items.filter(
        (item) => item.entryDate !== current.entryDate,
    );
    const defaultOther = defaultCompareEntry(current, options);
    const [otherId, setOtherId] = useState(defaultOther?.id || '');
    useEffect(() => {
        setOtherId(defaultCompareEntry(current, options)?.id || '');
    }, [current.id]);
    const other = options.find((item) => item.id === otherId) || defaultOther;
    const comparison = other ? compareTScoreShifts(current, other) : null;
    return !other ? (
        <div className="grid gap-3">
            <p className="text-sm">
                Another saved check-in is needed to compare it with this result.
            </p>
            {hasEarlier && loadEarlier && (
                <button
                    className={quiet + ' justify-self-start'}
                    disabled={busy}
                    onClick={() => void loadEarlier()}
                >
                    {busy ? 'Loading earlier entries…' : 'Load earlier entries'}
                </button>
            )}
        </div>
    ) : (
        <>
            <div className="flex flex-wrap items-end justify-between gap-3">
                <label className="grid min-w-0 flex-1 gap-2 text-sm">
                    Compare with
                    <Select
                        className={inputStyle}
                        value={other.id}
                        onChange={(e) => setOtherId(e.target.value)}
                    >
                        {options.map((item) => {
                            const gap = entryGapDays(
                                current.entryDate,
                                item.entryDate,
                            );
                            const gapText = `${gap} ${gap === 1 ? 'day' : 'days'} apart`;
                            return (
                                <option key={item.id} value={item.id}>
                                    {item.entryDate} ({gapText}) |{' '}
                                    {item.result.name} | {entryProvenance(item)}
                                </option>
                            );
                        })}
                    </Select>
                </label>
                {hasEarlier && loadEarlier && (
                    <button
                        className={quiet}
                        disabled={busy}
                        onClick={() => void loadEarlier()}
                    >
                        {busy
                            ? 'Loading earlier entries…'
                            : 'Load earlier entries'}
                    </button>
                )}
            </div>
            <div className="mt-5 grid gap-5 sm:grid-cols-2">
                {[current, other].map((item) => (
                    <section
                        key={item.id}
                        className="min-w-0 rounded border border-paper-border p-4"
                    >
                        <Portrait
                            rig={resultRig(item.result)}
                            outfit={item.outfit}
                            className="mx-auto h-44 w-full"
                        />
                        <p className="mt-2 text-xs">
                            {entryDateLabel(item.entryDate)}
                        </p>
                        <p className="mt-1 text-xs">{entryProvenance(item)}</p>
                        <h3 className="mt-3 font-display text-2xl">
                            {item.result.name}
                        </h3>
                        <p className="mt-2 text-sm leading-relaxed">
                            {item.result.description}
                        </p>
                        <p className="mt-3 text-xs">
                            {weeklyCodeLabel(item.result)} |{' '}
                            {item.result.body.variant} build
                        </p>
                        <ContextStrip result={item.result} />
                    </section>
                ))}
            </div>
            {comparison?.kind === 'ready' && (
                <section
                    data-tscore-comparison
                    aria-label="T-score comparison"
                    className="mt-5 rounded border border-paper-border bg-paper-sunken p-4"
                >
                    <h3 className="font-display text-lg">T-score shifts</h3>
                    <dl className="mt-3 grid gap-2 text-xs">
                        {comparison.rows.map((row) => {
                            const signed =
                                row.delta > 0
                                    ? `+${row.delta} T`
                                    : `${row.delta} T`;
                            return (
                                <div
                                    key={row.id}
                                    className="flex flex-wrap items-baseline justify-between gap-2"
                                >
                                    <dt className="font-semibold">
                                        {row.label}
                                    </dt>
                                    <dd className="tabular-nums">
                                        {`T ${row.fromT} to T ${row.toT} (${signed})`}
                                        {row.likelyRealShift
                                            ? ' | Likely a real shift'
                                            : ''}
                                    </dd>
                                </div>
                            );
                        })}
                    </dl>
                    <p className="mt-3 text-xs leading-relaxed text-paper-muted">
                        Short 4-item PROMIS forms carry a standard error of
                        about 3 to 5 points. Across entries at least{' '}
                        {MIN_COMPARE_DAYS} days apart on the same release, a
                        change of {MEANINGFUL_TSCORE_CHANGE} or more T-score
                        points is likely a real shift, while smaller differences
                        are usually within typical measurement error.
                    </p>
                </section>
            )}
            {comparison?.kind === 'too-close' && (
                <p
                    data-tscore-comparison-gap
                    className="mt-4 text-xs leading-relaxed text-paper-muted"
                >
                    T-score shift notes appear for entries at least{' '}
                    {MIN_COMPARE_DAYS} days apart so their 7-day recall windows
                    do not overlap.
                </p>
            )}
            <p className="mt-4 text-xs leading-relaxed">
                Each result keeps its own assessment and profile versions.
                Differences can reflect a different release or measurement
                context.
            </p>
        </>
    );
}

export function ExportPanel({
    record,
    preview,
}: {
    record: Reflection;
    preview?: { sessionId: string; previewId: string };
}) {
    const { api } = useServices();
    const [answers, setAnswers] = useState(true),
        [result, setResult] = useState(true);
    const [format, setFormat] = useState<'json' | 'text'>('text');
    const [busy, setBusy] = useState(false),
        [done, setDone] = useState(false);
    const [error, setError] = useState<Error | null>(null);
    return (
        <form
            onSubmit={async (event) => {
                event.preventDefault();
                setBusy(true);
                setError(null);
                try {
                    const selection = { answers, result, format };
                    const blob = preview
                        ? await api.exportPreview(
                              preview.sessionId,
                              preview.previewId,
                              selection,
                          )
                        : await api.exportReflection(record.id, selection);
                    const url = URL.createObjectURL(blob),
                        link = document.createElement('a');
                    link.href = url;
                    link.download = `miru-${record.entryDate}.${format === 'json' ? 'json' : 'txt'}`;
                    link.click();
                    window.setTimeout(() => URL.revokeObjectURL(url), 10000);
                    setDone(true);
                } catch (reason) {
                    setError(asError(reason));
                } finally {
                    setBusy(false);
                }
            }}
        >
            <p className="text-sm leading-relaxed">
                Choose what to include. Date of birth, measurements and AI
                content are excluded.{' '}
                {preview && 'Exporting does not save this preview.'}
            </p>
            <fieldset disabled={busy} className="mt-5 grid gap-4">
                <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
                    <input
                        type="checkbox"
                        className="size-5"
                        checked={answers}
                        onChange={(e) => setAnswers(e.target.checked)}
                    />
                    Answers and check-in note
                </label>
                <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
                    <input
                        type="checkbox"
                        className="size-5"
                        checked={result}
                        onChange={(e) => setResult(e.target.checked)}
                    />
                    Calculated result and versions
                </label>
                <label className="grid gap-2 text-sm">
                    File format
                    <Select
                        className={inputStyle}
                        value={format}
                        onChange={(e) =>
                            setFormat(e.target.value as 'json' | 'text')
                        }
                    >
                        <option value="text">Plain text</option>
                        <option value="json">JSON</option>
                    </Select>
                </label>
                {error && <Notice error={error} />}
                {done && <Notice>Your export is ready in downloads.</Notice>}
                <button
                    type="submit"
                    className={primary + ' justify-self-end'}
                    disabled={!answers && !result}
                >
                    {busy ? 'Preparing…' : 'Download export'}
                </button>
            </fieldset>
        </form>
    );
}
