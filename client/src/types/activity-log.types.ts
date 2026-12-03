export type ActivityLogLevel = 'INFO' | 'WARN' | 'ERROR';

export type ActivityLogStage =
  | 'API_DISPATCH'
  | 'META_API'
  | 'META_WEBHOOK'
  | 'BOT_RUNTIME'
  | 'APP_CALLBACK'
  | 'TEMPLATE_SYNC'
  | 'META_HEALTH'
  | 'PING_TEST'
  | 'BROADCAST';

export interface ActivityLogItem {
  _id: string;
  tenantId: string;
  requestId?: string;
  level: ActivityLogLevel;
  stage: ActivityLogStage;
  applicationId?: string;
  applicationName?: string;
  phone?: string;
  templateName?: string;
  wamid?: string;
  event: string;
  message: string;
  latencyMs?: number;
  httpStatus?: number;
  code?: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface ActivityLogQuery {
  page?: number;
  limit?: number;
  level?: string;
  stage?: string;
  applicationId?: string;
  search?: string;
  startDate?: string;
  endDate?: string;
}

export interface ActivityLogStats {
  total: number;
  info: number;
  warn: number;
  error: number;
}
