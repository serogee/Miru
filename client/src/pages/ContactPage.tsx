import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { Check, Copy, Heart, Mail } from 'lucide-react';
import { useServices } from '../app/Services';
import {
    Header,
    inputStyle,
    primary,
    SeatedMimu,
    title,
} from '../components/ui/primitives';
import clearingBanner from '../assets/images/home/clearing-base-wide.webp';

const CONTACT_EMAIL = 'hello@miru.app';
const TOPICS = ['General', 'Bug', 'Privacy'] as const;
type Topic = (typeof TOPICS)[number];

export function ContactPage() {
    const { isDemo, account, authUser } = useServices();
    const theme = account?.preferences.theme ?? 'light';
    const isDark = theme === 'dark';

    const [topic, setTopic] = useState<Topic>('General');
    const [email, setEmail] = useState(authUser?.email ?? '');
    const [message, setMessage] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [sentNote, setSentNote] = useState<string | null>(null);
    const [copiedEmail, setCopiedEmail] = useState(false);
    const [copiedMessage, setCopiedMessage] = useState(false);

    function formatBody() {
        const trimmedMessage = message.trim();
        const trimmedEmail = email.trim();
        return trimmedEmail
            ? `${trimmedMessage}\n\nReply-to: ${trimmedEmail}`
            : trimmedMessage;
    }

    function buildMailtoHref() {
        const subject = encodeURIComponent(`[Miru · ${topic}]`);
        const body = encodeURIComponent(formatBody());
        return `mailto:${CONTACT_EMAIL}?subject=${subject}&body=${body}`;
    }

    function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!message.trim()) {
            setError(
                'Please write a short message before opening your email app.',
            );
            setSentNote(null);
            return;
        }
        setError(null);
        setCopiedMessage(false);
        setSentNote(
            'Draft ready for your email app. You can also copy the message below if you prefer to paste it yourself.',
        );
        try {
            const link = document.createElement('a');
            link.href = buildMailtoHref();
            link.click();
        } catch {
            // Keep inline draft actions visible when mailto launch is unavailable.
        }
    }

    async function handleCopyEmail() {
        try {
            await navigator.clipboard?.writeText(CONTACT_EMAIL);
            setCopiedEmail(true);
        } catch {
            setCopiedEmail(false);
        }
    }

    async function handleCopyMessage() {
        try {
            await navigator.clipboard?.writeText(
                `Subject: [Miru · ${topic}]\n\n${formatBody()}`,
            );
            setCopiedMessage(true);
        } catch {
            setCopiedMessage(false);
        }
    }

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
                    <span className="inline-flex items-center gap-2 rounded-full border border-[#496b60] bg-[#0d373b] px-3 py-1 font-mono text-xs text-mint">
                        // miru / contact
                    </span>
                    <h1 className={title + ' mt-3'}>Write to the clearing.</h1>
                    <p className="mt-2.5 text-sm leading-relaxed text-[#c4d7c7]">
                        Questions, bug reports, or kind notes—drop a letter
                        below or reach out directly.
                    </p>
                </section>

                <section
                    aria-label="Contact letter composer"
                    className="mt-7 grid overflow-hidden rounded-xl border border-[#b6c59b] shadow-xl md:grid-cols-[minmax(0,1.35fr)_minmax(0,0.85fr)]"
                >
                    <form
                        onSubmit={handleSubmit}
                        noValidate
                        className="space-y-4 bg-cream p-5 text-ink sm:p-7"
                    >
                        <div className="flex items-center justify-between border-b border-[#b6c59b] pb-3">
                            <h2 className="font-display text-xl text-ink">
                                Your note
                            </h2>
                            <span className="font-mono text-xs text-[#2d6254]">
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
                                                ? 'border-[#2d6254] bg-[#2d6254] text-cream'
                                                : 'border-[#9db494] bg-[#faf9ed] text-[#385247] hover:border-[#2d6254] hover:text-ink'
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
                                className="block text-xs font-semibold text-ink"
                            >
                                Email address{' '}
                                <span className="font-normal text-[#4b6359]">
                                    (optional)
                                </span>
                            </label>
                            <input
                                id="contact-email"
                                type="email"
                                value={email}
                                onChange={(event) => {
                                    setEmail(event.target.value);
                                    setSentNote(null);
                                }}
                                placeholder="reader@example.com"
                                className={inputStyle + ' mt-1.5'}
                            />
                        </div>

                        <div>
                            <label
                                htmlFor="contact-message"
                                className="block text-xs font-semibold text-ink"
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
                                className={inputStyle + ' mt-1.5 resize-y'}
                            />
                        </div>

                        {error && (
                            <p
                                role="alert"
                                className="rounded border border-[#a96751] bg-[#fff1e2] px-3 py-2 text-xs text-[#703d2d]"
                            >
                                {error}
                            </p>
                        )}

                        {sentNote && (
                            <div
                                role="status"
                                className="space-y-2 rounded border border-[#8fa57e] bg-[#e8ecd4] p-3 text-xs text-ink"
                            >
                                <p>{sentNote}</p>
                                <div className="flex flex-wrap items-center gap-3">
                                    <a
                                        href={buildMailtoHref()}
                                        className="font-semibold text-[#215149] underline underline-offset-4"
                                    >
                                        Open email draft
                                    </a>
                                    <button
                                        type="button"
                                        onClick={handleCopyMessage}
                                        className="cursor-pointer font-medium text-[#215149] underline underline-offset-4"
                                    >
                                        {copiedMessage
                                            ? 'Message copied'
                                            : 'Copy message'}
                                    </button>
                                </div>
                            </div>
                        )}

                        <button type="submit" className={primary}>
                            <Mail
                                className="mr-2 size-4 shrink-0"
                                aria-hidden="true"
                            />
                            Send note
                        </button>
                    </form>

                    <aside
                        className={`flex flex-col justify-between space-y-5 border-t p-5 md:border-l md:border-t-0 sm:p-6 ${
                            isDark
                                ? 'border-[#496b60] bg-[#0d373b] text-cream'
                                : 'border-[#b6c59b] bg-[#e8edd9] text-ink'
                        }`}
                    >
                        <div>
                            <div className="relative h-32 overflow-hidden rounded-lg border border-[#496b60] bg-[#07282c]">
                                <img
                                    src={clearingBanner}
                                    alt=""
                                    className="h-full w-full object-cover opacity-85"
                                />
                                <div
                                    aria-hidden="true"
                                    className="absolute inset-0 bg-gradient-to-t from-[#07282c]/90 via-transparent to-transparent"
                                />
                                <SeatedMimu className="absolute bottom-1 right-3 h-20 w-auto" />
                                <span className="absolute bottom-2.5 left-3 font-mono text-xs text-mint">
                                    Mimu Desk
                                </span>
                            </div>

                            <div className="mt-4 space-y-4 text-xs">
                                <div>
                                    <p
                                        className={`font-mono uppercase tracking-wider ${
                                            isDark
                                                ? 'text-mint'
                                                : 'text-[#2d6254]'
                                        }`}
                                    >
                                        Direct email
                                    </p>
                                    <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                                        <a
                                            href={`mailto:${CONTACT_EMAIL}`}
                                            className="font-mono font-semibold underline-offset-4 hover:underline"
                                        >
                                            {CONTACT_EMAIL}
                                        </a>
                                        <button
                                            type="button"
                                            onClick={handleCopyEmail}
                                            className={`inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded border px-3 py-1.5 text-xs font-medium ${
                                                isDark
                                                    ? 'border-[#496b60] bg-[#124347] text-mint hover:border-mint'
                                                    : 'border-[#9db494] bg-[#faf9ed] text-[#264b3f] hover:border-[#2d6254]'
                                            }`}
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
                                    <p
                                        className={`font-mono uppercase tracking-wider ${
                                            isDark
                                                ? 'text-mint'
                                                : 'text-[#2d6254]'
                                        }`}
                                    >
                                        Data &amp; deletion
                                    </p>
                                    <p
                                        className={`mt-1 leading-relaxed ${
                                            isDark
                                                ? 'text-[#c4d7c7]'
                                                : 'text-[#385247]'
                                        }`}
                                    >
                                        Manage exports or clear your history
                                        anytime in{' '}
                                        <Link
                                            to="/account-settings"
                                            className={`font-semibold underline underline-offset-4 ${
                                                isDark
                                                    ? 'text-mint'
                                                    : 'text-[#215149]'
                                            }`}
                                        >
                                            Account settings
                                        </Link>
                                        .
                                    </p>
                                </div>
                            </div>
                        </div>

                        <div
                            className={`rounded-lg border p-3.5 text-xs leading-relaxed ${
                                isDark
                                    ? 'border-[#496b60] bg-[#124347] text-[#c4d7c7]'
                                    : 'border-[#c6d3ae] bg-[#faf9ed] text-[#385247]'
                            }`}
                        >
                            {isDemo
                                ? 'Local demo mode: submitting prepares a draft for your own email app—no external mail service is connected.'
                                : 'Quiet inbox: messages are read directly by the Miru team—no bots, no spam.'}
                        </div>
                    </aside>
                </section>

                <section
                    aria-label="Care boundary"
                    className={`mt-6 flex items-start gap-3 rounded-xl border px-5 py-4 text-xs leading-relaxed ${
                        isDark
                            ? 'border-[#496b60] bg-[#0d373b] text-[#d6e6d3]'
                            : 'border-[#b6c59b] bg-cream text-[#385247]'
                    }`}
                >
                    <Heart
                        className={`mt-0.5 size-4 shrink-0 ${
                            isDark ? 'text-mint' : 'text-[#2d6254]'
                        }`}
                        aria-hidden="true"
                    />
                    <p>
                        Miru is a personal reflection space, not a medical or
                        emergency service. Please reach out to a trusted adult,
                        school counselor, or local helpline if you need urgent
                        support.
                    </p>
                </section>

                <footer className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-[#496b60]/70 pt-5 text-xs text-[#c4d7c7]">
                    <span>
                        Made with care for quieter weeks ·{' '}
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
