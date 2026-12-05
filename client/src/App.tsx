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
                            <Suspense
                                fallback={
                                    <p
                                        role="status"
                                        className="min-h-dvh bg-forest p-8 font-body text-cream"
                                    >
                                        Opening Miru…
                                    </p>
                                }
                            >
                                <AppRoutes />
                            </Suspense>
                        }
                    />
                </Routes>
            </AuthProvider>
        </ErrorBoundary>
    );
}
