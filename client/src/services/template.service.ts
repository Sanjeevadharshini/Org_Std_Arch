import { api } from './api';
import type { ApiResponse } from '../types/api.types';
import type {
  Template,
  TemplateStats,
  SendTemplatePayload,
  SendTemplateResult,
  SyncTemplatesResult
} from '../types/template.types';

export const templateService = {
  /**
   * Fetch paginated list of templates with optional filters
   */
  async getTemplates(params?: {
    page?: number;
    limit?: number;
    category?: string;
    status?: string;
    applicationId?: string;
    search?: string;
  }): Promise<{
    items: Template[];
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  }> {
    const res = await api.get<ApiResponse<Template[]>>('/v1/templates', { params });
    if (!res.data.meta) {
      throw new Error('Missing pagination metadata from /v1/templates response.');
    }

    return {
      items: res.data.data,
      page: res.data.meta.page,
      limit: res.data.meta.limit,
      total: res.data.meta.total,
      totalPages: res.data.meta.totalPages
    };
  },

  async getTemplateStats(): Promise<TemplateStats> {
    const res = await api.get<ApiResponse<TemplateStats>>('/v1/templates/stats');
    return res.data.data;
  },

  /**
   * Fetch a single template by name
   */
  async getTemplateByName(name: string): Promise<Template> {
    const res = await api.get<ApiResponse<Template>>(`/v1/templates/${encodeURIComponent(name)}`);
    return res.data.data;
  },

  /**
   * 1-Click Sync Templates with Meta Cloud API
   */
  async syncWithMeta(): Promise<SyncTemplatesResult> {
    const res = await api.post<ApiResponse<SyncTemplatesResult>>('/v1/templates/sync');
    return res.data.data;
  },

  /**
   * Dispatch a live test template message (Playground)
   */
  async testSendTemplate(payload: SendTemplatePayload): Promise<SendTemplateResult> {
    const res = await api.post<ApiResponse<SendTemplateResult>>('/v1/templates/test-send', payload);
    return res.data.data;
  }
};
