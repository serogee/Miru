import { Link } from 'react-router';
import { REMINDER_TITLE } from '../../../../shared/reminder';

/** The in-app check-in nudge. It stays until Check in, Not today or ×. */
export function ReminderNotice({ onDismiss }: { onDismiss: () => void }) {
    return (
        <div
            data-reminder-notice
            role="status"
            className="miru-toast pointer-events-auto w-full max-w-[340px] rounded border border-chrome-edge bg-chrome-notice px-3.5 py-3 text-xs text-cream shadow-[0_6px_20px_rgba(4,30,32,0.35)]"
        >
            <div className="flex items-start gap-3">
                <p className="min-w-0 flex-1 leading-relaxed">
                    {REMINDER_TITLE}.
                </p>
                <button
                    type="button"
                    aria-label="Dismiss"
                    className="-mr-1 -mt-1 rounded px-1.5 text-base leading-none text-cream/70 hover:text-cream"
                    onClick={onDismiss}
                >
                    ×
                </button>
            </div>
            <div className="mt-2 flex gap-3">
                <Link
                    to="/checkin"
                    className="rounded bg-mint px-3 py-1.5 font-semibold text-ink"
                >
                    Check in
                </Link>
                <button
                    type="button"
                    className="px-1 underline-offset-4 hover:underline"
                    onClick={onDismiss}
                >
                    Not today
                </button>
            </div>
        </div>
    );
}
