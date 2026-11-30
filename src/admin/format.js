// Pure helpers for the admin pages (unit-tested in format.test.js).

export const plural = (n, word, pluralWord = `${word}s`) => `${n} ${n === 1 ? word : pluralWord}`;

// '2026-11-29' -> 'Sun 29'
export function dayLabel(date) {
    const d = new Date(`${date}T00:00:00Z`);
    return `${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getUTCDay()]} ${d.getUTCDate()}`;
}

export function formatAge(iso, now) {
    const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
    if (s < 60) return 'just now';
    if (s < 3600) return `${Math.floor(s / 60)} min ago`;
    if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
    return plural(Math.floor(s / 86400), 'day') + ' ago';
}

// Bar heights in percent for a row of small bars; an all-zero series stays flat.
export function sparkHeights(series) {
    const max = Math.max(1, ...series);
    return series.map((v) => Math.max(6, Math.round((v / max) * 100)));
}

// One row per reported comment, newest report first, with everyone who
// reported it. `rows` is what admin_list_reports returns (one row per report).
export function groupReports(rows) {
    const byComment = new Map();
    for (const r of rows) {
        let g = byComment.get(r.comment_id);
        if (!g) {
            g = {
                commentId: r.comment_id,
                content: r.comment_content,
                commentCreatedAt: r.comment_created_at,
                author: r.comment_author,
                projectId: r.project_id,
                projectTitle: r.project_title,
                lastReportedAt: r.reported_at,
                reports: [],
            };
            byComment.set(r.comment_id, g);
        }
        if (r.reported_at > g.lastReportedAt) g.lastReportedAt = r.reported_at;
        g.reports.push({ id: r.report_id, reporter: r.reporter, reportedAt: r.reported_at, resolved: r.resolved_at !== null });
    }
    return [...byComment.values()]
        .map((g) => ({ ...g, openIds: g.reports.filter((r) => !r.resolved).map((r) => r.id) }))
        .sort((a, b) => (a.lastReportedAt < b.lastReportedAt ? 1 : a.lastReportedAt > b.lastReportedAt ? -1 : 0));
}
