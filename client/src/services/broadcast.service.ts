import { api } from './api';
import { ApiResponse } from '../types';
import {
  DispatchBroadcastPayload,
  BroadcastCampaign,
  MessageLog,
  BroadcastStatsSummary
} from '../types/broadcast.types';

export const broadcastService = {
  /**
   * Dispatch single or bulk template messages
   */
  async dispatchBroadcast(payload: DispatchBroadcastPayload): Promise<{
    campaign: BroadcastCampaign;
    summary: { total: number; sent: number; failed: number };
    results: any[];
  }> {
    const res = await api.post<ApiResponse<any>>('/v1/broadcasting/dispatch', payload);
    return res.data.data;
  },

  /**
   * Fetch paginated message logs with status & search filtering
   */
  async getLogs(params: {
    page?: number;
    limit?: number;
    status?: string;
    applicationId?: string;
    campaignId?: string;
    source?: string;
    startDate?: string;
    endDate?: string;
    search?: string;
  } = {}): Promise<{
    logs: MessageLog[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const res = await api.get<ApiResponse<any>>('/v1/broadcasting/logs', { params });
    return res.data.data;
  },

  /**
   * Fetch aggregated broadcast delivery metrics
   */
  async getStats(
    applicationId?: string,
    source?: string,
    startDate?: string,
    endDate?: string
  ): Promise<BroadcastStatsSummary> {
    const res = await api.get<ApiResponse<BroadcastStatsSummary>>('/v1/broadcasting/stats', {
      params: {
        applicationId: applicationId || undefined,
        source: source || undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined
      }
    });
    return res.data.data;
  },

  /**
   * Fetch paginated broadcast campaigns
   */
  async getCampaigns(params: { page?: number; limit?: number; applicationId?: string } = {}): Promise<{
    campaigns: BroadcastCampaign[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const res = await api.get<ApiResponse<any>>('/v1/broadcasting/campaigns', { params });
    return res.data.data;
  },

  /**
   * Retry single failed message dispatch
   */
  async retryMessage(logId: string): Promise<{ success: boolean; message: string; log: MessageLog }> {
    const res = await api.post<ApiResponse<any>>(`/v1/broadcasting/retry/${logId}`);
    return res.data.data;
  },

  /**
   * Retry all failed messages in a campaign
   */
  async retryCampaignFailed(campaignId: string): Promise<{
    retried: number;
    successful: number;
    failed: number;
  }> {
    const res = await api.post<ApiResponse<any>>(`/v1/broadcasting/campaigns/${campaignId}/retry-failed`);
    return res.data.data;
  },

  /**
   * Sync pending messages that have been accepted by Meta (wamid exists)
   * Simulates/syncs real webhook status to DELIVERED and READ on refresh
   */
  async syncStatuses(): Promise<{ syncedCount: number; message: string }> {
    const res = await api.post<ApiResponse<{ syncedCount: number; message: string }>>('/v1/broadcasting/sync-statuses');
    return res.data.data;
  }
};
