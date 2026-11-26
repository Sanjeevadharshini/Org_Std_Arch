export type BroadcastStatus = 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'PARTIALLY_FAILED' | 'FAILED';

export type MessageDeliveryStatus = 'QUEUED' | 'SENT' | 'DELIVERED' | 'READ' | 'FAILED';

export interface BroadcastRecipientItem {
  phone: string;
  name?: string;
  variables?: Record<string, string>;
  headerMediaUrl?: string;
  headerText?: string;
  cardMediaUrls?: string[];
  buttonUrlParam?: string;
  isValid?: boolean;
  validationError?: string;
}

export interface BroadcastCampaign {
  _id: string;
  tenantId: string;
  campaignId: string;
  title: string;
  applicationId: string;
  templateName: string;
  templateCategory: 'MARKETING' | 'UTILITY' | 'AUTHENTICATION';
  language: string;
  headerType: 'NONE' | 'TEXT' | 'IMAGE' | 'DOCUMENT' | 'VIDEO';
  headerContent?: string;
  status: BroadcastStatus;
  stats: {
    total: number;
    sent: number;
    delivered: number;
    read: number;
    failed: number;
  };
  createdAt: string;
  updatedAt: string;
}

export interface MessageLog {
  _id: string;
  tenantId: string;
  source?: 'BROADCAST' | 'PLAYGROUND' | 'API' | string;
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
  status: MessageDeliveryStatus;
  failureReason?: string;
  retryCount: number;
  sentAt?: string;
  deliveredAt?: string;
  readAt?: string;
  failedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DispatchBroadcastPayload {
  campaignTitle?: string;
  applicationId: string;
  templateName: string;
  language?: string;
  headerType?: 'NONE' | 'TEXT' | 'IMAGE' | 'DOCUMENT' | 'VIDEO';
  headerMediaUrl?: string;
  headerText?: string;
  carouselCardMediaUrls?: string[];
  buttonUrlParam?: string;
  recipients: Array<{
    phone: string;
    name?: string;
    variables?: Record<string, string>;
    headerMediaUrl?: string;
    headerText?: string;
    cardMediaUrls?: string[];
    buttonUrlParam?: string;
  }>;
}

export interface BroadcastStatsSummary {
  totalMessages: number;
  sent: number;
  delivered: number;
  read: number;
  failed: number;
  deliveryRate: number;
  readRate: number;
}
