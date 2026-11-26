import { api } from './api';
import type { ApiResponse } from '../types/api.types';
import type { MetaHealth, UpdateMetaConfigPayload } from '../types/meta-health.types';

export const metaHealthService = {
  async getHealth(): Promise<MetaHealth> {
    const res = await api.get<ApiResponse<MetaHealth>>('/v1/meta-health');
    return res.data.data;
  },

  async syncWithMeta(): Promise<{ health: MetaHealth; message: string }> {
    const res = await api.post<ApiResponse<MetaHealth>>('/v1/meta-health/sync');
    return {
      health: res.data.data,
      message: (res.data.meta as any)?.message || 'Meta account health synchronized successfully.'
    };
  },

  async updateConfig(payload: UpdateMetaConfigPayload): Promise<MetaHealth> {
    const res = await api.patch<ApiResponse<MetaHealth>>('/v1/meta-health/config', payload);
    return res.data.data;
  }
};
