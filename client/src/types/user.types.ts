export type UserRole = 'SUPER_ADMIN' | 'TENANT_ADMIN' | 'USER';

export interface User {
  _id: string;
  tenantId: string;
  email: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  assignedApplications: string[];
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
}

export interface UpdateUserPayload {
  firstName?: string;
  lastName?: string;
  role?: UserRole;
  assignedApplications?: string[];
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
