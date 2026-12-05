import {
    Children,
    isValidElement,
    useEffect,
    useId,
    useLayoutEffect,
    useRef,
    useState,
    type ReactNode,
    type SelectHTMLAttributes,
} from 'react';
import { Check, ChevronDown } from 'lucide-react';

type Props = Omit<
    SelectHTMLAttributes<HTMLSelectElement>,
    'onChange' | 'children'
> & {
    children: ReactNode;
    onChange?: (event: { target: { value: string } }) => void;
};

const SEARCHABLE_MIN = 8;

function normalize(value: string) {
    return value.toLowerCase().replace(/[_/]/g, ' ').trim();
}

function matchesQuery(label: string, query: string) {
    return normalize(label).includes(normalize(query));
}

function text(node: ReactNode): string {
    return Children.toArray(node)
        .map((value) =>
            isValidElement<{ children?: ReactNode }>(value)
                ? text(value.props.children)
                : String(value),
        )
        .join('');
}

export function Select({
    children,
    onChange,
    value,
    className,
    id,
    disabled,
    ...props
}: Props) {
    const [open, setOpenState] = useState(false);
    const [query, setQuery] = useState('');
    const options = Children.toArray(children)
        .filter(
            isValidElement<{
                value: string | number;
                disabled?: boolean;
                children?: ReactNode;
            }>,
        )
        .map((child) => ({
            value: String(child.props.value),
            label: text(child.props.children),
            disabled: child.props.disabled,
        }));
    const selected = options.findIndex(
        (option) => option.value === String(value),
    );
    const [active, setActive] = useState(selected);
    const searchable = options.length >= SEARCHABLE_MIN;
    const filtering = searchable && open;
    const shown = options
        .map((option, index) => ({ option, index }))
        .filter(
            ({ option }) => !filtering || matchesQuery(option.label, query),
        );
    const enabled = shown
        .filter(({ option }) => !option.disabled)
        .map(({ index }) => index);
    const [position, setPosition] = useState({
        top: 0,
        left: 0,
        width: 0,
        maxHeight: 240,
    });
    const root = useRef<HTMLDivElement>(null);
    const trigger = useRef<HTMLButtonElement>(null);
    const list = useRef<HTMLDivElement>(null);
    const listId = useId();
    const search = useRef({ text: '', time: 0 });

    function setOpen(next: boolean) {
        setOpenState(next);
        if (!next) setQuery('');
    }

    useLayoutEffect(() => {
        if (!open) return;
        const place = () => {
            if (!trigger.current) return;
            const bounds = trigger.current.getBoundingClientRect();
            const below = window.innerHeight - bounds.bottom - 8;
            const above = bounds.top - 8;
            const height = Math.min(
                280,
                Math.max(44, below >= 132 || below >= above ? below : above),
            );
            const width = Math.min(
                Math.max(bounds.width, 160),
                window.innerWidth - 16,
            );
            setPosition({
                top:
                    below >= 132 || below >= above
                        ? bounds.bottom + 6
                        : bounds.top - height - 6,
                left: Math.max(
                    8,
                    Math.min(bounds.left, window.innerWidth - width - 8),
                ),
                width,
                maxHeight: height,
            });
        };
        place();
        const outside = (event: PointerEvent) => {
            if (!root.current?.contains(event.target as Node)) setOpen(false);
        };
        document.addEventListener('pointerdown', outside);
        window.addEventListener('resize', place);
        window.addEventListener('scroll', place, true);
        return () => {
            document.removeEventListener('pointerdown', outside);
            window.removeEventListener('resize', place);
            window.removeEventListener('scroll', place, true);
        };
    }, [open]);

    useEffect(() => {
        if (open)
            list.current
                ?.querySelector<HTMLElement>(`[data-index="${active}"]`)
                ?.scrollIntoView?.({ block: 'nearest' });
    }, [active, open]);

    function choose(index: number) {
        if (!options[index] || options[index].disabled) return;
        onChange?.({ target: { value: options[index].value } });
        setOpen(false);
        trigger.current?.focus({ preventScroll: true });
    }

    return (
        <div
            ref={root}
            className="relative min-w-0"
            onBlur={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget))
                    setOpen(false);
            }}
        >
            <button
                id={id}
                disabled={disabled || options.length === 0}
                ref={trigger}
                type="button"
                role="combobox"
                data-value={String(value ?? '')}
                aria-label={props['aria-label']}
                aria-labelledby={props['aria-labelledby']}
                aria-describedby={props['aria-describedby']}
                aria-expanded={open}
                aria-controls={listId}
                aria-haspopup="listbox"
                aria-activedescendant={
                    open && !filtering ? `${listId}-${active}` : undefined
                }
                className={`${className || ''} flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 text-left transition-colors`}
                onClick={() => {
                    setActive(selected >= 0 ? selected : 0);
                    setOpen(!open);
                }}
                onKeyDown={(event) => {
                    if (event.key === 'Tab') {
                        setOpen(false);
                        return;
                    }
                    if (event.key === 'Escape') {
                        event.preventDefault();
                        event.stopPropagation();
                        setOpen(false);
                        return;
                    }
                    const available = options
                        .map((option, index) => (option.disabled ? -1 : index))
                        .filter((index) => index >= 0);
                    if (
                        ['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(
                            event.key,
                        )
                    ) {
                        event.preventDefault();
                        setOpen(true);
                        const current = available.indexOf(
                            open ? active : selected,
                        );
                        setActive(
                            event.key === 'Home'
                                ? available[0]
                                : event.key === 'End'
                                  ? available.at(-1)!
                                  : available[
                                        Math.max(
                                            0,
                                            Math.min(
                                                available.length - 1,
                                                current +
                                                    (event.key === 'ArrowDown'
                                                        ? 1
                                                        : -1),
                                            ),
                                        )
                                    ],
                        );
                        return;
                    }
                    if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        if (open) choose(active);
                        else {
                            setActive(selected >= 0 ? selected : 0);
                            setOpen(true);
                        }
                        return;
                    }
                    if (
                        event.key.length === 1 &&
                        !event.ctrlKey &&
                        !event.metaKey &&
                        searchable
                    ) {
                        event.preventDefault();
                        setQuery(event.key);
                        setActive(
                            options.findIndex(
                                (option) =>
                                    !option.disabled &&
                                    matchesQuery(option.label, event.key),
                            ),
                        );
                        setOpenState(true);
                        return;
                    }
                    if (
                        event.key.length === 1 &&
                        !event.ctrlKey &&
                        !event.metaKey
                    ) {
                        const now = Date.now();
                        search.current = {
                            text:
                                (now - search.current.time < 700
                                    ? search.current.text
                                    : '') + event.key.toLowerCase(),
                            time: now,
                        };
                        const match = options.findIndex(
                            (option) =>
                                !option.disabled &&
                                option.label
                                    .toLowerCase()
                                    .startsWith(search.current.text),
                        );
                        if (match >= 0) {
                            setOpen(true);
                            setActive(match);
                        }
                    }
                }}
            >
                <span className="min-w-0 truncate">
                    {options[selected]?.label || 'Choose an option'}
                </span>
                <ChevronDown
                    className={`size-4 shrink-0 opacity-75 transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
                    aria-hidden="true"
                />
            </button>
            {filtering && (
                <input
                    autoFocus
                    type="text"
                    role="combobox"
                    autoComplete="off"
                    spellCheck={false}
                    aria-label={props['aria-label'] || 'Filter options'}
                    aria-expanded={open}
                    aria-controls={listId}
                    aria-autocomplete="list"
                    aria-activedescendant={
                        enabled.includes(active)
                            ? `${listId}-${active}`
                            : undefined
                    }
                    placeholder={options[selected]?.label}
                    value={query}
                    className={`${className || ''} absolute inset-0 w-full focus:outline-2 focus:outline-offset-2 focus:outline-current`}
                    onChange={(event) => {
                        const next = event.target.value;
                        setQuery(next);
                        setActive(
                            options.findIndex(
                                (option) =>
                                    !option.disabled &&
                                    matchesQuery(option.label, next),
                            ),
                        );
                    }}
                    onKeyDown={(event) => {
                        if (event.key === 'Tab') {
                            setOpen(false);
                            return;
                        }
                        if (event.key === 'Escape') {
                            event.preventDefault();
                            event.stopPropagation();
                            setOpen(false);
                            trigger.current?.focus({ preventScroll: true });
                            return;
                        }
                        if (
                            event.key === 'ArrowDown' ||
                            event.key === 'ArrowUp'
                        ) {
                            event.preventDefault();
                            if (enabled.length === 0) return;
                            const current = enabled.indexOf(active);
                            setActive(
                                current < 0
                                    ? enabled[
                                          event.key === 'ArrowDown'
                                              ? 0
                                              : enabled.length - 1
                                      ]
                                    : enabled[
                                          Math.max(
                                              0,
                                              Math.min(
                                                  enabled.length - 1,
                                                  current +
                                                      (event.key === 'ArrowDown'
                                                          ? 1
                                                          : -1),
                                              ),
                                          )
                                      ],
                            );
                            return;
                        }
                        if (event.key === 'Enter') {
                            event.preventDefault();
                            const pick = enabled.includes(active)
                                ? active
                                : enabled[0];
                            if (pick !== undefined) choose(pick);
                        }
                    }}
                />
            )}
            {open && (
                <div
                    ref={list}
                    id={listId}
                    role="listbox"
                    aria-label={props['aria-label'] || 'Options'}
                    style={position}
                    onPointerDown={(event) => event.preventDefault()}
                    onMouseDown={(event) => event.preventDefault()}
                    className="fixed z-50 overflow-y-auto overscroll-contain rounded-xl border border-mint/25 bg-chrome-menu p-1.5 text-cream shadow-2xl"
                >
                    {shown.length === 0 && (
                        <div className="px-3 py-2 text-sm opacity-75">
                            No matches
                        </div>
                    )}
                    {shown.map(({ option, index }) => (
                        <div
                            key={option.value}
                            id={`${listId}-${index}`}
                            data-index={index}
                            role="option"
                            aria-selected={index === selected}
                            aria-disabled={option.disabled || undefined}
                            className={`flex min-h-10 cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm transition-colors ${
                                index === active
                                    ? 'bg-chrome-selected text-mint'
                                    : 'text-cream hover:bg-chrome-selected'
                            } ${index === selected ? 'font-semibold text-mint' : ''} ${
                                option.disabled
                                    ? 'cursor-not-allowed opacity-50'
                                    : ''
                            }`}
                            onPointerMove={() => setActive(index)}
                            onPointerDown={(event) => event.preventDefault()}
                            onClick={(event) => {
                                event.preventDefault();
                                choose(index);
                            }}
                        >
                            <span className="min-w-0 truncate">
                                {option.label}
                            </span>
                            {index === selected && (
                                <Check
                                    className="size-4 shrink-0 text-mint"
                                    aria-hidden="true"
                                />
                            )}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
