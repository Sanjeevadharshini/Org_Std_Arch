import { z } from 'zod';
import { paginationQuerySchema, booleanQuerySchema } from '../../core/validation/common.schemas.js';

const eventEnum = z.enum([
  'messages.sent',
  'messages.delivered',
  'messages.read',
  'messages.failed',
  'bot.reply'
]);

const templateKeywordsSchema = z.preprocess((val) => {
  if (typeof val === 'string') {
    return val
      .split(',')
      .map((k) => k.trim().toLowerCase())
      .filter((k) => k.length > 0);
  }
  if (Array.isArray(val)) {
    return val
      .map((k) => String(k).trim().toLowerCase())
      .filter((k) => k.length > 0);
  }
  return [];
}, z.array(z.string().min(1)));

export const createApplicationSchema = z.object({
  name: z.string().min(2, 'Application name must be at least 2 characters').max(80, 'Application name cannot exceed 80 characters').trim(),
  callbackUrl: z.string().trim().url('Must be a valid HTTPS/HTTP URL (e.g. https://domain.com/webhook)').optional().or(z.literal('')),
  description: z.string().max(300, 'Description cannot exceed 300 characters').optional(),
  subscribedEvents: z.array(eventEnum).optional(),
  templateKeywords: templateKeywordsSchema.optional().default([]),
  rateLimitPerMinute: z.coerce.number().int('Rate limit must be a whole number').min(10, 'Minimum rate limit is 10 req/min').max(10000, 'Maximum rate limit is 10,000 req/min').optional()
});

export const updateApplicationSchema = z.object({
  name: z.string().min(2, 'Application name must be at least 2 characters').max(80, 'Application name cannot exceed 80 characters').trim().optional(),
  callbackUrl: z.string().trim().url('Must be a valid HTTPS/HTTP URL (e.g. https://domain.com/webhook)').optional().or(z.literal('')),
  description: z.string().max(300, 'Description cannot exceed 300 characters').optional(),
  subscribedEvents: z.array(eventEnum).optional(),
  templateKeywords: templateKeywordsSchema.optional(),
  isActive: z.boolean().optional(),
  rateLimitPerMinute: z.coerce.number().int('Rate limit must be a whole number').min(10, 'Minimum rate limit is 10 req/min').max(10000, 'Maximum rate limit is 10,000 req/min').optional()
});

export const queryApplicationSchema = paginationQuerySchema.extend({
  search: z.string().optional(),
  isActive: booleanQuerySchema
});

export const pingTestSchema = z.object({
  callbackUrl: z.string().url('Must be a valid HTTPS/HTTP URL').optional()
});
