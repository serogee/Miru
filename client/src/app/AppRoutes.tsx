import { useEffect, type ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router';
import { ServicesProvider, useServices } from './Services';
import { CheckinPage } from '../pages/CheckinPage';
import { DashboardPage } from '../pages/DashboardPage';
import { LoginPage, ProfilePage, SettingsPage } from '../pages/AccountPages';
import {
    FormDetailPage,
    FormsPage,
    InformationPage,
    NotFoundPage,
} from '../pages/FormPages';
import { Loading, Notice } from '../components/ui/primitives';

function ProfileGate({
    children,
    signedInOnly = false,
}: {
    children: ReactNode;
    signedInOnly?: boolean;
}) {
    const { account, accountError, refreshAccount } = useServices();
    const location = useLocation();
    if (accountError)
        return (
            <Notice
                error={accountError}
                onRetry={() => void refreshAccount()}
            />
        );
    if (!account) return <Loading />;
    if (account.needsProfileSetup && (!signedInOnly || account.signedIn))
        return (
            <Navigate
                to={`/welcome?returnTo=${encodeURIComponent(location.pathname + location.search)}`}
                replace
            />
        );
    return children;
}
function Alias({ to }: { to: string }) {
    const location = useLocation();
    return <Navigate to={to + location.search + location.hash} replace />;
}

function RouteContent() {
    const location = useLocation();
    const { account } = useServices();
    useEffect(() => {
        document.title = location.pathname.includes('checkin')
            ? 'Weekly check-in · Miru'
            : location.pathname.includes('dashboard')
              ? 'My clearing · Miru'
              : 'Miru';
    }, [location.pathname]);
    return (
        <div
            onClickCapture={(event) => {
                // Safari leaves pointer-activated buttons unfocused.
                if (event.target instanceof Element)
                    event.target
                        .closest('button')
                        ?.focus({ preventScroll: true });
            }}
            className={`min-h-dvh bg-forest font-body text-cream [&_a:focus-visible]:outline-2 [&_a:focus-visible]:outline-offset-4 [&_a:focus-visible]:outline-current [&_button:focus-visible]:outline-2 [&_button:focus-visible]:outline-offset-4 [&_button:focus-visible]:outline-current [&_summary:focus-visible]:outline-2 [&_summary:focus-visible]:outline-current ${account?.preferences.reducedMotion ? '[&_*]:transition-none [&_*]:animate-none' : 'motion-reduce:[&_*]:transition-none motion-reduce:[&_*]:animate-none'}`}
        >
            <a
                href="#main"
                className="fixed left-3 top-3 z-50 -translate-y-32 bg-cream p-3 text-sm text-ink focus:translate-y-0"
            >
                Skip to content
            </a>
            <Routes>
                <Route path="/login" element={<LoginPage />} />
                <Route
                    path="/register"
                    element={<Navigate to="/login" replace />}
                />
                <Route path="/welcome" element={<ProfilePage welcome />} />
                <Route
                    path="/checkin"
                    element={
                        <ProfileGate>
                            <CheckinPage />
                        </ProfileGate>
                    }
                />
                <Route path="/checkin-test" element={<Alias to="/checkin" />} />
                <Route
                    path="/dashboard"
                    element={
                        <ProfileGate signedInOnly>
                            <DashboardPage />
                        </ProfileGate>
                    }
                />
                <Route path="/settings" element={<SettingsPage />} />
                <Route path="/account-settings" element={<ProfilePage />} />
                <Route path="/mimu" element={<Alias to="/mimu-forms" />} />
                <Route path="/mimu-forms" element={<FormsPage />} />
                <Route path="/mimu-forms/:code" element={<FormDetailPage />} />
                {(['about', 'privacy', 'contact'] as const).map((kind) => (
                    <Route
                        key={kind}
                        path={`/${kind}`}
                        element={<InformationPage kind={kind} />}
                    />
                ))}
                <Route path="*" element={<NotFoundPage />} />
            </Routes>
        </div>
    );
}
export default function AppRoutes() {
    return (
        <ServicesProvider>
            <RouteContent />
        </ServicesProvider>
    );
}
