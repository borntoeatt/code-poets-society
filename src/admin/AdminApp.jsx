import { fetchOverview } from './api.js';
import { useAdminFetch } from './useAdminFetch.js';
import { IconBack, IconFlag, IconOverview, IconShield, StatusDot } from './ui.jsx';
import OverviewPage from './OverviewPage.jsx';
import ReportsPage from './ReportsPage.jsx';
import './admin.css';

const SECTIONS = [
    { id: 'overview', href: '#/admin', label: 'Overview', icon: IconOverview },
    { id: 'reports', href: '#/admin/reports', label: 'Reports', icon: IconFlag },
];

// The admin panel: its own top bar and sidebar instead of the site header.
// App.jsx renders it only for an admin; the database checks every call again.
export default function AdminApp({ section, currentUser, logout }) {
    // One overview load feeds the Overview page, the Reports badge and the
    // database dot. The Reports page refreshes it after an action.
    const overview = useAdminFetch(fetchOverview);
    const openReports = overview.data?.open_reports ?? null;
    const dbState = overview.loading ? 'unknown' : overview.error ? 'down' : 'ok';

    const links = (className, iconSize) =>
        SECTIONS.map((s) => {
            const active = s.id === section;
            return (
                <a key={s.id} href={s.href} aria-current={active ? 'page' : undefined} className={`${className} ${active ? 'active' : ''}`}>
                    <s.icon size={iconSize} />
                    {s.label}
                    {s.id === 'reports' && openReports > 0 && (
                        <span className="adm-badge" title="open reports">{openReports}</span>
                    )}
                </a>
            );
        });

    return (
        <div className="adm">
            <a href="#admin-content" className="adm-skip">Skip to content</a>
            <header className="adm-topbar">
                <a href="#/" aria-label="Back to Code Poets Society" className="adm-back"><IconBack size={18} /></a>
                <IconShield size={18} className="adm-accent" />
                <span className="adm-topbar-title">Admin</span>
                <span className="adm-host">{window.location.host}</span>
                <span className="adm-health" title={overview.error ? `Database: ${overview.error.message}` : 'Database'}>
                    <StatusDot state={dbState} label="Database" />
                    <span className="adm-health-label">DB</span>
                </span>
                <div className="adm-account">
                    <span className="adm-account-name">{currentUser.name}</span>
                    <button type="button" className="adm-link" onClick={logout}>Logout</button>
                </div>
            </header>

            <div className="adm-body">
                <nav aria-label="Admin sections" className="adm-sidebar">
                    {links('adm-sidebar-item', 15)}
                    <p className="adm-sidebar-note">Admins are set in the database.</p>
                </nav>
                <nav aria-label="Admin sections" className="adm-tabs">
                    {links('adm-tab', 13)}
                </nav>

                <main id="admin-content" className="adm-main" tabIndex={-1}>
                    {section === 'reports'
                        ? <ReportsPage onChanged={overview.refresh} />
                        : <OverviewPage overview={overview} />}
                </main>
            </div>
        </div>
    );
}
