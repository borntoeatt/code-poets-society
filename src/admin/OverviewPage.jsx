import { dayLabel, plural } from './format.js';
import { ErrorCard, LastUpdated, PageHeader, RefreshButton, Skeleton, StatTile } from './ui.jsx';

const COLUMNS = [
    { key: 'members', label: 'New members' },
    { key: 'projects', label: 'Projects' },
    { key: 'comments', label: 'Comments' },
    { key: 'reports', label: 'Reports' },
];

export default function OverviewPage({ overview }) {
    const { data, error, loading, busy, at, refresh } = overview;

    const header = (
        <PageHeader
            title="Overview"
            subtitle="Community totals and the last 7 days (UTC)"
            actions={<><LastUpdated at={at} /><RefreshButton busy={busy} onClick={refresh} /></>}
            staleError={data ? error : null}
            onRetry={refresh}
        />
    );

    if (loading) {
        return (
            <>
                {header}
                <div className="adm-tiles">
                    {[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="adm-skeleton-tile" />)}
                </div>
                <Skeleton className="adm-skeleton-block" />
            </>
        );
    }
    if (!data) {
        return <>{header}<ErrorCard message={error.message} onRetry={refresh} /></>;
    }

    const days = data.days ?? [];
    const today = days.at(-1);
    const series = (key) => days.map((d) => d[key]);
    const todaySub = (key, word) => (today ? `${plural(today[key], word)} today` : undefined);

    return (
        <>
            {header}

            <div className="adm-tiles">
                <StatTile label="Members" value={data.members} sub={today && `${today.members} new today`} spark={series('members')} />
                <StatTile label="Projects" value={data.projects} sub={today && `${today.projects} new today`} spark={series('projects')} />
                <StatTile label="Comments" value={data.comments} sub={today && `${today.comments} new today`} spark={series('comments')} />
                <StatTile
                    label="Open reports"
                    value={data.open_reports}
                    tone={data.open_reports > 0 ? 'amber' : undefined}
                    sub={todaySub('reports', 'report')}
                    spark={series('reports')}
                />
                <StatTile label="Newsletter" value={data.newsletter_subscribers} sub="active subscribers" />
            </div>

            <section className="adm-card">
                <h2 className="adm-card-title">Last 7 days (UTC)</h2>
                <div className="adm-table-wrap">
                    <table className="adm-table">
                        <thead>
                            <tr>
                                <th scope="col">Day</th>
                                {COLUMNS.map((c) => <th key={c.key} scope="col">{c.label}</th>)}
                            </tr>
                        </thead>
                        <tbody>
                            {[...days].reverse().map((d, i) => (
                                <tr key={d.date}>
                                    <th scope="row">{dayLabel(d.date)}{i === 0 && <span className="adm-muted"> · today</span>}</th>
                                    {COLUMNS.map((c) => (
                                        <td key={c.key} className={d[c.key] === 0 ? 'adm-zero' : ''}>{d[c.key]}</td>
                                    ))}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </section>
        </>
    );
}
