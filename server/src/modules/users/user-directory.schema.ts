import { Schema, model, Document } from 'mongoose';
import { UserRole } from '../../core/types/user.types.js';

export interface UserDirectoryDocument extends Document {
  email: string;
  userId: string;
  tenantId: string;
  tenantSlug?: string;
  dbName?: string;
  role: UserRole;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const userDirectorySchema = new Schema<UserDirectoryDocument>(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    userId: { type: String, required: true, index: true },
    tenantId: { type: String, required: true, index: true },
    tenantSlug: { type: String, trim: true, lowercase: true },
    dbName: { type: String, trim: true },
    role: {
      type: String,
      enum: ['SUPER_ADMIN', 'TENANT_OWNER', 'TENANT_ADMIN', 'TENANT_TECH', 'TENANT_MARKETING'],
      required: true
    },
    isActive: { type: Boolean, default: true, index: true }
  },
  { timestamps: true }
);

/**
 * Always bound to the Master Control-Plane DB for fast global login routing
 * and cross-tenant email uniqueness verification.
 */
export const UserDirectoryModel = model<UserDirectoryDocument>('UserDirectory', userDirectorySchema, 'user_directory');
