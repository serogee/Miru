import { Monitor, Moon, Sun } from 'lucide-react';
import type { Theme } from '../../../../shared/contracts';
import { useTheme } from '../../lib/theme';

const OPTIONS: readonly {
    id: Theme;
    label: string;
    Icon: typeof Sun;
}[] = [
    { id: 'light', label: 'Light', Icon: Sun },
    { id: 'dark', label: 'Dark', Icon: Moon },
    { id: 'system', label: 'System', Icon: Monitor },
];

/** Header icon button: switches directly between Light and Dark themes. */
export function ThemeToggle({
    className = '',
    onSelect,
}: {
    className?: string;
    onSelect?: (theme: Theme) => void;
}) {
    const { resolved, setChoice } = useTheme();
    const next: Theme = resolved === 'dark' ? 'light' : 'dark';
    return (
        <span className={className}>
            <button
                type="button"
                data-theme-toggle
                aria-label={`Switch to ${next} theme`}
                title={`Switch to ${next} theme`}
                onClick={() => {
                    setChoice(next);
                    onSelect?.(next);
                }}
                className="relative inline-grid size-9 shrink-0 cursor-pointer place-items-center rounded-full border border-[#496b60] text-cream transition-colors hover:border-mint hover:text-mint after:absolute after:-inset-1 after:content-['']"
            >
                {resolved === 'dark' ? (
                    <Moon className="size-4" aria-hidden="true" />
                ) : (
                    <Sun className="size-4" aria-hidden="true" />
                )}
            </button>
        </span>
    );
}

/** Light / Dark / System selector for menus and Settings. */
export function ThemeChoiceRow({
    tone = 'dark',
    value,
    onSelect,
}: {
    tone?: 'dark' | 'paper';
    value?: Theme;
    onSelect?: (theme: Theme) => void;
}) {
    const theme = useTheme();
    const activeChoice = value ?? theme.choice;

    return (
        <div
            role="radiogroup"
            aria-label="Theme"
            className={`grid grid-cols-3 gap-1 rounded-xl p-1 ${
                tone === 'dark' ? 'bg-[#07282c]/75' : 'bg-paper-sunken'
            }`}
        >
            {OPTIONS.map(({ id, label, Icon }) => {
                const selected = activeChoice === id;
                return (
                    <button
                        key={id}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => {
                            theme.setChoice(id);
                            onSelect?.(id);
                        }}
                        className={`flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg text-xs font-medium transition-colors ${
                            selected
                                ? tone === 'dark'
                                    ? 'bg-mint text-ink'
                                    : 'bg-paper-primary text-paper-primary-ink'
                                : tone === 'dark'
                                  ? 'text-cream hover:bg-[#174a4d]'
                                  : 'text-paper-ink hover:bg-paper-accent'
                        }`}
                    >
                        <Icon className="size-3.5" aria-hidden="true" />
                        {label}
                    </button>
                );
            })}
        </div>
    );
}
