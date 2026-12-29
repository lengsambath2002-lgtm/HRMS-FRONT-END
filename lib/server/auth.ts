import 'server-only';
import { sql } from './db';
import { env } from './env';
import { verifyToken } from './jwt';
import { deny, type Role } from './access-policy';
import { forbidden, unauthorized } from './http';

/**
 * The signed-in user, as JwtTokenFilter + LocalAuthService.loadPrincipal built it.
 * orgId is the company every query must be limited to (rule 1 in .team/PROJECT.md).
 */
export interface Principal {
  loginId: string;
  orgId: string;
  /** users.id, null for an auth account that has no employee row yet */
  userId: number | null;
  roles: Set<Role>;
  companyRoleId: number | null;
  fullName: string | null;
  email: string | null;
  platformAdmin: boolean;
}

const BASE_ORDER: Role[] = ['HR_ADMIN', 'CEO', 'MANAGER_ADMIN'];

function baseRole(roles: Set<Role>): Role {
  return BASE_ORDER.find((r) => roles.has(r)) ?? 'USER';
}

/** loadPrincipal: the account must exist, be approved and enabled, and its company active. */
async function loadPrincipal(
  loginId: string,
  orgId: string,
  issuedAt: Date
): Promise<Principal | null> {
  if (!loginId || !orgId) return null;

  const [org] = await sql`select status from organization where id = ${orgId}`;
  if (org && org.status != null && org.status !== 'ACTIVE') return null;

  const [user] = await sql`
    select u.id, u.full_name, u.email, u.company_role_id,
           coalesce(array_agg(r.role) filter (where r.role is not null), '{}') as roles
    from users u left join user_roles r on r.user_id = u.id
    where u.login_id = ${loginId} and u.organization_id = ${orgId}
    group by u.id`;
  const [account] = await sql`
    select enabled, request_status, platform_admin, full_name, email
    from auth_account where user_id = ${loginId} and org_id = ${orgId}`;

  let platformAdmin = false;
  if (account) {
    if (!account.enabled || account.requestStatus !== 'Y') return null;
    platformAdmin = !!account.platformAdmin;
    const maxAge = env.platformSessionHours * 3600 * 1000;
    if (platformAdmin && Date.now() - issuedAt.getTime() > maxAge) return null;
  } else if (!user) {
    return null;
  }

  return {
    loginId,
    orgId,
    userId: user?.id ?? null,
    roles: new Set<Role>((user?.roles ?? []) as Role[]),
    companyRoleId: user?.companyRoleId ?? null,
    fullName: user?.fullName ?? account?.fullName ?? null,
    email: user?.email ?? account?.email ?? null,
    platformAdmin
  };
}

/**
 * Company-role permissions (RoleService.permissionsOf): the user's own company role, else the
 * company's system role for their base role. Null when there is no employee row or no role.
 */
export async function permissionsOf(p: Principal): Promise<Set<string> | null> {
  if (p.userId == null) return null;
  let rows = await companyRolePermissions(p);
  if (rows.length === 0) {
    // RoleService.ensureDefaultRoles: a company without system roles gets them on first use.
    const { ensureDefaultRoles } = await import('./core/role-service');
    await ensureDefaultRoles(p.orgId);
    rows = await companyRolePermissions(p);
  }
  if (rows.length === 0) return null;
  return new Set(rows.map((r) => r.permission).filter(Boolean));
}

async function companyRolePermissions(p: Principal) {
  return p.companyRoleId
    ? await sql`
        select crp.permission from company_role cr
        left join company_role_permission crp on crp.company_role_id = cr.id
        where cr.id = ${p.companyRoleId} and cr.org_id = ${p.orgId}`
    : await sql`
        select crp.permission from company_role cr
        left join company_role_permission crp on crp.company_role_id = cr.id
        where cr.id = (select id from company_role
                       where org_id = ${p.orgId} and base_role = ${baseRole(
                         p.roles
                       )} and is_system
                       order by id limit 1)`;
}

/**
 * Authenticates the request and applies the admin/team allow-list.
 * Throws 401 (no/invalid session) or 403 (refused by the policy).
 */
export async function authenticate(
  req: Request,
  path: string
): Promise<Principal> {
  const header = req.headers.get('authorization');
  if (!header?.startsWith('Bearer ')) throw unauthorized('Sign in first.');
  const claims = await verifyToken(header.substring(7));
  const principal =
    claims &&
    (await loadPrincipal(claims.username, claims.useInttId, claims.issuedAt));
  if (!principal) throw unauthorized('Session expired. Please sign in again.');

  const refused = await deny(path, principal.roles, () =>
    permissionsOf(principal)
  );
  if (refused) throw forbidden(refused);
  return principal;
}

export const isHrAdmin = (p: Principal) => p.roles.has('HR_ADMIN');
