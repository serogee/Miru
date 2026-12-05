import {
    useEffect,
    useId,
    useRef,
    useState,
    type FormEvent,
    type PointerEvent,
    type ReactNode,
} from 'react';
import { Link } from 'react-router';
import {
    ArrowLeft,
    ArrowUpRight,
    ChevronDown,
    ChevronUp,
    ClipboardList,
    Download,
    Flag,
    GitCompareArrows,
    Info,
    MessageCircle,
    RotateCcw,
    Send,
    Sparkles,
    TrendingUp,
} from 'lucide-react';
import {
    REPORTED_MESSAGE,
    type ChatTurn,
    type ReadyResult,
} from '../integrations/contracts';
import { useServices } from '../app/Services';
import {
    clearStoredAiSuggestions,
    createChatSession,
    loadStoredAiChats,
    loadStoredAiSuggestions,
    persistStoredAiChats,
    persistStoredAiSuggestions,
} from '../lib/chat-session';
import type { AiTarget, Reflection } from '../../../shared/contracts';
import { MimuMiniAvatar } from '../components/mimu/MimuMiniAvatar';
import { CategoryIcon } from '../components/ui/CategoryIcon';
import {
    entryDateLabel,
    Portrait,
    primary,
    secondaryOnArt,
} from '../components/ui/primitives';
import { weeklyCodeLabel } from './DashboardPanels';
import { resultRig } from '../../../shared/presentation';
import { orientedPoleText, orientedTScore } from '../../../shared/dimensions';

type Tool = 'answers' | 'trends' | 'compare' | 'export' | 'details' | 'delete';
type Props = {
    record: Reflection;
    preview: boolean;
    signedIn: boolean;
    sessionId: string | null;
    busy: boolean;
    buildChanged: boolean;
    canUpdate?: boolean;
    notice?: ReactNode;
    save: () => Promise<void>;
    open: (tool: Tool) => void;
};

const MAX_CHAT_USER_TURNS = 15;
const MAX_CHAT_MESSAGE_CHARS = 280;
const QUICK_FOLLOW_UPS = [
    'What does my Mimu mean?',
    'Help me unwind tonight',
    'One tiny habit to try',
] as const;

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
                    aria-label="Check-in code"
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

function Statistics({
    record,
    open,
    onToggle,
}: {
    record: Reflection;
    open: boolean;
    onToggle: () => void;
}) {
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
            className={`shrink-0 rounded-[7px] border border-paper-border bg-paper text-paper-ink ${
                open
                    ? 'p-3 sm:p-4 lg:p-5 [@media(max-height:650px)]:p-3 [@media(min-width:640px)_and_(max-height:520px)]:px-2 [@media(min-width:640px)_and_(max-height:520px)]:py-1.5 [@media(min-width:640px)_and_(max-height:420px)]:py-1'
                    : 'px-3 py-2 [@media(min-width:640px)_and_(max-height:520px)]:py-1'
            }`}
        >
            <h2
                className={`m-0 font-display leading-tight ${
                    open
                        ? 'text-sm [@media(min-width:640px)_and_(max-height:520px)]:text-xs'
                        : 'text-base [@media(min-width:640px)_and_(max-height:520px)]:text-sm'
                }`}
            >
                <button
                    type="button"
                    data-panel-toggle="form"
                    aria-expanded={open}
                    aria-label={
                        open
                            ? 'Collapse form and context'
                            : 'Expand form and context'
                    }
                    onClick={onToggle}
                    className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-md text-left transition-colors hover:text-paper-accent-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-paper-accent-ink"
                >
                    <span>Form &amp; context</span>
                    <ChevronDown
                        className={`size-4 shrink-0 text-paper-muted transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
                        aria-hidden="true"
                    />
                </button>
            </h2>
            {open && (
                <div className="mt-2 grid grid-cols-2 gap-3 sm:gap-5 [@media(min-width:640px)_and_(max-height:520px)]:mt-1">
                    {groups.map((group) => (
                        <section
                            key={group.label}
                            aria-label={group.label + ' statistics'}
                        >
                            <h3 className="mb-1 border-b border-paper-border pb-1 text-[10px] font-semibold uppercase tracking-wider [@media(min-width:640px)_and_(max-height:520px)]:mb-0.5 [@media(min-width:640px)_and_(max-height:520px)]:pb-0.5 [@media(min-width:640px)_and_(max-height:520px)]:text-[9px]">
                                {group.label}
                            </h3>
                            <dl className="grid">
                                {group.values.map((d) => {
                                    const isTScore =
                                        !d.hideScore &&
                                        typeof d.tScore === 'number';
                                    const roundedT = isTScore
                                        ? Math.round(d.tScore!)
                                        : null;
                                    const plottedT =
                                        isTScore && d.orientation
                                            ? orientedTScore(
                                                  d.tScore!,
                                                  d.orientation,
                                              )
                                            : d.tScore;
                                    const pole =
                                        isTScore && d.orientation
                                            ? orientedPoleText(d.id, plottedT!)
                                            : null;
                                    const tCaption = isTScore
                                        ? [
                                              `T ${roundedT}`,
                                              'average is 50',
                                              pole,
                                          ]
                                              .filter(Boolean)
                                              .join(' | ')
                                        : undefined;
                                    const barWidth = isTScore
                                        ? `${Math.max(0, Math.min(100, ((plottedT! - 20) / 65) * 100))}%`
                                        : `${d.percentage ?? 0}%`;
                                    const contextMeaning = d.hideScore
                                        ? record.result.contextDimensions.find(
                                              (item) => item.id === d.id,
                                          )?.meaning
                                        : null;
                                    return (
                                        <div
                                            key={d.id}
                                            data-stat-row
                                            className="grid min-h-6 grid-cols-[16px_1fr_auto] items-center gap-1 text-[11px] sm:text-xs [@media(max-height:650px)]:min-h-[22px] [@media(min-width:640px)_and_(max-height:520px)]:min-h-[18px] [@media(min-width:640px)_and_(max-height:520px)]:text-[10px] [@media(min-width:640px)_and_(max-height:420px)]:min-h-[15px] [@media(min-width:640px)_and_(max-height:420px)]:text-[9.5px]"
                                        >
                                            <CategoryIcon
                                                id={d.id}
                                                className="size-4 [@media(min-width:640px)_and_(max-height:520px)]:size-3.5"
                                            />
                                            <dt className="min-w-0 leading-tight">
                                                {d.label}
                                                {d.hideScore ? (
                                                    contextMeaning && (
                                                        <span className="block truncate text-[10px] text-paper-muted [@media(min-width:640px)_and_(max-height:520px)]:hidden">
                                                            {contextMeaning}
                                                        </span>
                                                    )
                                                ) : (
                                                    <span
                                                        aria-hidden="true"
                                                        className="mt-1 block h-0.5 rounded bg-bar-track [@media(min-width:640px)_and_(max-height:520px)]:mt-0.5"
                                                    >
                                                        <span
                                                            className="block h-full rounded bg-bar-fill"
                                                            style={{
                                                                width: barWidth,
                                                            }}
                                                        />
                                                    </span>
                                                )}
                                            </dt>
                                            <dd
                                                className="text-right tabular-nums"
                                                title={
                                                    tCaption ||
                                                    contextMeaning ||
                                                    undefined
                                                }
                                            >
                                                {d.hideScore ? (
                                                    <span className="font-semibold">
                                                        {d.letter || '?'}
                                                    </span>
                                                ) : isTScore ? (
                                                    <>
                                                        {`T ${roundedT}`}
                                                        <span className="sr-only">
                                                            {` (${tCaption})`}
                                                        </span>
                                                    </>
                                                ) : d.percentage === null ? (
                                                    '?'
                                                ) : (
                                                    `${Math.round(d.percentage)}%`
                                                )}
                                            </dd>
                                        </div>
                                    );
                                })}
                            </dl>
                        </section>
                    ))}
                </div>
            )}
        </section>
    );
}
function AiStatus({
    target,
    revision,
    signedIn,
    open,
    onToggle,
    onOpenChat,
    onCloseChat,
}: {
    target: AiTarget;
    revision: number;
    signedIn: boolean;
    open: boolean;
    onToggle: () => void;
    onOpenChat: () => void;
    onCloseChat: () => void;
}) {
    const { api } = useServices();
    const targetKey =
        target.kind === 'preview'
            ? `preview:${target.checkinId}:${target.previewId}`
            : `reflection:${target.id}:r${revision}`;
    const [state, setState] = useState<
        | { kind: 'idle' }
        | { kind: 'loading' }
        | { kind: 'ready'; value: ReadyResult }
        | { kind: 'reported'; previous: ReadyResult }
        | { kind: 'error'; message: string }
    >({ kind: 'idle' });
    const [nonce, setNonce] = useState(0);
    const cache = useRef<Map<string, ReadyResult> | null>(null);
    if (cache.current === null) cache.current = loadStoredAiSuggestions();
    const chatCache = useRef<Map<string, ChatTurn[]> | null>(null);
    if (chatCache.current === null) chatCache.current = loadStoredAiChats();
    const [chatOpen, setChatOpen] = useState(false);
    const chatOpenRef = useRef(false);
    chatOpenRef.current = chatOpen;
    const onCloseChatRef = useRef(onCloseChat);
    onCloseChatRef.current = onCloseChat;
    const [transcript, setTranscript] = useState<ChatTurn[]>([]);
    const [draft, setDraft] = useState('');
    const [chatBusy, setChatBusy] = useState(false);
    const [chatError, setChatError] = useState<string | null>(null);
    const [reportedTurns, setReportedTurns] = useState<number[]>([]);
    const chatScroll = useRef<HTMLDivElement>(null);
    const [chatSession] = useState(() => createChatSession(api.sendChatTurn));

    useEffect(() => {
        chatSession.cancel();
        if (chatOpenRef.current) onCloseChatRef.current();
        setChatOpen(false);
        setTranscript([]);
        setDraft('');
        setChatBusy(false);
        setChatError(null);
        setReportedTurns([]);
        if (!signedIn) {
            cache.current!.clear();
            chatCache.current!.clear();
            clearStoredAiSuggestions();
            return;
        }
        const cached = nonce === 0 ? cache.current!.get(targetKey) : undefined;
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
                        if (cache.current!.size >= 50) {
                            const oldest = cache.current!.keys().next().value;
                            if (oldest) cache.current!.delete(oldest);
                        }
                        cache.current!.set(targetKey, result);
                        persistStoredAiSuggestions(cache.current!);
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

    useEffect(() => {
        const node = chatScroll.current;
        if (node) node.scrollTop = node.scrollHeight;
    }, [transcript, chatBusy, chatOpen]);

    const userTurnCount = transcript.filter(
        (turn) => turn.role === 'user',
    ).length;

    function openerTranscript(): ChatTurn[] {
        if (state.kind !== 'ready') return [];
        const opener = [state.value.intro, ...state.value.suggestions].join(
            '\n',
        );
        return [{ role: 'assistant', text: opener }];
    }

    function saveCompletedChat(completed: ChatTurn[]) {
        if (!chatCache.current) return;
        chatCache.current.delete(targetKey);
        if (chatCache.current.size >= 20) {
            const oldest = chatCache.current.keys().next().value;
            if (oldest) chatCache.current.delete(oldest);
        }
        chatCache.current.set(targetKey, completed);
        if (targetKey.startsWith('reflection:'))
            persistStoredAiChats(chatCache.current);
    }

    async function submitChatTurn(
        baseTranscript: ChatTurn[],
        rawMessage: string,
    ) {
        const message = rawMessage.trim().slice(0, MAX_CHAT_MESSAGE_CHARS);
        const turnsSoFar = baseTranscript.filter(
            (turn) => turn.role === 'user',
        ).length;
        if (chatBusy || !message || turnsSoFar >= MAX_CHAT_USER_TURNS) return;
        setDraft('');
        await chatSession.send(target, baseTranscript, message, {
            transcript: setTranscript,
            complete: saveCompletedChat,
            busy: setChatBusy,
            error: setChatError,
            restoreDraft: (failed) => setDraft((current) => current || failed),
        });
    }

    function openChat(initialPrompt?: string) {
        if (state.kind !== 'ready') return;
        chatSession.cancel();
        setChatBusy(false);
        const saved = chatCache.current?.get(targetKey);
        const savedUserTurns = saved
            ? saved.filter((turn) => turn.role === 'user').length
            : 0;
        const shouldUseSaved =
            Boolean(saved && saved.length >= 1) &&
            (!initialPrompt || savedUserTurns < MAX_CHAT_USER_TURNS);
        const initialTranscript = shouldUseSaved ? saved! : openerTranscript();
        onOpenChat();
        setTranscript(initialTranscript);
        setChatError(null);
        setChatOpen(true);
        if (initialPrompt)
            void submitChatTurn(initialTranscript, initialPrompt);
    }

    function resetChat() {
        if (state.kind !== 'ready') return;
        chatSession.cancel();
        setChatBusy(false);
        chatCache.current?.delete(targetKey);
        if (chatCache.current && targetKey.startsWith('reflection:'))
            persistStoredAiChats(chatCache.current);
        setDraft('');
        setChatError(null);
        setReportedTurns([]);
        setTranscript(openerTranscript());
    }

    function closeChat() {
        chatSession.cancel();
        setChatBusy(false);
        setChatOpen(false);
        onCloseChat();
    }

    async function sendMessage(event: FormEvent) {
        event.preventDefault();
        await submitChatTurn(transcript, draft);
    }

    return (
        <section
            aria-label="AI features"
            className={`rounded-[10px] border border-paper-border bg-paper px-3 py-2.5 text-paper-ink shadow-[0_6px_18px_rgba(5,31,34,0.16)] [@media(min-width:640px)_and_(max-height:520px)]:px-2.5 [@media(min-width:640px)_and_(max-height:520px)]:py-1.5 ${
                open
                    ? 'flex shrink-0 flex-col sm:min-h-0 sm:flex-1 sm:shrink sm:overflow-hidden'
                    : 'shrink-0'
            }`}
        >
            <div className="relative flex shrink-0 items-center justify-between gap-2 rounded-md">
                <h2 className="m-0 min-w-0 flex-1 font-display text-sm leading-tight min-[380px]:text-base [@media(min-width:640px)_and_(max-height:520px)]:text-sm">
                    <button
                        type="button"
                        data-panel-toggle="ai"
                        aria-expanded={open}
                        aria-label={
                            open ? 'Collapse AI panel' : 'Expand AI panel'
                        }
                        onClick={onToggle}
                        className="flex w-full min-w-0 cursor-pointer items-center gap-2 rounded-md text-left transition-colors hover:text-paper-accent-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-paper-accent-ink after:absolute after:inset-0 after:content-['']"
                    >
                        <span className="grid size-6 shrink-0 place-items-center rounded-full border border-paper-border bg-paper-accent [@media(min-width:640px)_and_(max-height:520px)]:size-5">
                            <MimuMiniAvatar className="size-4 [@media(min-width:640px)_and_(max-height:520px)]:size-3.5" />
                        </span>
                        <span className="truncate">
                            {chatOpen ? 'Chat with Mimu' : 'Mimu’s ideas'}
                        </span>
                    </button>
                </h2>
                <div className="flex shrink-0 items-center gap-1.5">
                    {open &&
                        state.kind === 'ready' &&
                        (chatOpen ? (
                            <div className="relative z-10 flex items-center gap-1">
                                {userTurnCount > 0 && (
                                    <button
                                        type="button"
                                        onClick={resetChat}
                                        aria-label="Start new chat"
                                        className="inline-flex min-h-7 cursor-pointer items-center gap-1 rounded-full border border-paper-border bg-paper-raised px-2 py-1 text-[11px] font-medium leading-4 text-paper-accent-ink transition-colors hover:border-paper-accent-ink hover:bg-paper-accent hover:text-paper-ink sm:min-h-6 sm:px-2 sm:py-0.5 sm:text-[10px]"
                                    >
                                        <RotateCcw
                                            className="size-2.5"
                                            aria-hidden="true"
                                        />
                                        New chat
                                    </button>
                                )}
                                <button
                                    type="button"
                                    onClick={closeChat}
                                    aria-label="Close chat"
                                    className="inline-flex min-h-7 cursor-pointer items-center gap-1 rounded-full border border-paper-input bg-paper-raised px-2.5 py-1 text-[11px] font-semibold leading-4 text-paper-ink transition-colors hover:bg-paper-accent sm:min-h-6 sm:px-2 sm:py-0.5 sm:text-[10px]"
                                >
                                    <ArrowLeft
                                        className="size-2.5"
                                        aria-hidden="true"
                                    />
                                    Ideas
                                </button>
                            </div>
                        ) : (
                            <button
                                type="button"
                                data-ai-chat-pill
                                onClick={() => openChat()}
                                className="relative z-10 inline-flex min-h-7 cursor-pointer items-center gap-1 rounded-full bg-paper-primary px-2.5 py-1 text-[11px] font-semibold leading-4 text-paper-primary-ink shadow-xs transition-opacity hover:opacity-90 sm:min-h-6 sm:py-0.5 sm:text-[10px]"
                            >
                                <MessageCircle
                                    className="size-2.5"
                                    aria-hidden="true"
                                />
                                <span>
                                    Chat
                                    <span className="hidden sm:inline">
                                        {' '}
                                        with Mimu
                                    </span>
                                </span>
                            </button>
                        ))}
                    <ChevronDown
                        className={`pointer-events-none size-4 shrink-0 text-paper-muted transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
                        aria-hidden="true"
                    />
                </div>
            </div>
            {open && (
                <>
                    <p className="mt-1 shrink-0 text-[10px] leading-snug text-paper-muted [@media(min-width:640px)_and_(max-height:520px)]:mt-0.5 [@media(min-width:640px)_and_(max-height:520px)]:text-[9px]">
                        Reflection tool, not a diagnosis. AI, not a clinician.
                    </p>
                    {!signedIn ? (
                        <div className="mt-2 rounded-lg border border-paper-subtle bg-paper-raised p-3 text-xs text-paper-ink">
                            <p>Log in to get suggestions for this result.</p>
                        </div>
                    ) : state.kind === 'loading' ? (
                        <div role="status" className="mt-2 grid gap-2">
                            <p className="text-[11px] font-medium text-paper-accent-ink">
                                Finding a few gentle ideas…
                            </p>
                            <div aria-hidden="true" className="grid gap-1.5">
                                <div className="h-7 animate-pulse rounded-md bg-paper-sunken" />
                                <div className="h-7 animate-pulse rounded-md bg-paper-sunken" />
                            </div>
                        </div>
                    ) : state.kind === 'error' ? (
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-paper-warn-border bg-paper-warn px-3 py-2 text-[11px] text-paper-warn-ink">
                            <p>{state.message}</p>
                            <button
                                type="button"
                                className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-paper-warn-border px-2 py-0.5 text-[10px] font-semibold hover:bg-paper-warn-border/20"
                                onClick={() => setNonce((n) => n + 1)}
                            >
                                <RotateCcw
                                    className="size-2.5"
                                    aria-hidden="true"
                                />
                                Try again
                            </button>
                        </div>
                    ) : state.kind === 'reported' ? (
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-paper-subtle bg-paper-raised px-3 py-2 text-[11px]">
                            <p>{REPORTED_MESSAGE}</p>
                            <button
                                type="button"
                                className="cursor-pointer font-medium text-paper-accent-ink underline"
                                onClick={() =>
                                    setState({
                                        kind: 'ready',
                                        value: state.previous,
                                    })
                                }
                            >
                                Show ideas again
                            </button>
                        </div>
                    ) : state.kind === 'ready' ? (
                        chatOpen ? (
                            <div
                                className="mt-1.5 flex h-[min(41dvh,255px)] flex-col text-[11px] sm:h-auto sm:min-h-0 sm:flex-1 [@media(min-width:640px)_and_(max-height:520px)]:mt-1"
                                data-ai-chat
                            >
                                <div
                                    ref={chatScroll}
                                    role="log"
                                    aria-label="AI chat messages"
                                    data-ai-transcript
                                    className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto rounded-lg border border-paper-subtle bg-paper-sunken/75 p-2.5 sm:p-3 [@media(min-width:640px)_and_(max-height:520px)]:gap-1.5 [@media(min-width:640px)_and_(max-height:520px)]:p-2"
                                >
                                    {transcript.map((turn, index) => {
                                        const isUser = turn.role === 'user';
                                        const lines =
                                            !isUser && index === 0
                                                ? turn.text
                                                      .split('\n')
                                                      .map((line) =>
                                                          line.trim(),
                                                      )
                                                      .filter(Boolean)
                                                : null;
                                        return (
                                            <div
                                                key={index}
                                                data-chat-bubble={turn.role}
                                                className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                                            >
                                                <div
                                                    className={`flex max-w-[92%] items-end gap-1.5 ${isUser ? 'flex-row-reverse' : 'flex-row'}`}
                                                >
                                                    {!isUser && (
                                                        <span
                                                            aria-hidden="true"
                                                            className="mb-0.5 grid size-5 shrink-0 place-items-center rounded-full border border-paper-border bg-paper-accent"
                                                        >
                                                            <MimuMiniAvatar className="size-3.5" />
                                                        </span>
                                                    )}
                                                    <div
                                                        role={
                                                            turn.tone
                                                                ? 'note'
                                                                : undefined
                                                        }
                                                        data-support-callout={
                                                            turn.tone
                                                        }
                                                        className={`whitespace-pre-line break-words px-3 py-2 text-xs leading-relaxed [@media(min-width:640px)_and_(max-height:520px)]:px-2.5 [@media(min-width:640px)_and_(max-height:520px)]:py-1.5 [@media(min-width:640px)_and_(max-height:520px)]:text-[11px] ${
                                                            isUser
                                                                ? 'rounded-2xl rounded-tr-sm bg-paper-primary text-paper-primary-ink shadow-[0_1px_3px_rgba(21,61,60,0.16)]'
                                                                : turn.tone ===
                                                                    'crisis'
                                                                  ? 'rounded-xl border border-paper-warn-border bg-paper-warn text-paper-warn-ink shadow-[0_1px_3px_rgba(94,51,34,0.08)]'
                                                                  : turn.tone ===
                                                                      'support'
                                                                    ? 'rounded-xl border border-paper-border bg-paper-accent text-paper-ink shadow-[0_1px_3px_rgba(21,61,60,0.08)]'
                                                                    : 'rounded-2xl rounded-tl-sm border border-paper-subtle bg-paper-raised text-paper-ink shadow-[0_1px_2px_rgba(21,61,60,0.06)]'
                                                        }`}
                                                    >
                                                        {turn.tone && (
                                                            <p
                                                                className={`mb-1 text-[10px] font-semibold uppercase tracking-wider ${
                                                                    turn.tone ===
                                                                    'crisis'
                                                                        ? 'text-paper-warn-ink'
                                                                        : 'text-paper-accent-ink'
                                                                }`}
                                                            >
                                                                {turn.tone ===
                                                                'crisis'
                                                                    ? 'Support resources'
                                                                    : 'Gentle care'}
                                                            </p>
                                                        )}
                                                        {lines &&
                                                        lines.length > 1 ? (
                                                            <div>
                                                                <p className="font-medium text-paper-ink">
                                                                    {lines[0]}
                                                                </p>
                                                                <ul className="mt-1.5 grid gap-1 text-[11px] text-paper-muted">
                                                                    {lines
                                                                        .slice(
                                                                            1,
                                                                        )
                                                                        .map(
                                                                            (
                                                                                line,
                                                                                lineIndex,
                                                                            ) => (
                                                                                <li
                                                                                    key={
                                                                                        lineIndex
                                                                                    }
                                                                                    className="flex items-start gap-1.5"
                                                                                >
                                                                                    <span
                                                                                        aria-hidden="true"
                                                                                        className="mt-1.5 size-1 shrink-0 rounded-full bg-bar-fill"
                                                                                    />
                                                                                    <span>
                                                                                        {
                                                                                            line
                                                                                        }
                                                                                    </span>
                                                                                </li>
                                                                            ),
                                                                        )}
                                                                </ul>
                                                            </div>
                                                        ) : (
                                                            turn.text
                                                        )}
                                                        {turn.tone ===
                                                            'crisis' && (
                                                            <p className="mt-1.5 border-t border-paper-warn-border/60 pt-1.5 text-[11px] text-paper-warn-ink">
                                                                If you are in
                                                                immediate
                                                                danger, contact
                                                                local emergency
                                                                services, a
                                                                local crisis
                                                                helpline, or
                                                                someone you
                                                                trust.
                                                            </p>
                                                        )}
                                                    </div>
                                                </div>
                                                {!isUser &&
                                                    (reportedTurns.includes(
                                                        index,
                                                    ) ? (
                                                        <p className="mt-0.5 pl-7 text-[10px] text-paper-muted">
                                                            {REPORTED_MESSAGE}
                                                        </p>
                                                    ) : (
                                                        <button
                                                            type="button"
                                                            className="mt-0.5 inline-flex cursor-pointer items-center gap-1 pl-7 text-[10px] text-paper-muted opacity-75 transition-opacity hover:text-paper-ink hover:opacity-100"
                                                            onClick={() =>
                                                                setReportedTurns(
                                                                    [
                                                                        ...reportedTurns,
                                                                        index,
                                                                    ],
                                                                )
                                                            }
                                                        >
                                                            <Flag
                                                                className="size-2.5"
                                                                aria-hidden="true"
                                                            />
                                                            Report reply
                                                        </button>
                                                    ))}
                                            </div>
                                        );
                                    })}
                                    {chatBusy && (
                                        <div className="flex items-end gap-1.5">
                                            <span
                                                aria-hidden="true"
                                                className="mb-0.5 grid size-5 shrink-0 place-items-center rounded-full border border-paper-border bg-paper-accent"
                                            >
                                                <MimuMiniAvatar className="size-3.5" />
                                            </span>
                                            <p
                                                role="status"
                                                className="inline-flex items-center gap-1 rounded-2xl rounded-tl-sm border border-paper-subtle bg-paper-raised px-3 py-2.5 text-[11px] text-paper-muted shadow-[0_1px_2px_rgba(21,61,60,0.06)]"
                                            >
                                                <span className="sr-only">
                                                    Thinking…
                                                </span>
                                                <span
                                                    aria-hidden="true"
                                                    className="size-1.5 rounded-full bg-bar-fill [animation:miru-dot-bounce_1.1s_infinite_ease-in-out]"
                                                />
                                                <span
                                                    aria-hidden="true"
                                                    className="size-1.5 rounded-full bg-bar-fill [animation:miru-dot-bounce_1.1s_0.16s_infinite_ease-in-out]"
                                                />
                                                <span
                                                    aria-hidden="true"
                                                    className="size-1.5 rounded-full bg-bar-fill [animation:miru-dot-bounce_1.1s_0.32s_infinite_ease-in-out]"
                                                />
                                            </p>
                                        </div>
                                    )}
                                </div>
                                {userTurnCount === 0 && !chatBusy && (
                                    <div
                                        aria-label="Quick follow-up ideas"
                                        className="mt-1.5 flex shrink-0 flex-nowrap gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap sm:overflow-visible sm:pb-0 [@media(min-width:640px)_and_(max-height:520px)]:hidden"
                                    >
                                        {QUICK_FOLLOW_UPS.map((chip) => (
                                            <button
                                                key={chip}
                                                type="button"
                                                onClick={() =>
                                                    void submitChatTurn(
                                                        transcript,
                                                        chip,
                                                    )
                                                }
                                                className="min-h-8 shrink-0 cursor-pointer whitespace-nowrap rounded-full border border-paper-border bg-paper-raised px-2.5 py-1 text-[11px] font-medium text-paper-accent-ink transition-colors hover:border-paper-accent-ink hover:bg-paper-accent sm:min-h-0 sm:text-[10px]"
                                            >
                                                {chip}
                                            </button>
                                        ))}
                                    </div>
                                )}
                                {chatError && (
                                    <div
                                        role="alert"
                                        className="mt-1.5 flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-md border border-paper-warn-border bg-paper-warn px-2.5 py-1.5 text-[11px] text-paper-warn-ink"
                                    >
                                        <span>{chatError}</span>
                                        {draft.trim() && !chatBusy && (
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    void submitChatTurn(
                                                        transcript,
                                                        draft,
                                                    )
                                                }
                                                className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-paper-warn-border px-2 py-0.5 text-[10px] font-semibold hover:bg-paper-warn-border/20"
                                            >
                                                <RotateCcw
                                                    className="size-2.5"
                                                    aria-hidden="true"
                                                />
                                                Try again
                                            </button>
                                        )}
                                    </div>
                                )}
                                {userTurnCount >= MAX_CHAT_USER_TURNS ? (
                                    <div
                                        role="note"
                                        data-chat-boundary
                                        className="mt-1.5 flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-lg border border-paper-border bg-paper-accent px-2.5 py-2 text-[11px] text-paper-ink"
                                    >
                                        <p className="min-w-0 flex-1 leading-snug">
                                            This chat reached its{' '}
                                            {MAX_CHAT_USER_TURNS}-message limit
                                            to keep check-ins brief and
                                            grounded. Take a breather with one
                                            small idea, or start a new chat
                                            anytime.
                                        </p>
                                        <button
                                            type="button"
                                            onClick={resetChat}
                                            className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border border-paper-input bg-paper-raised px-2.5 py-1 text-[10px] font-semibold text-paper-ink transition-colors hover:bg-paper-sunken"
                                        >
                                            <RotateCcw
                                                className="size-2.5"
                                                aria-hidden="true"
                                            />
                                            Start new chat
                                        </button>
                                    </div>
                                ) : (
                                    <form
                                        onSubmit={sendMessage}
                                        className="mt-1.5 flex shrink-0 items-center gap-1.5 pb-0.5 [@media(min-width:640px)_and_(max-height:520px)]:mt-1"
                                    >
                                        <input
                                            value={draft}
                                            onChange={(event) =>
                                                setDraft(event.target.value)
                                            }
                                            maxLength={MAX_CHAT_MESSAGE_CHARS}
                                            aria-label="Message the AI"
                                            placeholder="Ask Mimu a gentle follow-up…"
                                            className="min-h-10 min-w-0 flex-1 rounded-full border border-paper-border bg-paper-raised px-3 py-2 text-xs text-paper-ink outline-none transition-colors placeholder:text-paper-muted/80 focus:border-paper-accent-ink sm:min-h-0 sm:py-1.5 [@media(min-width:640px)_and_(max-height:520px)]:py-0.5 [@media(min-width:640px)_and_(max-height:520px)]:text-[11px]"
                                        />
                                        {userTurnCount > 0 && (
                                            <span
                                                aria-label="Messages sent"
                                                className="shrink-0 text-[10px] tabular-nums text-paper-muted"
                                            >
                                                {userTurnCount}/
                                                {MAX_CHAT_USER_TURNS}
                                            </span>
                                        )}
                                        <button
                                            type="submit"
                                            disabled={chatBusy || !draft.trim()}
                                            aria-label="Send message"
                                            className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-full bg-paper-primary text-paper-primary-ink transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45 sm:size-8 [@media(min-width:640px)_and_(max-height:520px)]:size-6"
                                        >
                                            <Send
                                                className="size-3.5 [@media(min-width:640px)_and_(max-height:520px)]:size-3"
                                                aria-hidden="true"
                                            />
                                        </button>
                                    </form>
                                )}
                            </div>
                        ) : (
                            <div
                                className="mt-1.5 flex flex-col gap-2 text-xs sm:min-h-0 sm:flex-1 sm:overflow-y-auto [@media(min-width:640px)_and_(max-height:520px)]:mt-1 [@media(min-width:640px)_and_(max-height:520px)]:gap-1 [@media(min-width:640px)_and_(max-height:520px)]:text-[10px] [@media(min-width:640px)_and_(max-height:520px)]:leading-tight"
                                data-ai-suggestions
                            >
                                <p className="font-medium leading-relaxed text-paper-ink">
                                    {state.value.intro}
                                </p>
                                <div className="grid gap-1.5 [@media(min-width:640px)_and_(max-height:520px)]:gap-1">
                                    {state.value.suggestions.map(
                                        (item, index) => (
                                            <button
                                                key={index}
                                                type="button"
                                                onClick={() =>
                                                    openChat(
                                                        `Can you tell me more about: ${item}`,
                                                    )
                                                }
                                                className="group flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border border-paper-subtle bg-paper-raised px-2.5 py-2 text-left text-[11px] leading-snug text-paper-ink transition-colors hover:border-paper-accent-ink hover:bg-paper-accent [@media(min-width:640px)_and_(max-height:520px)]:px-2 [@media(min-width:640px)_and_(max-height:520px)]:py-1 [@media(min-width:640px)_and_(max-height:520px)]:text-[10px]"
                                            >
                                                <span className="flex min-w-0 items-start gap-2">
                                                    <Sparkles
                                                        className="mt-0.5 size-3 shrink-0 text-paper-muted transition-colors group-hover:text-paper-accent-ink"
                                                        aria-hidden="true"
                                                    />
                                                    <span className="min-w-0">
                                                        {item}
                                                    </span>
                                                </span>
                                                <span className="inline-flex shrink-0 items-center gap-0.5 text-[10px] font-semibold text-paper-accent-ink opacity-80 group-hover:opacity-100">
                                                    Ask
                                                    <ArrowUpRight
                                                        className="size-3"
                                                        aria-hidden="true"
                                                    />
                                                </span>
                                            </button>
                                        ),
                                    )}
                                </div>
                                {state.value.status === 'fallback' && (
                                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-paper-subtle bg-paper-sunken/75 px-2.5 py-1.5 text-[10px] text-paper-muted">
                                        <p>
                                            Live suggestions are unavailable
                                            right now. These are general ideas.
                                        </p>
                                        <button
                                            type="button"
                                            className="cursor-pointer font-semibold text-paper-accent-ink underline"
                                            onClick={() =>
                                                setNonce((n) => n + 1)
                                            }
                                        >
                                            Try again
                                        </button>
                                    </div>
                                )}
                                <div className="mt-auto flex items-center justify-end pt-0.5">
                                    <button
                                        type="button"
                                        className="inline-flex cursor-pointer items-center gap-1 text-[10px] text-paper-muted opacity-80 transition-opacity hover:text-paper-ink hover:opacity-100"
                                        onClick={() =>
                                            setState({
                                                kind: 'reported',
                                                previous: state.value,
                                            })
                                        }
                                    >
                                        <Flag
                                            className="size-2.5"
                                            aria-hidden="true"
                                        />
                                        Report this response
                                    </button>
                                </div>
                            </div>
                        )
                    ) : null}
                </>
            )}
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
                    className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-1 rounded-[4px] border border-chrome-edge bg-forest px-1 py-2 text-xs text-cream hover:bg-chrome-selected hover:text-mint active:translate-y-px sm:text-[11px]"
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
    const [formOpen, setFormOpen] = useState(true);
    const [aiOpen, setAiOpen] = useState(true);
    const formBeforeChat = useRef<boolean | null>(null);
    function toggleForm() {
        formBeforeChat.current = null;
        setFormOpen((open) => !open);
    }
    function toggleAi() {
        setAiOpen((open) => !open);
    }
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
            className="theme-chrome absolute inset-x-0 bottom-0 z-10 flex max-h-[min(76dvh,100%)] flex-col overflow-hidden rounded-t-xl border border-chrome-edge bg-forest sm:static sm:z-auto sm:flex sm:h-full sm:min-h-0 sm:max-h-none sm:flex-col sm:overflow-hidden sm:rounded-none sm:border-0 sm:bg-transparent"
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
                    className="h-1 w-9 rounded-full bg-chrome-moss"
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
                className={`${expanded ? 'flex' : 'hidden'} min-h-0 flex-col gap-2 overflow-y-auto p-3 sm:flex sm:min-h-0 sm:flex-1 sm:flex-col sm:overflow-hidden sm:p-0`}
            >
                <div
                    data-results-stack
                    className="flex shrink-0 flex-col gap-2 sm:min-h-0 sm:flex-1 sm:shrink [@media(min-width:640px)_and_(max-height:520px)]:gap-1"
                >
                    <Statistics
                        record={record}
                        open={formOpen}
                        onToggle={toggleForm}
                    />
                    <AiStatus
                        target={target}
                        revision={record.revision}
                        signedIn={signedIn}
                        open={aiOpen}
                        onToggle={toggleAi}
                        onOpenChat={() => {
                            if (formBeforeChat.current === null)
                                formBeforeChat.current = formOpen;
                            setFormOpen(false);
                        }}
                        onCloseChat={() => {
                            if (formBeforeChat.current !== null) {
                                setFormOpen(formBeforeChat.current);
                                formBeforeChat.current = null;
                            }
                        }}
                    />
                </div>
                <ReflectionTools
                    open={open}
                    className="grid shrink-0 grid-cols-2 gap-2 sm:hidden"
                />
            </div>
        </section>
    );
}

export function ClearingNotice({ children }: { children?: ReactNode }) {
    return (
        <div
            data-clearing-notice
            aria-live="polite"
            className="theme-chrome pointer-events-none absolute inset-x-0 top-1 z-20 flex justify-center px-1 sm:top-2"
        >
            {children}
        </div>
    );
}

export function ReflectionOverview({
    record,
    preview,
    signedIn,
    sessionId,
    busy,
    buildChanged,
    canUpdate = true,
    notice,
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
                    className="mb-1 text-[10px] text-chrome-muted sm:text-[11px] [@media(min-width:640px)_and_(max-height:420px)]:mb-0"
                >
                    {entryDateLabel(record.entryDate)} (
                    {preview
                        ? 'Unsaved'
                        : record.sample
                          ? record.sampleEdited
                              ? 'Edited sample'
                              : 'Sample entry'
                          : 'Saved'}
                    ){buildChanged && <span> | Build updated</span>}
                </p>
                <Identity record={record} open={() => open('details')} />
            </header>
            <div className="relative grid min-h-0 flex-1 items-stretch gap-2 sm:grid-cols-[1fr_1.1fr] sm:gap-4 [@media(min-width:640px)_and_(max-height:520px)]:grid-cols-[.8fr_1.2fr] [@media(min-width:640px)_and_(max-height:520px)]:gap-2">
                <div
                    data-clearing-scene
                    className="relative h-full min-h-0 [--ground-line:64px] sm:[--ground-line:8%] [@media(min-width:640px)_and_(max-height:520px)]:[--ground-line:48px]"
                >
                    <ClearingNotice>{notice}</ClearingNotice>
                    <span
                        data-ground-shadow
                        aria-hidden="true"
                        className="absolute bottom-[calc(var(--ground-line)+4px)] left-1/2 h-3 w-[34%] max-w-[105px] -translate-x-1/2 rounded-[50%] bg-[#05272c]/50 blur-[4px]"
                    />
                    <Portrait
                        rig={resultRig(record.result)}
                        outfit={record.outfit}
                        animated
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
                className="theme-chrome flex shrink-0 items-center justify-between gap-2 pt-2 sm:grid sm:grid-cols-[1fr_1.1fr] sm:gap-4 [@media(min-width:640px)_and_(max-height:420px)]:pt-0.5 [@media(min-width:640px)_and_(max-height:520px)]:grid-cols-[.8fr_1.2fr] [@media(min-width:640px)_and_(max-height:520px)]:gap-2"
            >
                <div className="flex w-full items-center justify-between gap-2 sm:w-auto sm:justify-start">
                    {preview ? (
                        <Link
                            className={secondaryOnArt}
                            to={`/checkin?session=${encodeURIComponent(sessionId!)}`}
                        >
                            Review answers
                        </Link>
                    ) : (
                        <button
                            className={secondaryOnArt}
                            onClick={() => open('delete')}
                        >
                            Delete this entry
                        </button>
                    )}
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
                    ) : canUpdate ? (
                        <Link
                            className={secondaryOnArt}
                            to={`/checkin?retake=${encodeURIComponent(record.id)}`}
                        >
                            Update today&apos;s entry
                        </Link>
                    ) : null}
                </div>
                <ReflectionTools
                    open={open}
                    className="hidden w-full grid-cols-4 gap-2 sm:grid"
                />
            </footer>
        </div>
    );
}
