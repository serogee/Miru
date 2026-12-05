import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import {
    emptyProfile,
    type Profile,
    type ProfileResponse,
} from '../../../shared/contracts';
import { asError, useServices } from '../app/Services';
import { resumeAfterProfile, returnDestination } from '../app/navigation';
import { Select } from '../components/ui/Select';
import {
    Header,
    Loading,
    Notice,
    primary,
    quiet,
    secondary,
} from '../components/ui/primitives';

type StepId = 'name' | 'dob' | 'sex' | 'height' | 'weight' | 'review';

const steps: {
    id: StepId;
    label: string;
    prompt: string;
    help: string;
    tone: string;
}[] = [
    {
        id: 'name',
        label: 'Name',
        prompt: 'What should we call you?',
        help: 'Optional. Used in your clearing and account menu. You can update it anytime.',
        tone: 'bg-[#719681]',
    },
    {
        id: 'dob',
        label: 'Birthday',
        prompt: 'When is your date of birth?',
        help: 'Optional. Age is calculated from this date for Mimu’s build and stays out of results and exports.',
        tone: 'bg-[#83a273]',
    },
    {
        id: 'sex',
        label: 'Reference',
        prompt: 'Which growth reference fits you?',
        help: 'Optional. Used only for the WHO sex-specific growth reference.',
        tone: 'bg-[#96aa73]',
    },
    {
        id: 'height',
        label: 'Height',
        prompt: 'How tall are you?',
        help: 'Optional. Pick your preferred unit, and switch between centimetres and feet & inches anytime.',
        tone: 'bg-[#acb87c]',
    },
    {
        id: 'weight',
        label: 'Weight',
        prompt: 'What is your current weight?',
        help: 'Optional. Paired with your height to choose Mimu’s build while your check-in answers choose the form.',
        tone: 'bg-[#6eaaa1]',
    },
    {
        id: 'review',
        label: 'Review',
        prompt: 'Ready to enter your clearing?',
        help: 'Add optional measurement details or review your entries before saving.',
        tone: 'bg-mint',
    },
];

const darkInput =
    'min-h-12 w-full max-w-md rounded-lg border border-chrome-edge bg-forest-light px-4 py-3 text-base text-cream placeholder:text-sage/75 focus-visible:border-mint focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cream';

function formatSex(value: Profile['referenceSex']): string {
    if (value === 'female') return 'Female reference';
    if (value === 'male') return 'Male reference';
    return 'Prefer not to provide';
}

function formatHeight(height: Profile['height']): string {
    if (!height) return 'Skipped';
    if (height.unit === 'cm') return `${height.value} cm`;
    return `${height.feet} ft ${height.inches} in`;
}

function formatWeight(weight: Profile['weight']): string {
    if (!weight) return 'Skipped';
    return `${weight.value} ${weight.unit}`;
}

function isStepFilled(id: StepId, profile: Profile): boolean {
    if (id === 'name') return Boolean(profile.displayName.trim());
    if (id === 'dob') return Boolean(profile.dateOfBirth);
    if (id === 'sex') return Boolean(profile.referenceSex);
    if (id === 'height') return Boolean(profile.height);
    if (id === 'weight') return Boolean(profile.weight);
    return Boolean(profile.measuredOn || profile.provenance !== 'unknown');
}

function OnboardingFlow({ initial }: { initial: ProfileResponse }) {
    const { api, authUser, isDemo, setAccount, refreshAccount } = useServices();
    const navigate = useNavigate();
    const [params] = useSearchParams();

    const [profile, setProfile] = useState<Profile>(() => ({
        ...initial.profile,
        displayName:
            initial.profile.displayName ||
            authUser?.fullName?.slice(0, 60) ||
            '',
    }));
    const [revision, setRevision] = useState(initial.revision);
    const [heightUnit, setHeightUnit] = useState<'cm' | 'ft-in'>(
        initial.profile.height?.unit || 'cm',
    );
    const [weightUnit, setWeightUnit] = useState<'kg' | 'lb'>(
        initial.profile.weight?.unit || 'kg',
    );
    const [navState, setNavState] = useState<{
        index: number;
        direction: 'none' | 'forward' | 'back';
    }>({ index: 0, direction: 'none' });
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<Error | null>(null);
    const headingRef = useRef<HTMLHeadingElement>(null);

    const step = steps[navState.index];
    const isFirst = navState.index === 0;
    const isLast = navState.index === steps.length - 1;

    useEffect(() => {
        headingRef.current?.focus({ preventScroll: true });
    }, [navState.index]);

    function goTo(nextIndex: number) {
        const clamped = Math.max(0, Math.min(steps.length - 1, nextIndex));
        setError(null);
        setNavState((current) => ({
            index: clamped,
            direction:
                clamped === current.index
                    ? 'none'
                    : clamped > current.index
                      ? 'forward'
                      : 'back',
        }));
    }

    function change<K extends keyof Profile>(key: K, value: Profile[K]) {
        setProfile((current) => ({ ...current, [key]: value }));
    }

    function switchHeightUnit(unit: 'cm' | 'ft-in') {
        setHeightUnit(unit);
        const height = profile.height;
        if (unit === 'ft-in') {
            if (height?.unit !== 'cm') return;
            const total = height.value / 2.54;
            const rounded = Math.round(total * 10) / 10;
            change('height', {
                unit: 'ft-in',
                feet: Math.floor(rounded / 12),
                inches: Math.round((rounded % 12) * 10) / 10,
            });
        } else {
            change(
                'height',
                height?.unit === 'ft-in' && height.feet + height.inches > 0
                    ? {
                          unit: 'cm',
                          value:
                              Math.round(
                                  (height.feet * 12 + height.inches) *
                                      2.54 *
                                      10,
                              ) / 10,
                      }
                    : null,
            );
        }
    }

    function switchWeightUnit(unit: 'kg' | 'lb') {
        setWeightUnit(unit);
        change(
            'weight',
            profile.weight
                ? {
                      unit,
                      value:
                          Math.round(
                              profile.weight.value *
                                  (unit === profile.weight.unit
                                      ? 1
                                      : unit === 'lb'
                                        ? 2.2046226218
                                        : 1 / 2.2046226218) *
                                  10,
                          ) / 10,
                  }
                : null,
        );
    }

    async function handleSave() {
        setBusy(true);
        setError(null);
        try {
            const saved = await api.saveProfile(profile, revision);
            setProfile(saved.profile);
            setRevision(saved.revision);
            await refreshAccount();
            const target = returnDestination(params.get('returnTo'));
            navigate(await resumeAfterProfile(api, target));
        } catch (reason) {
            setError(asError(reason));
        } finally {
            setBusy(false);
        }
    }

    async function handleSkipAll() {
        setBusy(true);
        setError(null);
        try {
            setAccount(await api.skipProfileSetup(revision));
            navigate(returnDestination(params.get('returnTo')));
        } catch (reason) {
            setError(asError(reason));
        } finally {
            setBusy(false);
        }
    }

    return (
        <div
            data-checkin-frame
            className="fixed inset-0 flex min-h-0 flex-col overflow-hidden bg-forest text-cream"
        >
            <Header caption="Welcome to Miru" />

            <div className="flex min-h-0 flex-1">
                <aside
                    aria-label="Profile setup steps"
                    className="hidden min-h-0 w-[232px] shrink-0 flex-col overflow-y-auto overscroll-contain border-r border-chrome-border px-4 py-5 md:flex"
                >
                    <p className="text-xs text-chrome-muted">Account setup</p>
                    <nav aria-label="Setup steps" className="mt-4 grid gap-1">
                        {steps.map((item, idx) => {
                            const active = idx === navState.index;
                            const done =
                                idx < navState.index ||
                                isStepFilled(item.id, profile);
                            return (
                                <button
                                    key={item.id}
                                    type="button"
                                    disabled={busy}
                                    aria-current={active ? 'step' : undefined}
                                    onClick={() => goTo(idx)}
                                    className={`flex min-h-11 cursor-pointer items-center gap-3 rounded px-2 text-left text-sm transition-colors hover:bg-chrome-hover disabled:opacity-50 ${
                                        active
                                            ? 'font-semibold text-cream'
                                            : 'text-chrome-muted'
                                    }`}
                                >
                                    <span
                                        className={`grid size-6 shrink-0 place-items-center rounded-sm border text-xs ${
                                            active
                                                ? 'border-mint bg-mint text-ink'
                                                : done
                                                  ? 'border-mint/60 text-mint'
                                                  : 'border-chrome-moss text-chrome-muted'
                                        }`}
                                    >
                                        {done && !active ? (
                                            <Check
                                                className="size-4"
                                                aria-hidden="true"
                                            />
                                        ) : (
                                            idx + 1
                                        )}
                                    </span>
                                    {item.label}
                                </button>
                            );
                        })}
                    </nav>
                    <p className="mt-auto pt-5 text-xs leading-relaxed text-chrome-muted">
                        Everything here is optional. You can update these
                        anytime in Account settings.
                        {isDemo
                            ? ' Google identity is not connected in this demo.'
                            : ''}
                    </p>
                </aside>

                <main
                    id="main"
                    tabIndex={-1}
                    className="flex min-h-0 min-w-0 flex-1 flex-col"
                >
                    <div className="shrink-0 px-4 pt-5 sm:px-8 sm:pt-8 md:px-10 short-view:pt-2.5">
                        <div className="mb-3 flex items-center justify-between gap-2 text-xs text-chrome-muted">
                            <span>{step.label}</span>
                            <span>
                                Step {navState.index + 1} of {steps.length}
                            </span>
                        </div>
                        <div
                            role="progressbar"
                            aria-label="Account setup progress"
                            aria-valuenow={navState.index + 1}
                            aria-valuemin={1}
                            aria-valuemax={steps.length}
                            className="sr-only"
                        />
                        <div
                            role="group"
                            aria-label="Jump to setup step"
                            className="flex gap-2"
                        >
                            {steps.map((item, idx) => {
                                const current = idx === navState.index;
                                const passed = idx <= navState.index;
                                return (
                                    <button
                                        key={item.id}
                                        type="button"
                                        disabled={busy}
                                        aria-label={`Step ${idx + 1}: ${item.label}`}
                                        aria-current={
                                            current ? 'step' : undefined
                                        }
                                        onClick={() => goTo(idx)}
                                        className={`relative h-1.5 min-w-0 flex-1 cursor-pointer rounded-full border-0 p-0 transition-opacity duration-200 before:absolute before:-inset-y-2.5 before:inset-x-0 before:content-[''] hover:opacity-100 disabled:cursor-not-allowed ${
                                            passed
                                                ? item.tone
                                                : 'bg-chrome-border opacity-70'
                                        } ${current ? 'outline outline-offset-2 outline-cream' : ''}`}
                                    />
                                );
                            })}
                        </div>
                    </div>

                    <div className="flex min-h-0 flex-1 items-start overflow-y-auto px-4 py-6 sm:px-8 md:px-10 short-view:py-3">
                        <form
                            id="welcome-step-form"
                            onSubmit={(event) => {
                                event.preventDefault();
                                if (isLast) void handleSave();
                                else goTo(navState.index + 1);
                            }}
                            key={step.id}
                            className={`mx-auto my-auto w-full max-w-[760px] ${
                                navState.direction === 'forward'
                                    ? 'animate-[miru-question-forward_180ms_cubic-bezier(0.22,1,0.36,1)]'
                                    : navState.direction === 'back'
                                      ? 'animate-[miru-question-back_180ms_cubic-bezier(0.22,1,0.36,1)]'
                                      : ''
                            }`}
                        >
                            <p className="mb-2 text-xs text-chrome-muted">
                                A little about you
                            </p>
                            <h1
                                ref={headingRef}
                                tabIndex={-1}
                                className="font-display text-[clamp(26px,3.2vw,42px)] font-normal leading-[1.18] tracking-[-0.035em] outline-none"
                            >
                                {step.prompt}
                            </h1>
                            <p className="mt-3 max-w-xl text-sm leading-relaxed text-chrome-muted">
                                {step.help}
                            </p>

                            <fieldset
                                disabled={busy}
                                className="mt-7 grid gap-4"
                            >
                                {step.id === 'name' && (
                                    <label className="grid gap-2 text-sm">
                                        <span className="sr-only">
                                            What should we call you?
                                        </span>
                                        <input
                                            className={darkInput}
                                            aria-label="What should we call you?"
                                            autoComplete="nickname"
                                            maxLength={60}
                                            placeholder="Your name or nickname"
                                            value={profile.displayName}
                                            onChange={(event) =>
                                                change(
                                                    'displayName',
                                                    event.target.value,
                                                )
                                            }
                                        />
                                    </label>
                                )}

                                {step.id === 'dob' && (
                                    <label className="grid gap-2 text-sm">
                                        <span className="sr-only">
                                            Date of birth
                                        </span>
                                        <input
                                            className={darkInput}
                                            type="date"
                                            aria-label="Date of birth"
                                            autoComplete="bday"
                                            value={profile.dateOfBirth || ''}
                                            onChange={(event) =>
                                                change(
                                                    'dateOfBirth',
                                                    event.target.value || null,
                                                )
                                            }
                                        />
                                    </label>
                                )}

                                {step.id === 'sex' && (
                                    <div
                                        role="radiogroup"
                                        aria-label="WHO reference sex"
                                        className="grid max-w-xl gap-3 sm:grid-cols-3"
                                    >
                                        {(
                                            [
                                                ['female', 'Female reference'],
                                                ['male', 'Male reference'],
                                                [null, 'Prefer not to provide'],
                                            ] as const
                                        ).map(([value, label]) => {
                                            const checked =
                                                profile.referenceSex === value;
                                            return (
                                                <button
                                                    key={label}
                                                    type="button"
                                                    role="radio"
                                                    aria-checked={checked}
                                                    onClick={() =>
                                                        change(
                                                            'referenceSex',
                                                            value,
                                                        )
                                                    }
                                                    className={`flex min-h-14 cursor-pointer items-center justify-between gap-2 rounded-lg border px-4 py-3 text-left text-sm transition-colors ${
                                                        checked
                                                            ? 'border-mint bg-mint font-semibold text-ink'
                                                            : 'border-chrome-edge bg-forest-light text-cream hover:border-mint hover:bg-chrome-selected'
                                                    }`}
                                                >
                                                    <span>{label}</span>
                                                    {checked && (
                                                        <Check
                                                            className="size-4 shrink-0"
                                                            aria-hidden="true"
                                                        />
                                                    )}
                                                </button>
                                            );
                                        })}
                                    </div>
                                )}

                                {step.id === 'height' && (
                                    <div className="grid max-w-md gap-4">
                                        <div
                                            role="group"
                                            aria-label="Height units"
                                            className="inline-flex justify-self-start rounded-lg border border-chrome-border bg-forest-deep p-1 text-xs"
                                        >
                                            <button
                                                type="button"
                                                aria-pressed={
                                                    heightUnit === 'cm'
                                                }
                                                onClick={() =>
                                                    switchHeightUnit('cm')
                                                }
                                                className={`min-h-9 cursor-pointer rounded-md px-3.5 py-1.5 font-medium transition-colors ${
                                                    heightUnit === 'cm'
                                                        ? 'bg-mint text-ink'
                                                        : 'text-chrome-muted hover:text-cream'
                                                }`}
                                            >
                                                Centimetres (cm)
                                            </button>
                                            <button
                                                type="button"
                                                aria-pressed={
                                                    heightUnit === 'ft-in'
                                                }
                                                onClick={() =>
                                                    switchHeightUnit('ft-in')
                                                }
                                                className={`min-h-9 cursor-pointer rounded-md px-3.5 py-1.5 font-medium transition-colors ${
                                                    heightUnit === 'ft-in'
                                                        ? 'bg-mint text-ink'
                                                        : 'text-chrome-muted hover:text-cream'
                                                }`}
                                            >
                                                Feet and inches
                                            </button>
                                        </div>

                                        {heightUnit === 'ft-in' ? (
                                            <div className="grid grid-cols-2 gap-3">
                                                <label className="grid gap-1.5 text-xs text-chrome-muted">
                                                    Feet
                                                    <input
                                                        className={darkInput}
                                                        type="number"
                                                        min={0}
                                                        step={1}
                                                        placeholder="5"
                                                        value={
                                                            profile.height
                                                                ?.unit ===
                                                            'ft-in'
                                                                ? profile.height
                                                                      .feet
                                                                : ''
                                                        }
                                                        onChange={(event) => {
                                                            const raw =
                                                                event.target
                                                                    .value;
                                                            const currentInches =
                                                                profile.height
                                                                    ?.unit ===
                                                                'ft-in'
                                                                    ? profile
                                                                          .height
                                                                          .inches
                                                                    : 0;
                                                            if (
                                                                raw === '' &&
                                                                (profile.height
                                                                    ?.unit !==
                                                                    'ft-in' ||
                                                                    currentInches ===
                                                                        0)
                                                            ) {
                                                                change(
                                                                    'height',
                                                                    null,
                                                                );
                                                                return;
                                                            }
                                                            change('height', {
                                                                unit: 'ft-in',
                                                                feet: raw
                                                                    ? Number(
                                                                          raw,
                                                                      )
                                                                    : 0,
                                                                inches: currentInches,
                                                            });
                                                        }}
                                                    />
                                                </label>
                                                <label className="grid gap-1.5 text-xs text-chrome-muted">
                                                    Inches
                                                    <input
                                                        className={darkInput}
                                                        type="number"
                                                        min={0}
                                                        max={11.99}
                                                        step="any"
                                                        placeholder="6"
                                                        value={
                                                            profile.height
                                                                ?.unit ===
                                                            'ft-in'
                                                                ? profile.height
                                                                      .inches
                                                                : ''
                                                        }
                                                        onChange={(event) => {
                                                            const raw =
                                                                event.target
                                                                    .value;
                                                            const currentFeet =
                                                                profile.height
                                                                    ?.unit ===
                                                                'ft-in'
                                                                    ? profile
                                                                          .height
                                                                          .feet
                                                                    : 0;
                                                            if (
                                                                raw === '' &&
                                                                (profile.height
                                                                    ?.unit !==
                                                                    'ft-in' ||
                                                                    currentFeet ===
                                                                        0)
                                                            ) {
                                                                change(
                                                                    'height',
                                                                    null,
                                                                );
                                                                return;
                                                            }
                                                            change('height', {
                                                                unit: 'ft-in',
                                                                feet: currentFeet,
                                                                inches: raw
                                                                    ? Number(
                                                                          raw,
                                                                      )
                                                                    : 0,
                                                            });
                                                        }}
                                                    />
                                                </label>
                                            </div>
                                        ) : (
                                            <label className="grid gap-1.5 text-xs text-chrome-muted">
                                                Height in centimetres
                                                <input
                                                    className={darkInput}
                                                    type="number"
                                                    min={1}
                                                    step="any"
                                                    placeholder="165"
                                                    value={
                                                        profile.height?.unit ===
                                                        'cm'
                                                            ? profile.height
                                                                  .value
                                                            : ''
                                                    }
                                                    onChange={(event) =>
                                                        change(
                                                            'height',
                                                            event.target.value
                                                                ? {
                                                                      unit: 'cm',
                                                                      value: Number(
                                                                          event
                                                                              .target
                                                                              .value,
                                                                      ),
                                                                  }
                                                                : null,
                                                        )
                                                    }
                                                />
                                            </label>
                                        )}
                                    </div>
                                )}

                                {step.id === 'weight' && (
                                    <div className="grid max-w-md gap-4">
                                        <div
                                            role="group"
                                            aria-label="Weight units"
                                            className="inline-flex justify-self-start rounded-lg border border-chrome-border bg-forest-deep p-1 text-xs"
                                        >
                                            <button
                                                type="button"
                                                aria-pressed={
                                                    weightUnit === 'kg'
                                                }
                                                onClick={() =>
                                                    switchWeightUnit('kg')
                                                }
                                                className={`min-h-9 cursor-pointer rounded-md px-3.5 py-1.5 font-medium transition-colors ${
                                                    weightUnit === 'kg'
                                                        ? 'bg-mint text-ink'
                                                        : 'text-chrome-muted hover:text-cream'
                                                }`}
                                            >
                                                Kilograms (kg)
                                            </button>
                                            <button
                                                type="button"
                                                aria-pressed={
                                                    weightUnit === 'lb'
                                                }
                                                onClick={() =>
                                                    switchWeightUnit('lb')
                                                }
                                                className={`min-h-9 cursor-pointer rounded-md px-3.5 py-1.5 font-medium transition-colors ${
                                                    weightUnit === 'lb'
                                                        ? 'bg-mint text-ink'
                                                        : 'text-chrome-muted hover:text-cream'
                                                }`}
                                            >
                                                Pounds (lb)
                                            </button>
                                        </div>

                                        <label className="grid gap-1.5 text-xs text-chrome-muted">
                                            Weight in{' '}
                                            {weightUnit === 'lb'
                                                ? 'pounds'
                                                : 'kilograms'}
                                            <input
                                                className={darkInput}
                                                type="number"
                                                min={0.1}
                                                step="any"
                                                placeholder={
                                                    weightUnit === 'lb'
                                                        ? '135'
                                                        : '60'
                                                }
                                                value={
                                                    profile.weight?.value ?? ''
                                                }
                                                onChange={(event) =>
                                                    change(
                                                        'weight',
                                                        event.target.value
                                                            ? {
                                                                  unit:
                                                                      profile
                                                                          .weight
                                                                          ?.unit ||
                                                                      weightUnit,
                                                                  value: Number(
                                                                      event
                                                                          .target
                                                                          .value,
                                                                  ),
                                                              }
                                                            : null,
                                                    )
                                                }
                                            />
                                        </label>
                                    </div>
                                )}

                                {step.id === 'review' && (
                                    <div className="grid max-w-xl gap-5">
                                        <div className="grid gap-4 sm:grid-cols-2">
                                            <label className="grid gap-1.5 text-xs text-chrome-muted">
                                                Measurement date
                                                <input
                                                    className={darkInput}
                                                    type="date"
                                                    value={
                                                        profile.measuredOn || ''
                                                    }
                                                    onChange={(event) =>
                                                        change(
                                                            'measuredOn',
                                                            event.target
                                                                .value || null,
                                                        )
                                                    }
                                                />
                                            </label>
                                            <label className="grid gap-1.5 text-xs text-chrome-muted">
                                                Measurement source
                                                <Select
                                                    className="min-h-12 w-full rounded-lg border border-chrome-edge bg-forest-light px-4 py-3 text-sm text-cream"
                                                    value={profile.provenance}
                                                    onChange={(event) =>
                                                        change(
                                                            'provenance',
                                                            event.target
                                                                .value as Profile['provenance'],
                                                        )
                                                    }
                                                >
                                                    <option value="unknown">
                                                        Not specified
                                                    </option>
                                                    <option value="measured">
                                                        Measured
                                                    </option>
                                                    <option value="estimated">
                                                        Estimated
                                                    </option>
                                                </Select>
                                            </label>
                                        </div>

                                        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                                            {(
                                                [
                                                    [
                                                        0,
                                                        'Name',
                                                        profile.displayName ||
                                                            'Skipped',
                                                    ],
                                                    [
                                                        1,
                                                        'Birthday',
                                                        profile.dateOfBirth ||
                                                            'Skipped',
                                                    ],
                                                    [
                                                        2,
                                                        'Reference',
                                                        formatSex(
                                                            profile.referenceSex,
                                                        ),
                                                    ],
                                                    [
                                                        3,
                                                        'Height',
                                                        formatHeight(
                                                            profile.height,
                                                        ),
                                                    ],
                                                    [
                                                        4,
                                                        'Weight',
                                                        formatWeight(
                                                            profile.weight,
                                                        ),
                                                    ],
                                                ] as const
                                            ).map(([stepIdx, label, value]) => (
                                                <button
                                                    key={label}
                                                    type="button"
                                                    onClick={() =>
                                                        goTo(stepIdx)
                                                    }
                                                    className="cursor-pointer rounded-lg border border-chrome-border bg-forest-light/70 p-3 text-left transition-colors hover:border-mint"
                                                >
                                                    <span className="block text-[11px] text-chrome-muted">
                                                        {label}
                                                    </span>
                                                    <span className="mt-0.5 block truncate text-sm font-medium text-cream">
                                                        {value}
                                                    </span>
                                                </button>
                                            ))}
                                        </div>

                                        {initial.measurementGuidance && (
                                            <p className="text-xs leading-relaxed text-chrome-muted">
                                                {initial.measurementGuidance}
                                            </p>
                                        )}
                                    </div>
                                )}

                                {error && <Notice error={error} />}
                            </fieldset>
                        </form>
                    </div>

                    <footer className="flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-t border-chrome-border px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] sm:flex-nowrap sm:px-8 sm:py-4 md:px-10 short-view:py-1.5">
                        <button
                            type="button"
                            className={
                                secondary + ' shrink-0 gap-2 bg-chrome-notice'
                            }
                            disabled={isFirst || busy}
                            onClick={() => goTo(navState.index - 1)}
                        >
                            <ArrowLeft className="size-4" aria-hidden="true" />
                            Previous
                        </button>
                        <button
                            type="button"
                            className={
                                quiet +
                                ' order-last w-full justify-center text-chrome-muted sm:order-none sm:mr-auto sm:w-auto sm:justify-start'
                            }
                            disabled={busy}
                            onClick={() => void handleSkipAll()}
                        >
                            Continue without measurements
                        </button>

                        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
                            {!isLast && (
                                <button
                                    type="button"
                                    className={quiet + ' text-chrome-muted'}
                                    disabled={busy}
                                    onClick={() => goTo(navState.index + 1)}
                                >
                                    Skip
                                </button>
                            )}
                            <button
                                type="submit"
                                form="welcome-step-form"
                                className={primary + ' gap-2'}
                                disabled={busy}
                            >
                                {busy ? (
                                    'Saving…'
                                ) : isLast ? (
                                    'Save profile and continue'
                                ) : (
                                    <>
                                        Next
                                        <ArrowRight
                                            className="size-4"
                                            aria-hidden="true"
                                        />
                                    </>
                                )}
                            </button>
                        </div>
                    </footer>
                </main>
            </div>
        </div>
    );
}

export function WelcomeOnboarding() {
    const { api, signedIn } = useServices();
    const [profile, setProfile] = useState<ProfileResponse | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<Error | null>(null);

    useEffect(() => {
        if (!signedIn) {
            setLoading(false);
            return;
        }
        const controller = new AbortController();
        (async () => {
            setLoading(true);
            setError(null);
            try {
                const loaded = await api.getProfile(controller.signal);
                if (!controller.signal.aborted) setProfile(loaded);
            } catch (reason) {
                if (!controller.signal.aborted) setError(asError(reason));
            } finally {
                if (!controller.signal.aborted) setLoading(false);
            }
        })();
        return () => controller.abort();
    }, [api, signedIn]);

    if (loading) {
        return (
            <>
                <Header caption="Welcome to Miru" />
                <main id="main" className="mx-auto max-w-xl p-8">
                    <Loading
                        message="Preparing your welcome setup…"
                        shape="question"
                    />
                </main>
            </>
        );
    }

    if (error) {
        return (
            <>
                <Header caption="Welcome to Miru" />
                <main id="main" className="mx-auto max-w-xl p-8">
                    <Notice error={error} />
                </main>
            </>
        );
    }

    return (
        <OnboardingFlow
            initial={
                profile ?? {
                    profile: emptyProfile,
                    revision: 0,
                    ageYears: null,
                    measurementGuidance: '',
                }
            }
        />
    );
}
