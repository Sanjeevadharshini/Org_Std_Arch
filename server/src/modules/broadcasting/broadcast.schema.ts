import { Schema, model } from 'mongoose';
import { BaseTenantDocument } from '../../core/database/base-tenant.repository.js';
import { IBroadcastCampaign, IMessageLog } from './broadcast.types.js';

export interface BroadcastCampaignDocument
  extends BaseTenantDocument,
    Omit<IBroadcastCampaign, 'id' | '_id' | 'createdAt' | 'updatedAt' | 'tenantId'> {}

export interface MessageLogDocument
  extends BaseTenantDocument,
    Omit<IMessageLog, 'id' | '_id' | 'createdAt' | 'updatedAt' | 'tenantId'> {}

const broadcastCampaignSchema = new Schema<BroadcastCampaignDocument>(
  {
    tenantId: { type: String, required: true, index: true },
    campaignId: { type: String, required: true, trim: true, index: true },
    title: { type: String, required: true, trim: true },
    applicationId: { type: String, required: true, index: true },
    templateName: { type: String, required: true, trim: true, index: true },
    templateCategory: {
      type: String,
      enum: ['MARKETING', 'UTILITY', 'AUTHENTICATION'],
      default: 'UTILITY'
    },
    language: { type: String, default: 'en_US' },
    headerType: {
      type: String,
      enum: ['NONE', 'TEXT', 'IMAGE', 'DOCUMENT', 'VIDEO'],
      default: 'NONE'
    },
    headerContent: { type: String, trim: true },
    status: {
      type: String,
      enum: ['PENDING', 'IN_PROGRESS', 'COMPLETED', 'PARTIALLY_FAILED', 'FAILED'],
      default: 'PENDING',
      index: true
    },
    stats: {
      total: { type: Number, default: 0 },
      sent: { type: Number, default: 0 },
      delivered: { type: Number, default: 0 },
      read: { type: Number, default: 0 },
      failed: { type: Number, default: 0 }
    }
  },
  {
    timestamps: true,
    versionKey: false,
    autoCreate: false,
    autoIndex: false
  }
);

const messageLogSchema = new Schema<MessageLogDocument>(
  {
    tenantId: { type: String, required: true, index: true },
    direction: {
      type: String,
      enum: ['OUTBOUND', 'INBOUND'],
      default: 'OUTBOUND',
      index: true
    },
    messageType: { type: String, default: 'template', trim: true },
    textBody: { type: String, trim: true },
    source: { type: String, default: 'BROADCAST', index: true },
    sentByUserId: { type: String, trim: true, index: true },
    campaignId: { type: String, trim: true, index: true },
    campaignTitle: { type: String, trim: true },
    applicationId: { type: String, required: true, index: true },
    templateName: { type: String, required: true, trim: true, index: true },
    recipientPhone: { type: String, required: true, trim: true, index: true },
    recipientName: { type: String, trim: true },
    variables: { type: Schema.Types.Mixed, default: {} },
    headerType: {
      type: String,
      enum: ['NONE', 'TEXT', 'IMAGE', 'DOCUMENT', 'VIDEO'],
      default: 'NONE'
    },
    headerContent: { type: String, trim: true },
    wamid: { type: String, trim: true, index: true },
    status: {
      type: String,
      enum: ['QUEUED', 'SENT', 'DELIVERED', 'READ', 'FAILED'],
      default: 'QUEUED',
      index: true
    },
    failureReason: { type: String, trim: true },
    retryCount: { type: Number, default: 0 },
    sentAt: { type: Date },
    deliveredAt: { type: Date },
    readAt: { type: Date },
    failedAt: { type: Date }
  },
  {
    timestamps: true,
    versionKey: false,
    autoCreate: false,
    autoIndex: false
  }
);

// Compound indexes for fast query filtering & webhook/bot lookups
messageLogSchema.index({ tenantId: 1, status: 1, createdAt: -1 });
messageLogSchema.index({ tenantId: 1, applicationId: 1, createdAt: -1 });
messageLogSchema.index({ tenantId: 1, campaignId: 1, createdAt: -1 });
messageLogSchema.index({ recipientPhone: 1, direction: 1, createdAt: -1 });

export const BroadcastCampaignModel = model<BroadcastCampaignDocument>(
  'BroadcastCampaign',
  broadcastCampaignSchema,
  'broadcast_campaigns'
);

export const MessageLogModel = model<MessageLogDocument>(
  'MessageLog',
  messageLogSchema,
  'message_logs'
);
