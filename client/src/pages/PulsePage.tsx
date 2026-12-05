import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import type {
    PulseDimensionId,
    PulseDriftResponse,
    PulseDriftScope,
    PulseDriftWindow,
    PulseLeanFilters,
    PulseOverviewResponse,
    PulseReleaseKind,
    PulseResponse,
    PulseWaveWindow,
} from '../../../shared/pulse';
import { asError, useServices } from '../app/Services';
import { PulseDriftFlow } from '../components/pulse/PulseDriftFlow';
import { PulseFieldNote } from '../components/pulse/PulseFieldNote';
import { PulseRadar } from '../components/pulse/PulseRadar';
import { PulseWeatherWave } from '../components/pulse/PulseWeatherWave';
import { Loading, Notice, Page } from '../components/ui/primitives';

export function PulsePage() {
    const { api, signedIn } = useServices();

    const [waveWindow, setWaveWindow] = useState<PulseWaveWindow>('30d');
    const [releaseChoice, setReleaseChoice] = useState<
        PulseReleaseKind | undefined
    >(undefined);
    const [pulse, setPulse] = useState<PulseResponse | null>(null);
    const [pulseLoading, setPulseLoading] = useState(true);
    const [pulseError, setPulseError] = useState<Error | null>(null);
    const [pulseReloadKey, setPulseReloadKey] = useState(0);

    const [overviewWindow, setOverviewWindow] = useState<'7d' | '30d'>('7d');
    const [overview, setOverview] = useState<PulseOverviewResponse | null>(
        null,
    );
    const [overviewLoading, setOverviewLoading] = useState(true);

    const [driftScope, setDriftScope] = useState<PulseDriftScope>('clearing');
    const [driftWindow, setDriftWindow] = useState<PulseDriftWindow>('week');
    const [driftDims, setDriftDims] = useState<PulseDimensionId[]>([
        'rest',
        'pressure',
    ]);
    const [driftLeans, setDriftLeans] = useState<PulseLeanFilters>({
        rest: null,
        feelings: null,
        pressure: null,
        energy: null,
    });
    const [drift, setDrift] = useState<PulseDriftResponse | null>(null);
    const [driftLoading, setDriftLoading] = useState(true);

    useEffect(() => {
        const controller = new AbortController();
        setPulseLoading(true);
        setPulseError(null);
        api.getPulse(
            { window: waveWindow, release: releaseChoice },
            controller.signal,
        )
            .then((data) => {
                if (controller.signal.aborted) return;
                setPulse(data);
                if (!releaseChoice) {
                    setReleaseChoice(data.wave.releaseKind);
                }
            })
            .catch((reason) => {
                if (!controller.signal.aborted) setPulseError(asError(reason));
            })
            .finally(() => {
                if (!controller.signal.aborted) setPulseLoading(false);
            });
        return () => controller.abort();
    }, [api, waveWindow, releaseChoice, pulseReloadKey]);

    useEffect(() => {
        const controller = new AbortController();
        setOverviewLoading(true);
        api.getPulseOverview({ window: overviewWindow }, controller.signal)
            .then((data) => {
                if (!controller.signal.aborted) setOverview(data);
            })
            .catch(() => {
                if (!controller.signal.aborted) setOverview(null);
            })
            .finally(() => {
                if (!controller.signal.aborted) setOverviewLoading(false);
            });
        return () => controller.abort();
    }, [api, overviewWindow, pulseReloadKey]);

    useEffect(() => {
        const controller = new AbortController();
        setDriftLoading(true);
        api.getPulseDrift(
            {
                scope: driftScope,
                window: driftWindow,
                dims: driftDims,
                leans: driftLeans,
            },
            controller.signal,
        )
            .then((data) => {
                if (!controller.signal.aborted) setDrift(data);
            })
            .catch(() => {
                if (!controller.signal.aborted) setDrift(null);
            })
            .finally(() => {
                if (!controller.signal.aborted) setDriftLoading(false);
            });
        return () => controller.abort();
    }, [api, driftScope, driftWindow, driftDims, driftLeans, pulseReloadKey]);

    function handleScopeChange(next: PulseDriftScope) {
        setDriftScope(next);
        setDriftWindow(next === 'user' ? 'all' : 'week');
    }

    const showDemoBadge = Boolean(
        pulse?.demoData || overview?.demoData || drift?.demoData,
    );
    const resolvedRelease: PulseReleaseKind =
        releaseChoice ?? pulse?.wave.releaseKind ?? 'adult';

    return (
        <Page
            heading="Clearing Pulse"
            caption="Anonymous 7-day check-in weather across the Miru clearing. Every chart uses grouped, k-anonymized counts and never shows individual notes or profiles."
        >
            <div className="mt-4 flex flex-wrap items-center gap-3 text-xs">
                {showDemoBadge && (
                    <span
                        data-pulse-demo-badge
                        className="inline-flex items-center gap-2 rounded-full border border-chrome-border bg-chrome-raised px-3 py-1 font-medium text-chrome-soft"
                    >
                        <span
                            aria-hidden="true"
                            className="size-2 rounded-full bg-mint"
                        />
                        Sample clearing data
                    </span>
                )}
                <Link
                    to="/privacy"
                    className="text-chrome-muted underline underline-offset-4 hover:text-cream"
                >
                    How Clearing Pulse protects privacy
                </Link>
                {signedIn && (
                    <Link
                        to="/settings"
                        className="text-chrome-muted underline underline-offset-4 hover:text-cream"
                    >
                        Manage sharing preference
                    </Link>
                )}
            </div>

            <div className="mt-6 grid gap-6">
                <PulseFieldNote
                    overview={overview}
                    loading={overviewLoading}
                    signedIn={signedIn}
                    windowChoice={overviewWindow}
                    onWindowChange={setOverviewWindow}
                />

                {pulseError ? (
                    <div className="rounded-xl border border-paper-border bg-paper p-5 text-paper-ink">
                        <Notice
                            error={pulseError}
                            onRetry={() => setPulseReloadKey((k) => k + 1)}
                        />
                    </div>
                ) : pulseLoading && !pulse ? (
                    <div className="rounded-xl border border-paper-border bg-paper p-5 text-paper-ink sm:p-7">
                        <Loading
                            shape="lines"
                            message="Loading Clearing Pulse charts..."
                        />
                    </div>
                ) : (
                    pulse && (
                        <>
                            <PulseWeatherWave
                                wave={pulse.wave}
                                windowChoice={waveWindow}
                                releaseChoice={resolvedRelease}
                                onWindowChange={setWaveWindow}
                                onReleaseChange={setReleaseChoice}
                            />

                            <PulseRadar
                                radar={pulse.radar}
                                signedIn={signedIn}
                            />
                        </>
                    )
                )}

                <PulseDriftFlow
                    drift={drift}
                    loading={driftLoading}
                    signedIn={signedIn}
                    scope={driftScope}
                    windowChoice={driftWindow}
                    dims={driftDims}
                    leans={driftLeans}
                    onScopeChange={handleScopeChange}
                    onWindowChange={setDriftWindow}
                    onDimsChange={setDriftDims}
                    onLeansChange={setDriftLeans}
                />
            </div>
        </Page>
    );
}
