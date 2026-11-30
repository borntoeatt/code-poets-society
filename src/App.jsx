import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from './hooks/useAuth.js';
import { useHashRoute } from './hooks/useHashRoute.js';
import { useIsAdmin } from './hooks/useIsAdmin.js';
import Header from './components/Header.jsx';
import AuthModal from './components/AuthModal.jsx';
import PasswordRecoveryModal from './components/PasswordRecoveryModal.jsx';
import HomePage from './pages/HomePage.jsx';
import ProjectsPage from './pages/ProjectsPage.jsx';
import PlaygroundPage from './pages/PlaygroundPage.jsx';

// Only admins ever download the panel.
const AdminApp = lazy(() => import('./admin/AdminApp.jsx'));

const SITE_NAME = 'Code Poets Society';
const TITLES = { home: 'Collaborate & Create', projects: 'Projects', playground: 'Playground', admin: 'Admin' };

export default function App() {
    const auth = useAuth();
    const route = useHashRoute();
    const adminState = useIsAdmin(auth.currentUser);
    // #/admin exists for admins only. Everyone else gets the home page there,
    // exactly as for any other unknown address.
    const onAdminRoute = route.page === 'admin';
    const page = onAdminRoute && adminState !== 'yes' ? 'home' : route.page;
    const [showAuthModal, setShowAuthModal] = useState(false);
    const [backendDown, setBackendDown] = useState(false);
    const [recoveryDismissed, setRecoveryDismissed] = useState(false);
    const mainRef = useRef(null);
    const firstRender = useRef(true);

    const openLogin = useCallback(() => setShowAuthModal(true), []);
    const closeLogin = useCallback(() => setShowAuthModal(false), []);
    const onBackendError = useCallback(() => setBackendDown(true), []);
    const closeRecovery = useCallback(() => setRecoveryDismissed(true), []);

    // Route changes swap <main> silently otherwise: give each page a title and
    // move focus to the new content so screen readers announce it.
    useEffect(() => {
        document.title = `${SITE_NAME} - ${TITLES[page]}`;
        if (firstRender.current) {
            firstRender.current = false;
            return;
        }
        // A dialog that survives the route change (e.g. the auth modal while
        // the user presses Back) keeps focus; don't pull it out from under it.
        if (document.querySelector('[role="dialog"]')) return;
        mainRef.current?.focus();
    }, [page]);

    if (auth.loading || (onAdminRoute && adminState === 'checking')) {
        return <div className="loading">Loading...</div>;
    }

    if (page === 'admin') {
        return (
            <Suspense fallback={<div className="loading">Loading...</div>}>
                <AdminApp section={route.section} currentUser={auth.currentUser} logout={auth.logout} />
            </Suspense>
        );
    }

    return (
        <>
            {backendDown && (
                <div className="notice-banner" role="alert">
                    We're having trouble reaching the server. Some features may be unavailable right now.
                </div>
            )}
            {auth.authError && (
                <div className="notice-banner" role="alert">
                    {auth.authError}
                    <button className="notice-dismiss" onClick={auth.clearAuthError} aria-label="Dismiss">×</button>
                </div>
            )}

            <Header
                currentPage={page}
                currentUser={auth.currentUser}
                isAdmin={adminState === 'yes'}
                logout={auth.logout}
                onLogin={openLogin}
            />

            <main ref={mainRef} tabIndex={-1}>
                {page === 'home' && (
                    <HomePage currentUser={auth.currentUser} onLogin={openLogin} onBackendError={onBackendError} />
                )}
                {page === 'projects' && (
                    <ProjectsPage
                        currentUser={auth.currentUser}
                        onLogin={openLogin}
                        selectedId={route.projectId}
                        onBackendError={onBackendError}
                    />
                )}
                {page === 'playground' && <PlaygroundPage />}
            </main>

            {showAuthModal && <AuthModal auth={auth} onClose={closeLogin} />}
            {auth.recovering && !recoveryDismissed && (
                <PasswordRecoveryModal auth={auth} onClose={closeRecovery} />
            )}
        </>
    );
}
