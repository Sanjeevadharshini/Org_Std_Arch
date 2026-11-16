/**
 * ============================================================================
 * NOTIFICATION TYPES (Blueprint Guide)
 * ============================================================================
 */

export interface EmailOptions {
  to: string | string[];
  subject: string;
  html: string;
}

export interface PushNotificationPayload {
  token: string;
  title: string;
  body: string;
  data?: Record<string, string>;
}
