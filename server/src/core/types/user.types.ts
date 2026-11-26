export type UserRole =
  | 'SUPER_ADMIN'
  | 'TENANT_OWNER'
  | 'TENANT_ADMIN'
  | 'TENANT_TECH'
  | 'TENANT_MARKETING';

export interface UserRestrictions {
  allowedApps?: string[];
  allowedTabs?: string[];
  dailySendLimit?: number;
}

export type ClientPlatform = 'web' | 'mobile';

export interface IUserSession {
  platform: ClientPlatform;
  deviceId?: string;
  deviceName?: string;
  fcmToken?: string;
  refreshTokenHash: string;
  lastActiveAt: Date;
}

export interface IUser {
  id: string;
  tenantId: string;
  email: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  assignedApplications?: string[];
  restrictions?: UserRestrictions;
  isActive: boolean;
  sessions?: IUserSession[];
  createdAt: Date;
  updatedAt: Date;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export interface AuthUserPayload {
  userId: string;
  tenantId: string;
  tenantSlug?: string;
  dbName?: string;
  email: string;
  role: UserRole;
  firstName?: string;
  lastName?: string;
  assignedApplications?: string[];
  restrictions?: UserRestrictions;
}

/**
 * Resolves the permitted application IDs for the authenticated user.
 * Returns `undefined` when unrestricted across the tenant/platform.
 */
export function resolveAllowedAppIds(user?: AuthUserPayload): string[] | undefined {
  if (!user || user.role === 'SUPER_ADMIN') {
    return undefined;
  }
  if (user.role === 'TENANT_MARKETING') {
    return user.restrictions?.allowedApps ?? user.assignedApplications ?? [];
  }
  if (user.assignedApplications && user.assignedApplications.length > 0) {
    return user.assignedApplications;
  }
  return undefined;
}
