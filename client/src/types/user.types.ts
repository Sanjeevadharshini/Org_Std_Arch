import type { UserRestrictions } from './auth.types';

export type UserRole =
  | 'SUPER_ADMIN'
  | 'TENANT_OWNER'
  | 'TENANT_ADMIN'
  | 'TENANT_TECH'
  | 'TENANT_MARKETING';

export type { UserRestrictions };

export interface User {
  _id: string;
  tenantId: string;
  email: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  assignedApplications: string[];
  restrictions?: UserRestrictions;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateUserPayload {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  assignedApplications: string[];
  restrictions?: UserRestrictions;
}

export interface UpdateUserPayload {
  firstName?: string;
  lastName?: string;
  role?: UserRole;
  assignedApplications?: string[];
  restrictions?: UserRestrictions;
  isActive?: boolean;
}

export interface UserQueryParams {
  page?: number;
  limit?: number;
  search?: string;
  role?: string;
  isActive?: boolean;
}

export interface PaginatedUsersResponse {
  items: User[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}
