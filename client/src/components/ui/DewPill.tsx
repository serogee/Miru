import { Droplet } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLocation } from 'react-router';
import { useServices } from '../../app/Services';

/**
 * Shows the signed-in account's Dew balance in the header. It reads the wallet
 * again on each page change, so a saved check-in shows up on the next page.
 * Nothing shows while signed out, while loading or when the wallet fails.
 */
export function DewPill({ className = '' }: { className?: string }) {
    const { api, signedIn } = useServices();
    const location = useLocation();
    const [balance, setBalance] = useState<number | null>(null);

    useEffect(() => {
        if (!signedIn || !api?.getWallet) {
            setBalance(null);
            return;
        }
        const controller = new AbortController();
        api.getWallet(controller.signal)
            .then((wallet) => setBalance(wallet.balance))
            .catch(() => {
                if (!controller.signal.aborted) setBalance(null);
            });
        return () => controller.abort();
    }, [api, signedIn, location.pathname]);

    if (balance === null) return null;
    return (
        <span className={className}>
            <span
                data-dew-pill
                title="Dew comes from daily check-ins"
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-[#496b60] px-3 text-xs font-semibold tabular-nums text-cream"
            >
                <Droplet className="size-3.5 text-mint" aria-hidden="true" />
                {balance}
                <span className="sr-only"> Dew</span>
            </span>
        </span>
    );
}
