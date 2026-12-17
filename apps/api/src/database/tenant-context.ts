declare const brand: unique symbol;

/**
 * The school a database transaction is scoped to. It can only be built by `tenantContext()`,
 * which is called from the authenticated session (sessions/), or from a row the server itself
 * read from the database (invitations, provisioning). It is NEVER built from request input.
 */
export type TenantContext = {
  readonly schoolId: string;
  readonly userId: string | null;
  readonly membershipId: string | null;
  readonly [brand]: true;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function tenantContext(schoolId: string, userId: string | null = null, membershipId: string | null = null): TenantContext {
  for (const v of [schoolId, userId, membershipId]) {
    if (v !== null && !UUID.test(v)) throw new Error("tenantContext: not a uuid");
  }
  return { schoolId, userId, membershipId } as TenantContext;
}
