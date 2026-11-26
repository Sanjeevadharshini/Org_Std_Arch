import { api } from './api';
import type { ApiResponse } from '../types/api.types';
import type { MetaHealth, UpdateMetaConfigPayload } from '../types/meta-health.types';

export interface MetaSyncResponse {
  health: MetaHealth;
  message: string;
  success: boolean;
}

export const metaHealthService = {
  async getHealth(): Promise<MetaHealth | null> {
    const res = await api.get<ApiResponse<MetaHealth | null>>('/v1/meta-health');
    return res.data.data;
  },

  async syncWithMeta(): Promise<MetaSyncResponse> {
    const res = await api.post<ApiResponse<MetaSyncResponse>>('/v1/meta-health/sync');
    return res.data.data;
  },

  async updateConfig(payload: UpdateMetaConfigPayload): Promise<MetaHealth> {
    const res = await api.patch<ApiResponse<MetaHealth>>('/v1/meta-health/config', payload);
    return res.data.data;
  }
};
