import { Schema, model } from 'mongoose';
import { BaseTenantDocument } from '../../core/database/base-tenant.repository.js';
import { IBotFlow } from './bot-flow.types.js';

export interface BotFlowDocument extends BaseTenantDocument, Omit<IBotFlow, 'id' | 'createdAt' | 'updatedAt' | 'tenantId'> {}

const botFlowSchema = new Schema<BotFlowDocument>(
  {
    tenantId: { type: String, required: true, index: true },
    flowId: { type: String, required: true, trim: true, index: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, trim: true },
    applicationId: { type: String, required: true, default: 'GLOBAL', index: true },
    metaTemplateName: { type: String, required: true, trim: true, index: true },
    metaTemplateCategory: {
      type: String,
      enum: ['MARKETING', 'UTILITY', 'AUTHENTICATION'],
      default: 'UTILITY'
    },
    category: {
      type: String,
      enum: ['UTILITY', 'MARKETING', 'AUTHENTICATION'],
      default: 'UTILITY',
      index: true
    },
    fallbackMessage: { type: String, trim: true },
    fallbackTemplate: { type: Schema.Types.Mixed },
    buttons: {
      type: [Schema.Types.Mixed] as any,
      default: []
    },
    status: {
      type: String,
      enum: ['ACTIVE', 'DRAFT', 'INACTIVE'],
      default: 'ACTIVE',
      index: true
    },
    isDraft: { type: Boolean, default: false, index: true },
    isActive: { type: Boolean, default: true, index: true },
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

// Compound indexes with partialFilterExpression for soft delete safety
botFlowSchema.index(
  { tenantId: 1, metaTemplateName: 1 },
  { unique: true, partialFilterExpression: { isDeleted: false } }
);
botFlowSchema.index(
  { tenantId: 1, flowId: 1 },
  { unique: true, partialFilterExpression: { isDeleted: false } }
);
botFlowSchema.index({ tenantId: 1, applicationId: 1 });
botFlowSchema.index({ tenantId: 1, category: 1, status: 1 });
botFlowSchema.index({ tenantId: 1, isActive: 1 });

export const BotFlowModel = model<BotFlowDocument>('BotFlow', botFlowSchema);
