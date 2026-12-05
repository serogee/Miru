import { Dices, Droplet, Shirt } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import type { MimuRig, Outfit, Wallet } from '../../../shared/contracts';
import {
    COSMETIC_CATALOGUE,
    COSMETIC_SLOTS,
    luckyOutfit,
    type CosmeticEntry,
    type CosmeticSlot,
} from '../../../shared/cosmetics';
import { resultRig } from '../../../shared/presentation';
import { DEW } from '../../../shared/rewards';
import { asError, useServices } from '../app/Services';
import { BadgeShelf } from '../components/badges/BadgeShelf';
import { CosmeticIcon } from '../components/camp/CosmeticIcon';
import { publishDewBalance, useDewBalance } from '../lib/dew';
import {
    Loading,
    Notice,
    Page,
    Portrait,
    primary,
    quiet,
    secondary,
} from '../components/ui/primitives';

const SLOT_NAMES: Record<CosmeticSlot, string> = {
    head: 'Head',
    face: 'Face',
    neck: 'Neck',
    hand: 'Hand',
};

const CLASSIC_RIG: MimuRig = {
    code: null,
    build: 'medium',
    alt: 'Mimu trying on Camp Pack items',
};

function sameOutfit(a: Outfit | null, b: Outfit | null) {
    return COSMETIC_SLOTS.every(
        (slot) => (a?.[slot] ?? '') === (b?.[slot] ?? ''),
    );
}

function isClassic(outfit: Outfit | null) {
    return !outfit || COSMETIC_SLOTS.every((slot) => !outfit[slot]);
}

/**
 * The Camp Pack: try items on Mimu, unlock them with Dew and choose the
 * outfit each new day starts from. Trying on never spends Dew.
 */
export function CampPackPage() {
    const { api, signedIn } = useServices();
    const [wallet, setWallet] = useState<Wallet | null>(null);
    const sharedBalance = useDewBalance({ signedIn, fetch: false });
    const [rig, setRig] = useState<MimuRig>(CLASSIC_RIG);
    const [tryOn, setTryOn] = useState<Outfit>({});
    const [tab, setTab] = useState<'pack' | 'finds'>('pack');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<Error | null>(null);
    const [message, setMessage] = useState('');

    useEffect(() => {
        if (!signedIn) return;
        const controller = new AbortController();
        api.getWallet(controller.signal)
            .then((loaded) => {
                setWallet(loaded);
                publishDewBalance(loaded.balance);
                setTryOn(loaded.defaultOutfit ?? {});
            })
            .catch((reason) => {
                if (!controller.signal.aborted) setError(asError(reason));
            });
        api.listHistory({ limit: 1 }, controller.signal)
            .then((page) => {
                const latest = page.items[0];
                if (latest) setRig(resultRig(latest.result));
            })
            .catch(() => {
                // Try-on falls back to the classic slime.
            });
        return () => controller.abort();
    }, [api, signedIn]);

    if (!signedIn)
        return (
            <Page heading="Camp Pack" caption="Cozy things for Mimu to wear.">
                <section className="mt-8 max-w-xl rounded-xl border border-paper-border bg-paper p-5 text-paper-ink sm:p-7">
                    <h2 className="font-display text-2xl">
                        The Camp Pack opens after sign-in.
                    </h2>
                    <p className="mt-3 text-sm leading-relaxed">
                        Dew comes from checking in, and you can spend it on
                        things for Mimu to wear.
                    </p>
                    <Link
                        className={primary + ' mt-5'}
                        to="/login?returnTo=%2Fcamp-pack"
                    >
                        Log in to continue
                    </Link>
                </section>
            </Page>
        );

    const displayedBalance = sharedBalance ?? wallet?.balance ?? 0;
    const owned = new Set(wallet?.owned ?? []);
    const tryingUnowned = COSMETIC_SLOTS.some(
        (slot) => tryOn[slot] && !owned.has(tryOn[slot]!),
    );
    const savedDefault = wallet?.defaultOutfit ?? null;
    const isDefault = sameOutfit(tryOn, savedDefault);

    function toggle(item: CosmeticEntry) {
        setMessage('');
        setTryOn((current) => {
            const next = { ...current };
            if (next[item.slot] === item.id) delete next[item.slot];
            else next[item.slot] = item.id;
            return next;
        });
    }

    async function run(action: () => Promise<Wallet>, done: string) {
        setBusy(true);
        setError(null);
        setMessage('');
        try {
            const next = await action();
            setWallet(next);
            publishDewBalance(next.balance);
            setMessage(done);
        } catch (reason) {
            setError(asError(reason));
        } finally {
            setBusy(false);
        }
    }

    const shown = COSMETIC_CATALOGUE.filter((item) =>
        tab === 'pack' ? owned.has(item.id) : !owned.has(item.id),
    );

    return (
        <Page
            heading="Camp Pack"
            caption="Cozy things for Mimu to wear. Try anything on for free."
        >
            {!wallet && !error ? (
                <Loading message="Opening the Camp Pack…" shape="feature" />
            ) : (
                <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(260px,340px)_1fr]">
                    <section
                        aria-label="Try-on"
                        className="flex flex-col items-center rounded-xl border border-chrome-border bg-chrome-raised p-5"
                    >
                        <p
                            data-camp-balance
                            className="inline-flex items-center gap-2 self-start rounded-full border border-chrome-border px-3 py-1.5 text-xs font-semibold tabular-nums"
                        >
                            <Droplet
                                className="size-3.5 text-mint"
                                aria-hidden="true"
                            />
                            {displayedBalance} Dew
                        </p>
                        <Portrait
                            rig={rig}
                            outfit={tryOn}
                            animated
                            className="my-4 h-[220px] w-[150px]"
                        />
                        <div className="flex flex-wrap justify-center gap-2">
                            <button
                                type="button"
                                className={secondary}
                                onClick={() => {
                                    setMessage('');
                                    setTryOn(luckyOutfit(wallet?.owned ?? []));
                                }}
                            >
                                <Dices
                                    className="mr-2 size-4"
                                    aria-hidden="true"
                                />
                                I'm feeling lucky
                            </button>
                            <button
                                type="button"
                                className={secondary}
                                onClick={() => {
                                    setMessage('');
                                    setTryOn({});
                                }}
                            >
                                Classic Mimu
                            </button>
                        </div>
                        <button
                            type="button"
                            className={primary + ' mt-4 w-full'}
                            disabled={busy || tryingUnowned || isDefault}
                            onClick={() =>
                                run(
                                    () =>
                                        api.setDefaultOutfit(
                                            isClassic(tryOn) ? null : tryOn,
                                        ),
                                    'Mimu will wear this on each new day.',
                                )
                            }
                        >
                            <Shirt className="mr-2 size-4" aria-hidden="true" />
                            Wear on each new day
                        </button>
                        <p className="mt-2 text-center text-xs leading-relaxed text-chrome-muted">
                            {tryingUnowned
                                ? 'Unlock the items you are trying on to wear them each day.'
                                : isDefault
                                  ? 'This is the outfit each new day starts with.'
                                  : 'Saved check-ins keep the outfit they started with.'}
                        </p>
                        <div role="status" className="mt-2 text-xs text-mint">
                            {message}
                        </div>
                        {error && <Notice error={error} />}
                    </section>
                    <section aria-labelledby="camp-items-heading">
                        <h2 id="camp-items-heading" className="sr-only">
                            Items
                        </h2>
                        <div
                            role="tablist"
                            aria-label="Camp Pack items"
                            className="flex gap-2"
                        >
                            {(
                                [
                                    ['pack', 'Your Camp Pack'],
                                    ['finds', 'Pond Finds'],
                                ] as const
                            ).map(([id, label]) => (
                                <button
                                    key={id}
                                    type="button"
                                    role="tab"
                                    aria-selected={tab === id}
                                    className={`${quiet} rounded-t border-b-2 ${tab === id ? 'border-mint text-mint' : 'border-transparent'}`}
                                    onClick={() => setTab(id)}
                                >
                                    {label}
                                </button>
                            ))}
                        </div>
                        <div role="tabpanel" className="mt-4 space-y-6">
                            {shown.length === 0 && (
                                <p className="text-sm text-chrome-muted">
                                    {tab === 'pack'
                                        ? 'Nothing here yet. Pond Finds has items to unlock.'
                                        : 'You have unlocked every item.'}
                                </p>
                            )}
                            {COSMETIC_SLOTS.map((slot) => {
                                const items = shown.filter(
                                    (item) => item.slot === slot,
                                );
                                if (!items.length) return null;
                                return (
                                    <div key={slot}>
                                        <h3 className="text-xs font-semibold uppercase tracking-wide text-chrome-muted">
                                            {SLOT_NAMES[slot]}
                                        </h3>
                                        <ul className="mt-2 grid grid-cols-[repeat(auto-fill,minmax(170px,1fr))] gap-3">
                                            {items.map((item) => {
                                                const worn =
                                                    tryOn[item.slot] ===
                                                    item.id;
                                                const short =
                                                    displayedBalance <
                                                    item.price;
                                                return (
                                                    <li
                                                        key={item.id}
                                                        data-item={item.id}
                                                        className={`flex flex-col gap-2 rounded-lg border p-3 ${worn ? 'border-mint bg-chrome-notice' : 'border-chrome-border'}`}
                                                    >
                                                        <button
                                                            type="button"
                                                            aria-pressed={worn}
                                                            className="flex items-center gap-3 text-left text-sm"
                                                            onClick={() =>
                                                                toggle(item)
                                                            }
                                                        >
                                                            <CosmeticIcon
                                                                id={item.id}
                                                                className="size-10 shrink-0"
                                                            />
                                                            <span>
                                                                <span className="block font-semibold">
                                                                    {item.name}
                                                                </span>
                                                                <span className="block text-xs text-chrome-muted">
                                                                    {worn
                                                                        ? 'Trying on'
                                                                        : 'Try on'}
                                                                </span>
                                                            </span>
                                                        </button>
                                                        {!owned.has(
                                                            item.id,
                                                        ) && (
                                                            <button
                                                                type="button"
                                                                className={
                                                                    secondary +
                                                                    ' min-h-9 py-1'
                                                                }
                                                                disabled={
                                                                    busy ||
                                                                    short
                                                                }
                                                                title={
                                                                    short
                                                                        ? `${item.price - displayedBalance} more Dew needed`
                                                                        : undefined
                                                                }
                                                                onClick={() =>
                                                                    run(
                                                                        () =>
                                                                            api.unlockItem(
                                                                                item.id,
                                                                            ),
                                                                        `${item.name} is in your Camp Pack.`,
                                                                    )
                                                                }
                                                            >
                                                                Unlock for{' '}
                                                                {item.price} Dew
                                                            </button>
                                                        )}
                                                    </li>
                                                );
                                            })}
                                        </ul>
                                    </div>
                                );
                            })}
                        </div>
                        <aside className="mt-8 rounded-xl border border-paper-border bg-paper p-5 text-sm leading-relaxed text-paper-ink">
                            <h3 className="font-display text-xl">
                                How you earn Dew
                            </h3>
                            <ul className="mt-2 list-disc space-y-1 pl-5">
                                <li>
                                    {DEW.checkin} Dew for each day you check in.
                                    Retakes on the same day add nothing.
                                </li>
                                <li>
                                    {DEW.welcome} Dew as a welcome gift when you
                                    come back after more than a week.
                                </li>
                                <li>
                                    {DEW.recap} Dew when you open last
                                    week&apos;s recap once a week ends.
                                </li>
                                <li>
                                    Items cost 20 to 40 Dew, so each one is a
                                    few check-ins away. Dew never runs out or
                                    expires, and it is never sold.
                                </li>
                            </ul>
                        </aside>
                    </section>
                </div>
            )}
            <BadgeShelf className="mt-8" />
        </Page>
    );
}
