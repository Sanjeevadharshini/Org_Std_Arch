import { api } from './api';
import type { ApiResponse, PaginationMeta } from '../types/api.types';
import type {
  User,
  CreateUserPayload,
  UpdateUserPayload,
  UserQueryParams,
  PaginatedUsersResponse
} from '../types/user.types';

export const userService = {
  async getUsers(params: UserQueryParams = {}): Promise<PaginatedUsersResponse> {
    const res = await api.get<ApiResponse<User[], PaginationMeta>>('/v1/users', { params });
    const { data, meta } = res.data;
    return {
      items: data,
      total: meta.total,
      page: meta.page,
      limit: meta.limit,
      totalPages: meta.totalPages
    };
  },

  async getUserStats(): Promise<{
    total: number;
    active: number;
    inactive: number;
    superAdmins: number;
    ownersAndAdmins: number;
    techUsers: number;
    marketingUsers: number;
  }> {
    const res = await api.get<
      ApiResponse<{
        total: number;
        active: number;
        inactive: number;
        superAdmins: number;
        ownersAndAdmins: number;
        techUsers: number;
        marketingUsers: number;
      }>
    >('/v1/users/stats');
    return res.data.data;
  },

  async getUserById(id: string): Promise<User> {
    const res = await api.get<ApiResponse<User>>(`/v1/users/${id}`);
    return res.data.data;
  },

  async createUser(payload: CreateUserPayload): Promise<User> {
    const res = await api.post<ApiResponse<User>>('/v1/users', payload);
    return res.data.data;
  },

  async updateUser(id: string, payload: UpdateUserPayload): Promise<User> {
    const res = await api.patch<ApiResponse<User>>(`/v1/users/${id}`, payload);
    return res.data.data;
  },

  async resetUserPassword(id: string, newPassword: string): Promise<void> {
    await api.post<ApiResponse<unknown>>(`/v1/users/${id}/reset-password`, { newPassword });
  },

  async deleteUser(id: string): Promise<void> {
    await api.delete<ApiResponse<unknown>>(`/v1/users/${id}`);
  }
};
