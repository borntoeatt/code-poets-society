import { useCallback, useEffect, useMemo, useState } from 'react';
import { deleteComment, dismissReport, fetchReports } from './api.js';
import { formatAge, groupReports, plural } from './format.js';
import { useAdminFetch } from './useAdminFetch.js';
import { EmptyState, ErrorCard, IconCheck, LastUpdated, PageHeader, Pill, RefreshButton, Segmented, Skeleton } from './ui.jsx';

const VIEWS = [
    { value: 'open', label: 'Open' },
    { value: 'all', label: 'All' },
];

export default function ReportsPage({ onChanged }) {
    const [view, setView] = useState('open');
    // Remount per view, so the list never shows the other view's rows.
    return <ReportsList key={view} view={view} setView={setView} onChanged={onChanged} />;
}

function ReportsList({ view, setView, onChanged }) {
    const fetcher = useCallback(() => fetchReports(view === 'all'), [view]);
    const { data, error, loading, busy, at, refresh } = useAdminFetch(fetcher);
    const groups = useMemo(() => (data ? groupReports(data) : []), [data]);

    // Ages are relative to a clock in state, so rendering stays pure.
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        const id = setInterval(() => setNow(Date.now()), 30_000);
        return () => clearInterval(id);
    }, []);

    // { commentId, kind: 'confirm' | 'working' | 'error', message? }
    const [action, setAction] = useState(null);

    const run = async (commentId, work) => {
        setAction({ commentId, kind: 'working' });
        try {
            await work();
            setAction(null);
            refresh();
            onChanged();
        } catch (e) {
            setAction({ commentId, kind: 'error', message: e.message });
        }
    };
    const onDismiss = (g) => run(g.commentId, async () => {
        for (const id of g.openIds) await dismissReport(id);
    });
    const onDelete = (g) => run(g.commentId, () => deleteComment(g.commentId));

    const header = (
        <PageHeader
            title="Reports"
            subtitle="Comments that members reported. Deleting a comment also removes its replies."
            actions={(
                <>
                    <Segmented label="Show" value={view} options={VIEWS} onChange={setView} />
                    <LastUpdated at={at} />
                    <RefreshButton busy={busy} onClick={refresh} />
                </>
            )}
            staleError={data ? error : null}
            onRetry={refresh}
        />
    );

    if (loading) {
        return <>{header}<Skeleton className="adm-skeleton-block" /></>;
    }
    if (!data) {
        return <>{header}<ErrorCard message={error.message} onRetry={refresh} /></>;
    }
    if (groups.length === 0) {
        return (
            <>
                {header}
                <EmptyState
                    icon={<IconCheck size={18} />}
                    title={view === 'open' ? 'No open reports' : 'No reports yet'}
                    body={view === 'open' ? 'Nothing is waiting for a decision.' : undefined}
                />
            </>
        );
    }

    return (
        <>
            {header}
            <ul className="adm-list">
                {groups.map((g) => {
                    const mine = action?.commentId === g.commentId ? action : null;
                    const working = mine?.kind === 'working';
                    const open = g.openIds.length > 0;
                    return (
                        <li key={g.commentId} className="adm-report">
                            <div className="adm-report-head">
                                <Pill tone={open ? 'amber' : 'neutral'}>{open ? 'open' : 'resolved'}</Pill>
                                <span className="adm-report-meta">
                                    <strong>{g.author}</strong> on{' '}
                                    <a href={`#/projects/${g.projectId}`}>{g.projectTitle}</a>
                                    {' · '}commented {formatAge(g.commentCreatedAt, now)}
                                </span>
                            </div>
                            <p className="adm-report-content">{g.content}</p>
                            <p className="adm-report-reporters">
                                {plural(g.reports.length, 'report')}: {g.reports.map((r) => r.reporter).join(', ')}
                                {' · '}last {formatAge(g.lastReportedAt, now)}
                            </p>

                            {mine?.kind === 'error' && <p role="alert" className="adm-report-error">{mine.message}</p>}

                            <div className="adm-report-actions">
                                {mine?.kind === 'confirm' ? (
                                    <>
                                        <span className="adm-confirm-text">Delete this comment and its replies?</span>
                                        <button type="button" className="adm-button adm-button-danger" onClick={() => onDelete(g)}>Delete</button>
                                        <button type="button" className="adm-button" onClick={() => setAction(null)}>Cancel</button>
                                    </>
                                ) : (
                                    <>
                                        {open && (
                                            <button type="button" className="adm-button" disabled={working} onClick={() => onDismiss(g)}>
                                                {g.openIds.length > 1 ? `Dismiss ${g.openIds.length} reports` : 'Dismiss report'}
                                            </button>
                                        )}
                                        <button
                                            type="button"
                                            className="adm-button adm-button-quiet-danger"
                                            disabled={working}
                                            onClick={() => setAction({ commentId: g.commentId, kind: 'confirm' })}
                                        >
                                            Delete comment
                                        </button>
                                        {working && <span className="adm-muted" role="status">Working…</span>}
                                    </>
                                )}
                            </div>
                        </li>
                    );
                })}
            </ul>
            {data.length >= 200 && <p className="adm-muted">Showing the 200 most recent reports.</p>}
        </>
    );
}
