import { api } from './api';
import type { ApiResponse } from '../types/api.types';
import type {
  ActivityLogItem,
  ActivityLogQuery,
  ActivityLogStats
} from '../types/activity-log.types';

export const activityLogService = {
  async getLogs(query: ActivityLogQuery = {}): Promise<{
    items: ActivityLogItem[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const res = await api.get<
      ApiResponse<{
        items: ActivityLogItem[];
        total: number;
        page: number;
        limit: number;
        totalPages: number;
      }>
    >('/v1/activity-logs', { params: query });
    return res.data.data;
  },

  async getStats(params: Omit<ActivityLogQuery, 'page' | 'limit' | 'level'> = {}): Promise<ActivityLogStats> {
    const res = await api.get<ApiResponse<ActivityLogStats>>('/v1/activity-logs/stats', { params });
    return res.data.data;
  },

  async getTrace(requestId: string): Promise<ActivityLogItem[]> {
    const res = await api.get<ApiResponse<ActivityLogItem[]>>(
      `/v1/activity-logs/trace/${encodeURIComponent(requestId)}`
    );
    return res.data.data;
  }
};
