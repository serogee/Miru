import { Droplet } from 'lucide-react';
import { Link, useLocation } from 'react-router';
import { useOptionalServices } from '../../app/Services';
import {
    getFallbackDewLoader,
    useDewBalance,
    type DewWalletLoader,
} from '../../lib/dew';

/**
 * Shows the signed-in account's Dew balance in the header. It reads from the
 * shared Dew store so unlocks, saves, and recaps update the pill immediately,
 * and refreshes after navigations. Nothing shows while signed out, while
 * loading, or when the wallet fails.
 */
export function DewPill({
    className = '',
    signedIn: signedInProp,
    loadWallet,
}: {
    className?: string;
    signedIn?: boolean;
    loadWallet?: DewWalletLoader;
}) {
    const services = useOptionalServices();
    const location = useLocation();
    const signedIn = signedInProp ?? Boolean(services?.signedIn);
    const loader =
        loadWallet ??
        (services !== null
            ? services.api?.getWallet
                ? (signal?: AbortSignal) => services.api.getWallet(signal)
                : null
            : getFallbackDewLoader());
    const balance = useDewBalance({
        signedIn,
        loadWallet: loader,
        refreshKey: location.key,
    });

    if (balance === null) return null;
    return (
        <span className={className}>
            <Link
                to="/camp-pack"
                data-dew-pill
                title="Dew comes from daily check-ins. Spend it in the Camp Pack."
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-[#496b60] px-3 text-xs font-semibold tabular-nums text-cream transition-colors hover:border-mint hover:text-mint"
            >
                <Droplet className="size-3.5 text-mint" aria-hidden="true" />
                {balance}
                <span className="sr-only"> Dew</span>
            </Link>
        </span>
    );
}
