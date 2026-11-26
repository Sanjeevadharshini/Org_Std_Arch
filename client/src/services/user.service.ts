import { api } from './api';
import type { ApiResponse } from '../types/api.types';
import type {
  User,
  CreateUserPayload,
  UpdateUserPayload,
  UserQueryParams,
  PaginatedUsersResponse
} from '../types/user.types';

export const userService = {
  async getUsers(params: UserQueryParams = {}): Promise<PaginatedUsersResponse> {
    const res = await api.get<ApiResponse<User[]>>('/v1/users', { params });
    return {
      items: res.data.data || [],
      total: res.data.meta?.total ?? (res.data.data ? res.data.data.length : 0),
      page: res.data.meta?.page ?? 1,
      limit: res.data.meta?.limit ?? 10,
      totalPages: res.data.meta?.totalPages ?? 1
    };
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

  async deleteUser(id: string): Promise<void> {
    await api.delete<ApiResponse<unknown>>(`/v1/users/${id}`);
  }
};
