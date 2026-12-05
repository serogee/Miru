import { Droplet } from 'lucide-react';
import { Link, useLocation } from 'react-router';
import { useServices } from '../../app/Services';
import {
    getFallbackDewLoader,
    useDewBalance,
    type DewWalletLoader,
} from '../../lib/dew';

function DewPillView({
    className = '',
    signedIn,
    loadWallet,
}: {
    className?: string;
    signedIn: boolean;
    loadWallet: DewWalletLoader | null;
}) {
    const location = useLocation();
    const balance = useDewBalance({
        signedIn,
        loadWallet,
        refreshKey: location.key,
    });

    if (balance === null) return null;
    return (
        <span className={className}>
            <Link
                to="/camp-pack"
                data-dew-pill
                title="Dew comes from daily check-ins. Spend it in the Camp Pack."
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-chrome-border px-3 text-xs font-semibold tabular-nums text-cream transition-colors hover:border-mint hover:text-mint"
            >
                <Droplet className="size-3.5 text-mint" aria-hidden="true" />
                {balance}
                <span className="sr-only"> Dew</span>
            </Link>
        </span>
    );
}

/**
 * Shows the signed-in account's Dew balance in the app header. It reads from
 * the shared Dew store so unlocks, saves, and recaps update the pill
 * immediately, and refreshes after navigations. Nothing shows while signed
 * out, while loading, or when the wallet fails.
 */
export function DewPill({ className = '' }: { className?: string }) {
    const { api, signedIn } = useServices();
    const loader = api?.getWallet
        ? (signal?: AbortSignal) => api.getWallet(signal)
        : null;
    return (
        <DewPillView
            className={className}
            signedIn={signedIn}
            loadWallet={loader}
        />
    );
}

/**
 * Dew pill for headers mounted outside ServicesProvider (such as the homepage).
 */
export function StandaloneDewPill({
    className = '',
    signedIn,
    loadWallet,
}: {
    className?: string;
    signedIn: boolean;
    loadWallet?: DewWalletLoader;
}) {
    return (
        <DewPillView
            className={className}
            signedIn={signedIn}
            loadWallet={loadWallet ?? getFallbackDewLoader()}
        />
    );
}
