import { Monitor, Moon, Sun, SunMoon } from 'lucide-react';
import type { Theme } from '../../../../shared/contracts';
import { useTheme } from '../../lib/theme';

const OPTIONS: readonly {
    id: Theme;
    label: string;
    Icon: typeof Sun;
}[] = [
    { id: 'light', label: 'Light', Icon: Sun },
    { id: 'mixed', label: 'Mixed', Icon: SunMoon },
    { id: 'dark', label: 'Dark', Icon: Moon },
    { id: 'system', label: 'System', Icon: Monitor },
];

/** Light / Mixed / Dark / System selector for menus and Settings. */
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
            className={`grid grid-cols-2 gap-1 rounded-xl p-1 ${
                tone === 'dark' ? 'bg-forest-deep/75' : 'bg-paper-sunken'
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
                                  ? 'text-cream hover:bg-chrome-selected'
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
