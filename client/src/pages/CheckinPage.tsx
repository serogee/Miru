import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import type { Answer, CheckinSession } from '../../../shared/contracts';
import { asError, useServices } from '../app/Services';
import {
    Dialog,
    Header,
    inputStyle,
    Loading,
    Notice,
    primary,
    quiet,
    secondary,
    weekLabel,
} from '../components/ui/primitives';

const tones: Record<string, string> = {
    rest: 'bg-[#c2c7ed]',
    feelings: 'bg-[#ecc6c0]',
    pressure: 'bg-[#eacb9f]',
    energy: 'bg-[#e5dfa7]',
    access: 'bg-[#bdcfdb]',
    food: 'bg-[#c6d6a8]',
    movement: 'bg-[#b7d4c8]',
};
export function CheckinPage() {
    const { api } = useServices();
    const navigate = useNavigate();
    const [params, setParams] = useSearchParams();
    const sessionId = params.get('session');
    const [session, setSession] = useState<CheckinSession | null>(null);
    const [answers, setAnswers] = useState<Answer[]>([]);
    const [note, setNote] = useState('');
    const [index, setIndex] = useState(0);
    const [error, setError] = useState<Error | null>(null);
    const [busy, setBusy] = useState(false);
    const [dialog, setDialog] = useState<'reset' | 'exit' | 'week' | null>(
        null,
    );
    const [attempt, setAttempt] = useState(0);
    const submitKey = useRef(crypto.randomUUID());
    const heading = useRef<HTMLHeadingElement>(null);
    useEffect(() => {
        let active = true;
        setError(null);
        setSession(null);
        (sessionId
            ? api.getCheckin(sessionId)
            : api.startCheckin({
                  ...(params.get('retake')
                      ? { retakeId: params.get('retake')! }
                      : {}),
                  ...(params.get('week')
                      ? { weekDate: params.get('week')! }
                      : {}),
              })
        )
            .then((value) => {
                if (!active) return;
                if (!sessionId) {
                    setParams({ session: value.id }, { replace: true });
                    return;
                }
                setSession(value);
                setAnswers(value.answers);
                setNote(value.note);
                const firstEmpty = value.questions.findIndex(
                    (question) =>
                        !value.answers.some(
                            (answer) => answer.questionId === question.id,
                        ),
                );
                setIndex(firstEmpty < 0 ? 0 : firstEmpty);
            })
            .catch((reason: unknown) => {
                if (active) setError(asError(reason));
            });
        return () => {
            active = false;
        };
    }, [api, sessionId, attempt]);
    useEffect(() => {
        heading.current?.focus({ preventScroll: true });
        document.querySelector('[data-question-scroll]')?.scrollTo(0, 0);
    }, [index]);
    useEffect(() => {
        const warn = (event: BeforeUnloadEvent) => {
            if (session) event.preventDefault();
        };
        window.addEventListener('beforeunload', warn);
        return () => window.removeEventListener('beforeunload', warn);
    }, [session]);
    async function persist(nextAnswers = answers, nextNote = note) {
        if (!session) return;
        const next = await api.saveDraft(session.id, {
            answers: nextAnswers,
            note: nextNote,
            expectedRevision: session.revision,
        });
        setSession(next);
        return next;
    }
    async function changeWeek(date: string) {
        setBusy(true);
        setError(null);
        try {
            if (session) await persist();
            setSession(null);
            setDialog(null);
            setParams({ week: date });
            setAttempt((value) => value + 1);
        } catch (reason) {
            setError(asError(reason));
        } finally {
            setBusy(false);
        }
    }
    async function next() {
        if (!session) return;
        setBusy(true);
        setError(null);
        try {
            if (index === session.questions.length - 1) {
                const value = await api.submit(session.id, {
                    answers,
                    note,
                    expectedRevision: session.revision,
                    idempotencyKey: submitKey.current,
                });
                navigate(
                    `/dashboard?session=${encodeURIComponent(session.id)}&preview=${encodeURIComponent(value.previewId)}`,
                );
            } else {
                await persist();
                setIndex((value) => value + 1);
            }
        } catch (reason) {
            setError(asError(reason));
        } finally {
            setBusy(false);
        }
    }
    if (!session)
        return (
            <>
                <Header />
                <main
                    id="main"
                    tabIndex={-1}
                    className="mx-auto max-w-xl px-5 py-16"
                >
                    <h1 className="font-display text-4xl">
                        Your weekly check-in
                    </h1>
                    {error ? (
                        <>
                            <Notice
                                error={error}
                                onRetry={() => setAttempt((n) => n + 1)}
                            />
                            <Link className={secondary} to="/login">
                                Return to demo sign-in
                            </Link>
                            <Link className={quiet} to="/dashboard">
                                Back to saved weeks
                            </Link>
                            <WeekChooser onChoose={changeWeek} busy={busy} />
                        </>
                    ) : (
                        <Loading message="Opening the questionnaire…" />
                    )}
                </main>
            </>
        );
    const question = session.questions[index];
    const category = session.categories.find(
        (item) => item.id === question.categoryId,
    )!;
    const selected = answers.find(
        (answer) => answer.questionId === question.id,
    )?.choiceId;
    const complete = answers.length === session.questions.length;
    return (
        <div className="flex h-dvh min-h-[540px] flex-col overflow-hidden">
            <Header
                caption="A little space for your week"
                actions={
                    <>
                        <button
                            className={quiet}
                            onClick={() => setDialog('reset')}
                        >
                            Reset
                        </button>
                        <button
                            className={quiet}
                            onClick={() => setDialog('exit')}
                        >
                            Exit <span aria-hidden="true">×</span>
                        </button>
                    </>
                }
                simple
            />
            <div className="flex min-h-0 flex-1">
                <aside className="hidden w-[232px] shrink-0 flex-col border-r border-[#496b60] px-7 py-9 md:flex">
                    <p className="text-xs text-[#c4d7c7]">Weekly check-in</p>
                    <p className="mt-2 text-xs leading-relaxed">
                        {weekLabel(session.weekStart, session.weekEnd)}
                    </p>
                    {!session.retakeId && (
                        <button
                            className={quiet + ' -ml-2 justify-start'}
                            onClick={() => setDialog('week')}
                        >
                            Change week
                        </button>
                    )}
                    <nav
                        aria-label="Check-in categories"
                        className="mt-10 grid gap-3"
                    >
                        {session.categories.map((item, number) => {
                            const questions = session.questions.filter(
                                (value) => value.categoryId === item.id,
                            );
                            const done = questions.every((value) =>
                                answers.some(
                                    (answer) => answer.questionId === value.id,
                                ),
                            );
                            return (
                                <button
                                    key={item.id}
                                    className={`flex min-h-11 cursor-pointer items-center gap-3 rounded px-2 text-left text-sm hover:bg-[#234f4b] disabled:opacity-50 ${item.id === category.id ? 'font-semibold text-cream' : 'text-[#c4d7c7]'}`}
                                    onClick={() =>
                                        setIndex(
                                            session.questions.findIndex(
                                                (value) =>
                                                    value.categoryId ===
                                                    item.id,
                                            ),
                                        )
                                    }
                                    disabled={busy}
                                >
                                    <span
                                        className={`grid size-6 shrink-0 place-items-center rounded-sm text-xs text-ink ${tones[item.id] || 'bg-mint'}`}
                                    >
                                        {done ? '✓' : number + 1}
                                    </span>
                                    {item.label}
                                </button>
                            );
                        })}
                    </nav>
                    <p className="mt-auto pt-8 text-xs leading-relaxed text-[#c4d7c7]">
                        There are no right answers.
                        <br />
                        Just your week, as it was.
                    </p>
                </aside>
                <main
                    id="main"
                    tabIndex={-1}
                    className="flex min-w-0 flex-1 flex-col"
                >
                    <div className="shrink-0 px-5 pt-6 sm:px-12 sm:pt-9">
                        <div className="mb-3 flex justify-between text-xs text-[#c4d7c7]">
                            <span className="hidden md:inline">
                                {category.label}
                            </span>
                            <label className="md:hidden">
                                <span className="sr-only">
                                    Question category
                                </span>
                                <select
                                    aria-label="Question category"
                                    value={category.id}
                                    disabled={busy}
                                    className="max-w-[150px] cursor-pointer rounded border border-[#759174] bg-forest py-1 text-cream"
                                    onChange={(event) =>
                                        setIndex(
                                            session.questions.findIndex(
                                                (item) =>
                                                    item.categoryId ===
                                                    event.target.value,
                                            ),
                                        )
                                    }
                                >
                                    {session.categories.map((item) => (
                                        <option key={item.id} value={item.id}>
                                            {item.label}
                                        </option>
                                    ))}
                                </select>
                            </label>
                            <span>
                                Question {index + 1} of{' '}
                                {session.questions.length}
                            </span>
                        </div>
                        <div
                            role="progressbar"
                            aria-label="Questions answered"
                            aria-valuenow={answers.length}
                            aria-valuemin={0}
                            aria-valuemax={session.questions.length}
                            className="flex gap-1"
                        >
                            {session.questions.map((item, number) => (
                                <span
                                    key={item.id}
                                    className={`h-1.5 min-w-0 flex-1 rounded-sm ${answers.some((answer) => answer.questionId === item.id) ? tones[item.categoryId] || 'bg-mint' : 'bg-[#658173]'} ${number === index ? 'outline outline-offset-2 outline-cream' : ''}`}
                                />
                            ))}
                        </div>
                    </div>
                    <div
                        data-question-scroll
                        className="min-h-0 flex-1 overflow-y-auto px-5 py-8 sm:px-12 sm:py-10"
                    >
                        <div className="mx-auto w-full max-w-[690px]">
                            <p className="mb-3 text-xs text-[#c4d7c7]">
                                Think about this past week.
                            </p>
                            <h1
                                ref={heading}
                                tabIndex={-1}
                                className="font-display text-[clamp(26px,3vw,40px)] font-normal leading-[1.2] tracking-[-0.035em] outline-none"
                            >
                                {question.prompt}
                            </h1>
                            <fieldset
                                className="mt-7 grid gap-2.5"
                                disabled={busy}
                            >
                                <legend className="sr-only">
                                    Choose one answer
                                </legend>
                                {question.choices.map((choice) => (
                                    <label
                                        key={choice.id}
                                        className={`flex min-h-[51px] cursor-pointer items-center gap-3 rounded-[5px] border px-4 py-3 text-sm transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-cream ${selected === choice.id ? 'border-mint bg-mint text-ink' : 'border-[#6d8a76] bg-[#123d3e] hover:border-cream hover:bg-[#234f4b]'}`}
                                    >
                                        <input
                                            type="radio"
                                            className="size-4 shrink-0 accent-[#153d3c]"
                                            name={question.id}
                                            value={choice.id}
                                            checked={selected === choice.id}
                                            onChange={() => {
                                                setAnswers((value) => [
                                                    ...value.filter(
                                                        (answer) =>
                                                            answer.questionId !==
                                                            question.id,
                                                    ),
                                                    {
                                                        questionId: question.id,
                                                        choiceId: choice.id,
                                                    },
                                                ]);
                                                submitKey.current =
                                                    crypto.randomUUID();
                                            }}
                                        />
                                        {choice.label}
                                    </label>
                                ))}
                            </fieldset>
                            {index === session.questions.length - 1 && (
                                <label className="mt-5 grid gap-2 text-sm">
                                    Anything else about your week?{' '}
                                    <span className="text-xs text-[#c4d7c7]">
                                        Optional, up to 5,000 characters.
                                    </span>
                                    <textarea
                                        maxLength={5000}
                                        value={note}
                                        onChange={(event) => {
                                            setNote(event.target.value);
                                            submitKey.current =
                                                crypto.randomUUID();
                                        }}
                                        className="min-h-24 rounded border border-[#8fa57e] bg-cream p-3 text-ink"
                                    />
                                </label>
                            )}
                            {error && <Notice error={error} />}
                        </div>
                    </div>
                    <footer className="flex shrink-0 items-center justify-between gap-4 border-t border-[#496b60] px-5 py-4 sm:px-12">
                        <button
                            className={secondary}
                            disabled={busy || index === 0}
                            onClick={() => setIndex((value) => value - 1)}
                        >
                            Back
                        </button>
                        <span className="hidden text-xs text-[#c4d7c7] md:block">
                            Your answers stay in this demo.
                        </span>
                        {!session.retakeId && (
                            <button
                                className={quiet + ' min-w-0 md:hidden'}
                                onClick={() => setDialog('week')}
                            >
                                Change week
                            </button>
                        )}
                        <button
                            className={primary + ' min-w-28'}
                            disabled={
                                busy ||
                                !selected ||
                                (index === session.questions.length - 1 &&
                                    !complete)
                            }
                            onClick={() => void next()}
                        >
                            {busy
                                ? 'Saving…'
                                : index === session.questions.length - 1
                                  ? 'Meet this week’s Mimu'
                                  : 'Next'}
                        </button>
                    </footer>
                </main>
            </div>
            {dialog === 'week' ? (
                <Dialog
                    title="Choose a check-in week"
                    onClose={() => setDialog(null)}
                >
                    <p className="text-sm leading-relaxed">
                        Choose any day in the current or a past week. Your
                        current draft is saved before opening another week.
                        Retakes keep their original dates.
                    </p>
                    {error && <Notice error={error} />}
                    <WeekChooser
                        initial={session.weekStart}
                        onChoose={changeWeek}
                        busy={busy}
                    />
                </Dialog>
            ) : (
                dialog && (
                    <Dialog
                        title={
                            dialog === 'reset'
                                ? 'Start this check-in again?'
                                : 'Leave your check-in?'
                        }
                        onClose={() => setDialog(null)}
                    >
                        <p className="text-sm leading-relaxed">
                            {dialog === 'reset'
                                ? 'This clears the answers in this draft. Your saved check-ins stay as they are.'
                                : 'Save this draft to return to it in this browser, or leave without saving your latest changes.'}
                        </p>
                        {error && <Notice error={error} />}
                        <div className="mt-6 flex flex-wrap gap-3">
                            <button
                                className={primary}
                                disabled={busy}
                                onClick={async () => {
                                    setBusy(true);
                                    setError(null);
                                    try {
                                        if (dialog === 'reset') {
                                            await persist([], '');
                                            setAnswers([]);
                                            setNote('');
                                            setIndex(0);
                                            setDialog(null);
                                        } else {
                                            await persist();
                                            navigate('/dashboard');
                                        }
                                    } catch (reason) {
                                        setError(asError(reason));
                                    } finally {
                                        setBusy(false);
                                    }
                                }}
                            >
                                {busy
                                    ? 'Saving…'
                                    : dialog === 'reset'
                                      ? 'Clear draft answers'
                                      : 'Save draft and exit'}
                            </button>
                            {dialog === 'exit' && (
                                <button
                                    className={secondary}
                                    onClick={() => navigate('/dashboard')}
                                >
                                    Leave without saving
                                </button>
                            )}
                            <button
                                className={quiet}
                                onClick={() => setDialog(null)}
                            >
                                Keep answering
                            </button>
                        </div>
                    </Dialog>
                )
            )}
        </div>
    );
}
function WeekChooser({
    initial = '',
    onChoose,
    busy,
}: {
    initial?: string;
    onChoose: (date: string) => Promise<void>;
    busy: boolean;
}) {
    const [date, setDate] = useState(initial);
    const currentDate = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Manila',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).format(new Date());
    return (
        <form
            className="mt-5 grid gap-4"
            onSubmit={(event) => {
                event.preventDefault();
                void onChoose(date);
            }}
        >
            <label className="grid gap-2 text-sm">
                A day in this week
                <input
                    className={inputStyle}
                    type="date"
                    max={currentDate}
                    required
                    value={date}
                    onChange={(event) => setDate(event.target.value)}
                />
            </label>
            <button
                className={primary + ' justify-self-start'}
                disabled={busy}
                type="submit"
            >
                {busy ? 'Opening…' : 'Open this week'}
            </button>
        </form>
    );
}
