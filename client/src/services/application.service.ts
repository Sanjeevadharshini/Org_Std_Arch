import { api } from './api';
import type { ApiResponse } from '../types/api.types';
import type {
  Application,
  ApplicationStats,
  CreateApplicationPayload,
  UpdateApplicationPayload,
  ApplicationFilterQuery,
  PingResult
} from '../types/application.types';

export const applicationService = {
  async getApplications(query: ApplicationFilterQuery = {}): Promise<{
    items: Application[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const res = await api.get<ApiResponse<Application[]>>('/v1/applications', { params: query });
    if (!res.data.meta) {
      throw new Error('Missing pagination metadata from /v1/applications response.');
    }
    return {
      items: res.data.data,
      total: res.data.meta.total,
      page: res.data.meta.page,
      limit: res.data.meta.limit,
      totalPages: res.data.meta.totalPages
    };
  },

  async getApplicationStats(): Promise<ApplicationStats> {
    const res = await api.get<ApiResponse<ApplicationStats>>('/v1/applications/stats');
    return res.data.data;
  },

  async getApplicationById(id: string): Promise<Application> {
    const res = await api.get<ApiResponse<Application>>(`/v1/applications/${id}`);
    return res.data.data;
  },

  async createApplication(payload: CreateApplicationPayload): Promise<Application> {
    const res = await api.post<ApiResponse<Application>>('/v1/applications', payload);
    return res.data.data;
  },

  async updateApplication(id: string, payload: UpdateApplicationPayload): Promise<Application> {
    const res = await api.patch<ApiResponse<Application>>(`/v1/applications/${id}`, payload);
    return res.data.data;
  },

  async regenerateApiKey(id: string): Promise<{ apiKey: string }> {
    const res = await api.post<ApiResponse<{ apiKey: string }>>(`/v1/applications/${id}/regenerate-key`);
    return res.data.data;
  },

  async regenerateWebhookSecret(id: string): Promise<{ webhookSecret: string }> {
    const res = await api.post<ApiResponse<{ webhookSecret: string }>>(`/v1/applications/${id}/regenerate-secret`);
    return res.data.data;
  },

  async pingTest(id: string, callbackUrl?: string): Promise<PingResult> {
    const res = await api.post<ApiResponse<PingResult>>(`/v1/applications/${id}/ping`, { callbackUrl });
    return res.data.data;
  },

  async deleteApplication(id: string): Promise<void> {
    await api.delete<ApiResponse<unknown>>(`/v1/applications/${id}`);
  }
};
