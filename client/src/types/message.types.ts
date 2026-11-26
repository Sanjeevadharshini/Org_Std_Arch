export type MessageStatus = 'QUEUED' | 'SENT' | 'DELIVERED' | 'READ' | 'FAILED';

export interface MessageLogItem {
  _id: string;
  tenantId: string;
  source?: string;
  sentByUserId?: string;
  campaignId?: string;
  campaignTitle?: string;
  applicationId: string;
  templateName: string;
  recipientPhone: string;
  recipientName?: string;
  variables?: Record<string, string>;
  headerType?: 'NONE' | 'TEXT' | 'IMAGE' | 'DOCUMENT' | 'VIDEO';
  headerContent?: string;
  wamid?: string;
  status: MessageStatus;
  failureReason?: string;
  retryCount: number;
  sentAt?: string;
  deliveredAt?: string;
  readAt?: string;
  failedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface MessageLogStats {
  total: number;
  sent: number;
  delivered: number;
  read: number;
  failed: number;
}

export interface MessageLogQuery {
  page?: number;
  limit?: number;
  status?: string;
  source?: string;
  applicationId?: string;
  search?: string;
}
