import { z } from 'zod';
import { emailSchema, passwordSchema, paginationQuerySchema, booleanQuerySchema } from '../../core/validation/common.schemas.js';

const userRoleEnum = z.enum([
  'SUPER_ADMIN',
  'TENANT_OWNER',
  'TENANT_ADMIN',
  'TENANT_TECH',
  'TENANT_MARKETING'
]);

const restrictionsSchema = z
  .object({
    allowedApps: z.array(z.string()).optional(),
    allowedTabs: z.array(z.string()).optional(),
    dailySendLimit: z.number().int().min(0).optional()
  })
  .optional();

export const createUserSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  firstName: z.string().min(2, 'First name is required').trim(),
  lastName: z.string().min(1, 'Last name is required').trim(),
  role: userRoleEnum.default('TENANT_MARKETING'),
  assignedApplications: z.array(z.string()).default([]),
  restrictions: restrictionsSchema
});

export const updateUserSchema = z.object({
  firstName: z.string().min(2).optional(),
  lastName: z.string().min(1).optional(),
  role: userRoleEnum.optional(),
  assignedApplications: z.array(z.string()).optional(),
  restrictions: restrictionsSchema,
  isActive: z.boolean().optional()
});

export const queryUserSchema = paginationQuerySchema.extend({
  role: userRoleEnum.optional(),
  isActive: booleanQuerySchema
});

export const resetUserPasswordSchema = z.object({
  newPassword: passwordSchema
});
