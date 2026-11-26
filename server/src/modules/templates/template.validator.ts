import { z } from 'zod';
import { paginationQuerySchema } from '../../core/validation/common.schemas.js';

export const queryTemplateSchema = paginationQuerySchema.extend({
  category: z.enum(['MARKETING', 'UTILITY', 'AUTHENTICATION', 'ALL']).optional(),
  status: z.enum(['APPROVED', 'PENDING', 'REJECTED', 'PAUSED', 'ALL']).optional(),
  applicationId: z.string().optional()
});

export const sendTemplateMessageSchema = z.object({
  applicationId: z.string().min(1, 'Application ID is required'),
  recipientPhone: z.string().min(8, 'Valid phone number is required (at least 8 digits)'),
  templateName: z.string().min(1, 'Template name is required'),
  language: z.string().default('en_US'),
  variables: z.record(z.string()).optional(),
  headerMediaUrl: z.string().url('Header media must be a valid URL').optional(),
  headerText: z.string().max(60).optional(),
  carouselCardMediaUrls: z.array(z.string()).optional(),
  buttonUrlParam: z.string().optional()
});
