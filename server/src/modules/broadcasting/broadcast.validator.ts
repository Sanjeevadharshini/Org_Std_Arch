import { z } from 'zod';

export const recipientItemSchema = z.object({
  phone: z.string().min(8, 'Phone number must be at least 8 digits'),
  name: z.string().optional(),
  variables: z.record(z.string()).optional(),
  headerMediaUrl: z.string().optional(),
  headerText: z.string().max(60).optional(),
  cardMediaUrls: z.array(z.string()).optional(),
  buttonUrlParam: z.string().optional()
});

export const dispatchBroadcastSchema = z.object({
  campaignTitle: z.string().max(100).optional(),
  applicationId: z.string().min(1, 'Application ID is required'),
  templateName: z.string().min(1, 'Meta Template Name is required'),
  language: z.string().default('en_US'),
  headerType: z.enum(['NONE', 'TEXT', 'IMAGE', 'DOCUMENT', 'VIDEO']).default('NONE'),
  headerMediaUrl: z.string().optional(),
  headerText: z.string().max(60).optional(),
  carouselCardMediaUrls: z.array(z.string()).optional(),
  buttonUrlParam: z.string().optional(),
  recipients: z.array(recipientItemSchema).min(1, 'At least 1 recipient is required')
});

export const retryMessageSchema = z.object({
  messageLogId: z.string().optional(),
  campaignId: z.string().optional()
});
