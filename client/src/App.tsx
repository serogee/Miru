import { Component, lazy, Suspense, useEffect, type ReactNode } from 'react';
import { Route, Routes } from 'react-router';
import { AuthProvider } from './lib/auth';
import { HomePage } from './pages/HomePage';
const AppRoutes = lazy(() => import('./app/AppRoutes'));

class ErrorBoundary extends Component<
    { children: ReactNode },
    { hasError: boolean }
> {
    override state = { hasError: false };
    static getDerivedStateFromError() {
        return { hasError: true };
    }
    override render() {
        if (!this.state.hasError) return this.props.children;
        return (
            <main className="grid min-h-dvh place-items-center bg-forest p-8 font-body text-cream">
                <div className="max-w-md text-center">
                    <h1 className="font-display text-3xl">
                        Something unexpected happened.
                    </h1>
                    <p className="mt-3 text-sm leading-relaxed text-chrome-muted">
                        Your saved check-ins are safe. Reload this page or
                        return to the homepage.
                    </p>
                    <div className="mt-6 flex justify-center gap-3">
                        <a
                            href="/dashboard"
                            className="inline-flex min-h-11 items-center rounded-[5px] bg-mint px-5 py-3 text-xs font-semibold text-ink"
                        >
                            Back to my clearing
                        </a>
                        <a
                            href="/"
                            className="inline-flex min-h-11 items-center rounded-[4px] border border-current/60 px-4 py-2 text-xs font-medium"
                        >
                            Homepage
                        </a>
                    </div>
                </div>
            </main>
        );
    }
}

/** Page skeleton while the app code loads. Plain markup keeps it in the first download. */
function OpeningMiru() {
    const block = 'block motion-safe:animate-pulse rounded bg-current/10';
    return (
        <div
            role="status"
            aria-busy="true"
            data-loading="page"
            className="min-h-dvh bg-forest font-body text-cream"
        >
            <span className="sr-only">Opening Miru…</span>
            <div
                aria-hidden="true"
                className="flex h-[90px] items-center gap-6 border-b border-chrome-border px-[30px] compact:h-[77px] compact:px-4"
            >
                <span className={`${block} h-8 w-28`} />
                <span className={`${block} ml-auto h-11 w-32`} />
            </div>
            <div
                aria-hidden="true"
                className="mx-auto w-full max-w-[1180px] px-5 py-10 sm:px-8 sm:py-14"
            >
                <span className={`${block} h-10 w-72 max-w-full`} />
                <span className={`${block} mt-4 h-3 w-96 max-w-full`} />
                <span className={`${block} mt-10 h-64 w-full rounded-xl`} />
            </div>
        </div>
    );
}
function HomeRoute() {
    useEffect(() => {
        document.title = 'Miru';
    }, []);
    return <HomePage />;
}

export function App() {
    return (
        <ErrorBoundary>
            <AuthProvider>
                <Routes>
                    <Route path="/" element={<HomeRoute />} />
                    <Route
                        path="*"
                        element={
                            <Suspense fallback={<OpeningMiru />}>
                                <AppRoutes />
                            </Suspense>
                        }
                    />
                </Routes>
            </AuthProvider>
        </ErrorBoundary>
    );
}
