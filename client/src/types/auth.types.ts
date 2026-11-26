export interface LoginPayload {
  email: string;
  password: string;
  tenantSlug?: string;
}

export interface ChangePasswordPayload {
  currentPassword: string;
  newPassword: string;
}

export interface UserRestrictions {
  allowedApps?: string[];
  allowedTabs?: string[];
  dailySendLimit?: number;
}

export interface AuthUser {
  userId: string;
  tenantId: string;
  tenantSlug?: string;
  dbName?: string;
  email: string;
  role: string;
  firstName?: string;
  lastName?: string;
  assignedApplications?: string[];
  restrictions?: UserRestrictions;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export interface LoginResponse {
  user: AuthUser;
  tokens: AuthTokens;
}
