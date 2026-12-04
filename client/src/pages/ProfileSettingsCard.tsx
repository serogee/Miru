import { Pencil } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { Profile, ProfileResponse } from '../../../shared/contracts';
import { asError, useServices } from '../app/Services';
import { UserAvatar } from '../components/ui/AccountMenu';
import { Select } from '../components/ui/Select';
import {
    Dialog,
    DialogActions,
    inputStyle,
    Notice,
    primary,
    quiet,
    secondary,
} from '../components/ui/primitives';

type EditField =
    | 'displayName'
    | 'dateOfBirth'
    | 'referenceSex'
    | 'height'
    | 'weight'
    | 'measurement'
    | null;

function formatDate(value: string | null): string {
    if (!value) return 'Not set';
    const parsed = new Date(`${value}T00:00:00Z`);
    if (Number.isNaN(parsed.getTime())) return value;
    return new Intl.DateTimeFormat('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        timeZone: 'UTC',
    }).format(parsed);
}

function formatSex(value: Profile['referenceSex']): string {
    if (value === 'female') return 'Female reference';
    if (value === 'male') return 'Male reference';
    return 'Prefer not to provide';
}

function formatProvenance(value: Profile['provenance']): string {
    if (value === 'measured') return 'Measured';
    if (value === 'estimated') return 'Estimated';
    return 'Not specified';
}

function formatHeight(height: Profile['height']): {
    text: string;
    unit: string | null;
} {
    if (!height) return { text: 'Not set', unit: null };
    if (height.unit === 'cm') return { text: `${height.value} cm`, unit: 'cm' };
    return {
        text: `${height.feet} ft ${height.inches} in`,
        unit: 'ft-in',
    };
}

function formatWeight(weight: Profile['weight']): {
    text: string;
    unit: string | null;
} {
    if (!weight) return { text: 'Not set', unit: null };
    return { text: `${weight.value} ${weight.unit}`, unit: weight.unit };
}

export function ProfileSettingsCard({
    initial,
    onSaved,
}: {
    initial: ProfileResponse;
    onSaved?: (next: ProfileResponse) => void;
}) {
    const { api, authUser, isDemo, refreshAccount } = useServices();
    const [profile, setProfile] = useState<Profile>(initial.profile);
    const [revision, setRevision] = useState(initial.revision);
    const [ageYears, setAgeYears] = useState(initial.ageYears);
    const [editing, setEditing] = useState<EditField>(null);
    const [draft, setDraft] = useState<Profile>(initial.profile);
    const [heightUnit, setHeightUnit] = useState<'cm' | 'ft-in'>(
        initial.profile.height?.unit || 'cm',
    );
    const [weightUnit, setWeightUnit] = useState<'kg' | 'lb'>(
        initial.profile.weight?.unit || 'kg',
    );
    const [busy, setBusy] = useState(false);
    const [savedMessage, setSavedMessage] = useState<string | null>(null);
    const [error, setError] = useState<Error | null>(null);
    const [modalError, setModalError] = useState<Error | null>(null);

    function openField(field: Exclude<EditField, null>) {
        setDraft(profile);
        setHeightUnit(profile.height?.unit || 'cm');
        setWeightUnit(profile.weight?.unit || 'kg');
        setModalError(null);
        setSavedMessage(null);
        setEditing(field);
    }

    function updateDraft<K extends keyof Profile>(key: K, value: Profile[K]) {
        setDraft((current) => ({ ...current, [key]: value }));
    }

    async function persistProfile(nextProfile: Profile, fromModal: boolean) {
        setBusy(true);
        setError(null);
        setModalError(null);
        setSavedMessage(null);
        try {
            const value = await api.saveProfile(nextProfile, revision);
            setProfile(value.profile);
            setRevision(value.revision);
            setAgeYears(value.ageYears);
            onSaved?.(value);
            await refreshAccount();
            if (fromModal) setEditing(null);
            setSavedMessage('Profile saved.');
        } catch (reason) {
            const nextError = asError(reason);
            if (fromModal) setModalError(nextError);
            else setError(nextError);
        } finally {
            setBusy(false);
        }
    }

    async function handleModalSubmit(event: FormEvent) {
        event.preventDefault();
        await persistProfile(draft, true);
    }

    const identityName =
        profile.displayName ||
        authUser?.fullName ||
        (isDemo ? 'Demo account' : 'Miru account');
    const identitySub = authUser?.email
        ? `Connected with Google · ${authUser.email}`
        : isDemo
          ? 'Local demo account'
          : 'Signed-in account';
    const heightSummary = formatHeight(profile.height);
    const weightSummary = formatWeight(profile.weight);
    const hasMeasurements = Boolean(
        profile.dateOfBirth ||
        profile.referenceSex ||
        profile.height ||
        profile.weight ||
        profile.measuredOn ||
        profile.provenance !== 'unknown',
    );

    const rowClass =
        'flex items-center justify-between gap-4 px-5 py-4 transition-colors hover:bg-paper-sunken/55 sm:px-7';
    const editButtonClass =
        'inline-grid size-11 shrink-0 cursor-pointer place-items-center rounded-lg border border-transparent text-paper-ink transition-colors hover:border-paper-border hover:bg-paper-accent disabled:cursor-not-allowed disabled:opacity-45';

    const modalTitle: Record<Exclude<EditField, null>, string> = {
        displayName: 'Edit display name',
        dateOfBirth: 'Edit date of birth',
        referenceSex: 'Edit WHO reference sex',
        height: 'Edit height',
        weight: 'Edit weight',
        measurement: 'Edit measurement details',
    };

    return (
        <>
            <section
                aria-labelledby="profile-card-heading"
                className="overflow-hidden rounded-b-xl rounded-tr-xl border border-paper-border bg-paper text-paper-ink shadow-sm"
            >
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-paper-border/70 bg-paper-sunken/70 px-5 py-4 sm:px-7">
                    <div className="flex min-w-0 items-center gap-3.5">
                        <UserAvatar
                            avatarUrl={authUser?.avatarUrl}
                            displayName={identityName}
                            email={authUser?.email}
                            size="lg"
                            className="ring-2 ring-paper-border"
                        />
                        <div className="min-w-0">
                            <h2
                                id="profile-card-heading"
                                className="font-display text-2xl leading-tight"
                            >
                                Your profile
                            </h2>
                            <p className="mt-0.5 truncate text-xs text-paper-muted">
                                {identitySub}
                            </p>
                        </div>
                    </div>
                    <p className="max-w-xs text-xs leading-relaxed text-paper-muted">
                        Fields stay locked until you choose a pencil button to
                        edit them.
                    </p>
                </div>

                <dl className="divide-y divide-paper-border/60">
                    <div className={rowClass}>
                        <div className="min-w-0">
                            <dt className="text-[11px] font-semibold uppercase tracking-wider text-paper-muted">
                                Display name
                            </dt>
                            <dd className="mt-1 text-sm font-medium">
                                {profile.displayName || 'Not set'}
                            </dd>
                        </div>
                        <button
                            type="button"
                            className={editButtonClass}
                            disabled={busy}
                            aria-label="Edit display name"
                            title="Edit display name"
                            onClick={() => openField('displayName')}
                        >
                            <Pencil className="size-4" aria-hidden="true" />
                        </button>
                    </div>

                    <div className={rowClass}>
                        <div className="min-w-0">
                            <dt className="text-[11px] font-semibold uppercase tracking-wider text-paper-muted">
                                Date of birth
                            </dt>
                            <dd className="mt-1 text-sm font-medium">
                                {formatDate(profile.dateOfBirth)}
                                {ageYears !== null && (
                                    <span className="ml-2 text-xs font-normal text-paper-muted">
                                        Last saved age: {ageYears} years.
                                    </span>
                                )}
                            </dd>
                        </div>
                        <button
                            type="button"
                            className={editButtonClass}
                            disabled={busy}
                            aria-label="Edit date of birth"
                            title="Edit date of birth"
                            onClick={() => openField('dateOfBirth')}
                        >
                            <Pencil className="size-4" aria-hidden="true" />
                        </button>
                    </div>

                    <div className={rowClass}>
                        <div className="min-w-0">
                            <dt className="text-[11px] font-semibold uppercase tracking-wider text-paper-muted">
                                WHO reference sex
                            </dt>
                            <dd className="mt-1 text-sm font-medium">
                                {formatSex(profile.referenceSex)}
                            </dd>
                        </div>
                        <button
                            type="button"
                            className={editButtonClass}
                            disabled={busy}
                            aria-label="Edit WHO reference sex"
                            title="Edit WHO reference sex"
                            onClick={() => openField('referenceSex')}
                        >
                            <Pencil className="size-4" aria-hidden="true" />
                        </button>
                    </div>

                    <div className={rowClass}>
                        <div className="min-w-0">
                            <dt className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-paper-muted">
                                Height
                                {heightSummary.unit && (
                                    <span className="rounded bg-paper-accent px-1.5 py-0.5 text-[10px] font-semibold normal-case text-paper-ink">
                                        {heightSummary.unit}
                                    </span>
                                )}
                            </dt>
                            <dd className="mt-1 text-sm font-medium">
                                {heightSummary.text}
                            </dd>
                        </div>
                        <button
                            type="button"
                            className={editButtonClass}
                            disabled={busy}
                            aria-label="Edit height"
                            title="Edit height"
                            onClick={() => openField('height')}
                        >
                            <Pencil className="size-4" aria-hidden="true" />
                        </button>
                    </div>

                    <div className={rowClass}>
                        <div className="min-w-0">
                            <dt className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-paper-muted">
                                Weight
                                {weightSummary.unit && (
                                    <span className="rounded bg-paper-accent px-1.5 py-0.5 text-[10px] font-semibold normal-case text-paper-ink">
                                        {weightSummary.unit}
                                    </span>
                                )}
                            </dt>
                            <dd className="mt-1 text-sm font-medium">
                                {weightSummary.text}
                            </dd>
                        </div>
                        <button
                            type="button"
                            className={editButtonClass}
                            disabled={busy}
                            aria-label="Edit weight"
                            title="Edit weight"
                            onClick={() => openField('weight')}
                        >
                            <Pencil className="size-4" aria-hidden="true" />
                        </button>
                    </div>

                    <div className={rowClass}>
                        <div className="min-w-0">
                            <dt className="text-[11px] font-semibold uppercase tracking-wider text-paper-muted">
                                Measurement date &amp; source
                            </dt>
                            <dd className="mt-1 text-sm font-medium">
                                {profile.measuredOn
                                    ? formatDate(profile.measuredOn)
                                    : 'No date'}{' '}
                                · {formatProvenance(profile.provenance)}
                            </dd>
                        </div>
                        <button
                            type="button"
                            className={editButtonClass}
                            disabled={busy}
                            aria-label="Edit measurement details"
                            title="Edit measurement details"
                            onClick={() => openField('measurement')}
                        >
                            <Pencil className="size-4" aria-hidden="true" />
                        </button>
                    </div>
                </dl>

                <div className="border-t border-paper-border/70 bg-paper-sunken/50 px-5 py-4 sm:px-7">
                    <p className="text-xs leading-relaxed text-paper-muted">
                        {initial.measurementGuidance} Date of birth stays in
                        your profile and is left out of results and exports.
                        Profile changes apply to new check-ins; saved entries
                        and updates keep their original context.
                    </p>
                    {error && <Notice error={error} />}
                    {savedMessage && <Notice>{savedMessage}</Notice>}
                    <div className="mt-3 flex flex-wrap items-center justify-end gap-3">
                        <button
                            type="button"
                            className={quiet}
                            disabled={busy || !hasMeasurements}
                            onClick={() =>
                                void persistProfile(
                                    {
                                        ...profile,
                                        dateOfBirth: null,
                                        referenceSex: null,
                                        height: null,
                                        weight: null,
                                        measuredOn: null,
                                        provenance: 'unknown',
                                    },
                                    false,
                                )
                            }
                        >
                            Clear measurement fields
                        </button>
                    </div>
                </div>
            </section>

            {editing && (
                <Dialog
                    title={modalTitle[editing]}
                    compact
                    onClose={() => {
                        if (!busy) setEditing(null);
                    }}
                >
                    <form onSubmit={(event) => void handleModalSubmit(event)}>
                        <fieldset disabled={busy} className="grid gap-4">
                            {editing === 'displayName' && (
                                <label className="grid gap-2 text-sm">
                                    What should we call you?
                                    <input
                                        className={inputStyle}
                                        autoComplete="nickname"
                                        maxLength={60}
                                        value={draft.displayName}
                                        onChange={(event) =>
                                            updateDraft(
                                                'displayName',
                                                event.target.value,
                                            )
                                        }
                                    />
                                </label>
                            )}

                            {editing === 'dateOfBirth' && (
                                <label className="grid gap-2 text-sm">
                                    Date of birth
                                    <input
                                        className={inputStyle}
                                        type="date"
                                        aria-label="Date of birth"
                                        aria-describedby="modal-dob-help"
                                        autoComplete="bday"
                                        value={draft.dateOfBirth || ''}
                                        onChange={(event) =>
                                            updateDraft(
                                                'dateOfBirth',
                                                event.target.value || null,
                                            )
                                        }
                                    />
                                    <span
                                        id="modal-dob-help"
                                        className="text-xs text-[#4b6359]"
                                    >
                                        Age is calculated from this date and
                                        kept out of results and exports.
                                    </span>
                                </label>
                            )}

                            {editing === 'referenceSex' && (
                                <label className="grid gap-2 text-sm">
                                    WHO reference sex
                                    <Select
                                        className={inputStyle}
                                        value={draft.referenceSex || ''}
                                        onChange={(event) =>
                                            updateDraft(
                                                'referenceSex',
                                                event.target.value === 'male'
                                                    ? 'male'
                                                    : event.target.value ===
                                                        'female'
                                                      ? 'female'
                                                      : null,
                                            )
                                        }
                                    >
                                        <option value="">
                                            Prefer not to provide
                                        </option>
                                        <option value="female">
                                            Female reference
                                        </option>
                                        <option value="male">
                                            Male reference
                                        </option>
                                    </Select>
                                    <span className="text-xs text-[#4b6359]">
                                        Used only for the sex-specific growth
                                        reference.
                                    </span>
                                </label>
                            )}

                            {editing === 'height' && (
                                <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_180px] sm:items-end">
                                    {heightUnit === 'ft-in' ? (
                                        <div className="grid grid-cols-2 gap-2.5">
                                            <label className="grid gap-1.5 text-sm">
                                                Feet
                                                <input
                                                    className={inputStyle}
                                                    type="number"
                                                    min={0}
                                                    step={1}
                                                    value={
                                                        draft.height?.unit ===
                                                        'ft-in'
                                                            ? draft.height.feet
                                                            : ''
                                                    }
                                                    onChange={(event) => {
                                                        const raw =
                                                            event.target.value;
                                                        const currentInches =
                                                            draft.height
                                                                ?.unit ===
                                                            'ft-in'
                                                                ? draft.height
                                                                      .inches
                                                                : 0;
                                                        if (
                                                            raw === '' &&
                                                            (draft.height
                                                                ?.unit !==
                                                                'ft-in' ||
                                                                currentInches ===
                                                                    0)
                                                        ) {
                                                            updateDraft(
                                                                'height',
                                                                null,
                                                            );
                                                            return;
                                                        }
                                                        updateDraft('height', {
                                                            unit: 'ft-in',
                                                            feet: raw
                                                                ? Number(raw)
                                                                : 0,
                                                            inches: currentInches,
                                                        });
                                                    }}
                                                />
                                            </label>
                                            <label className="grid gap-1.5 text-sm">
                                                Inches
                                                <input
                                                    className={inputStyle}
                                                    type="number"
                                                    min={0}
                                                    max={11.99}
                                                    step="any"
                                                    value={
                                                        draft.height?.unit ===
                                                        'ft-in'
                                                            ? draft.height
                                                                  .inches
                                                            : ''
                                                    }
                                                    onChange={(event) => {
                                                        const raw =
                                                            event.target.value;
                                                        const currentFeet =
                                                            draft.height
                                                                ?.unit ===
                                                            'ft-in'
                                                                ? draft.height
                                                                      .feet
                                                                : 0;
                                                        if (
                                                            raw === '' &&
                                                            (draft.height
                                                                ?.unit !==
                                                                'ft-in' ||
                                                                currentFeet ===
                                                                    0)
                                                        ) {
                                                            updateDraft(
                                                                'height',
                                                                null,
                                                            );
                                                            return;
                                                        }
                                                        updateDraft('height', {
                                                            unit: 'ft-in',
                                                            feet: currentFeet,
                                                            inches: raw
                                                                ? Number(raw)
                                                                : 0,
                                                        });
                                                    }}
                                                />
                                            </label>
                                        </div>
                                    ) : (
                                        <label className="grid gap-1.5 text-sm">
                                            Height in centimetres
                                            <input
                                                className={inputStyle}
                                                type="number"
                                                min={1}
                                                step="any"
                                                value={
                                                    draft.height?.unit === 'cm'
                                                        ? draft.height.value
                                                        : ''
                                                }
                                                onChange={(event) =>
                                                    updateDraft(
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
                                    <div className="grid gap-1.5 text-sm">
                                        <label htmlFor="height-unit">
                                            Height units
                                        </label>
                                        <Select
                                            id="height-unit"
                                            className={inputStyle}
                                            value={heightUnit}
                                            onChange={(event) => {
                                                const unit = event.target
                                                    .value as 'cm' | 'ft-in';
                                                setHeightUnit(unit);
                                                if (unit === 'ft-in') {
                                                    if (
                                                        draft.height?.unit !==
                                                        'cm'
                                                    )
                                                        return;
                                                    const total =
                                                        draft.height.value /
                                                        2.54;
                                                    const rounded =
                                                        Math.round(total * 10) /
                                                        10;
                                                    updateDraft('height', {
                                                        unit: 'ft-in',
                                                        feet: Math.floor(
                                                            rounded / 12,
                                                        ),
                                                        inches:
                                                            Math.round(
                                                                (rounded % 12) *
                                                                    10,
                                                            ) / 10,
                                                    });
                                                } else {
                                                    updateDraft(
                                                        'height',
                                                        draft.height?.unit ===
                                                            'ft-in' &&
                                                            draft.height.feet +
                                                                draft.height
                                                                    .inches >
                                                                0
                                                            ? {
                                                                  unit: 'cm',
                                                                  value:
                                                                      Math.round(
                                                                          (draft
                                                                              .height
                                                                              .feet *
                                                                              12 +
                                                                              draft
                                                                                  .height
                                                                                  .inches) *
                                                                              2.54 *
                                                                              10,
                                                                      ) / 10,
                                                              }
                                                            : null,
                                                    );
                                                }
                                            }}
                                        >
                                            <option value="cm">
                                                Centimetres
                                            </option>
                                            <option value="ft-in">
                                                Feet and inches
                                            </option>
                                        </Select>
                                    </div>
                                </div>
                            )}

                            {editing === 'weight' && (
                                <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_170px] sm:items-end">
                                    <label className="grid gap-1.5 text-sm">
                                        Weight in{' '}
                                        {weightUnit === 'lb'
                                            ? 'pounds'
                                            : 'kilograms'}
                                        <input
                                            className={inputStyle}
                                            type="number"
                                            min={0.1}
                                            step="any"
                                            value={draft.weight?.value ?? ''}
                                            onChange={(event) =>
                                                updateDraft(
                                                    'weight',
                                                    event.target.value
                                                        ? {
                                                              unit:
                                                                  draft.weight
                                                                      ?.unit ||
                                                                  weightUnit,
                                                              value: Number(
                                                                  event.target
                                                                      .value,
                                                              ),
                                                          }
                                                        : null,
                                                )
                                            }
                                        />
                                    </label>
                                    <div className="grid gap-1.5 text-sm">
                                        <label htmlFor="weight-unit">
                                            Weight units
                                        </label>
                                        <Select
                                            id="weight-unit"
                                            className={inputStyle}
                                            value={weightUnit}
                                            onChange={(event) => {
                                                const unit = event.target
                                                    .value as 'kg' | 'lb';
                                                setWeightUnit(unit);
                                                updateDraft(
                                                    'weight',
                                                    draft.weight
                                                        ? {
                                                              unit,
                                                              value:
                                                                  Math.round(
                                                                      draft
                                                                          .weight
                                                                          .value *
                                                                          (unit ===
                                                                          draft
                                                                              .weight
                                                                              .unit
                                                                              ? 1
                                                                              : unit ===
                                                                                  'lb'
                                                                                ? 2.2046226218
                                                                                : 1 /
                                                                                  2.2046226218) *
                                                                          10,
                                                                  ) / 10,
                                                          }
                                                        : null,
                                                );
                                            }}
                                        >
                                            <option value="kg">
                                                Kilograms
                                            </option>
                                            <option value="lb">Pounds</option>
                                        </Select>
                                    </div>
                                </div>
                            )}

                            {editing === 'measurement' && (
                                <div className="grid gap-4 sm:grid-cols-2">
                                    <label className="grid gap-2 text-sm">
                                        Measurement date
                                        <input
                                            className={inputStyle}
                                            type="date"
                                            value={draft.measuredOn || ''}
                                            onChange={(event) =>
                                                updateDraft(
                                                    'measuredOn',
                                                    event.target.value || null,
                                                )
                                            }
                                        />
                                    </label>
                                    <label className="grid gap-2 text-sm">
                                        Measurement source
                                        <Select
                                            className={inputStyle}
                                            value={draft.provenance}
                                            onChange={(event) =>
                                                updateDraft(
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
                            )}

                            {modalError && <Notice error={modalError} />}

                            <DialogActions>
                                <button
                                    type="button"
                                    className={secondary}
                                    disabled={busy}
                                    onClick={() => setEditing(null)}
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    className={primary}
                                    disabled={busy}
                                >
                                    {busy ? 'Saving…' : 'Save changes'}
                                </button>
                            </DialogActions>
                        </fieldset>
                    </form>
                </Dialog>
            )}
        </>
    );
}
