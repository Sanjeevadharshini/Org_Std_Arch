import { z } from 'zod';
import { emailSchema, passwordSchema } from '../../core/validation/common.schemas.js';

export const deviceSchema = z.object({
  platform: z.enum(['web', 'mobile']).default('web'),
  deviceId: z.string().optional(),
  deviceName: z.string().optional(),
  fcmToken: z.string().optional()
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Password is required'),
  tenantSlug: z.string().optional(),
  device: deviceSchema.optional()
});

export const registerSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  firstName: z.string().min(2, 'First name is required').max(50),
  lastName: z.string().min(1, 'Last name is required').max(50),
  tenantSlug: z.string().min(2, 'Tenant slug is required'),
  device: deviceSchema.optional()
});

export const refreshTokenSchema = z.object({
  refreshToken: z.string().min(1, 'Refresh token is required')
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: passwordSchema
});
