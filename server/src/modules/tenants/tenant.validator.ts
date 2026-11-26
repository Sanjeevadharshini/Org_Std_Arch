import { z } from 'zod';
import { emailSchema, passwordSchema, paginationQuerySchema } from '../../core/validation/common.schemas.js';

const metaConfigSchema = z
  .object({
    businessName: z.string().trim().max(120).optional(),
    verifiedName: z.string().trim().max(120).optional(),
    displayPhoneNumber: z.string().trim().max(40).optional(),
    wabaId: z.string().trim().max(64).optional(),
    businessManagerId: z.string().trim().max(64).optional(),
    phoneNumberId: z.string().trim().max(64).optional()
  })
  .optional();

export const checkKeywordQuerySchema = z.object({
  keyword: z
    .string()
    .trim()
    .min(2, 'Keyword must be at least 2 characters')
    .max(5, 'Keyword cannot exceed 5 characters')
});

export const createTenantSchema = z.object({
  name: z.string().trim().min(2, 'Company name must be at least 2 characters').max(100),
  keyword: z
    .string()
    .trim()
    .toLowerCase()
    .min(2, 'Keyword must be at least 2 characters')
    .max(5, 'Keyword cannot exceed 5 characters')
    .regex(/^[a-z][a-z0-9_]*$/, 'Keyword must start with a letter and contain only lowercase letters, numbers, or underscores'),
  plan: z.enum(['free', 'starter', 'pro', 'enterprise']).optional().default('free'),
  ownerFirstName: z.string().trim().min(2, 'Owner first name is required').max(50),
  ownerLastName: z.string().trim().min(1, 'Owner last name is required').max(50),
  ownerEmail: emailSchema,
  ownerPassword: passwordSchema,
  metaConfig: metaConfigSchema
});

export const updateTenantSchema = z.object({
  name: z.string().trim().min(2, 'Company name must be at least 2 characters').max(100).optional(),
  status: z.enum(['active', 'inactive']).optional(),
  metaConfig: metaConfigSchema
});

export const updateTenantStatusSchema = z.object({
  status: z.enum(['active', 'inactive'])
});

export const queryTenantSchema = paginationQuerySchema.extend({
  status: z.enum(['active', 'inactive']).optional()
});
