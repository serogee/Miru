import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { Check, Copy, Heart, Mail } from 'lucide-react';
import { useServices } from '../app/Services';
import { useResolvedTheme } from '../lib/theme';
import {
    Header,
    inputStyle,
    primary,
    SeatedMimu,
    title,
} from '../components/ui/primitives';
import clearingBanner from '../assets/images/home/clearing-base-wide.webp';

const CONTACT_EMAIL = 'miru.mimu.dev@gmail.com';
const MAX_WEB_COMPOSE_URL_LENGTH = 1800;
const TOPICS = ['General', 'Bug', 'Privacy'] as const;
type Topic = (typeof TOPICS)[number];

export function ContactPage() {
    const { isDemo, account, authUser } = useServices();
    const theme = useResolvedTheme(account?.preferences.theme);

    const [topic, setTopic] = useState<Topic>('General');
    const [email, setEmail] = useState(authUser?.email ?? '');
    const emailDirtyRef = useRef(false);
    const [message, setMessage] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [sentNote, setSentNote] = useState<string | null>(null);
    const [copiedEmail, setCopiedEmail] = useState(false);
    const [copiedMessage, setCopiedMessage] = useState(false);
    const [copyError, setCopyError] = useState<string | null>(null);
    const emailTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const messageTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
        if (!emailDirtyRef.current && authUser?.email) {
            setEmail(authUser.email);
        }
    }, [authUser?.email]);

    useEffect(() => {
        return () => {
            if (emailTimerRef.current) clearTimeout(emailTimerRef.current);
            if (messageTimerRef.current) clearTimeout(messageTimerRef.current);
        };
    }, []);

    function formatBody() {
        const trimmedMessage = message.trim();
        const trimmedEmail = email.trim();
        return trimmedEmail
            ? `${trimmedMessage}\n\nReply-to: ${trimmedEmail}`
            : trimmedMessage;
    }

    function buildMailtoHref() {
        const subject = encodeURIComponent(`[Miru - ${topic}]`);
        const body = encodeURIComponent(formatBody());
        return `mailto:${CONTACT_EMAIL}?subject=${subject}&body=${body}`;
    }

    function buildWebComposeHref(kind: 'gmail' | 'outlook') {
        const subject = encodeURIComponent(`[Miru - ${topic}]`);
        const body = encodeURIComponent(formatBody());
        const to = encodeURIComponent(CONTACT_EMAIL);
        return kind === 'gmail'
            ? `https://mail.google.com/mail/?view=cm&fs=1&to=${to}&su=${subject}&body=${body}`
            : `https://outlook.live.com/mail/0/deeplink/compose?to=${to}&subject=${subject}&body=${body}`;
    }

    function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!message.trim()) {
            setError(
                'Please write a short message before preparing your note.',
            );
            setSentNote(null);
            return;
        }
        setError(null);
        setCopyError(null);
        setCopiedMessage(false);
        setSentNote(
            'Your note is ready. Open it in Gmail or Outlook, use your email app, or copy it and paste it anywhere.',
        );
    }

    async function handleCopyEmail() {
        const writeText = navigator.clipboard?.writeText?.bind(
            navigator.clipboard,
        );
        if (!writeText) {
            setCopiedEmail(false);
            setCopyError(
                'Clipboard access is unavailable. Select and copy the email address directly.',
            );
            return;
        }
        try {
            await writeText(CONTACT_EMAIL);
            setCopyError(null);
            setCopiedEmail(true);
            if (emailTimerRef.current) clearTimeout(emailTimerRef.current);
            emailTimerRef.current = setTimeout(() => {
                setCopiedEmail(false);
            }, 2500);
        } catch {
            setCopiedEmail(false);
            setCopyError(
                'Could not copy the email address. Select and copy it directly.',
            );
        }
    }

    async function handleCopyMessage() {
        const writeText = navigator.clipboard?.writeText?.bind(
            navigator.clipboard,
        );
        if (!writeText) {
            setCopiedMessage(false);
            setCopyError(
                'Clipboard access is unavailable. Copy your message from the form directly.',
            );
            return;
        }
        try {
            await writeText(`Subject: [Miru - ${topic}]\n\n${formatBody()}`);
            setCopyError(null);
            setCopiedMessage(true);
            if (messageTimerRef.current) clearTimeout(messageTimerRef.current);
            messageTimerRef.current = setTimeout(() => {
                setCopiedMessage(false);
            }, 2500);
        } catch {
            setCopiedMessage(false);
            setCopyError(
                'Could not copy your message. Copy it from the form directly.',
            );
        }
    }

    const fieldClass = inputStyle + ' mt-1.5';
    const gmailHref = sentNote ? buildWebComposeHref('gmail') : '';
    const outlookHref = sentNote ? buildWebComposeHref('outlook') : '';
    const isLongNote =
        Boolean(sentNote) &&
        Math.max(gmailHref.length, outlookHref.length) >
            MAX_WEB_COMPOSE_URL_LENGTH;

    return (
        <>
            <Header />
            <main
                id="main"
                tabIndex={-1}
                data-contact-theme={theme}
                className="mx-auto w-full max-w-[960px] px-5 py-8 sm:px-8 sm:py-11"
            >
                <section
                    aria-label="Contact overview"
                    className="mx-auto max-w-xl text-center"
                >
                    <span className="inline-flex items-center gap-2 rounded-full border border-chrome-border bg-chrome-raised px-3 py-1 font-mono text-xs text-mint">
                        // miru / contact
                    </span>
                    <h1 className={title + ' mt-3'}>Write to the clearing.</h1>
                    <p className="mt-2.5 text-sm leading-relaxed text-chrome-muted">
                        Questions, bug reports, or kind notes: drop a letter
                        below or reach out directly.
                    </p>
                </section>

                <section
                    aria-label="Contact letter composer"
                    className="mt-7 grid overflow-hidden rounded-xl border border-paper-border shadow-xl md:grid-cols-[minmax(0,1.35fr)_minmax(0,0.85fr)]"
                >
                    <form
                        onSubmit={handleSubmit}
                        noValidate
                        className="space-y-4 bg-paper p-5 text-paper-ink sm:p-7"
                    >
                        <div className="flex items-center justify-between border-b border-paper-border pb-3">
                            <h2 className="font-display text-xl tracking-[-0.03em] text-paper-ink">
                                Your note
                            </h2>
                            <span className="font-mono text-xs text-paper-accent-ink">
                                LETTER #01
                            </span>
                        </div>

                        <div
                            role="group"
                            aria-label="Message topic"
                            className="flex flex-wrap gap-2"
                        >
                            {TOPICS.map((item) => {
                                const active = topic === item;
                                return (
                                    <button
                                        key={item}
                                        type="button"
                                        aria-pressed={active}
                                        onClick={() => setTopic(item)}
                                        className={`inline-flex min-h-11 cursor-pointer items-center rounded-full border px-4 py-2 text-xs font-medium transition-colors ${
                                            active
                                                ? 'border-paper-primary bg-paper-primary text-paper-primary-ink'
                                                : 'border-paper-border bg-paper-raised text-paper-muted hover:border-paper-accent-ink hover:text-paper-ink'
                                        }`}
                                    >
                                        {item}
                                    </button>
                                );
                            })}
                        </div>

                        <div>
                            <label
                                htmlFor="contact-email"
                                className="block text-xs font-semibold text-paper-ink"
                            >
                                Email address{' '}
                                <span className="font-normal text-paper-muted">
                                    (optional)
                                </span>
                            </label>
                            <input
                                id="contact-email"
                                type="email"
                                value={email}
                                onChange={(event) => {
                                    emailDirtyRef.current = true;
                                    setEmail(event.target.value);
                                    setSentNote(null);
                                }}
                                placeholder="reader@example.com"
                                className={fieldClass}
                            />
                        </div>

                        <div>
                            <label
                                htmlFor="contact-message"
                                className="block text-xs font-semibold text-paper-ink"
                            >
                                Message
                            </label>
                            <textarea
                                id="contact-message"
                                rows={4}
                                value={message}
                                onChange={(event) => {
                                    setMessage(event.target.value);
                                    setError(null);
                                    setSentNote(null);
                                }}
                                placeholder="Share a thought, bug report, or accessibility note…"
                                className={fieldClass + ' resize-y'}
                            />
                        </div>

                        {error && (
                            <p
                                role="alert"
                                className="rounded border border-paper-warn-border bg-paper-warn px-3 py-2 text-xs text-paper-warn-ink"
                            >
                                {error}
                            </p>
                        )}

                        {sentNote && (
                            <div
                                role="status"
                                className="space-y-2.5 rounded border border-paper-border bg-paper-accent p-3 text-xs text-paper-ink"
                            >
                                <p>{sentNote}</p>
                                {isLongNote ? (
                                    <>
                                        <p className="text-paper-muted">
                                            This note is long, so webmail links
                                            may trim the end. Copy the full
                                            message first, then paste it into
                                            your draft.
                                        </p>
                                        <div className="flex flex-wrap items-center gap-2">
                                            <button
                                                type="button"
                                                onClick={handleCopyMessage}
                                                className="inline-flex min-h-10 cursor-pointer items-center rounded-[5px] bg-paper-primary px-3.5 text-xs font-semibold text-paper-primary-ink transition-opacity hover:opacity-90"
                                            >
                                                {copiedMessage
                                                    ? 'Message copied'
                                                    : 'Copy message'}
                                            </button>
                                            <a
                                                href={gmailHref}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="inline-flex min-h-10 items-center rounded-[5px] border border-paper-border bg-paper-raised px-3.5 text-xs font-semibold text-paper-ink hover:border-paper-accent-ink"
                                            >
                                                Open in Gmail
                                            </a>
                                            <a
                                                href={outlookHref}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="inline-flex min-h-10 items-center rounded-[5px] border border-paper-border bg-paper-raised px-3.5 text-xs font-semibold text-paper-ink hover:border-paper-accent-ink"
                                            >
                                                Open in Outlook
                                            </a>
                                        </div>
                                        <div className="flex flex-wrap items-center gap-3">
                                            <a
                                                href={buildMailtoHref()}
                                                className="font-semibold text-paper-accent-ink underline underline-offset-4"
                                            >
                                                Use my email app
                                            </a>
                                        </div>
                                    </>
                                ) : (
                                    <>
                                        <div className="flex flex-wrap items-center gap-2">
                                            <a
                                                href={gmailHref}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="inline-flex min-h-10 items-center rounded-[5px] bg-paper-primary px-3.5 text-xs font-semibold text-paper-primary-ink transition-opacity hover:opacity-90"
                                            >
                                                Open in Gmail
                                            </a>
                                            <a
                                                href={outlookHref}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="inline-flex min-h-10 items-center rounded-[5px] bg-paper-primary px-3.5 text-xs font-semibold text-paper-primary-ink transition-opacity hover:opacity-90"
                                            >
                                                Open in Outlook
                                            </a>
                                        </div>
                                        <div className="flex flex-wrap items-center gap-3">
                                            <a
                                                href={buildMailtoHref()}
                                                className="font-semibold text-paper-accent-ink underline underline-offset-4"
                                            >
                                                Use my email app
                                            </a>
                                            <button
                                                type="button"
                                                onClick={handleCopyMessage}
                                                className="cursor-pointer font-medium text-paper-accent-ink underline underline-offset-4"
                                            >
                                                {copiedMessage
                                                    ? 'Message copied'
                                                    : 'Copy message'}
                                            </button>
                                        </div>
                                    </>
                                )}
                            </div>
                        )}

                        {copyError && (
                            <p
                                role="alert"
                                className="rounded border border-paper-warn-border bg-paper-warn px-3 py-2 text-xs text-paper-warn-ink"
                            >
                                {copyError}
                            </p>
                        )}

                        <button type="submit" className={primary}>
                            <Mail
                                className="mr-2 size-4 shrink-0"
                                aria-hidden="true"
                            />
                            Send note
                        </button>
                    </form>

                    <aside className="flex flex-col justify-between space-y-5 border-t border-paper-border bg-paper-sunken p-5 text-paper-ink md:border-l md:border-t-0 sm:p-6">
                        <div>
                            <div className="theme-art relative h-32 overflow-hidden rounded-lg border border-chrome-border bg-forest-deep">
                                <img
                                    src={clearingBanner}
                                    alt=""
                                    className="h-full w-full object-cover opacity-85"
                                />
                                <div
                                    aria-hidden="true"
                                    className="absolute inset-0 bg-gradient-to-t from-forest-deep/90 via-transparent to-transparent"
                                />
                                <SeatedMimu className="absolute bottom-1 right-3 h-20 w-auto" />
                                <span className="absolute bottom-2.5 left-3 font-mono text-xs text-mint">
                                    Mimu Desk
                                </span>
                            </div>

                            <div className="mt-4 space-y-4 text-xs">
                                <div>
                                    <p className="font-mono uppercase tracking-wider text-paper-accent-ink">
                                        Direct email
                                    </p>
                                    <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                                        <a
                                            href={`mailto:${CONTACT_EMAIL}`}
                                            className="break-all font-mono font-semibold underline-offset-4 hover:underline"
                                        >
                                            {CONTACT_EMAIL}
                                        </a>
                                        <button
                                            type="button"
                                            onClick={handleCopyEmail}
                                            className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded border border-paper-border bg-paper-raised px-3 py-1.5 text-xs font-medium text-paper-accent-ink hover:border-paper-accent-ink"
                                        >
                                            {copiedEmail ? (
                                                <Check
                                                    className="size-3.5"
                                                    aria-hidden="true"
                                                />
                                            ) : (
                                                <Copy
                                                    className="size-3.5"
                                                    aria-hidden="true"
                                                />
                                            )}
                                            {copiedEmail
                                                ? 'Copied'
                                                : 'Copy email'}
                                        </button>
                                    </div>
                                </div>

                                <div>
                                    <p className="font-mono uppercase tracking-wider text-paper-accent-ink">
                                        Data &amp; deletion
                                    </p>
                                    <p className="mt-1 leading-relaxed text-paper-muted">
                                        Manage exports or clear your history
                                        anytime in{' '}
                                        <Link
                                            to="/account-settings"
                                            className="font-semibold text-paper-accent-ink underline underline-offset-4"
                                        >
                                            Account settings
                                        </Link>
                                        .
                                    </p>
                                </div>
                            </div>
                        </div>

                        <div className="rounded-lg border border-paper-subtle bg-paper-raised p-3.5 text-xs leading-relaxed text-paper-muted">
                            {isDemo
                                ? 'Local demo mode: submitting prepares your note for Gmail, Outlook, your email app, or copying. No external mail service is connected.'
                                : 'Quiet inbox: messages are read directly by the Miru team, with no bots and no spam.'}
                        </div>
                    </aside>
                </section>

                <section
                    aria-label="Care boundary"
                    className="mt-6 flex items-start gap-3 rounded-xl border border-paper-border bg-paper px-5 py-4 text-xs leading-relaxed text-paper-muted"
                >
                    <Heart
                        className="mt-0.5 size-4 shrink-0 text-paper-accent-ink"
                        aria-hidden="true"
                    />
                    <p>
                        Miru is a personal reflection space, not a medical or
                        emergency service. Please reach out to a trusted adult,
                        school counselor, or local helpline if you need urgent
                        support.
                    </p>
                </section>

                <footer className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-chrome-border/70 pt-5 text-xs text-chrome-muted">
                    <span>
                        Made with care for quieter days by{' '}
                        <strong className="font-semibold text-cream">
                            miru.
                        </strong>
                    </span>
                    <nav
                        className="flex flex-wrap gap-5"
                        aria-label="Contact page links"
                    >
                        <Link
                            to="/about"
                            className="inline-flex min-h-11 items-center underline-offset-4 hover:text-cream hover:underline"
                        >
                            About the project
                        </Link>
                        <Link
                            to="/privacy"
                            className="inline-flex min-h-11 items-center text-mint underline underline-offset-4"
                        >
                            Privacy
                        </Link>
                        <Link
                            to="/"
                            className="inline-flex min-h-11 items-center underline-offset-4 hover:text-cream hover:underline"
                        >
                            Back to Miru
                        </Link>
                    </nav>
                </footer>
            </main>
        </>
    );
}
