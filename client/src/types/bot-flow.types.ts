export type BotFlowCategory = 'UTILITY' | 'MARKETING' | 'AUTHENTICATION';

export type BotFlowStatus = 'ACTIVE' | 'DRAFT' | 'INACTIVE';

export type SubTemplateHeaderType = 'NONE' | 'TEXT' | 'IMAGE' | 'VIDEO' | 'DOCUMENT';

export type ButtonActionType = 'SUB_TEMPLATE' | 'URL' | 'CALL' | 'HUMAN_HANDOFF';

export type ChildButtonActionType = 'QUICK_REPLY' | 'URL' | 'CALL' | 'TRIGGER_FLOW';

export interface SubTemplateButton {
  buttonId: string;
  buttonText: string;
  actionType: ChildButtonActionType;
  targetUrl?: string;
  targetPhone?: string;
  nextFlowId?: string;
  subTemplate?: SubTemplate;
}

export interface SubTemplate {
  headerType: SubTemplateHeaderType;
  headerText?: string;
  headerMediaUrl?: string;
  bodyText?: string;
  footerText?: string;
  linkedTemplateName?: string;
  linkedFlowId?: string;
  childButtons?: SubTemplateButton[];
  variables?: string[];
  sampleVariables?: Record<string, string>;
}

export interface BotFlowButton {
  buttonId: string;
  buttonIndex: number;
  buttonText: string;
  buttonType?: 'QUICK_REPLY' | 'URL' | 'PHONE_NUMBER' | 'COPY_CODE';
  actionType: ButtonActionType;
  subTemplate?: SubTemplate;
  targetUrl?: string;
  targetPhone?: string;
}

export interface BotFlow {
  _id: string;
  tenantId: string;
  flowId: string;
  name: string;
  description?: string;
  applicationId: string;
  metaTemplateName: string;
  metaTemplateCategory?: 'MARKETING' | 'UTILITY' | 'AUTHENTICATION';
  category: BotFlowCategory;
  fallbackMessage?: string;
  fallbackTemplate?: SubTemplate;
  buttons: BotFlowButton[];
  status: BotFlowStatus;
  isDraft: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BotFlowQueryParams {
  page?: number;
  limit?: number;
  search?: string;
  applicationId?: string;
  category?: string;
  status?: string;
  isActive?: boolean;
  isDraft?: boolean;
}

export interface PaginatedBotFlowsResponse {
  items: BotFlow[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface CreateBotFlowPayload {
  name: string;
  description?: string;
  applicationId: string;
  metaTemplateName: string;
  metaTemplateCategory?: 'MARKETING' | 'UTILITY' | 'AUTHENTICATION';
  category: BotFlowCategory;
  fallbackMessage?: string;
  fallbackTemplate?: SubTemplate;
  buttons?: BotFlowButton[];
  status?: BotFlowStatus;
  isDraft?: boolean;
  isActive?: boolean;
}

export interface UpdateBotFlowPayload {
  name?: string;
  description?: string;
  applicationId?: string;
  metaTemplateName?: string;
  metaTemplateCategory?: 'MARKETING' | 'UTILITY' | 'AUTHENTICATION';
  category?: BotFlowCategory;
  fallbackMessage?: string;
  fallbackTemplate?: SubTemplate;
  buttons?: BotFlowButton[];
  status?: BotFlowStatus;
  isDraft?: boolean;
  isActive?: boolean;
}
