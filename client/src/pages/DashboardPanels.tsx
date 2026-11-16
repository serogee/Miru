import { useState } from 'react';
import { Link } from 'react-router';
import type {
    AnswersResponse,
    AssessmentResult,
    Reflection,
} from '../../../shared/contracts';
import { asError, useResource, useServices } from '../app/Services';
import {
    inputStyle,
    Loading,
    Notice,
    Portrait,
    primary,
    quiet,
    weekLabel,
} from '../components/ui/primitives';
import { CategoryIcon } from '../components/ui/CategoryIcon';

export function weeklyCodeLabel(result: AssessmentResult) {
    return (
        result.weeklyCode ||
        (result.contextCode
            ? `Unresolved / ${result.contextCode}`
            : 'Context not recorded')
    );
}

export function ContextStrip({ result }: { result: AssessmentResult }) {
    return result.contextDimensions.length ? (
        <ul className="mt-3 grid gap-2 text-xs" aria-label="Weekly context">
            {result.contextDimensions.map((d) => (
                <li key={d.id} className="flex items-center gap-2">
                    <CategoryIcon id={d.id} className="size-4" />
                    <span>
                        {d.label}: <strong>{d.letter || '?'}</strong> ·{' '}
                        {d.meaning || 'Not enough answers'}
                    </span>
                </li>
            ))}
        </ul>
    ) : (
        <p className="mt-3 text-xs">Context not recorded</p>
    );
}

export function ResultDetails({ record }: { record: Reflection }) {
    const { result } = record;
    return (
        <div className="grid gap-5 text-sm leading-relaxed">
            <p>{result.description}</p>
            <dl className="grid gap-3 sm:grid-cols-2">
                <div>
                    <dt className="text-xs">Form code</dt>
                    <dd className="font-semibold">
                        {result.code || 'Unresolved'}
                    </dd>
                </div>
                <div>
                    <dt className="text-xs">Weekly code</dt>
                    <dd className="font-semibold">{weeklyCodeLabel(result)}</dd>
                </div>
            </dl>
            <p>
                The first four letters choose the form. Movement, Food &amp;
                drinks and Access add weekly context. They do not change Mimu’s
                appearance.
            </p>
            <ContextStrip result={result} />
            {result.contextDimensions.length > 0 && (
                <section>
                    <h3 className="font-display text-xl">Context pairs</h3>
                    <ul className="mt-3 grid gap-3 text-xs">
                        {result.contextDimensions.map((d) => (
                            <li key={d.id}>
                                <strong>{d.label}</strong>:{' '}
                                {d.pair
                                    .map((p) => `${p.letter} · ${p.label}`)
                                    .join(' / ')}
                                . {d.answered} of {d.total} numeric answers.
                            </li>
                        ))}
                    </ul>
                    <p className="mt-3 text-xs">
                        ? means there are not enough numeric answers. Not sure
                        answers are excluded.
                    </p>
                </section>
            )}
            <p className="capitalize">
                {result.body.variant} build{' '}
                <span className="normal-case">
                    {result.body.source === 'default'
                        ? '· default artwork'
                        : '· from measurement profile'}
                    . {result.body.reason}
                </span>
            </p>
            <p>{result.disclosure}</p>
            <p className="text-xs">
                Assessment: {result.releaseId}. Profile revision:{' '}
                {result.profileRevision}. Each saved week keeps its original
                versions.
            </p>
            {result.status === 'partial' && (
                <p>
                    No complete form code is assigned because at least one form
                    dimension is unresolved.
                </p>
            )}
            <Link className={quiet + ' justify-self-start'} to="/mimu-forms">
                Read the form guide
            </Link>
        </div>
    );
}

export function AnswersPanel({
    load,
    recordId,
}: {
    load: (signal: AbortSignal) => Promise<AnswersResponse>;
    recordId: string;
}) {
    const data = useResource(load, [recordId]);
    return data.loading ? (
        <Loading message="Loading answers…" />
    ) : data.error ? (
        <Notice error={data.error} onRetry={data.reload} />
    ) : (
        data.value && (
            <>
                <p className="mb-4 text-xs">
                    Questionnaire release: {data.value.releaseId}
                </p>
                <ol className="grid gap-4">
                    {data.value.answers.map((answer, i) => (
                        <li
                            key={answer.questionId}
                            className="border-b border-[#bac6a4] pb-3"
                        >
                            <p className="text-xs">
                                {answer.category} · {i + 1}
                            </p>
                            <p className="mt-1 text-sm">{answer.question}</p>
                            <p className="mt-2 text-sm font-semibold">
                                {answer.choice}
                            </p>
                        </li>
                    ))}
                </ol>
                <h3 className="mt-6 font-display text-xl">Weekly note</h3>
                <p className="mt-2 whitespace-pre-wrap text-sm">
                    {data.value.note || 'No note added.'}
                </p>
            </>
        )
    );
}

export function TrendsPanel({ items }: { items: Reflection[] }) {
    const { api } = useServices();
    const data = useResource(
        async (signal) =>
            Promise.all(
                [...items]
                    .sort((a, b) => a.weekStart.localeCompare(b.weekStart))
                    .map(async (record) => ({
                        record,
                        answers: await api.getAnswers(record.id, signal),
                    })),
            ),
        [api, items],
    );
    const [category, setCategory] = useState('');
    const [question, setQuestion] = useState('');
    if (items.length < 2)
        return (
            <p className="text-sm leading-relaxed">
                Two saved weeks are needed to see a trend. You can also select
                Examples in Past weeks to inspect the sample history.
            </p>
        );
    if (data.loading) return <Loading message="Loading weekly answers…" />;
    if (data.error) return <Notice error={data.error} onRetry={data.reload} />;
    const rows = data.value || [];
    const questions = [
        ...new Map(
            rows
                .flatMap((r) => r.answers.answers)
                .map((a) => [a.questionId, a]),
        ).values(),
    ];
    const categories = [...new Set(questions.map((a) => a.category))];
    const activeCategory = categories.includes(category)
        ? category
        : categories[0];
    const choices = questions.filter((a) => a.category === activeCategory);
    const activeQuestion = choices.some((a) => a.questionId === question)
        ? question
        : choices[0]?.questionId;
    const groups = new Map<string, typeof rows>();
    for (const row of rows) {
        const key = `${row.record.result.versions.questionnaire} / ${row.record.result.versions.scoring} / ${row.record.result.versions.context || 'no context rules'}`;
        groups.set(key, [...(groups.get(key) || []), row]);
    }
    return (
        <>
            <p className="mb-5 text-sm leading-relaxed">
                Your actual responses across loaded weeks. Different question or
                rule versions stay in separate groups.{' '}
                {items[0]?.sample && 'These are illustrative examples.'}
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
                <label className="grid gap-2 text-sm">
                    Category
                    <select
                        className={inputStyle}
                        value={activeCategory}
                        onChange={(e) => setCategory(e.target.value)}
                    >
                        {categories.map((c) => (
                            <option key={c}>{c}</option>
                        ))}
                    </select>
                </label>
                <label className="grid gap-2 text-sm">
                    Question
                    <select
                        className={inputStyle}
                        value={activeQuestion}
                        onChange={(e) => setQuestion(e.target.value)}
                    >
                        {choices.map((q) => (
                            <option value={q.questionId} key={q.questionId}>
                                {q.question}
                            </option>
                        ))}
                    </select>
                </label>
            </div>
            {[...groups].map(([version, group]) => (
                <section key={version} className="mt-6">
                    <h3 className="text-xs font-semibold">
                        Question / form / context rules: {version}
                    </h3>
                    <p className="mt-3 text-sm">
                        {group
                            .flatMap((row) => row.answers.answers)
                            .find(
                                (answer) =>
                                    answer.questionId === activeQuestion,
                            )?.question ||
                            'Question not recorded in this version.'}
                    </p>
                    <ol className="mt-3 grid gap-3">
                        {group.map(({ record, answers }) => (
                            <li
                                key={record.id}
                                className="grid gap-1 border-l-2 border-[#73866a] py-1 pl-3 text-sm"
                            >
                                <span className="text-xs">
                                    {weekLabel(
                                        record.weekStart,
                                        record.weekEnd,
                                    )}
                                </span>
                                <strong>
                                    {answers.answers.find(
                                        (a) => a.questionId === activeQuestion,
                                    )?.choice || 'Question not recorded'}
                                </strong>
                            </li>
                        ))}
                    </ol>
                    <h4 className="mt-5 text-xs font-semibold">
                        Weekly context changes
                    </h4>
                    <ul className="mt-2 grid gap-3">
                        {group.map(({ record }) => (
                            <li
                                key={record.id}
                                className="border-t border-[#bac6a4] pt-2"
                            >
                                <p className="text-xs">
                                    {record.weekStart} ·{' '}
                                    {record.result.contextCode ||
                                        'Context not recorded'}
                                </p>
                                <ContextStrip result={record.result} />
                            </li>
                        ))}
                    </ul>
                </section>
            ))}
        </>
    );
}

export function ComparePanel({
    current,
    items,
}: {
    current: Reflection;
    items: Reflection[];
}) {
    const options = items.filter((i) => i.id !== current.id);
    const [otherId, setOtherId] = useState(options[0]?.id || '');
    const other = options.find((i) => i.id === otherId);
    return !other ? (
        <p className="text-sm">
            Load another week from history to compare it with this result.
        </p>
    ) : (
        <>
            <label className="grid gap-2 text-sm">
                Compare with
                <select
                    className={inputStyle}
                    value={otherId}
                    onChange={(e) => setOtherId(e.target.value)}
                >
                    {options.map((i) => (
                        <option key={i.id} value={i.id}>
                            {i.weekStart} · {i.result.name}
                        </option>
                    ))}
                </select>
            </label>
            <div className="mt-5 grid gap-5 sm:grid-cols-2">
                {[current, other].map((i) => (
                    <section
                        key={i.id}
                        className="min-w-0 rounded border border-[#8fa57e] p-4"
                    >
                        <Portrait
                            artwork={i.result.artwork}
                            className="mx-auto h-44 w-full"
                        />
                        <p className="mt-2 text-xs">
                            {weekLabel(i.weekStart, i.weekEnd)}
                        </p>
                        <h3 className="mt-2 font-display text-2xl">
                            {i.result.name}
                        </h3>
                        <p className="mt-2 text-sm leading-relaxed">
                            {i.result.description}
                        </p>
                        <p className="mt-3 text-xs">
                            Form: {i.result.code || 'Unresolved'} ·{' '}
                            {i.result.body.variant} build
                        </p>
                        <ContextStrip result={i.result} />
                    </section>
                ))}
            </div>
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
                    link.download = `miru-${record.weekStart}.${format === 'json' ? 'json' : 'txt'}`;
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
                    Answers and weekly note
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
                    <select
                        className={inputStyle}
                        value={format}
                        onChange={(e) =>
                            setFormat(e.target.value as 'json' | 'text')
                        }
                    >
                        <option value="text">Plain text</option>
                        <option value="json">JSON</option>
                    </select>
                </label>
                {error && <Notice error={error} />}
                {done && <Notice>Your export is ready in downloads.</Notice>}
                <button
                    type="submit"
                    className={primary + ' justify-self-start'}
                    disabled={!answers && !result}
                >
                    {busy ? 'Preparing…' : 'Download export'}
                </button>
            </fieldset>
        </form>
    );
}
