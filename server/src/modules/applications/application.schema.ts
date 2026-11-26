import { Schema, model } from 'mongoose';
import { BaseTenantDocument } from '../../core/database/base-tenant.repository.js';
import { IApplication } from './application.types.js';

export interface ApplicationDocument extends BaseTenantDocument, Omit<IApplication, 'id' | 'createdAt' | 'updatedAt' | 'tenantId'> {}

const applicationSchema = new Schema<ApplicationDocument>(
  {
    tenantId: { type: String, required: true, index: true },
    name: { type: String, required: true, trim: true },
    appId: { type: String, required: true, trim: true, lowercase: true },
    apiKey: { type: String, required: true, trim: true },
    webhookSecret: { type: String, required: true, trim: true },
    callbackUrl: { type: String, trim: true },
    description: { type: String, trim: true },
    subscribedEvents: {
      type: [String],
      default: ['messages.sent', 'messages.delivered', 'messages.read', 'messages.failed']
    },
    templateKeywords: {
      type: [String],
      default: []
    },
    isActive: { type: Boolean, default: true, index: true },
    rateLimitPerMinute: { type: Number, default: 120 },
    lastPingStatus: {
      type: String,
      enum: ['success', 'failed', 'pending'],
      default: 'pending'
    },
    lastPingAt: { type: Date },
    metadata: { type: Map, of: Schema.Types.Mixed },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date },
    deletedBy: { type: String }
  },
  {
    timestamps: true,
    autoCreate: false,
    autoIndex: false
  }
);

// Multi-tenant compound indexes
applicationSchema.index({ tenantId: 1, appId: 1 }, { unique: true });
applicationSchema.index({ tenantId: 1, apiKey: 1 }, { unique: true });
applicationSchema.index({ tenantId: 1, isActive: 1 });

export const ApplicationModel = model<ApplicationDocument>('Application', applicationSchema);
