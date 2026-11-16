export type ApplicationEvent = 
  | 'messages.sent'
  | 'messages.delivered'
  | 'messages.read'
  | 'messages.failed'
  | 'bot.reply';

export interface IApplication {
  id?: string;
  tenantId: string;
  name: string;
  appId: string;
  apiKey: string;
  webhookSecret: string;
  callbackUrl?: string;
  description?: string;
  subscribedEvents: ApplicationEvent[];
  isActive: boolean;
  rateLimitPerMinute: number;
  lastPingStatus?: 'success' | 'failed' | 'pending';
  lastPingAt?: Date;
  metadata?: Record<string, unknown>;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface CreateApplicationInput {
  name: string;
  callbackUrl?: string;
  description?: string;
  subscribedEvents?: ApplicationEvent[];
  rateLimitPerMinute?: number;
}

export interface UpdateApplicationInput {
  name?: string;
  callbackUrl?: string;
  description?: string;
  subscribedEvents?: ApplicationEvent[];
  isActive?: boolean;
  rateLimitPerMinute?: number;
}

export interface ApplicationFilter {
  search?: string;
  isActive?: boolean;
}
