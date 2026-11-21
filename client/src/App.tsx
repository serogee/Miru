import { lazy, Suspense, useEffect } from 'react';
import { Route, Routes } from 'react-router';
import { HomePage } from './pages/HomePage';
import { AuthProvider } from './lib/auth';
const AppRoutes = lazy(() => import('./app/AppRoutes'));
function HomeRoute() {
    useEffect(() => {
        document.title = 'Miru';
    }, []);
    return <HomePage />;
}

export function App() {
    return (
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
    );
}
