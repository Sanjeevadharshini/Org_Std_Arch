export type TemplateCategory = 'MARKETING' | 'UTILITY' | 'AUTHENTICATION';

export type TemplateStatus = 'APPROVED' | 'PENDING' | 'REJECTED' | 'PAUSED';

export interface TemplateButton {
  type: 'QUICK_REPLY' | 'URL' | 'PHONE_NUMBER' | 'COPY_CODE';
  text: string;
  url?: string;
  phone_number?: string;
  example?: string[];
}

export interface TemplateNamedParamExample {
  param_name: string;
  example: string;
}

export interface TemplateComponent {
  type: 'HEADER' | 'BODY' | 'FOOTER' | 'BUTTONS' | 'CAROUSEL';
  format?: 'TEXT' | 'IMAGE' | 'VIDEO' | 'DOCUMENT' | 'LOCATION';
  text?: string;
  example?: {
    header_text?: string[];
    header_text_named_params?: TemplateNamedParamExample[];
    header_handle?: string[];
    body_text?: string[][];
    body_text_named_params?: TemplateNamedParamExample[];
  };
  buttons?: TemplateButton[];
  cards?: any[];
}

export interface Template {
  _id: string;
  metaId: string;
  name: string;
  category: TemplateCategory;
  language: string;
  parameterFormat?: 'POSITIONAL' | 'NAMED';
  status: TemplateStatus;
  components: TemplateComponent[];
  applicationId: string;
  applicationIds?: string[];
  lastSyncedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface SendTemplatePayload {
  applicationId: string;
  recipientPhone: string;
  templateName: string;
  language?: string;
  variables?: Record<string, string>;
  headerMediaUrl?: string;
  headerText?: string;
  carouselCardMediaUrls?: string[];
  buttonUrlParam?: string;
}

export interface SendTemplateResult {
  success: boolean;
  wamid?: string;
  status: string;
  recipient: string;
  template: string;
  dispatchedAt: string;
  error?: string;
}

export interface SyncTemplatesResult {
  count: number;
  syncedAt: string;
  source: 'live_meta' | 'fallback_cache';
  message: string;
}

export interface TemplateStats {
  total: number;
  approved: number;
  utility: number;
  marketing: number;
  authentication: number;
}
