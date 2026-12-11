import { randomBytes, randomUUID } from "node:crypto";
import { connect, inTenant } from "./pg";

export interface SchoolFixture {
  schoolId: string;
  ownerUserId: string;
  teacherUserId: string;
  ownerMembershipId: string;
  teacherMembershipId: string;
  ownerRoleId: string;
  teacherRoleId: string;
}

/**
 * Two schools with at least one row in EVERY school-owned table, written through the same
 * database roles the API uses (platform role for the registry, school role + tenant context
 * for school data). The isolation suite fails if a school-owned table has no fixture rows.
 */
export async function twoSchools(): Promise<{ A: SchoolFixture; B: SchoolFixture }> {
  const tag = randomBytes(3).toString("hex");
  return { A: await oneSchool(`A${tag}`), B: await oneSchool(`B${tag}`) };
}

async function oneSchool(tag: string): Promise<SchoolFixture> {
  const platform = await connect("platform");
  const app = await connect("app");
  try {
    const schoolId = (
      await platform.query(
        `INSERT INTO schools (code, name, board, city, state, contact_name, contact_email, contact_phone, status)
         VALUES ($1, $2, 'cbse', 'Hyderabad', 'Telangana', 'Owner', $3, '+919000000001', 'active') RETURNING id`,
        [`T-${tag}`, `Test School ${tag}`, `owner-${tag}@example.test`],
      )
    ).rows[0].id as string;
    const plan = (await platform.query(`SELECT id FROM plan_versions WHERE plan_id = 'basic' LIMIT 1`)).rows[0].id;
    await platform.query(
      `INSERT INTO school_subscriptions (school_id, plan_version_id, status, billing_cycle, current_period_start, current_period_end, amount_paise)
       VALUES ($1, $2, 'active', 'annual', current_date, current_date + 365, 6000000)`,
      [schoolId, plan],
    );
    await platform.query(
      `INSERT INTO school_registrations (application_no, school_name, board, city, state, contact_name, contact_role, contact_email, contact_phone,
         students_estimate, requested_plan_id, consent_at, status_token_hash, status, school_id, provisioning_state)
       VALUES ($1, $2, 'cbse', 'Hyderabad', 'Telangana', 'Owner', 'Principal', $3, '+919000000001', 100, 'basic', now(), $4, 'approved', $5, 'completed')`,
      [`REG-${tag}`, `Test School ${tag}`, `owner-${tag}@example.test`, randomBytes(32), schoolId],
    );
    await platform.query(`INSERT INTO audit_events (realm, school_id, actor_type, actor_label, action, outcome) VALUES ('platform', $1, 'system', 'fixture', 'fixture.platform', 'success')`, [
      schoolId,
    ]);

    const ids = await inTenant(
      app,
      schoolId,
      async () => {
        await app.query(`INSERT INTO school_settings (school_id, address, phone) VALUES ($1, 'Road 1', '+919000000002')`, [schoolId]);
        await app.query(`INSERT INTO campuses (school_id, name, city, is_primary) VALUES ($1, 'Main', 'Hyderabad', true)`, [schoolId]);
        await app.query(`INSERT INTO academic_years (school_id, name, starts_on, ends_on, is_current) VALUES ($1, '2026-27', '2026-04-01', '2027-03-31', true)`, [schoolId]);
        const ownerRoleId = (await app.query(`INSERT INTO roles (school_id, key, name, is_system) VALUES ($1, 'super_admin', 'Owner', true) RETURNING id`, [schoolId])).rows[0].id;
        const teacherRoleId = (await app.query(`INSERT INTO roles (school_id, key, name, is_system) VALUES ($1, 'teacher', 'Teacher', true) RETURNING id`, [schoolId])).rows[0].id;
        await app.query(`INSERT INTO role_permissions (school_id, role_id, permission_key) SELECT $1, $2, key FROM permissions WHERE scope = 'school'`, [schoolId, ownerRoleId]);
        await app.query(`INSERT INTO role_permissions (school_id, role_id, permission_key) VALUES ($1, $2, 'ai.use')`, [schoolId, teacherRoleId]);
        const ownerUserId = (await app.query(`SELECT auth.find_or_create_user($1, NULL, 'Owner ' || $2) AS id`, [`owner-${tag}@example.test`, tag])).rows[0].id;
        const teacherUserId = (await app.query(`SELECT auth.find_or_create_user($1, NULL, 'Teacher ' || $2) AS id`, [`teacher-${tag}@example.test`, tag])).rows[0].id;
        const ownerMembershipId = (await app.query(`INSERT INTO school_memberships (school_id, user_id, status) VALUES ($1, $2, 'active') RETURNING id`, [schoolId, ownerUserId])).rows[0].id;
        const teacherMembershipId = (await app.query(`INSERT INTO school_memberships (school_id, user_id, status) VALUES ($1, $2, 'active') RETURNING id`, [schoolId, teacherUserId])).rows[0].id;
        await app.query(`INSERT INTO membership_roles (school_id, membership_id, role_id) VALUES ($1, $2, $3), ($1, $4, $5)`, [schoolId, ownerMembershipId, ownerRoleId, teacherMembershipId, teacherRoleId]);
        await app.query(`INSERT INTO invitations (school_id, membership_id, token_hash, expires_at) VALUES ($1, $2, $3, now() + interval '1 day')`, [schoolId, teacherMembershipId, randomBytes(32)]);
        // Tickets are raised by the school; the platform may only read and update them.
        await app.query(`INSERT INTO support_tickets (ticket_no, school_id, subject, category) VALUES ($1, $2, 'Fixture ticket', 'technical')`, [`TCK-${tag}`, schoolId]);
        await app.query(`INSERT INTO audit_events (realm, school_id, actor_type, actor_label, action, outcome) VALUES ('school', $1, 'system', 'fixture', 'fixture.school', 'success')`, [schoolId]);
        return { ownerRoleId, teacherRoleId, ownerUserId, teacherUserId, ownerMembershipId, teacherMembershipId };
      },
      null,
      true,
    );
    // Credentials are per user (no school_id) and only visible to that user's own context.
    for (const userId of [ids.ownerUserId, ids.teacherUserId]) {
      await inTenant(app, schoolId, () => app.query(`INSERT INTO user_credentials (user_id, password_hash) VALUES ($1, 'fixture-not-a-real-hash')`, [userId]), userId, true);
    }
    return { schoolId, ...ids };
  } finally {
    await platform.end();
    await app.end();
  }
}

export const uuid = () => randomUUID();
