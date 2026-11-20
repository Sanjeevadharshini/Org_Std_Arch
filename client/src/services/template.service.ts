import { api } from './api';
import type { ApiResponse } from '../types/api.types';
import type {
  Template,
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
    templates: Template[];
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  }> {
    const res = await api.get<ApiResponse<Template[]>>('/v1/templates', { params });
    const meta = res.data.meta;

    return {
      templates: res.data.data,
      page: meta?.page ?? 1,
      limit: meta?.limit ?? 20,
      total: meta?.total ?? res.data.data.length,
      totalPages: meta?.totalPages ?? 1
    };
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
