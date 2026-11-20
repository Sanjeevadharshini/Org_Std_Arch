import { z } from 'zod';

export const updateMetaConfigSchema = z.object({
  wabaId: z.string().min(5, 'WABA ID must be at least 5 characters').trim().optional(),
  businessManagerId: z.string().min(5, 'Business Manager ID must be at least 5 characters').trim().optional(),
  businessName: z.string().min(2, 'Business Name must be at least 2 characters').trim().optional(),
  phoneNumberId: z.string().min(5, 'Phone Number ID must be at least 5 characters').trim().optional(),
  displayPhoneNumber: z.string().min(8, 'Phone number must be at least 8 digits').trim().optional(),
  verifiedName: z.string().min(2, 'Verified display name must be at least 2 characters').trim().optional()
});
