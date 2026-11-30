import { supabase } from '../lib/supabase.js';
import { friendlyError } from '../lib/errors.js';

// Every call goes through a database function that checks for an admin itself.
async function call(fn, args, fallback) {
    const { data, error } = await supabase.rpc(fn, args);
    if (error) {
        console.error(`${fn} failed:`, error);
        throw new Error(error.code === '42501' ? 'This account is not an admin.' : friendlyError(error, fallback));
    }
    return data;
}

export const fetchOverview = () => call('admin_overview', undefined, 'Could not load the overview.');

export const fetchReports = (includeResolved) =>
    call('admin_list_reports', { include_resolved: includeResolved }, 'Could not load the reports.');

export const dismissReport = (reportId) =>
    call('admin_dismiss_report', { p_report_id: reportId }, 'Could not dismiss the report.');

export const deleteComment = (commentId) =>
    call('admin_delete_comment', { p_comment_id: commentId }, 'Could not delete the comment.');
