import { api } from './api';
import type { ApiResponse } from '../types/api.types';
import type {
  BotFlow,
  BotFlowQueryParams,
  CreateBotFlowPayload,
  UpdateBotFlowPayload,
  PaginatedBotFlowsResponse
} from '../types/bot-flow.types';

export const botFlowService = {
  /**
   * Fetch paginated list of bot flows with optional filters
   */
  async getBotFlows(params?: BotFlowQueryParams): Promise<PaginatedBotFlowsResponse> {
    const res = await api.get<ApiResponse<BotFlow[]>>('/v1/bot-flows', { params });
    const meta = res.data.meta;

    return {
      flows: res.data.data || [],
      page: meta?.page ?? 1,
      limit: meta?.limit ?? 10,
      total: meta?.total ?? (res.data.data ? res.data.data.length : 0),
      totalPages: meta?.totalPages ?? 1
    };
  },

  /**
   * Fetch a single bot flow by ID or flowId
   */
  async getBotFlowById(id: string): Promise<BotFlow> {
    const res = await api.get<ApiResponse<BotFlow>>(`/v1/bot-flows/${encodeURIComponent(id)}`);
    return res.data.data;
  },

  /**
   * Create a new bot flow
   */
  async createBotFlow(payload: CreateBotFlowPayload): Promise<BotFlow> {
    const res = await api.post<ApiResponse<BotFlow>>('/v1/bot-flows', payload);
    return res.data.data;
  },

  /**
   * Update an existing bot flow (including active/inactive status toggle)
   */
  async updateBotFlow(id: string, payload: UpdateBotFlowPayload): Promise<BotFlow> {
    const res = await api.put<ApiResponse<BotFlow>>(`/v1/bot-flows/${encodeURIComponent(id)}`, payload);
    return res.data.data;
  },

  /**
   * Delete a bot flow (soft delete)
   */
  async deleteBotFlow(id: string): Promise<void> {
    await api.delete<ApiResponse<{ message: string }>>(`/v1/bot-flows/${encodeURIComponent(id)}`);
  }
};
