export type BroadcastStatus = 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'PARTIALLY_FAILED' | 'FAILED';

export type MessageDeliveryStatus = 'QUEUED' | 'SENT' | 'DELIVERED' | 'READ' | 'FAILED';

export type DispatchSource = 'BROADCAST' | 'PLAYGROUND' | 'API' | string;

export interface IBroadcastRecipientItem {
  phone: string;
  name?: string;
  variables?: Record<string, string>;
  headerMediaUrl?: string;
  headerText?: string;
  cardMediaUrls?: string[];
  buttonUrlParam?: string;
}

export interface IBroadcastCampaign {
  id?: string;
  _id?: string;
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
  createdAt: Date;
  updatedAt: Date;
}

export interface IMessageLog {
  id?: string;
  _id?: string;
  tenantId: string;
  direction?: 'OUTBOUND' | 'INBOUND';
  messageType?: string;
  textBody?: string;
  source?: DispatchSource;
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
  status: MessageDeliveryStatus;
  failureReason?: string;
  retryCount: number;
  sentAt?: Date;
  deliveredAt?: Date;
  readAt?: Date;
  failedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface DispatchBroadcastDTO {
  campaignTitle?: string;
  applicationId: string;
  templateName: string;
  language?: string;
  headerType?: 'NONE' | 'TEXT' | 'IMAGE' | 'DOCUMENT' | 'VIDEO';
  headerMediaUrl?: string;
  headerText?: string;
  carouselCardMediaUrls?: string[];
  buttonUrlParam?: string;
  recipients: IBroadcastRecipientItem[];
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
