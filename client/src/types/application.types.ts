export type ApplicationEvent =
  | 'messages.sent'
  | 'messages.delivered'
  | 'messages.read'
  | 'messages.failed'
  | 'bot.reply';

export interface Application {
  _id: string;
  tenantId: string;
  name: string;
  appId: string;
  apiKey: string;
  webhookSecret: string;
  callbackUrl?: string;
  description?: string;
  subscribedEvents: ApplicationEvent[];
  templateKeywords?: string[];
  isActive: boolean;
  rateLimitPerMinute: number;
  lastPingStatus: 'success' | 'failed' | 'pending';
  lastPingAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateApplicationPayload {
  name: string;
  callbackUrl?: string;
  description?: string;
  subscribedEvents?: ApplicationEvent[];
  templateKeywords?: string[];
  rateLimitPerMinute?: number;
}

export interface UpdateApplicationPayload {
  name?: string;
  callbackUrl?: string;
  description?: string;
  subscribedEvents?: ApplicationEvent[];
  templateKeywords?: string[];
  isActive?: boolean;
  rateLimitPerMinute?: number;
}

export interface ApplicationFilterQuery {
  page?: number;
  limit?: number;
  search?: string;
  isActive?: boolean;
}

export interface PingResult {
  success: boolean;
  statusCode?: number;
  latencyMs: number;
  message: string;
  testedUrl: string;
}

export interface ApplicationStats {
  total: number;
  active: number;
  inactive: number;
  verified: number;
}
