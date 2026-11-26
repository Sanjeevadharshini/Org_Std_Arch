import { api } from './api';
import type { ApiResponse, PaginationMeta } from '../types/api.types';
import type {
  Tenant,
  TenantStatus,
  KeywordCheckResult,
  CreateTenantPayload,
  UpdateTenantPayload,
  CreateTenantResponse
} from '../types/tenant.types';

export const tenantService = {
  async checkKeyword(keyword: string): Promise<KeywordCheckResult> {
    const res = await api.get<ApiResponse<KeywordCheckResult>>('/v1/tenants/check-keyword', {
      params: { keyword }
    });
    return res.data.data;
  },

  async getTenantStats(): Promise<{
    total: number;
    active: number;
    inactive: number;
    metaConfigured: number;
  }> {
    const res = await api.get<
      ApiResponse<{
        total: number;
        active: number;
        inactive: number;
        metaConfigured: number;
      }>
    >('/v1/tenants/stats');
    return res.data.data;
  },

  async getTenants(
    params: { page?: number; limit?: number; search?: string; status?: string } = {}
  ): Promise<{
    items: Tenant[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const res = await api.get<ApiResponse<Tenant[], PaginationMeta>>('/v1/tenants', { params });
    const { data, meta } = res.data;
    return {
      items: data,
      total: meta.total,
      page: meta.page,
      limit: meta.limit,
      totalPages: meta.totalPages
    };
  },

  async createTenant(payload: CreateTenantPayload): Promise<CreateTenantResponse> {
    const res = await api.post<ApiResponse<CreateTenantResponse>>('/v1/tenants', payload);
    return res.data.data;
  },

  async updateTenant(id: string, payload: UpdateTenantPayload): Promise<Tenant> {
    const res = await api.patch<ApiResponse<Tenant>>(`/v1/tenants/${id}`, payload);
    return res.data.data;
  },

  async updateTenantStatus(id: string, status: TenantStatus): Promise<Tenant> {
    const res = await api.patch<ApiResponse<Tenant>>(`/v1/tenants/${id}/status`, { status });
    return res.data.data;
  },

  async deleteTenant(id: string): Promise<void> {
    await api.delete<ApiResponse<unknown>>(`/v1/tenants/${id}`);
  }
};
