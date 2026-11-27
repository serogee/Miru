import {
    useEffect,
    useId,
    useRef,
    useState,
    type FormEvent,
    type PointerEvent,
} from 'react';
import { Link } from 'react-router';
import {
    ChevronUp,
    ClipboardList,
    Download,
    GitCompareArrows,
    Info,
    MessageCircle,
    Send,
    TrendingUp,
} from 'lucide-react';
import {
    REPORTED_MESSAGE,
    type ChatTurn,
    type ReadyResult,
} from '../integrations/contracts';
import { useServices } from '../app/Services';
import { createChatSession } from '../lib/chat-session';
import type { AiTarget, Reflection } from '../../../shared/contracts';
import { CategoryIcon } from '../components/ui/CategoryIcon';
import {
    Portrait,
    primary,
    secondary,
    weekLabel,
} from '../components/ui/primitives';
import { weeklyCodeLabel } from './DashboardPanels';

type Tool = 'answers' | 'trends' | 'compare' | 'export' | 'details' | 'delete';
type Props = {
    record: Reflection;
    preview: boolean;
    signedIn: boolean;
    sessionId: string | null;
    busy: boolean;
    buildChanged: boolean;
    save: () => Promise<void>;
    open: (tool: Tool) => void;
};

const MAX_CHAT_USER_TURNS = 8;
const MAX_CHAT_MESSAGE_CHARS = 280;

function Identity({ record, open }: { record: Reflection; open: () => void }) {
    return (
        <div
            className="pb-3 pr-11 [@media(min-width:640px)_and_(max-height:520px)]:flex [@media(min-width:640px)_and_(max-height:520px)]:items-center [@media(min-width:640px)_and_(max-height:520px)]:gap-3 [@media(min-width:640px)_and_(max-height:520px)]:py-1"
            data-result-identity
        >
            <h1 className="font-display text-[clamp(22px,2.5vw,30px)] leading-tight tracking-[-.04em] [@media(min-width:640px)_and_(max-height:520px)]:text-xl">
                {record.result.name}
            </h1>
            <div
                className="relative mt-1 [@media(min-width:640px)_and_(max-height:520px)]:mt-0 [@media(min-width:640px)_and_(max-height:520px)]:flex-1"
                data-code-row
            >
                <p
                    className="text-[11px] font-semibold leading-5"
                    aria-label="Weekly code"
                >
                    {weeklyCodeLabel(record.result)}
                    {!record.result.contextCode && (
                        <span className="font-normal">
                            {' '}
                            | Context not recorded
                        </span>
                    )}
                </p>
                <button
                    className="absolute -right-11 top-1/2 grid size-11 -translate-y-1/2 cursor-pointer place-items-center hover:text-mint"
                    aria-label={
                        record.sample
                            ? 'About this example'
                            : 'About this result'
                    }
                    onClick={open}
                >
                    <Info className="size-5" aria-hidden="true" />
                </button>
            </div>
        </div>
    );
}

function Statistics({ record }: { record: Reflection }) {
    const groups = [
        { label: 'Form', values: record.result.dimensions },
        {
            label: 'Context',
            values: record.result.categories.filter(
                (d) => !record.result.dimensions.some((f) => f.id === d.id),
            ),
        },
    ];
    return (
        <section
            aria-label="Overview statistics"
            className="rounded-[7px] border border-[#b6c59b] bg-cream p-3 text-ink sm:p-4 lg:p-5 [@media(max-height:650px)]:p-3 [@media(min-width:640px)_and_(max-height:520px)]:p-2"
        >
            <h2 className="sr-only">Overview statistics</h2>
            <div className="grid grid-cols-2 gap-3 sm:gap-5">
                {groups.map((group) => (
                    <section
                        key={group.label}
                        aria-label={group.label + ' statistics'}
                    >
                        <h3 className="mb-1 border-b border-[#bac6a4] pb-1 text-[10px] font-semibold uppercase tracking-wider">
                            {group.label}
                        </h3>
                        <dl className="grid">
                            {group.values.map((d) => (
                                <div
                                    key={d.id}
                                    data-stat-row
                                    className="grid min-h-6 grid-cols-[16px_1fr_auto] items-center gap-1 text-[11px] sm:text-xs [@media(max-height:650px)]:min-h-[22px]"
                                >
                                    <CategoryIcon
                                        id={d.id}
                                        className="size-4"
                                    />
                                    <dt className="leading-tight">
                                        {d.label}
                                        <span
                                            aria-hidden="true"
                                            className="mt-1 block h-0.5 rounded bg-[#cbd5b6]"
                                        >
                                            <span
                                                className="block h-full rounded bg-[#346757]"
                                                style={{
                                                    width: `${d.percentage ?? 0}%`,
                                                }}
                                            />
                                        </span>
                                    </dt>
                                    <dd className="text-right tabular-nums">
                                        {d.percentage === null
                                            ? '?'
                                            : `${Math.round(d.percentage)}%`}
                                    </dd>
                                </div>
                            ))}
                        </dl>
                    </section>
                ))}
            </div>
        </section>
    );
}
function AiStatus({
    target,
    signedIn,
}: {
    target: AiTarget;
    signedIn: boolean;
}) {
    const { api } = useServices();
    const targetKey =
        target.kind === 'preview'
            ? `preview:${target.checkinId}:${target.previewId}`
            : `reflection:${target.id}`;
    const [state, setState] = useState<
        | { kind: 'idle' }
        | { kind: 'loading' }
        | { kind: 'ready'; value: ReadyResult }
        | { kind: 'reported'; previous: ReadyResult }
        | { kind: 'error'; message: string }
    >({ kind: 'idle' });
    const [nonce, setNonce] = useState(0);
    const cache = useRef(new Map<string, ReadyResult>());
    const [chatOpen, setChatOpen] = useState(false);
    const [transcript, setTranscript] = useState<ChatTurn[]>([]);
    const [draft, setDraft] = useState('');
    const [chatBusy, setChatBusy] = useState(false);
    const [chatError, setChatError] = useState<string | null>(null);
    const [reportedTurns, setReportedTurns] = useState<number[]>([]);
    const [chatHeight, setChatHeight] = useState<number | null>(null);
    const chatScroll = useRef<HTMLDivElement>(null);
    const readyContent = useRef<HTMLDivElement>(null);
    const [chatSession] = useState(() => createChatSession(api.sendChatTurn));

    useEffect(() => {
        chatSession.cancel();
        setChatOpen(false);
        setTranscript([]);
        setDraft('');
        setChatBusy(false);
        setChatError(null);
        setReportedTurns([]);
        setChatHeight(null);
        if (!signedIn) {
            cache.current.clear();
            return;
        }
        const cached = nonce === 0 ? cache.current.get(targetKey) : undefined;
        if (cached) {
            setState({ kind: 'ready', value: cached });
            return;
        }
        let active = true;
        const controller = new AbortController();
        setState({ kind: 'loading' });
        void api
            .requestSuggestions(target, controller.signal)
            .then((result) => {
                if (!active) return;
                if (result.status === 'error') {
                    setState({ kind: 'error', message: result.message });
                } else {
                    if (result.status === 'ok') {
                        if (cache.current.size >= 50) {
                            const oldest = cache.current.keys().next().value;
                            if (oldest) cache.current.delete(oldest);
                        }
                        cache.current.set(targetKey, result);
                    }
                    setState({ kind: 'ready', value: result });
                }
            });
        return () => {
            active = false;
            controller.abort();
            chatSession.cancel();
        };
    }, [api, targetKey, signedIn, nonce]);

    const userTurnCount = transcript.filter(
        (turn) => turn.role === 'user',
    ).length;

    function scrollChatToEnd() {
        const node = chatScroll.current;
        if (node) node.scrollTop = node.scrollHeight;
    }

    function openChat() {
        if (state.kind !== 'ready') return;
        chatSession.cancel();
        setChatBusy(false);
        const opener = [state.value.intro, ...state.value.suggestions].join(
            '\n',
        );
        // Reuse the exact closed-state height: the card must never grow.
        setChatHeight(readyContent.current?.offsetHeight ?? null);
        setTranscript([{ role: 'assistant', text: opener }]);
        setChatError(null);
        setChatOpen(true);
    }

    async function sendMessage(event: FormEvent) {
        event.preventDefault();
        const message = draft.trim();
        if (chatBusy || !message || userTurnCount >= MAX_CHAT_USER_TURNS)
            return;
        setDraft('');
        scrollChatToEnd();
        await chatSession.send(
            target,
            transcript,
            message.slice(0, MAX_CHAT_MESSAGE_CHARS),
            {
                transcript: setTranscript,
                busy: setChatBusy,
                error: setChatError,
                restoreDraft: (failed) =>
                    setDraft((current) => current || failed),
            },
        );
        scrollChatToEnd();
    }

    return (
        <section
            aria-label="AI features"
            className="rounded-[7px] border border-[#b6c59b] bg-cream px-3 py-2 text-ink [@media(min-width:640px)_and_(max-height:520px)]:py-px"
        >
            <div className="flex items-baseline justify-between gap-2">
                <h2 className="font-display text-base [@media(min-width:640px)_and_(max-height:520px)]:text-sm">
                    AI description &amp; recommendation
                </h2>
                <div className="flex items-center gap-1.5">
                    {state.kind === 'ready' &&
                        (chatOpen ? (
                            <button
                                type="button"
                                onClick={() => {
                                    chatSession.cancel();
                                    setChatBusy(false);
                                    setChatOpen(false);
                                }}
                                aria-label="Close chat"
                                className="rounded-full border border-[#526553] px-1.5 text-[9px] font-semibold leading-[14px]"
                            >
                                Close
                            </button>
                        ) : (
                            <button
                                type="button"
                                data-ai-chat-pill
                                onClick={openChat}
                                className="inline-flex items-center gap-0.5 rounded-full border border-[#526553] px-1.5 text-[9px] font-semibold leading-[14px] hover:bg-[#e6edd8]"
                            >
                                <MessageCircle
                                    className="size-2.5"
                                    aria-hidden="true"
                                />
                                Chat
                            </button>
                        ))}
                </div>
            </div>
            <p className="mt-0.5 text-[10px] leading-snug text-[#476650] [@media(min-width:640px)_and_(max-height:520px)]:mt-0 [@media(min-width:640px)_and_(max-height:520px)]:text-[9px]">
                Reflection tool, not a diagnosis. AI, not a clinician.
            </p>
            {!signedIn ? (
                <p className="mt-1 text-[11px]">
                    Log in to get suggestions for this result.
                </p>
            ) : state.kind === 'loading' ? (
                <p role="status" className="mt-1 text-[11px]">
                    Finding a few gentle ideas…
                </p>
            ) : state.kind === 'error' ? (
                <div className="mt-1 text-[11px]">
                    <p>{state.message}</p>
                    <button
                        className="underline"
                        onClick={() => setNonce((n) => n + 1)}
                    >
                        Try again
                    </button>
                </div>
            ) : state.kind === 'reported' ? (
                <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px]">
                    <p>{REPORTED_MESSAGE}</p>
                    <button
                        type="button"
                        className="underline"
                        onClick={() =>
                            setState({ kind: 'ready', value: state.previous })
                        }
                    >
                        Show ideas again
                    </button>
                </div>
            ) : state.kind === 'ready' ? (
                chatOpen ? (
                    <div
                        className="mt-1 flex flex-col overflow-hidden text-[11px]"
                        style={chatHeight ? { height: chatHeight } : undefined}
                        data-ai-chat
                    >
                        <div
                            ref={chatScroll}
                            role="log"
                            aria-label="AI chat messages"
                            data-ai-transcript
                            className="min-h-0 flex-1 overflow-y-auto rounded border border-[#cbd5b6] bg-white/40 p-1.5"
                        >
                            {transcript.map((turn, index) => (
                                <div key={index} className="mb-1 last:mb-0">
                                    <p>
                                        <span className="font-semibold">
                                            {turn.role === 'user'
                                                ? 'You'
                                                : 'Mimu'}
                                            :{' '}
                                        </span>
                                        {turn.text}
                                    </p>
                                    {turn.role === 'assistant' &&
                                        (reportedTurns.includes(index) ? (
                                            <p className="text-[10px] text-[#526553]">
                                                {REPORTED_MESSAGE}
                                            </p>
                                        ) : (
                                            <button
                                                type="button"
                                                className="mt-0.5 text-[10px] underline"
                                                onClick={() =>
                                                    setReportedTurns([
                                                        ...reportedTurns,
                                                        index,
                                                    ])
                                                }
                                            >
                                                Report reply
                                            </button>
                                        ))}
                                </div>
                            ))}
                            {chatBusy && (
                                <p role="status" className="text-[#526553]">
                                    Thinking…
                                </p>
                            )}
                        </div>
                        {chatError && (
                            <p role="alert" className="mt-1 text-[#8a3b3b]">
                                {chatError}
                            </p>
                        )}
                        {userTurnCount >= MAX_CHAT_USER_TURNS ? (
                            <p className="mt-1 text-[10px] text-[#526553]">
                                Conversation limit reached for this result.
                            </p>
                        ) : (
                            <form
                                onSubmit={sendMessage}
                                className="mt-1 flex gap-1"
                            >
                                <input
                                    value={draft}
                                    onChange={(event) =>
                                        setDraft(event.target.value)
                                    }
                                    maxLength={MAX_CHAT_MESSAGE_CHARS}
                                    aria-label="Message the AI"
                                    placeholder="Ask a gentle follow-up…"
                                    className="min-w-0 flex-1 rounded-full border border-[#b6c59b] bg-white px-2 py-0.5 text-[11px] outline-none focus:border-[#346757]"
                                />
                                <button
                                    type="submit"
                                    disabled={chatBusy || !draft.trim()}
                                    aria-label="Send message"
                                    className="grid size-6 shrink-0 place-items-center rounded-full bg-[#346757] text-cream disabled:opacity-50"
                                >
                                    <Send
                                        className="size-3"
                                        aria-hidden="true"
                                    />
                                </button>
                            </form>
                        )}
                    </div>
                ) : (
                    <div
                        className="mt-1 text-[11px] [@media(min-width:640px)_and_(max-height:520px)]:mt-0.5 [@media(min-width:640px)_and_(max-height:520px)]:max-h-[44px] [@media(min-width:640px)_and_(max-height:520px)]:overflow-y-auto [@media(min-width:640px)_and_(max-height:520px)]:text-[10px] [@media(min-width:640px)_and_(max-height:520px)]:leading-tight"
                        data-ai-suggestions
                        ref={readyContent}
                    >
                        <p>{state.value.intro}</p>
                        <div className="mt-1 grid gap-0.5">
                            {state.value.suggestions.map((item, index) => (
                                <p key={index}>{item}</p>
                            ))}
                        </div>
                        {state.value.status === 'fallback' && (
                            <p className="mt-1 text-[10px] text-[#526553]">
                                Live suggestions are unavailable right now.
                                These are general ideas.
                            </p>
                        )}
                        <button
                            className="mt-1 underline"
                            onClick={() =>
                                setState({
                                    kind: 'reported',
                                    previous: state.value,
                                })
                            }
                        >
                            Report this response
                        </button>
                    </div>
                )
            ) : null}
        </section>
    );
}
function ReflectionTools({
    open,
    className,
}: {
    open: Props['open'];
    className: string;
}) {
    return (
        <nav aria-label="Reflection tools" className={className}>
            {(
                [
                    {
                        id: 'answers',
                        label: 'Answers',
                        Icon: ClipboardList,
                    },
                    {
                        id: 'trends',
                        label: 'Trends',
                        Icon: TrendingUp,
                    },
                    {
                        id: 'compare',
                        label: 'Compare',
                        Icon: GitCompareArrows,
                    },
                    {
                        id: 'export',
                        label: 'Export',
                        Icon: Download,
                    },
                ] as const
            ).map(({ id, label, Icon }) => (
                <button
                    key={id}
                    className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-1 rounded-[4px] border border-[#6e8975] bg-forest px-1 py-2 text-xs text-cream hover:bg-[#254f48] hover:text-mint active:translate-y-px sm:text-[11px]"
                    onClick={() => open(id)}
                >
                    <Icon className="size-4 shrink-0" aria-hidden="true" />
                    {label}
                </button>
            ))}
        </nav>
    );
}
function ResultInformation({
    record,
    target,
    signedIn,
    open,
    expanded,
    onChange,
}: {
    record: Reflection;
    target: AiTarget;
    signedIn: boolean;
    open: Props['open'];
    expanded: boolean;
    onChange: (value: boolean) => void;
}) {
    const contentId = useId();
    const toggle = useRef<HTMLButtonElement>(null);
    const startY = useRef<number | null>(null);
    const dragged = useRef(false);
    function change(value: boolean) {
        onChange(value);
        if (!value) toggle.current?.focus({ preventScroll: true });
    }
    function finish(event: PointerEvent<HTMLButtonElement>) {
        if (startY.current === null) return;
        const distance = event.clientY - startY.current;
        startY.current = null;
        if (Math.abs(distance) < 24) return;
        dragged.current = true;
        change(distance < 0);
    }
    return (
        <section
            data-result-panel
            aria-label="Result information"
            className="absolute inset-x-0 bottom-0 z-10 flex max-h-[min(76dvh,100%)] flex-col overflow-hidden rounded-t-xl border border-[#6e8975] bg-forest sm:static sm:z-auto sm:block sm:max-h-none sm:overflow-visible sm:rounded-none sm:border-0 sm:bg-transparent"
            onKeyDown={(event) => {
                if (event.key === 'Escape' && expanded) {
                    event.preventDefault();
                    event.stopPropagation();
                    change(false);
                }
            }}
        >
            <button
                ref={toggle}
                aria-expanded={expanded}
                aria-controls={contentId}
                aria-label={
                    expanded ? 'Collapse result panel' : 'Expand result panel'
                }
                className="flex min-h-12 shrink-0 touch-none cursor-grab flex-col items-center justify-center gap-1 px-3 py-2 text-xs active:cursor-grabbing sm:hidden"
                onPointerDown={(event) => {
                    startY.current = event.clientY;
                    dragged.current = false;
                    event.currentTarget.setPointerCapture(event.pointerId);
                }}
                onPointerUp={finish}
                onPointerCancel={() => {
                    startY.current = null;
                }}
                onClick={(event) => {
                    if (dragged.current && event.detail !== 0) {
                        dragged.current = false;
                        return;
                    }
                    dragged.current = false;
                    change(!expanded);
                }}
                onKeyDown={(event) => {
                    if (event.key === 'ArrowUp') {
                        event.preventDefault();
                        change(true);
                    }
                    if (event.key === 'ArrowDown') {
                        event.preventDefault();
                        change(false);
                    }
                }}
            >
                <span
                    aria-hidden="true"
                    className="h-1 w-9 rounded-full bg-[#93aa91]"
                />
                <span className="flex items-center gap-2">
                    Results &amp; AI{' '}
                    <ChevronUp
                        aria-hidden="true"
                        className={`size-4 ${expanded ? 'rotate-180' : ''}`}
                    />
                </span>
            </button>
            <div
                id={contentId}
                className={`${expanded ? 'grid' : 'hidden'} min-h-0 gap-2 overflow-y-auto p-3 sm:grid sm:overflow-visible sm:p-0`}
            >
                <div
                    data-results-stack
                    className="grid gap-2 [@media(min-width:640px)_and_(max-height:520px)]:gap-1"
                >
                    <Statistics record={record} />
                    <AiStatus target={target} signedIn={signedIn} />
                </div>
                <ReflectionTools
                    open={open}
                    className="grid grid-cols-2 gap-2 sm:hidden"
                />
            </div>
        </section>
    );
}

export function ReflectionOverview({
    record,
    preview,
    signedIn,
    sessionId,
    busy,
    buildChanged,
    save,
    open,
}: Props) {
    const [expanded, setExpanded] = useState(false);
    const target: AiTarget =
        preview && sessionId
            ? { kind: 'preview', checkinId: sessionId, previewId: record.id }
            : { kind: 'reflection', id: record.id };
    return (
        <div className="mx-auto flex min-h-0 w-full max-w-[1130px] flex-1 flex-col gap-2">
            <header className="shrink-0" data-reflection-heading>
                <p
                    data-reflection-date
                    className="mb-1 text-[10px] text-[#c4d7c7] sm:text-[11px]"
                >
                    {weekLabel(record.weekStart, record.weekEnd)} (
                    {preview
                        ? 'Unsaved'
                        : record.sample
                          ? record.sampleEdited
                              ? 'Edited Sample Week'
                              : 'Sample Week'
                          : 'Saved'}
                    ){buildChanged && <span> | Build updated</span>}
                </p>
                <Identity record={record} open={() => open('details')} />
            </header>
            <div className="relative grid min-h-0 flex-1 items-center gap-2 sm:grid-cols-[1fr_1.1fr] sm:gap-4 [@media(min-width:640px)_and_(max-height:520px)]:grid-cols-[.8fr_1.2fr] [@media(min-width:640px)_and_(max-height:520px)]:gap-2">
                <div
                    data-clearing-scene
                    className="relative h-full min-h-0 [--ground-line:64px] sm:[--ground-line:8%] [@media(min-width:640px)_and_(max-height:520px)]:[--ground-line:48px]"
                >
                    <span
                        data-ground-shadow
                        aria-hidden="true"
                        className="absolute bottom-[calc(var(--ground-line)+4px)] left-1/2 h-3 w-[34%] max-w-[105px] -translate-x-1/2 rounded-[50%] bg-[#05272c]/50 blur-[4px]"
                    />
                    <Portrait
                        artwork={record.result.artwork}
                        priority
                        className="absolute bottom-[var(--ground-line)] left-1/2 h-[min(58%,280px)] w-[min(64%,255px)] -translate-x-1/2 object-bottom sm:h-[min(72%,370px)]"
                    />
                </div>
                <ResultInformation
                    record={record}
                    target={target}
                    signedIn={signedIn}
                    open={open}
                    expanded={expanded}
                    onChange={setExpanded}
                />
            </div>
            <footer
                data-reflection-actions
                className="flex shrink-0 items-center justify-between gap-2 pt-2 sm:grid sm:grid-cols-[auto_minmax(0,1fr)_auto]"
            >
                {preview ? (
                    <Link
                        className={secondary + ' bg-forest'}
                        to={`/checkin?session=${encodeURIComponent(sessionId!)}`}
                    >
                        Review answers
                    </Link>
                ) : (
                    <button
                        className={secondary + ' bg-forest'}
                        onClick={() => open('delete')}
                    >
                        Delete this week
                    </button>
                )}
                <ReflectionTools
                    open={open}
                    className="hidden grid-cols-4 gap-1 sm:grid sm:justify-self-center"
                />
                {preview ? (
                    <button
                        className={primary}
                        disabled={busy}
                        onClick={() => void save()}
                    >
                        {busy
                            ? 'Saving…'
                            : signedIn
                              ? 'Save this check-in'
                              : 'Log in to save'}
                    </button>
                ) : (
                    <Link
                        className={secondary + ' bg-forest'}
                        to={`/checkin?retake=${encodeURIComponent(record.id)}`}
                    >
                        Update this week
                    </Link>
                )}
            </footer>
        </div>
    );
}
