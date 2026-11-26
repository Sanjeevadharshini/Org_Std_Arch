/**
 * Application Roles
 * Strictly matches backend RBAC roles (server/src/core/types/user.types.ts)
 */
export const ROLES = {
  SUPER_ADMIN: 'SUPER_ADMIN',
  TENANT_OWNER: 'TENANT_OWNER',
  TENANT_ADMIN: 'TENANT_ADMIN',
  TENANT_TECH: 'TENANT_TECH',
  TENANT_MARKETING: 'TENANT_MARKETING'
} as const;

export type Role = (typeof ROLES)[keyof typeof ROLES];

export const ROLE_LABELS: Record<Role, string> = {
  SUPER_ADMIN: 'Platform Super Admin',
  TENANT_OWNER: 'Tenant Owner',
  TENANT_ADMIN: 'Tenant Admin',
  TENANT_TECH: 'Tenant Developer',
  TENANT_MARKETING: 'Tenant Marketing'
};
