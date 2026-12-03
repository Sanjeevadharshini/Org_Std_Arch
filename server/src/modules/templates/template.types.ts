export type TemplateCategory = 'MARKETING' | 'UTILITY' | 'AUTHENTICATION';

export type TemplateStatus = 'APPROVED' | 'PENDING' | 'REJECTED' | 'PAUSED';

export interface ITemplateButton {
  type: 'QUICK_REPLY' | 'URL' | 'PHONE_NUMBER' | 'COPY_CODE';
  text: string;
  url?: string;
  phone_number?: string;
  example?: string[];
}

export interface ITemplateNamedParamExample {
  param_name: string;
  example: string;
}

export interface ITemplateComponent {
  type: 'HEADER' | 'BODY' | 'FOOTER' | 'BUTTONS';
  format?: 'TEXT' | 'IMAGE' | 'VIDEO' | 'DOCUMENT' | 'LOCATION';
  text?: string;
  example?: {
    header_text?: string[];
    header_text_named_params?: ITemplateNamedParamExample[];
    header_handle?: string[];
    body_text?: string[][];
    body_text_named_params?: ITemplateNamedParamExample[];
  };
  buttons?: ITemplateButton[];
}

export interface ITemplate {
  id?: string;
  tenantId: string;
  metaId: string;
  name: string;
  category: TemplateCategory;
  language: string;
  parameterFormat?: 'POSITIONAL' | 'NAMED';
  status: TemplateStatus;
  components: ITemplateComponent[];
  applicationId: string; // 'ALL' or specific appId (legacy)
  applicationIds: string[]; // ['app_matrimony', 'COMMON', ...]
  lastSyncedAt: Date;
  isDeleted?: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface SendTemplateMessagePayload {
  applicationId: string;
  recipientPhone: string;
  templateName?: string;
  templateId?: string;
  language?: string;
  variables?: Record<string, string>;
  headerMediaUrl?: string;
  headerText?: string;
  carouselCardMediaUrls?: string[];
  carouselCardUrlParams?: string[];
  carouselCardButtonPayloads?: string[];
  buttonUrlParam?: string;
}

export interface SendTemplateResponse {
  success: boolean;
  requestId: string;
  wamid?: string;
  status: string;
  applicationId: string;
  recipient: string;
  template: string;
  templateId?: string;
  source: 'PLAYGROUND' | 'API' | 'BOT';
  dispatchedAt: string;
  error?: string;
}
