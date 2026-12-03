import { Schema, model } from 'mongoose';
import { BaseTenantDocument } from '../../core/database/base-tenant.repository.js';
import { ITemplate } from './template.types.js';

export interface TemplateDocument extends BaseTenantDocument, Omit<ITemplate, 'id' | 'createdAt' | 'updatedAt' | 'tenantId'> {}

const templateSchema = new Schema<TemplateDocument>(
  {
    tenantId: { type: String, required: true, index: true },
    metaId: { type: String, default: '' },
    name: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: ['MARKETING', 'UTILITY', 'AUTHENTICATION'],
      default: 'MARKETING',
      index: true
    },
    language: { type: String, default: 'en_US', index: true },
    parameterFormat: {
      type: String,
      enum: ['POSITIONAL', 'NAMED'],
      default: 'POSITIONAL'
    },
    status: {
      type: String,
      enum: ['APPROVED', 'PENDING', 'REJECTED', 'PAUSED'],
      default: 'APPROVED',
      index: true
    },
    components: { type: [Schema.Types.Mixed] as any, default: [] },
    applicationId: { type: String, default: 'ALL', index: true },
    applicationIds: { type: [String], default: ['COMMON'], index: true },
    lastSyncedAt: { type: Date, default: Date.now },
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

templateSchema.index({ tenantId: 1, name: 1 }, { unique: true });
templateSchema.index({ tenantId: 1, applicationId: 1 });
templateSchema.index({ tenantId: 1, applicationIds: 1 });
templateSchema.index({ tenantId: 1, category: 1, status: 1 });

export const TemplateModel = model<TemplateDocument>('Template', templateSchema);
