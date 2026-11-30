-- Self-test for migrations/007_admins.sql
-- Run the whole file in the Supabase SQL Editor after applying 007.
--
-- It creates three throwaway accounts, a project, two comments and two
-- reports, acts as an anonymous visitor, an ordinary member and an admin,
-- then rolls all of it back. Nothing is kept. The result is one table:
-- every row should say PASS, and the last row is the verdict.

DROP TABLE IF EXISTS pg_temp.admin_selftest;
CREATE TEMP TABLE admin_selftest (n int, result text, check_name text);

DO $$
DECLARE
    results text[] := '{}';
    u_admin uuid := gen_random_uuid();
    u_author uuid := gen_random_uuid();
    u_member uuid := gen_random_uuid();
    tag text := substr(replace(gen_random_uuid()::text, '-', ''), 1, 10);
    v_project uuid;
    c1 uuid;
    c2 uuid;
    r1 uuid;
    r2 uuid;
    n bigint;
    j jsonb;
    b boolean;
    i int;
    failed int := 0;
BEGIN
    BEGIN
        -- ---------- setup (as the editor's own role) ----------
        INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
            (u_admin,  'selftest-admin-'  || tag || '@example.invalid', jsonb_build_object('username', 'selftest-admin-'  || tag)),
            (u_author, 'selftest-author-' || tag || '@example.invalid', jsonb_build_object('username', 'selftest-author-' || tag)),
            (u_member, 'selftest-member-' || tag || '@example.invalid', jsonb_build_object('username', 'selftest-member-' || tag));
        INSERT INTO public.admins (user_id) VALUES (u_admin);
        INSERT INTO public.projects (title, slug, description, author_id, tech_stack)
            VALUES ('Selftest project', 'selftest-' || tag, 'Selftest project', u_author, ARRAY['SQL'])
            RETURNING id INTO v_project;
        INSERT INTO public.comments (project_id, author_id, content)
            VALUES (v_project, u_author, 'selftest comment one') RETURNING id INTO c1;
        INSERT INTO public.comments (project_id, author_id, content)
            VALUES (v_project, u_author, 'selftest comment two') RETURNING id INTO c2;
        INSERT INTO public.comment_reports (comment_id, reporter_id, reason)
            VALUES (c1, u_member, 'selftest') RETURNING id INTO r1;
        INSERT INTO public.comment_reports (comment_id, reporter_id, reason)
            VALUES (c2, u_member, 'selftest') RETURNING id INTO r2;

        -- ---------- anonymous visitor ----------
        PERFORM set_config('request.jwt.claims', '{"role":"anon"}', true);
        PERFORM set_config('request.jwt.claim.sub', '', true);
        PERFORM set_config('request.jwt.claim.role', 'anon', true);
        SET LOCAL ROLE anon;

        BEGIN
            PERFORM public.is_admin();
            results := results || text 'FAIL|anonymous: is_admin() is refused';
        EXCEPTION WHEN insufficient_privilege THEN
            results := results || text 'PASS|anonymous: is_admin() is refused';
        END;
        BEGIN
            PERFORM public.admin_overview();
            results := results || text 'FAIL|anonymous: admin_overview() is refused';
        EXCEPTION WHEN insufficient_privilege THEN
            results := results || text 'PASS|anonymous: admin_overview() is refused';
        END;
        BEGIN
            PERFORM * FROM public.admin_list_reports(true);
            results := results || text 'FAIL|anonymous: admin_list_reports() is refused';
        EXCEPTION WHEN insufficient_privilege THEN
            results := results || text 'PASS|anonymous: admin_list_reports() is refused';
        END;
        BEGIN
            PERFORM public.admin_delete_comment(c1);
            results := results || text 'FAIL|anonymous: admin_delete_comment() is refused';
        EXCEPTION WHEN insufficient_privilege THEN
            results := results || text 'PASS|anonymous: admin_delete_comment() is refused';
        END;
        BEGIN
            SELECT count(*) INTO n FROM public.admins;
            results := results || text 'FAIL|anonymous: cannot read the admins table';
        EXCEPTION WHEN insufficient_privilege THEN
            results := results || text 'PASS|anonymous: cannot read the admins table';
        END;
        RESET ROLE;

        -- ---------- ordinary member (the reporter) ----------
        PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', u_member, 'role', 'authenticated')::text, true);
        PERFORM set_config('request.jwt.claim.sub', u_member::text, true);
        PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
        SET LOCAL ROLE authenticated;

        SELECT public.is_admin() INTO b;
        results := results || (CASE WHEN b IS FALSE THEN 'PASS' ELSE 'FAIL' END || '|member: is_admin() is false');
        BEGIN
            PERFORM public.admin_overview();
            results := results || text 'FAIL|member: admin_overview() is refused';
        EXCEPTION WHEN insufficient_privilege THEN
            results := results || text 'PASS|member: admin_overview() is refused';
        END;
        BEGIN
            PERFORM * FROM public.admin_list_reports(true);
            results := results || text 'FAIL|member: admin_list_reports() is refused';
        EXCEPTION WHEN insufficient_privilege THEN
            results := results || text 'PASS|member: admin_list_reports() is refused';
        END;
        BEGIN
            PERFORM public.admin_dismiss_report(r1);
            results := results || text 'FAIL|member: admin_dismiss_report() is refused';
        EXCEPTION WHEN insufficient_privilege THEN
            results := results || text 'PASS|member: admin_dismiss_report() is refused';
        END;
        BEGIN
            PERFORM public.admin_delete_comment(c1);
            results := results || text 'FAIL|member: admin_delete_comment() is refused';
        EXCEPTION WHEN insufficient_privilege THEN
            results := results || text 'PASS|member: admin_delete_comment() is refused';
        END;
        BEGIN
            SELECT count(*) INTO n FROM public.admins;
            results := results || text 'FAIL|member: cannot read the admins table';
        EXCEPTION WHEN insufficient_privilege THEN
            results := results || text 'PASS|member: cannot read the admins table';
        END;
        BEGIN
            INSERT INTO public.admins (user_id) VALUES (u_member);
            results := results || text 'FAIL|member: cannot add themselves to admins';
        EXCEPTION WHEN insufficient_privilege THEN
            results := results || text 'PASS|member: cannot add themselves to admins';
        END;
        -- Someone else's comment: the row-level rules make this delete nothing
        DELETE FROM public.comments WHERE id = c1;
        SELECT count(*) INTO n FROM public.comments WHERE id = c1;
        results := results || (CASE WHEN n = 1 THEN 'PASS' ELSE 'FAIL' END || '|member: cannot delete another member''s comment directly');
        -- Their own report: cannot mark it resolved
        BEGIN
            UPDATE public.comment_reports SET resolved_at = now() WHERE id = r1;
        EXCEPTION WHEN insufficient_privilege THEN NULL;
        END;
        SELECT count(*) INTO n FROM public.comment_reports WHERE id = r1 AND resolved_at IS NULL;
        results := results || (CASE WHEN n = 1 THEN 'PASS' ELSE 'FAIL' END || '|member: cannot resolve a report directly');
        RESET ROLE;

        -- ---------- the comment's author ----------
        PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', u_author, 'role', 'authenticated')::text, true);
        PERFORM set_config('request.jwt.claim.sub', u_author::text, true);
        SET LOCAL ROLE authenticated;

        SELECT count(*) INTO n FROM public.comment_reports;
        results := results || (CASE WHEN n = 0 THEN 'PASS' ELSE 'FAIL' END || '|author: cannot see reports filed by others');
        BEGIN
            INSERT INTO public.comment_reports (comment_id, reporter_id, reason, resolved_at)
                VALUES (c1, u_author, 'selftest', now());
            results := results || text 'FAIL|author: cannot file a report that is already resolved';
        EXCEPTION WHEN insufficient_privilege THEN
            results := results || text 'PASS|author: cannot file a report that is already resolved';
        END;
        RESET ROLE;

        -- ---------- admin ----------
        PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', u_admin, 'role', 'authenticated')::text, true);
        PERFORM set_config('request.jwt.claim.sub', u_admin::text, true);
        SET LOCAL ROLE authenticated;

        SELECT public.is_admin() INTO b;
        results := results || (CASE WHEN b THEN 'PASS' ELSE 'FAIL' END || '|admin: is_admin() is true');

        SELECT public.admin_overview() INTO j;
        results := results || (CASE WHEN (j->>'open_reports')::int >= 2
                                     AND (j->>'members')::int >= 3
                                     AND (j->>'projects')::int >= 1
                                     AND (j->>'comments')::int >= 2
                                     AND j ? 'newsletter_subscribers'
                                     AND jsonb_array_length(j->'days') = 7
                                     AND (j->'days'->6->>'reports')::int >= 2
                                THEN 'PASS' ELSE 'FAIL' END || '|admin: admin_overview() returns the counts and 7 days');

        SELECT count(*) INTO n FROM public.admin_list_reports()
            WHERE report_id IN (r1, r2) AND comment_content LIKE 'selftest comment %'
              AND reporter = 'selftest-member-' || tag AND comment_author = 'selftest-author-' || tag
              AND project_id = v_project;
        results := results || (CASE WHEN n = 2 THEN 'PASS' ELSE 'FAIL' END || '|admin: admin_list_reports() shows both reports with comment, author, reporter, project');

        SELECT public.admin_dismiss_report(r1) INTO b;
        SELECT count(*) INTO n FROM public.admin_list_reports() WHERE report_id = r1;
        results := results || (CASE WHEN b AND n = 0 THEN 'PASS' ELSE 'FAIL' END || '|admin: a dismissed report leaves the open list');
        SELECT count(*) INTO n FROM public.admin_list_reports(true) WHERE report_id = r1 AND resolved_at IS NOT NULL;
        results := results || (CASE WHEN n = 1 THEN 'PASS' ELSE 'FAIL' END || '|admin: a dismissed report is still listed with include_resolved');
        SELECT public.admin_dismiss_report(r1) INTO b;
        results := results || (CASE WHEN b IS FALSE THEN 'PASS' ELSE 'FAIL' END || '|admin: dismissing the same report twice returns false');

        SELECT public.admin_delete_comment(c2) INTO b;
        SELECT count(*) INTO n FROM public.comments WHERE id = c2;
        results := results || (CASE WHEN b AND n = 0 THEN 'PASS' ELSE 'FAIL' END || '|admin: admin_delete_comment() removes the comment');
        SELECT count(*) INTO n FROM public.admin_list_reports(true) WHERE report_id = r2;
        results := results || (CASE WHEN n = 0 THEN 'PASS' ELSE 'FAIL' END || '|admin: the deleted comment''s report is gone too');
        SELECT count(*) INTO n FROM public.comments WHERE id = c1;
        results := results || (CASE WHEN n = 1 THEN 'PASS' ELSE 'FAIL' END || '|admin: the other comment is untouched');

        BEGIN
            INSERT INTO public.admins (user_id) VALUES (u_member);
            results := results || text 'FAIL|admin: cannot add admins from the browser';
        EXCEPTION WHEN insufficient_privilege THEN
            results := results || text 'PASS|admin: cannot add admins from the browser';
        END;
        RESET ROLE;

        -- Undo everything above
        RAISE EXCEPTION 'selftest rollback' USING ERRCODE = 'ZZ007';
    EXCEPTION
        WHEN SQLSTATE 'ZZ007' THEN
            NULL;
        WHEN OTHERS THEN
            results := results || ('FAIL|stopped early: ' || SQLSTATE || ' ' || SQLERRM);
    END;

    -- The block above is rolled back, including the role switch
    SELECT count(*) INTO n FROM public.profiles WHERE id IN (u_admin, u_author, u_member);
    results := results || (CASE WHEN n = 0 THEN 'PASS' ELSE 'FAIL' END || '|cleanup: the throwaway accounts are gone');

    FOR i IN 1 .. coalesce(array_length(results, 1), 0) LOOP
        INSERT INTO admin_selftest VALUES (i, split_part(results[i], '|', 1), substr(results[i], position('|' IN results[i]) + 1));
        IF split_part(results[i], '|', 1) <> 'PASS' THEN
            failed := failed + 1;
        END IF;
    END LOOP;
    INSERT INTO admin_selftest VALUES (
        coalesce(array_length(results, 1), 0) + 1,
        CASE WHEN failed = 0 AND array_length(results, 1) = 27 THEN 'PASS' ELSE 'FAIL' END,
        'VERDICT: ' || (coalesce(array_length(results, 1), 0) - failed) || ' of 27 checks passed'
    );
END $$;

SELECT n, result, check_name FROM admin_selftest ORDER BY n;
