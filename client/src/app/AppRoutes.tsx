import { useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router';
import { ServicesProvider, useServices, useResource } from './Services';
import { resumeAfterProfile, returnDestination } from './navigation';
import { CheckinPage } from '../pages/CheckinPage';
import { DashboardPage } from '../pages/DashboardPage';
import { LoginPage, ProfilePage, SettingsPage } from '../pages/AccountPages';
import { WelcomeOnboarding } from '../pages/WelcomeOnboarding';
import { FormDetailPage, FormsPage, NotFoundPage } from '../pages/FormPages';
import { CampPackPage } from '../pages/CampPackPage';
import { HistoryPage } from '../pages/HistoryPage';
import { PulsePage } from '../pages/PulsePage';
import { PrivacyPage } from '../pages/PrivacyPage';
import { AboutPage } from '../pages/AboutPage';
import { ContactPage } from '../pages/ContactPage';
import { ReferencesPage } from '../pages/ReferencesPage';
import { Loading, Notice } from '../components/ui/primitives';

function WelcomeRoute() {
    const { account, signedIn, authLoading, accountLoading } = useServices();
    const location = useLocation();
    const target = returnDestination(
        new URLSearchParams(location.search).get('returnTo'),
    );
    if (authLoading || accountLoading)
        return (
            <main id="main" className="mx-auto max-w-xl p-8">
                <Loading message="Checking your profile…" />
            </main>
        );
    if (!signedIn) return <Navigate to={target} replace />;
    return account?.needsProfileSetup ? (
        <WelcomeOnboarding />
    ) : (
        <ResumeProfile target={target} />
    );
}
function ResumeProfile({ target }: { target: string }) {
    const { api } = useServices();
    const resumed = useResource(
        () => resumeAfterProfile(api, target),
        [api, target],
    );
    return resumed.error ? (
        <main id="main" className="mx-auto max-w-xl p-8">
            <Notice error={resumed.error} onRetry={resumed.reload} />
        </main>
    ) : resumed.value ? (
        <Navigate to={resumed.value} replace />
    ) : (
        <Loading message="Returning to your result…" />
    );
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
            ? 'Check-in | Miru'
            : location.pathname.includes('dashboard')
              ? 'My clearing | Miru'
              : location.pathname === '/camp-pack'
                ? 'Camp Pack | Miru'
                : location.pathname === '/history'
                  ? 'History | Miru'
                  : location.pathname === '/pulse'
                    ? 'Clearing Pulse | Miru'
                    : location.pathname.startsWith('/mimu-forms')
                      ? 'Mimu forms | Miru'
                      : location.pathname === '/settings'
                        ? 'Settings | Miru'
                        : location.pathname === '/account-settings'
                          ? 'Account settings | Miru'
                          : location.pathname === '/privacy'
                            ? 'Privacy | Miru'
                            : location.pathname === '/about'
                              ? 'About | Miru'
                              : location.pathname === '/contact'
                                ? 'Contact | Miru'
                                : location.pathname === '/references'
                                  ? 'References | Miru'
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
                <Route path="/register" element={<Alias to="/login" />} />
                <Route path="/welcome" element={<WelcomeRoute />} />
                <Route path="/checkin" element={<CheckinPage />} />
                <Route path="/checkin-test" element={<Alias to="/checkin" />} />
                <Route path="/dashboard" element={<DashboardPage />} />
                <Route path="/settings" element={<SettingsPage />} />
                <Route path="/account-settings" element={<ProfilePage />} />
                <Route path="/mimu" element={<Alias to="/mimu-forms" />} />
                <Route path="/mimu-forms" element={<FormsPage />} />
                <Route path="/mimu-forms/:code" element={<FormDetailPage />} />
                <Route path="/camp-pack" element={<CampPackPage />} />
                <Route path="/history" element={<HistoryPage />} />
                <Route path="/pulse" element={<PulsePage />} />
                <Route path="/privacy" element={<PrivacyPage />} />
                <Route path="/about" element={<AboutPage />} />
                <Route path="/contact" element={<ContactPage />} />
                <Route path="/references" element={<ReferencesPage />} />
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
