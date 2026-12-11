-- =====================================================================================
-- AI Acharya — Phase 3 security migration (hand-written, reviewed).
-- Tenant isolation, least-privilege grants, SECURITY DEFINER helpers and the append-only
-- audit chain. See docs/architecture/PHASE-3-ARCHITECTURE.md §6 and §8.
--
-- Roles (created by infra/docker/postgres/init/01-roles.sh, or by the DBA in production):
--   acharya_migrator        owns every object, runs migrations only
--   acharya_app             API, school realm        (RLS applies, no BYPASSRLS)
--   acharya_platform        API, platform realm      (no access to school-owned tables)
--   acharya_public          anonymous school registration (SET LOCAL ROLE from platform pool)
--   acharya_definer_auth    owner of auth.*  SECURITY DEFINER functions (NOLOGIN)
--   acharya_definer_stats   owner of stats.* SECURITY DEFINER functions (NOLOGIN)
--   acharya_definer_audit   owner of audit.* SECURITY DEFINER functions (NOLOGIN)
--
-- Rules followed by every SECURITY DEFINER function here:
--   * SET search_path = pg_catalog, pg_temp, and every object schema-qualified;
--   * EXECUTE revoked from PUBLIC and granted to exactly the roles that need it;
--   * owned by a NOLOGIN role whose row access comes from explicit policies and column grants.
-- A catalogue test (apps/api/test/db/catalogue.test.ts) fails if any of these drifts.
-- =====================================================================================

-- ------------------------------------------------------------------ 0. schemas
CREATE SCHEMA app;    -- tenant-context helpers (invoker rights)
CREATE SCHEMA auth;   -- login / invitation helpers (definer rights)
CREATE SCHEMA stats;  -- aggregate-only statistics for the platform (definer rights)
CREATE SCHEMA audit;  -- audit chain trigger and verification (definer rights)

REVOKE ALL ON SCHEMA public, app, auth, stats, audit FROM PUBLIC;
GRANT USAGE ON SCHEMA public, app TO acharya_app, acharya_platform, acharya_public,
  acharya_definer_auth, acharya_definer_stats, acharya_definer_audit;
GRANT USAGE ON SCHEMA auth  TO acharya_app;
GRANT USAGE ON SCHEMA stats TO acharya_platform;
GRANT USAGE ON SCHEMA audit TO acharya_app, acharya_platform;
-- Each definer role uses helper functions in its own schema.
GRANT USAGE ON SCHEMA auth  TO acharya_definer_auth;
GRANT USAGE ON SCHEMA stats TO acharya_definer_stats;
GRANT USAGE ON SCHEMA audit TO acharya_definer_audit;
-- Needed only while ownership is transferred below; revoked again at the end of this file.
GRANT CREATE ON SCHEMA auth  TO acharya_definer_auth;
GRANT CREATE ON SCHEMA stats TO acharya_definer_stats;
GRANT CREATE ON SCHEMA audit TO acharya_definer_audit;

-- ---------------------------------------------------- 1. tenant context (per transaction)
-- The API sets these with set_config(name, value, is_local => true) inside each request
-- transaction, from the server-side session only. Unset => NULL => no rows (fail closed).
CREATE FUNCTION app.current_school_id() RETURNS uuid
  LANGUAGE sql STABLE PARALLEL SAFE
  AS $$ SELECT NULLIF(pg_catalog.current_setting('app.school_id', true), '')::uuid $$;

CREATE FUNCTION app.current_user_id() RETURNS uuid
  LANGUAGE sql STABLE PARALLEL SAFE
  AS $$ SELECT NULLIF(pg_catalog.current_setting('app.user_id', true), '')::uuid $$;

CREATE FUNCTION app.current_membership_id() RETURNS uuid
  LANGUAGE sql STABLE PARALLEL SAFE
  AS $$ SELECT NULLIF(pg_catalog.current_setting('app.membership_id', true), '')::uuid $$;

REVOKE ALL ON FUNCTION app.current_school_id(), app.current_user_id(), app.current_membership_id() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app.current_school_id(), app.current_user_id(), app.current_membership_id()
  TO acharya_app, acharya_platform, acharya_public, acharya_definer_auth, acharya_definer_stats, acharya_definer_audit;

-- ---------------------------------------------------------------- 2. constraints
ALTER TABLE users ADD CONSTRAINT users_identifier_required CHECK (email IS NOT NULL OR phone_e164 IS NOT NULL);
ALTER TABLE users ADD CONSTRAINT users_phone_e164 CHECK (phone_e164 IS NULL OR phone_e164 ~ '^\+[1-9][0-9]{7,14}$');
ALTER TABLE schools ADD CONSTRAINT schools_contact_phone_e164 CHECK (contact_phone ~ '^\+[1-9][0-9]{7,14}$');
ALTER TABLE school_registrations ADD CONSTRAINT registrations_contact_phone_e164 CHECK (contact_phone ~ '^\+[1-9][0-9]{7,14}$');
ALTER TABLE school_registrations ADD CONSTRAINT registrations_students_estimate CHECK (students_estimate BETWEEN 1 AND 100000);
ALTER TABLE platform_settings ADD CONSTRAINT platform_settings_single_row CHECK (id = 1);
ALTER TABLE school_settings ADD CONSTRAINT school_settings_two_factor CHECK (two_factor_policy IN ('optional', 'required_for_admins'));
ALTER TABLE invitations ADD CONSTRAINT invitations_token_hash_len CHECK (octet_length(token_hash) = 32);
ALTER TABLE school_subscriptions ADD CONSTRAINT subscriptions_period CHECK (current_period_end >= current_period_start);
ALTER TABLE school_subscriptions ADD CONSTRAINT subscriptions_amount CHECK (amount_paise >= 0);
-- At most one current subscription per school.
CREATE UNIQUE INDEX school_subscriptions_one_current ON school_subscriptions (school_id)
  WHERE status IN ('trialing', 'active', 'grace');

-- Platform permissions can never be granted to a school role (privilege-escalation guard).
CREATE FUNCTION app.assert_school_permission() RETURNS trigger
  LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp
  AS $$
BEGIN
  IF (SELECT p.scope FROM public.permissions p WHERE p.key = NEW.permission_key) = 'platform' THEN
    RAISE EXCEPTION 'platform permission % cannot be granted to a school role', NEW.permission_key
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION app.assert_school_permission() FROM PUBLIC;
CREATE TRIGGER role_permissions_scope BEFORE INSERT OR UPDATE ON role_permissions
  FOR EACH ROW EXECUTE FUNCTION app.assert_school_permission();

-- ------------------------------------------------------------------ 3. privileges
-- Nothing is granted by default: a table added later is unreachable until a migration grants it.
GRANT SELECT (migration_name, finished_at, rolled_back_at) ON _prisma_migrations TO acharya_app, acharya_platform;

-- Global reference data.
GRANT SELECT ON permissions, role_templates, plans, plan_versions TO acharya_app, acharya_platform;
GRANT INSERT, UPDATE ON plans TO acharya_platform;
GRANT INSERT ON plan_versions TO acharya_platform;

-- Platform registry (the platform role's whole world).
GRANT SELECT, INSERT, UPDATE ON schools, school_subscriptions, school_registrations, platform_staff, platform_settings TO acharya_platform;
GRANT SELECT, INSERT, UPDATE, DELETE ON platform_recovery_codes TO acharya_platform;
GRANT SELECT, UPDATE ON support_tickets TO acharya_platform;

-- What a school may see of the registry: its own row, subscription and tickets (RLS below).
GRANT SELECT ON schools, school_subscriptions TO acharya_app;
GRANT SELECT, INSERT ON support_tickets TO acharya_app;

-- Anonymous registration: insert, and read back only non-personal status columns.
GRANT INSERT ON school_registrations TO acharya_public;
GRANT SELECT (id, application_no, status, status_token_hash, idempotency_key, submitted_at) ON school_registrations TO acharya_public;
GRANT SELECT (id, is_active) ON plans TO acharya_public;

-- School realm. The platform role receives NOTHING here (tested).
GRANT SELECT, INSERT, UPDATE, DELETE ON school_memberships, roles, role_permissions, membership_roles,
  invitations, campuses, academic_years TO acharya_app;
GRANT SELECT, INSERT, UPDATE ON school_settings TO acharya_app;
GRANT SELECT ON users TO acharya_app;
GRANT UPDATE (full_name, email, phone_e164, updated_at) ON users TO acharya_app;
GRANT SELECT, INSERT, UPDATE ON user_credentials TO acharya_app;

-- Audit: append and read only. No UPDATE/DELETE/TRUNCATE for anyone at runtime.
GRANT SELECT, INSERT ON audit_events TO acharya_app, acharya_platform;

-- Definer roles: the minimum rows/columns each function needs.
GRANT SELECT, INSERT ON users TO acharya_definer_auth;
GRANT SELECT, UPDATE ON user_credentials TO acharya_definer_auth;
GRANT SELECT ON school_memberships, membership_roles, roles, role_permissions, invitations TO acharya_definer_auth;
GRANT SELECT (id, name, status) ON schools TO acharya_definer_auth;

GRANT SELECT (id, school_id, status) ON school_memberships TO acharya_definer_stats;
GRANT SELECT (school_id, membership_id, role_id) ON membership_roles TO acharya_definer_stats;
GRANT SELECT (id, school_id, key) ON roles TO acharya_definer_stats;
GRANT SELECT (id) ON schools TO acharya_definer_stats;
GRANT SELECT (school_id) ON campuses TO acharya_definer_stats;

GRANT SELECT, INSERT ON audit_events TO acharya_definer_audit;
GRANT SELECT, INSERT, UPDATE ON audit_chain_heads TO acharya_definer_audit;

-- ------------------------------------------------------- 4. row-level security
-- School-owned tables: one policy for the API's school role, keyed on the transaction's
-- school. ENABLE + FORCE so the policy also binds the table owner.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['school_settings', 'campuses', 'academic_years', 'school_memberships', 'roles',
                           'role_permissions', 'membership_roles', 'invitations']
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY tenant_isolation ON public.%I FOR ALL TO acharya_app '
                   'USING (school_id = app.current_school_id()) WITH CHECK (school_id = app.current_school_id())', t);
  END LOOP;
END $$;

-- Definer roles read across schools only through their functions (no direct login).
CREATE POLICY definer_auth_read ON school_memberships FOR SELECT TO acharya_definer_auth USING (true);
CREATE POLICY definer_auth_read ON membership_roles   FOR SELECT TO acharya_definer_auth USING (true);
CREATE POLICY definer_auth_read ON roles              FOR SELECT TO acharya_definer_auth USING (true);
CREATE POLICY definer_auth_read ON role_permissions   FOR SELECT TO acharya_definer_auth USING (true);
CREATE POLICY definer_auth_read ON invitations        FOR SELECT TO acharya_definer_auth USING (true);
CREATE POLICY definer_stats_read ON school_memberships FOR SELECT TO acharya_definer_stats USING (true);
CREATE POLICY definer_stats_read ON membership_roles   FOR SELECT TO acharya_definer_stats USING (true);
CREATE POLICY definer_stats_read ON roles              FOR SELECT TO acharya_definer_stats USING (true);
CREATE POLICY definer_stats_read ON campuses           FOR SELECT TO acharya_definer_stats USING (true);

-- schools: the platform manages all; a school sees only itself.
ALTER TABLE schools ENABLE ROW LEVEL SECURITY;
ALTER TABLE schools FORCE ROW LEVEL SECURITY;
CREATE POLICY platform_all ON schools FOR ALL TO acharya_platform USING (true) WITH CHECK (true);
CREATE POLICY own_school ON schools FOR SELECT TO acharya_app USING (id = app.current_school_id());
CREATE POLICY definer_auth_read ON schools FOR SELECT TO acharya_definer_auth USING (true);
CREATE POLICY definer_stats_read ON schools FOR SELECT TO acharya_definer_stats USING (true);

ALTER TABLE school_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE school_subscriptions FORCE ROW LEVEL SECURITY;
CREATE POLICY platform_all ON school_subscriptions FOR ALL TO acharya_platform USING (true) WITH CHECK (true);
CREATE POLICY own_school ON school_subscriptions FOR SELECT TO acharya_app USING (school_id = app.current_school_id());

ALTER TABLE support_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE support_tickets FORCE ROW LEVEL SECURITY;
CREATE POLICY platform_all ON support_tickets FOR ALL TO acharya_platform USING (true) WITH CHECK (true);
CREATE POLICY own_school_read ON support_tickets FOR SELECT TO acharya_app USING (school_id = app.current_school_id());
CREATE POLICY own_school_insert ON support_tickets FOR INSERT TO acharya_app WITH CHECK (school_id = app.current_school_id());

-- Registrations: anonymous applicants may only create a fresh, unreviewed application.
ALTER TABLE school_registrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE school_registrations FORCE ROW LEVEL SECURITY;
CREATE POLICY platform_all ON school_registrations FOR ALL TO acharya_platform USING (true) WITH CHECK (true);
CREATE POLICY public_insert ON school_registrations FOR INSERT TO acharya_public
  WITH CHECK (status = 'pending_review' AND school_id IS NULL AND reviewed_by_id IS NULL AND reviewed_at IS NULL
              AND review_note IS NULL AND provisioning_state = 'not_started');
CREATE POLICY public_status ON school_registrations FOR SELECT TO acharya_public USING (true);

-- users: global identity. A school sees the user of the session and members of its own school
-- (the membership sub-query is itself filtered by RLS). Only the user may edit their own row,
-- so one school can never change a person's details seen by another school.
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE users FORCE ROW LEVEL SECURITY;
CREATE POLICY self_or_member_read ON users FOR SELECT TO acharya_app
  USING (id = app.current_user_id()
         OR EXISTS (SELECT 1 FROM public.school_memberships m WHERE m.user_id = users.id));
CREATE POLICY self_update ON users FOR UPDATE TO acharya_app
  USING (id = app.current_user_id()) WITH CHECK (id = app.current_user_id());
CREATE POLICY definer_auth_all ON users FOR ALL TO acharya_definer_auth USING (true) WITH CHECK (true);

ALTER TABLE user_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_credentials FORCE ROW LEVEL SECURITY;
CREATE POLICY own_credential ON user_credentials FOR ALL TO acharya_app
  USING (user_id = app.current_user_id()) WITH CHECK (user_id = app.current_user_id());
CREATE POLICY definer_auth_all ON user_credentials FOR ALL TO acharya_definer_auth USING (true) WITH CHECK (true);

-- audit_events: each realm reads and appends its own events only.
ALTER TABLE audit_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_events FORCE ROW LEVEL SECURITY;
CREATE POLICY school_read ON audit_events FOR SELECT TO acharya_app
  USING (realm = 'school' AND school_id = app.current_school_id());
CREATE POLICY school_append ON audit_events FOR INSERT TO acharya_app
  WITH CHECK (realm = 'school' AND school_id = app.current_school_id());
CREATE POLICY platform_read ON audit_events FOR SELECT TO acharya_platform USING (realm IN ('platform', 'auth'));
CREATE POLICY platform_append ON audit_events FOR INSERT TO acharya_platform WITH CHECK (realm = 'platform');
CREATE POLICY definer_audit_read ON audit_events FOR SELECT TO acharya_definer_audit USING (true);
CREATE POLICY definer_audit_append ON audit_events FOR INSERT TO acharya_definer_audit WITH CHECK (realm = 'auth');

-- ------------------------------------------------- 5. auth.* (SECURITY DEFINER)
-- Called before a tenant context exists (sign-in, school selection, invitations, reset).

-- Credentials for sign-in. Never exposed over HTTP; the API compares with Argon2id.
CREATE FUNCTION auth.login_lookup(p_identifier text)
RETURNS TABLE (user_id uuid, full_name text, email text, phone text, status text, password_hash text,
               failed_attempts integer, locked_until timestamptz, must_change_password boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
  SELECT u.id, u.full_name, u.email::text, u.phone_e164, u.status::text, c.password_hash,
         c.failed_attempts, c.locked_until, c.must_change_password
  FROM public.users u
  LEFT JOIN public.user_credentials c ON c.user_id = u.id
  WHERE CASE WHEN p_identifier LIKE '+%' THEN u.phone_e164 = p_identifier
             ELSE u.email OPERATOR(public.=) p_identifier::public.citext END
$$;

-- Failed sign-in: count, and lock for p_lock_minutes after p_max failures.
CREATE FUNCTION auth.record_login_failure(p_user_id uuid, p_max integer, p_lock_minutes integer)
RETURNS TABLE (failed_attempts integer, locked_until timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
#variable_conflict use_column
DECLARE v_count integer;
BEGIN
  UPDATE public.user_credentials c
     SET failed_attempts = CASE WHEN c.locked_until IS NOT NULL AND c.locked_until <= now() THEN 1 ELSE c.failed_attempts + 1 END,
         locked_until    = CASE WHEN c.locked_until IS NOT NULL AND c.locked_until <= now() THEN NULL ELSE c.locked_until END
   WHERE c.user_id = p_user_id
  RETURNING c.failed_attempts INTO v_count;
  IF v_count IS NOT NULL AND v_count >= p_max THEN
    UPDATE public.user_credentials c
       SET locked_until = now() + make_interval(mins => p_lock_minutes), failed_attempts = 0
     WHERE c.user_id = p_user_id;
  END IF;
  RETURN QUERY SELECT c.failed_attempts, c.locked_until FROM public.user_credentials c WHERE c.user_id = p_user_id;
END $$;

CREATE FUNCTION auth.record_login_success(p_user_id uuid) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$ UPDATE public.user_credentials SET failed_attempts = 0, locked_until = NULL WHERE user_id = p_user_id $$;

-- Every membership of one user with role keys and effective permissions. Used at sign-in and
-- EVERY time a school is selected, so a removed or suspended membership takes effect at once.
CREATE FUNCTION auth.memberships_for_user(p_user_id uuid)
RETURNS TABLE (membership_id uuid, school_id uuid, school_name text, school_status text, membership_status text,
               profile_type text, profile_ref uuid, role_keys text[], role_permissions jsonb)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
  SELECT m.id, s.id, s.name, s.status::text, m.status::text, m.profile_type::text, m.profile_ref,
         coalesce(array_agg(DISTINCT r.key ORDER BY r.key) FILTER (WHERE r.key IS NOT NULL), '{}'),
         -- Permissions per role: a session receives only those of the role it signed in with.
         coalesce((SELECT jsonb_object_agg(r2.key, coalesce((SELECT jsonb_agg(rp.permission_key ORDER BY rp.permission_key)
                                                             FROM public.role_permissions rp
                                                             WHERE rp.school_id = r2.school_id AND rp.role_id = r2.id), '[]'::jsonb))
                   FROM public.membership_roles mr2
                   JOIN public.roles r2 ON r2.school_id = mr2.school_id AND r2.id = mr2.role_id
                   WHERE mr2.school_id = m.school_id AND mr2.membership_id = m.id), '{}'::jsonb)
  FROM public.school_memberships m
  JOIN public.schools s ON s.id = m.school_id
  LEFT JOIN public.membership_roles mr ON mr.school_id = m.school_id AND mr.membership_id = m.id
  LEFT JOIN public.roles r ON r.school_id = mr.school_id AND r.id = mr.role_id
  WHERE m.user_id = p_user_id
  GROUP BY m.id, s.id, s.name, s.status
  ORDER BY s.name
$$;

-- Invite flow: find the person by email/phone, or create them. Existing people keep their
-- name (one school cannot rename a person known to another school).
CREATE FUNCTION auth.find_or_create_user(p_email text, p_phone text, p_full_name text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
DECLARE v_by_email uuid; v_by_phone uuid;
BEGIN
  IF p_email IS NULL AND p_phone IS NULL THEN
    RAISE EXCEPTION 'email or phone required' USING ERRCODE = '22023';
  END IF;
  IF p_email IS NOT NULL THEN
    SELECT u.id INTO v_by_email FROM public.users u WHERE u.email OPERATOR(public.=) p_email::public.citext;
  END IF;
  IF p_phone IS NOT NULL THEN
    SELECT u.id INTO v_by_phone FROM public.users u WHERE u.phone_e164 = p_phone;
  END IF;
  IF v_by_email IS NOT NULL AND v_by_phone IS NOT NULL AND v_by_email <> v_by_phone THEN
    RAISE EXCEPTION 'email and phone belong to different accounts' USING ERRCODE = '23505';
  END IF;
  IF coalesce(v_by_email, v_by_phone) IS NOT NULL THEN
    RETURN coalesce(v_by_email, v_by_phone);
  END IF;
  INSERT INTO public.users (email, phone_e164, full_name) VALUES (p_email::public.citext, p_phone, p_full_name)
  RETURNING id INTO v_by_email;
  RETURN v_by_email;
END $$;

-- Invitation by token hash (the only thing the invitee holds). The API then opens a tenant
-- transaction for the school found HERE, never for a school named by the client.
CREATE FUNCTION auth.invitation_lookup(p_token_hash bytea)
RETURNS TABLE (invitation_id uuid, school_id uuid, school_name text, school_status text, membership_id uuid, user_id uuid,
               has_password boolean, expires_at timestamptz, accepted_at timestamptz, revoked_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
  SELECT i.id, i.school_id, s.name, s.status::text, i.membership_id, m.user_id,
         EXISTS (SELECT 1 FROM public.user_credentials c WHERE c.user_id = m.user_id),
         i.expires_at, i.accepted_at, i.revoked_at
  FROM public.invitations i
  JOIN public.school_memberships m ON m.school_id = i.school_id AND m.id = i.membership_id
  JOIN public.schools s ON s.id = i.school_id
  WHERE i.token_hash = p_token_hash
$$;

-- Password reset (identity proven by OTP in the API). Keeps the last five hashes.
CREATE FUNCTION auth.password_hashes(p_user_id uuid) RETURNS text[]
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$ SELECT array_prepend(c.password_hash, c.password_history) FROM public.user_credentials c WHERE c.user_id = p_user_id $$;

CREATE FUNCTION auth.reset_password(p_user_id uuid, p_new_hash text) RETURNS boolean
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
  UPDATE public.user_credentials c
     SET password_history = (array_prepend(c.password_hash, c.password_history))[1:5],
         password_hash = p_new_hash, password_changed_at = now(), must_change_password = false,
         failed_attempts = 0, locked_until = NULL
   WHERE c.user_id = p_user_id
  RETURNING true
$$;

-- -------------------------------------------- 6. stats.* (aggregates for the platform)
-- Counts only. No function in this schema returns a name, id of a person, or any row of a school.
CREATE FUNCTION stats.school_counts()
RETURNS TABLE (school_id uuid, students bigint, teachers bigint, staff bigint, parents bigint, campuses bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
  SELECT s.id,
         count(DISTINCT m.id) FILTER (WHERE r.key = 'student'),
         count(DISTINCT m.id) FILTER (WHERE r.key = 'teacher'),
         count(DISTINCT m.id) FILTER (WHERE r.key NOT IN ('student', 'teacher', 'parent')),
         count(DISTINCT m.id) FILTER (WHERE r.key = 'parent'),
         (SELECT count(*) FROM public.campuses c WHERE c.school_id = s.id)
  FROM public.schools s
  LEFT JOIN public.school_memberships m ON m.school_id = s.id AND m.status = 'active'
  LEFT JOIN public.membership_roles mr ON mr.school_id = m.school_id AND mr.membership_id = m.id
  LEFT JOIN public.roles r ON r.school_id = mr.school_id AND r.id = mr.role_id
  GROUP BY s.id
$$;

-- ------------------------------------------------------------------ 7. audit chain
-- Canonical text of an event (everything except the hash itself).
CREATE FUNCTION audit.event_payload(e public.audit_events) RETURNS text
LANGUAGE sql STABLE SET search_path = pg_catalog, pg_temp
AS $$
  SELECT jsonb_build_object(
    'id', e.id, 'occurred_at', to_char(e.occurred_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
    'realm', e.realm, 'school_id', e.school_id, 'actor_type', e.actor_type, 'actor_id', e.actor_id,
    'actor_label', e.actor_label, 'actor_role', e.actor_role, 'action', e.action, 'target_type', e.target_type,
    'target_id', e.target_id, 'outcome', e.outcome, 'reason', e.reason, 'changes', e.changes,
    'request_id', e.request_id, 'ip', host(e.ip), 'user_agent_hash', e.user_agent_hash,
    'chain_key', e.chain_key, 'seq', e.seq)::text
$$;

CREATE FUNCTION audit.genesis(p_chain_key text) RETURNS bytea
LANGUAGE sql IMMUTABLE SET search_path = pg_catalog, pg_temp
AS $$ SELECT sha256(convert_to('acharya-audit-genesis:' || p_chain_key, 'UTF8')) $$;

-- BEFORE INSERT: assign chain, sequence and hash. Runs as acharya_definer_audit, so runtime
-- roles never touch audit_chain_heads. Server time is authoritative (caller value ignored).
CREATE FUNCTION audit.chain_event() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
DECLARE v_key text; v_seq bigint; v_prev bytea;
BEGIN
  v_key := CASE WHEN NEW.realm = 'school' THEN 'school:' || NEW.school_id::text ELSE NEW.realm::text END;
  INSERT INTO public.audit_chain_heads (chain_key, seq, last_hash) VALUES (v_key, 0, audit.genesis(v_key))
    ON CONFLICT (chain_key) DO NOTHING;
  SELECT h.seq, h.last_hash INTO v_seq, v_prev FROM public.audit_chain_heads h WHERE h.chain_key = v_key FOR UPDATE;
  NEW.occurred_at := now();
  NEW.chain_key := v_key;
  NEW.seq := v_seq + 1;
  NEW.prev_hash := v_prev;
  NEW.hash := sha256(v_prev || convert_to(audit.event_payload(NEW), 'UTF8'));
  UPDATE public.audit_chain_heads SET seq = NEW.seq, last_hash = NEW.hash WHERE chain_key = v_key;
  RETURN NEW;
END $$;
CREATE TRIGGER audit_events_chain BEFORE INSERT ON audit_events FOR EACH ROW EXECUTE FUNCTION audit.chain_event();

-- Append-only, also for the table owner (short of disabling the trigger, which is itself DDL
-- that only the migrator can run and that is visible in migration review).
CREATE FUNCTION audit.reject_change() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp
AS $$ BEGIN RAISE EXCEPTION 'audit log is append-only (% rejected)', TG_OP USING ERRCODE = '42501'; END $$;
CREATE TRIGGER audit_events_immutable BEFORE UPDATE OR DELETE ON audit_events FOR EACH ROW EXECUTE FUNCTION audit.reject_change();
CREATE TRIGGER audit_events_no_truncate BEFORE TRUNCATE ON audit_events FOR EACH STATEMENT EXECUTE FUNCTION audit.reject_change();
CREATE TRIGGER audit_heads_no_delete BEFORE DELETE ON audit_chain_heads FOR EACH ROW EXECUTE FUNCTION audit.reject_change();
CREATE TRIGGER audit_heads_no_truncate BEFORE TRUNCATE ON audit_chain_heads FOR EACH STATEMENT EXECUTE FUNCTION audit.reject_change();

-- Recompute every chain. Returns counts and booleans only (no event content).
CREATE FUNCTION audit.verify_chains()
RETURNS TABLE (chain_key text, events bigint, valid boolean, first_invalid_seq bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
#variable_conflict use_column
DECLARE h record; e public.audit_events; v_prev bytea; v_expected bigint; v_bad bigint; v_n bigint;
BEGIN
  FOR h IN SELECT * FROM public.audit_chain_heads ORDER BY 1 LOOP
    v_prev := audit.genesis(h.chain_key); v_expected := 1; v_bad := NULL; v_n := 0;
    FOR e IN SELECT * FROM public.audit_events a WHERE a.chain_key = h.chain_key ORDER BY a.seq LOOP
      v_n := v_n + 1;
      IF v_bad IS NULL AND (e.seq <> v_expected OR e.prev_hash IS DISTINCT FROM v_prev
          OR e.hash IS DISTINCT FROM sha256(v_prev || convert_to(audit.event_payload(e), 'UTF8'))) THEN
        v_bad := e.seq;
      END IF;
      v_prev := e.hash; v_expected := v_expected + 1;
    END LOOP;
    IF v_bad IS NULL AND (h.seq <> v_n OR h.last_hash IS DISTINCT FROM v_prev) THEN
      v_bad := v_n + 1;  -- head and events disagree (events removed or head tampered with)
    END IF;
    chain_key := h.chain_key; events := v_n; valid := v_bad IS NULL; first_invalid_seq := v_bad;
    RETURN NEXT;
  END LOOP;
END $$;

-- Authentication events that happen before a school is known (failed sign-ins, lockouts).
CREATE FUNCTION audit.record_auth_event(p_action text, p_outcome text, p_actor_label text, p_actor_id uuid,
  p_school_id uuid, p_reason text, p_request_id text, p_ip text, p_user_agent_hash text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
  IF p_action NOT LIKE 'auth.%' THEN
    RAISE EXCEPTION 'record_auth_event accepts auth.* actions only' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.audit_events (realm, school_id, actor_type, actor_id, actor_label, action, outcome, reason, request_id, ip, user_agent_hash)
  VALUES ('auth', p_school_id, 'user', p_actor_id, left(p_actor_label, 120), p_action, p_outcome::public.audit_outcome,
          left(p_reason, 500), left(p_request_id, 64), p_ip::inet, left(p_user_agent_hash, 64));
END $$;

-- ------------------------------------------- 8. ownership and EXECUTE grants
-- Grants first, while the migrator still owns the functions: a grant or revoke by a
-- non-owner is a silent no-op. ALTER OWNER then carries the ACL over to the new owner.
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA auth, stats, audit FROM PUBLIC;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA auth TO acharya_app;
GRANT EXECUTE ON FUNCTION stats.school_counts() TO acharya_platform;
GRANT EXECUTE ON FUNCTION audit.verify_chains() TO acharya_platform;
GRANT EXECUTE ON FUNCTION audit.record_auth_event(text, text, text, uuid, uuid, text, text, text, text) TO acharya_app;
-- Helpers used inside definer functions and triggers.
GRANT EXECUTE ON FUNCTION audit.event_payload(public.audit_events), audit.genesis(text) TO acharya_definer_audit;

ALTER FUNCTION auth.login_lookup(text)                          OWNER TO acharya_definer_auth;
ALTER FUNCTION auth.record_login_failure(uuid, integer, integer) OWNER TO acharya_definer_auth;
ALTER FUNCTION auth.record_login_success(uuid)                  OWNER TO acharya_definer_auth;
ALTER FUNCTION auth.memberships_for_user(uuid)                  OWNER TO acharya_definer_auth;
ALTER FUNCTION auth.find_or_create_user(text, text, text)       OWNER TO acharya_definer_auth;
ALTER FUNCTION auth.invitation_lookup(bytea)                    OWNER TO acharya_definer_auth;
ALTER FUNCTION auth.password_hashes(uuid)                       OWNER TO acharya_definer_auth;
ALTER FUNCTION auth.reset_password(uuid, text)                  OWNER TO acharya_definer_auth;
ALTER FUNCTION stats.school_counts()                            OWNER TO acharya_definer_stats;
ALTER FUNCTION audit.chain_event()                              OWNER TO acharya_definer_audit;
ALTER FUNCTION audit.verify_chains()                            OWNER TO acharya_definer_audit;
ALTER FUNCTION audit.record_auth_event(text, text, text, uuid, uuid, text, text, text, text) OWNER TO acharya_definer_audit;

-- Ownership is transferred; the definer roles no longer need to create objects.
REVOKE CREATE ON SCHEMA auth  FROM acharya_definer_auth;
REVOKE CREATE ON SCHEMA stats FROM acharya_definer_stats;
REVOKE CREATE ON SCHEMA audit FROM acharya_definer_audit;
