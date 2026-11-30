import { describe, expect, it } from 'vitest';
import { dayLabel, formatAge, groupReports, plural, sparkHeights } from './format.js';

describe('plural', () => {
    it('picks the form by count', () => {
        expect(plural(1, 'report')).toBe('1 report');
        expect(plural(0, 'report')).toBe('0 reports');
        expect(plural(2, 'reply', 'replies')).toBe('2 replies');
    });
});

describe('dayLabel', () => {
    it('labels a UTC date whatever the local time zone', () => {
        expect(dayLabel('2026-11-29')).toBe('Sun 29');
        expect(dayLabel('2026-12-01')).toBe('Tue 1');
    });
});

describe('formatAge', () => {
    const now = Date.parse('2026-11-29T12:00:00Z');
    it.each([
        ['2026-11-29T11:59:30Z', 'just now'],
        ['2026-11-29T11:55:00Z', '5 min ago'],
        ['2026-11-29T09:00:00Z', '3 h ago'],
        ['2026-11-28T11:00:00Z', '1 day ago'],
        ['2026-11-20T12:00:00Z', '9 days ago'],
        ['2026-11-29T12:00:05Z', 'just now'], // clock skew: never negative
    ])('%s', (iso, expected) => {
        expect(formatAge(iso, now)).toBe(expected);
    });
});

describe('sparkHeights', () => {
    it('scales to the largest value and keeps a visible minimum', () => {
        expect(sparkHeights([0, 5, 10])).toEqual([6, 50, 100]);
        expect(sparkHeights([0, 0, 0])).toEqual([6, 6, 6]);
    });
});

describe('groupReports', () => {
    const row = (over) => ({
        report_id: 'r1', reason: 'Reported by user', reported_at: '2026-11-29T10:00:00+00:00', resolved_at: null,
        reporter_id: 'u1', reporter: 'ada', comment_id: 'c1', comment_content: 'text', comment_created_at: '2026-11-28T10:00:00+00:00',
        comment_author_id: 'u9', comment_author: 'bob', project_id: 'p1', project_title: 'Project', ...over,
    });

    it('merges reports on the same comment and lists the open ones', () => {
        const groups = groupReports([
            row({ report_id: 'r1', reporter: 'ada' }),
            row({ report_id: 'r2', reporter: 'eve', reported_at: '2026-11-29T11:00:00+00:00', resolved_at: '2026-11-29T11:30:00+00:00' }),
        ]);
        expect(groups).toHaveLength(1);
        expect(groups[0].reports.map((r) => r.reporter)).toEqual(['ada', 'eve']);
        expect(groups[0].openIds).toEqual(['r1']);
        expect(groups[0].lastReportedAt).toBe('2026-11-29T11:00:00+00:00');
    });

    it('puts the most recently reported comment first', () => {
        const groups = groupReports([
            row({ comment_id: 'c1', reported_at: '2026-11-29T08:00:00+00:00' }),
            row({ comment_id: 'c2', report_id: 'r2', reported_at: '2026-11-29T09:00:00+00:00' }),
        ]);
        expect(groups.map((g) => g.commentId)).toEqual(['c2', 'c1']);
    });

    it('returns nothing for no rows', () => {
        expect(groupReports([])).toEqual([]);
    });
});
