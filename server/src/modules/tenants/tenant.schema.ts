import { Schema, model, Document } from 'mongoose';
import { ITenant } from '../../core/types/tenant.types.js';

export interface TenantDocument extends Document, Omit<ITenant, 'id'> {}

const tenantSchema = new Schema<TenantDocument>(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    keyword: { type: String, required: true, unique: true, lowercase: true, trim: true },
    dbName: { type: String, required: true, unique: true, trim: true },
    ownerEmail: { type: String, lowercase: true, trim: true },
    ownerName: { type: String, trim: true },
    metaConfig: {
      businessName: { type: String, trim: true },
      verifiedName: { type: String, trim: true },
      displayPhoneNumber: { type: String, trim: true },
      wabaId: { type: String, trim: true },
      businessManagerId: { type: String, trim: true },
      phoneNumberId: { type: String, trim: true }
    },
    status: {
      type: String,
      enum: ['active', 'inactive'],
      default: 'active',
      index: true
    },
    plan: {
      type: String,
      enum: ['free', 'starter', 'pro', 'enterprise'],
      default: 'free'
    },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date }
  },
  {
    timestamps: true
  }
);

export const TenantModel = model<TenantDocument>('Tenant', tenantSchema);
