import { api } from './api';
import type { ApiResponse } from '../types/api.types';
import type { MessageLogItem, MessageLogQuery, MessageLogStats } from '../types/message.types';

export const messageService = {
  async getLogs(query: MessageLogQuery = {}): Promise<{
    items: MessageLogItem[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const res = await api.get<ApiResponse<MessageLogItem[]>>('/v1/messages/logs', { params: query });
    if (!res.data.meta) {
      throw new Error('Missing pagination metadata from /v1/messages/logs response.');
    }

    return {
      items: res.data.data,
      total: res.data.meta.total,
      page: res.data.meta.page,
      limit: res.data.meta.limit,
      totalPages: res.data.meta.totalPages
    };
  },

  async getStats(params: { applicationId?: string; source?: string } = {}): Promise<MessageLogStats> {
    const res = await api.get<ApiResponse<MessageLogStats>>('/v1/messages/stats', { params });
    return res.data.data;
  },

  async retryMessage(id: string): Promise<{ success: boolean; message: string; log: MessageLogItem }> {
    const res = await api.post<ApiResponse<{ success: boolean; message: string; log: MessageLogItem }>>(
      `/v1/messages/${encodeURIComponent(id)}/retry`
    );
    return res.data.data;
  }
};
