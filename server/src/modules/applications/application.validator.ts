import { z } from 'zod';
import { paginationQuerySchema } from '../../core/validation/common.schemas.js';

const eventEnum = z.enum([
  'messages.sent',
  'messages.delivered',
  'messages.read',
  'messages.failed',
  'bot.reply'
]);

export const createApplicationSchema = z.object({
  name: z.string().min(2, 'Application name must be at least 2 characters').max(80).trim(),
  callbackUrl: z.string().url('Must be a valid HTTPS/HTTP URL').optional().or(z.literal('')),
  description: z.string().max(300).optional(),
  subscribedEvents: z.array(eventEnum).optional(),
  rateLimitPerMinute: z.number().int().min(10).max(10000).optional()
});

export const updateApplicationSchema = z.object({
  name: z.string().min(2).max(80).trim().optional(),
  callbackUrl: z.string().url('Must be a valid HTTPS/HTTP URL').optional().or(z.literal('')),
  description: z.string().max(300).optional(),
  subscribedEvents: z.array(eventEnum).optional(),
  isActive: z.boolean().optional(),
  rateLimitPerMinute: z.number().int().min(10).max(10000).optional()
});

export const queryApplicationSchema = paginationQuerySchema.extend({
  search: z.string().optional(),
  isActive: z.enum(['true', 'false']).optional()
});

export const pingTestSchema = z.object({
  callbackUrl: z.string().url('Must be a valid HTTPS/HTTP URL').optional()
});
