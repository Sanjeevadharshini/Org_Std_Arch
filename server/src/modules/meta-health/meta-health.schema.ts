import { Schema, model } from 'mongoose';
import { BaseTenantDocument } from '../../core/database/base-tenant.repository.js';
import { IMetaHealth } from './meta-health.types.js';

export interface MetaHealthDocument extends BaseTenantDocument, Omit<IMetaHealth, 'id' | 'createdAt' | 'updatedAt' | 'tenantId'> {}

const metaHealthSchema = new Schema<MetaHealthDocument>(
  {
    tenantId: { type: String, required: true, index: true },
    wabaId: { type: String, required: true, trim: true },
    businessManagerId: { type: String, required: true, trim: true },
    businessName: { type: String, required: true, trim: true },
    phoneNumberId: { type: String, required: true, trim: true },
    displayPhoneNumber: { type: String, required: true, trim: true },
    verifiedName: { type: String, required: true, trim: true },
    nameStatus: {
      type: String,
      enum: ['APPROVED', 'PENDING', 'REJECTED', 'AVAILABLE_WITHOUT_REVIEW'],
      default: 'APPROVED'
    },
    codeVerificationStatus: {
      type: String,
      enum: ['VERIFIED', 'EXPIRED', 'NOT_VERIFIED'],
      default: 'VERIFIED'
    },
    messagingTier: {
      type: String,
      enum: ['TIER_50', 'TIER_250', 'TIER_1K', 'TIER_10K', 'TIER_100K', 'TIER_UNLIMITED'],
      default: 'TIER_250'
    },
    tierLimit: { type: Number, default: 250 },
    current24HrUsage: { type: Number, default: 0 },
    qualityRating: {
      type: String,
      enum: ['GREEN', 'YELLOW', 'RED', 'UNKNOWN'],
      default: 'GREEN'
    },
    isAccountRestricted: { type: Boolean, default: false },
    restrictionReason: { type: String },
    graphApiVersion: { type: String, default: 'v21.0' },
    lastSyncedAt: { type: Date, default: Date.now },
    lastSyncStatus: {
      type: String,
      enum: ['success', 'failed'],
      default: 'success'
    },
    tokenExpiresAt: { type: Date },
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

metaHealthSchema.index({ tenantId: 1, wabaId: 1 }, { unique: true });

export const MetaHealthModel = model<MetaHealthDocument>('MetaHealth', metaHealthSchema);
