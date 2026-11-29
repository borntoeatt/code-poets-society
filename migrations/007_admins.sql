-- 007: Admins and comment moderation
-- Run this in the Supabase SQL Editor. Safe to re-run.
--
-- Adds:
--   1. public.admins: the accounts that may moderate. Rows are added in the
--      SQL editor only; the browser can neither read nor write the table.
--   2. resolved_at / resolved_by on comment_reports, so a report can be
--      dismissed without deleting it.
--   3. Functions for the admin pages. Each one checks the caller itself:
--        is_admin()               is the signed-in user an admin?
--        admin_overview()         counts and a 7-day series
--        admin_list_reports()     reports with their comment and project
--        admin_dismiss_report()   mark one report resolved
--        admin_delete_comment()   delete a comment (and its replies/reports)
--
-- To make an account an admin (SQL editor):
--   INSERT INTO public.admins (user_id)
--   SELECT id FROM public.profiles WHERE username = '<username>';

BEGIN;

-- =============================================
-- 1. ADMINS
-- =============================================
CREATE TABLE IF NOT EXISTS public.admins (
    user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE PRIMARY KEY,
    added_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
);

ALTER TABLE public.admins ENABLE ROW LEVEL SECURITY;
-- No policies and no table privileges: only the SQL editor / service role.
REVOKE ALL ON public.admins FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (SELECT 1 FROM public.admins WHERE user_id = auth.uid());
$$;

-- =============================================
-- 2. REPORTS: resolved state
-- =============================================
ALTER TABLE public.comment_reports
    ADD COLUMN IF NOT EXISTS resolved_at TIMESTAMP WITH TIME ZONE,
    ADD COLUMN IF NOT EXISTS resolved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

-- A new report is always open: the reporter cannot file it as resolved.
DROP POLICY IF EXISTS "Authenticated users can report comments" ON public.comment_reports;
CREATE POLICY "Authenticated users can report comments" ON public.comment_reports
    FOR INSERT TO authenticated
    WITH CHECK (auth.uid() = reporter_id AND resolved_at IS NULL AND resolved_by IS NULL);

CREATE INDEX IF NOT EXISTS idx_comment_reports_open
    ON public.comment_reports(created_at DESC) WHERE resolved_at IS NULL;

-- =============================================
-- 3. ADMIN FUNCTIONS
-- =============================================
CREATE OR REPLACE FUNCTION public.admin_overview()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    result jsonb;
BEGIN
    IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'Admins only' USING ERRCODE = '42501';
    END IF;

    SELECT jsonb_build_object(
        'members', (SELECT count(*) FROM public.profiles),
        'projects', (SELECT count(*) FROM public.projects),
        'comments', (SELECT count(*) FROM public.comments),
        'open_reports', (SELECT count(*) FROM public.comment_reports WHERE resolved_at IS NULL),
        'newsletter_subscribers', (SELECT count(*) FROM public.newsletter_subscribers WHERE is_active),
        -- Last 7 UTC days, oldest first, today last
        'days', (
            SELECT jsonb_agg(jsonb_build_object(
                'date', d.day,
                'members', (SELECT count(*) FROM public.profiles
                            WHERE (created_at AT TIME ZONE 'UTC')::date = d.day),
                'projects', (SELECT count(*) FROM public.projects
                             WHERE (created_at AT TIME ZONE 'UTC')::date = d.day),
                'comments', (SELECT count(*) FROM public.comments
                             WHERE (created_at AT TIME ZONE 'UTC')::date = d.day),
                'reports', (SELECT count(*) FROM public.comment_reports
                            WHERE (created_at AT TIME ZONE 'UTC')::date = d.day)
            ) ORDER BY d.day)
            FROM (
                SELECT generate_series(
                    (now() AT TIME ZONE 'UTC')::date - 6,
                    (now() AT TIME ZONE 'UTC')::date,
                    interval '1 day'
                )::date AS day
            ) d
        )
    ) INTO result;

    RETURN result;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_list_reports(include_resolved boolean DEFAULT false)
RETURNS TABLE (
    report_id uuid,
    reason text,
    reported_at timestamptz,
    resolved_at timestamptz,
    reporter_id uuid,
    reporter text,
    comment_id uuid,
    comment_content text,
    comment_created_at timestamptz,
    comment_author_id uuid,
    comment_author text,
    project_id uuid,
    project_title text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'Admins only' USING ERRCODE = '42501';
    END IF;

    RETURN QUERY
    SELECT r.id, r.reason, r.created_at, r.resolved_at,
           r.reporter_id, rp.username,
           c.id, c.content, c.created_at,
           c.author_id, ap.username,
           p.id, p.title
    FROM public.comment_reports r
    JOIN public.comments c ON c.id = r.comment_id
    JOIN public.projects p ON p.id = c.project_id
    JOIN public.profiles rp ON rp.id = r.reporter_id
    JOIN public.profiles ap ON ap.id = c.author_id
    WHERE include_resolved OR r.resolved_at IS NULL
    ORDER BY r.created_at DESC
    LIMIT 200;
END;
$$;

-- Returns true when an open report was resolved, false when there was none.
CREATE OR REPLACE FUNCTION public.admin_dismiss_report(p_report_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'Admins only' USING ERRCODE = '42501';
    END IF;

    UPDATE public.comment_reports
    SET resolved_at = now(), resolved_by = auth.uid()
    WHERE id = p_report_id AND resolved_at IS NULL;
    RETURN FOUND;
END;
$$;

-- Returns true when the comment existed. Replies and reports go with it
-- (ON DELETE CASCADE).
CREATE OR REPLACE FUNCTION public.admin_delete_comment(p_comment_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'Admins only' USING ERRCODE = '42501';
    END IF;

    DELETE FROM public.comments WHERE id = p_comment_id;
    RETURN FOUND;
END;
$$;

-- Signed-in users only; each function checks for an admin itself.
REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_overview() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_list_reports(boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_dismiss_report(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_delete_comment(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_overview() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_list_reports(boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_dismiss_report(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_comment(uuid) TO authenticated;

COMMIT;

-- Make the API pick up the new functions straight away.
NOTIFY pgrst, 'reload schema';
