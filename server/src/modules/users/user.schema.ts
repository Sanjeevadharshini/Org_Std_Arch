import { Schema, model } from 'mongoose';
import { BaseTenantDocument } from '../../core/database/base-tenant.repository.js';
import { IUser, IUserSession } from '../../core/types/user.types.js';

export interface UserDocument extends BaseTenantDocument, Omit<IUser, 'id'> {
  password: string;
  sessions: IUserSession[];
}

const sessionSubSchema = new Schema<IUserSession>(
  {
    platform: { type: String, enum: ['web', 'mobile'], required: true },
    deviceId: { type: String, trim: true },
    deviceName: { type: String, trim: true },
    fcmToken: { type: String, trim: true },
    refreshTokenHash: { type: String, required: true },
    lastActiveAt: { type: Date, default: Date.now }
  },
  { _id: false }
);

const userSchema = new Schema<UserDocument>(
  {
    tenantId: { type: String, required: true, index: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    password: { type: String, required: true, select: false },
    sessions: {
      type: [sessionSubSchema],
      select: false, // Security: Hidden by default; explicitly selected when validating auth
      default: []
    },
    firstName: { type: String, required: true, trim: true },
    lastName: { type: String, required: true, trim: true },
    role: {
      type: String,
      enum: ['SUPER_ADMIN', 'TENANT_OWNER', 'TENANT_ADMIN', 'TENANT_TECH', 'TENANT_MARKETING'],
      default: 'TENANT_MARKETING',
      index: true
    },
    assignedApplications: {
      type: [String],
      default: []
    },
    restrictions: {
      allowedApps: { type: [String], default: undefined },
      allowedTabs: { type: [String], default: undefined },
      dailySendLimit: { type: Number, min: 0 }
    },
    isActive: { type: Boolean, default: true, index: true },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date },
    deletedBy: { type: String }
  },
  {
    timestamps: true
  }
);

// Unique email globally across the platform
userSchema.index({ email: 1 }, { unique: true });
userSchema.index({ 'sessions.refreshTokenHash': 1 });

export const UserModel = model<UserDocument>('User', userSchema);
