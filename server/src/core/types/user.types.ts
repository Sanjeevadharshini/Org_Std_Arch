export type UserRole = 'SUPER_ADMIN' | 'TENANT_ADMIN' | 'USER';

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
  email: string;
  role: UserRole;
  firstName?: string;
  lastName?: string;
  assignedApplications?: string[];
}
