export type MessageStatus = 'QUEUED' | 'SENT' | 'DELIVERED' | 'READ' | 'FAILED';

export interface MessageLogItem {
  _id: string;
  tenantId: string;
  direction?: 'OUTBOUND' | 'INBOUND';
  messageType?: string;
  textBody?: string;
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
  startDate?: string;
  endDate?: string;
  search?: string;
}

export interface ConversationMessage extends MessageLogItem {
  templatePreview: {
    category?: string;
    language?: string;
    headerFormat?: string;
    headerText?: string;
    bodyText?: string;
    footerText?: string;
    buttons?: Array<{ type: string; text: string }>;
  } | null;
}

export interface CustomerConversation {
  phone: string;
  contactName: string | null;
  totalMessages: number;
  hasMoreOlder: boolean;
  oldestCursor: string | null;
  latestCursor: string | null;
  lastActivityAt: string | null;
  messages: ConversationMessage[];
}
