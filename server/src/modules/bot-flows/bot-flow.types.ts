export type BotFlowCategory = 'UTILITY' | 'MARKETING' | 'AUTHENTICATION';

export type BotFlowStatus = 'ACTIVE' | 'DRAFT' | 'INACTIVE';

export type SubTemplateHeaderType = 'NONE' | 'TEXT' | 'IMAGE' | 'VIDEO' | 'DOCUMENT';

export type ButtonActionType = 'SUB_TEMPLATE' | 'URL' | 'CALL' | 'HUMAN_HANDOFF';

export type ChildButtonActionType = 'QUICK_REPLY' | 'URL' | 'CALL' | 'TRIGGER_FLOW';

export interface ISubTemplateButton {
  buttonId: string;
  buttonText: string;
  actionType: ChildButtonActionType;
  targetUrl?: string;
  targetPhone?: string;
  nextFlowId?: string;
  subTemplate?: ISubTemplate;
}

export interface ISubTemplate {
  headerType: SubTemplateHeaderType;
  headerText?: string;
  headerMediaUrl?: string;
  bodyText?: string;
  footerText?: string;
  linkedTemplateName?: string;
  linkedFlowId?: string;
  childButtons?: ISubTemplateButton[];
  variables?: string[];
  sampleVariables?: Record<string, string>;
}

export interface IBotFlowButton {
  buttonId: string;
  buttonIndex: number;
  buttonText: string;
  buttonType?: 'QUICK_REPLY' | 'URL' | 'PHONE_NUMBER' | 'COPY_CODE';
  actionType: ButtonActionType;
  subTemplate?: ISubTemplate;
  targetUrl?: string;
  targetPhone?: string;
}

export interface IBotFlow {
  id?: string;
  tenantId: string;
  flowId: string;
  name: string;
  description?: string;
  applicationId: string; // Specific appId or 'GLOBAL'
  metaTemplateName: string; // Enforces 1-to-1 lock per tenant
  metaTemplateCategory?: 'MARKETING' | 'UTILITY' | 'AUTHENTICATION';
  category: BotFlowCategory;
  fallbackMessage?: string; // Standard fallback when user sends manual text instead of tapping buttons
  fallbackTemplate?: ISubTemplate; // Standalone Fallback Response Template
  buttons: IBotFlowButton[];
  status: BotFlowStatus;
  isDraft: boolean;
  isActive: boolean;
  isDeleted?: boolean;
  deletedAt?: Date;
  deletedBy?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface CreateBotFlowDTO {
  name: string;
  description?: string;
  applicationId: string;
  metaTemplateName: string;
  metaTemplateCategory?: 'MARKETING' | 'UTILITY' | 'AUTHENTICATION';
  category: BotFlowCategory;
  fallbackMessage?: string;
  fallbackTemplate?: ISubTemplate;
  buttons?: IBotFlowButton[];
  status?: BotFlowStatus;
  isDraft?: boolean;
  isActive?: boolean;
}

export interface UpdateBotFlowDTO {
  name?: string;
  description?: string;
  applicationId?: string;
  metaTemplateName?: string;
  metaTemplateCategory?: 'MARKETING' | 'UTILITY' | 'AUTHENTICATION';
  category?: BotFlowCategory;
  fallbackMessage?: string;
  fallbackTemplate?: ISubTemplate;
  buttons?: IBotFlowButton[];
  status?: BotFlowStatus;
  isDraft?: boolean;
  isActive?: boolean;
}

export interface BotFlowQueryFilters {
  search?: string;
  applicationId?: string;
  category?: string;
  status?: string;
  isActive?: boolean;
  isDraft?: boolean;
}
