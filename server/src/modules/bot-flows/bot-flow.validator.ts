import { z } from 'zod';
import { paginationQuerySchema, booleanQuerySchema } from '../../core/validation/common.schemas.js';

export const queryBotFlowSchema = paginationQuerySchema.extend({
  applicationId: z.string().optional(),
  category: z.enum(['UTILITY', 'MARKETING', 'AUTHENTICATION', 'ALL']).optional(),
  status: z.enum(['ACTIVE', 'DRAFT', 'INACTIVE', 'ALL']).optional(),
  isActive: booleanQuerySchema,
  isDraft: booleanQuerySchema
});

export const subTemplateButtonSchema: z.ZodType<any> = z.lazy(() =>
  z.object({
    buttonId: z.string().min(1, 'Button ID is required'),
    buttonText: z.string().min(1, 'Button text is required').max(20, 'Button text cannot exceed 20 characters'),
    actionType: z.enum(['QUICK_REPLY', 'URL', 'CALL', 'TRIGGER_FLOW']),
    targetUrl: z.string().url('Target URL must be a valid URL').optional().or(z.literal('')),
    targetPhone: z.string().optional().or(z.literal('')),
    nextFlowId: z.string().optional().or(z.literal('')),
    subTemplate: z.lazy(() => subTemplateSchema).optional()
  })
);

export const subTemplateSchema: z.ZodType<any> = z.lazy(() =>
  z
    .object({
      headerType: z.enum(['NONE', 'TEXT', 'IMAGE', 'VIDEO', 'DOCUMENT']).default('NONE'),
      headerText: z.string().max(60).optional(),
      headerMediaUrl: z.string().url().optional().or(z.literal('')),
      bodyText: z.string().max(1024, 'Body text cannot exceed 1024 characters').optional().default(''),
      footerText: z.string().max(60).optional(),
      linkedTemplateName: z.string().optional().or(z.literal('')),
      linkedFlowId: z.string().optional().or(z.literal('')),
      childButtons: z.array(subTemplateButtonSchema).max(3).default([]),
      variables: z.array(z.string()).default([]),
      sampleVariables: z.record(z.string()).optional().default({})
    })
    .refine((data) => Boolean(data.linkedTemplateName?.trim() || data.bodyText?.trim()), {
      message: 'Either body text or a linked Meta template is required',
      path: ['bodyText']
    })
);

export const botFlowButtonSchema = z.object({
  buttonId: z.string().min(1, 'Button ID is required'),
  buttonIndex: z.number().int().min(0).max(2),
  buttonText: z.string().min(1, 'Button text is required'),
  buttonType: z.enum(['QUICK_REPLY', 'URL', 'PHONE_NUMBER', 'COPY_CODE']).optional().default('QUICK_REPLY'),
  actionType: z.enum(['SUB_TEMPLATE', 'URL', 'CALL', 'HUMAN_HANDOFF']),
  subTemplate: subTemplateSchema.optional(),
  targetUrl: z.string().url().optional().or(z.literal('')),
  targetPhone: z.string().optional().or(z.literal(''))
});

export const createBotFlowSchema = z.object({
  name: z.string().trim().min(3, 'Flow name must be at least 3 characters').max(100),
  description: z.string().trim().max(300).optional(),
  applicationId: z.string().min(1, 'Application is required').default('GLOBAL'),
  metaTemplateName: z.string().trim().min(1, 'Linked Meta Template name is required'),
  metaTemplateCategory: z.enum(['MARKETING', 'UTILITY', 'AUTHENTICATION']).default('UTILITY'),
  category: z.enum(['UTILITY', 'MARKETING', 'AUTHENTICATION']).default('UTILITY'),
  fallbackMessage: z.string().trim().max(1024).optional(),
  fallbackTemplate: subTemplateSchema.optional(),
  buttons: z.array(botFlowButtonSchema).max(3).default([]),
  status: z.enum(['ACTIVE', 'DRAFT', 'INACTIVE']).default('ACTIVE'),
  isDraft: z.boolean().default(false),
  isActive: z.boolean().default(true)
});

export const updateBotFlowSchema = z.object({
  name: z.string().trim().min(3, 'Flow name must be at least 3 characters').max(100).optional(),
  description: z.string().trim().max(300).optional(),
  applicationId: z.string().min(1).optional(),
  metaTemplateName: z.string().trim().min(1).optional(),
  metaTemplateCategory: z.enum(['MARKETING', 'UTILITY', 'AUTHENTICATION']).optional(),
  category: z.enum(['UTILITY', 'MARKETING', 'AUTHENTICATION']).optional(),
  fallbackMessage: z.string().trim().max(1024).optional(),
  fallbackTemplate: subTemplateSchema.optional(),
  buttons: z.array(botFlowButtonSchema).max(3).optional(),
  status: z.enum(['ACTIVE', 'DRAFT', 'INACTIVE']).optional(),
  isDraft: z.boolean().optional(),
  isActive: z.boolean().optional()
});
