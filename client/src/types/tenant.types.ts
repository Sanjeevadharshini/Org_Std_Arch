export type TenantStatus = 'active' | 'inactive';
export type TenantPlan = 'free' | 'starter' | 'pro' | 'enterprise';

export interface TenantMetaConfig {
  businessName?: string;
  verifiedName?: string;
  displayPhoneNumber?: string;
  wabaId?: string;
  businessManagerId?: string;
  phoneNumberId?: string;
}

export interface Tenant {
  _id: string;
  name: string;
  slug: string;
  keyword: string;
  ownerEmail?: string;
  ownerName?: string;
  metaConfig?: TenantMetaConfig;
  status: TenantStatus;
  plan: TenantPlan;
  createdAt: string;
  updatedAt: string;
}

export interface KeywordCheckResult {
  keyword: string;
  available: boolean;
  reason?: string;
}

export interface CreateTenantPayload {
  name: string;
  keyword: string;
  plan?: TenantPlan;
  ownerFirstName: string;
  ownerLastName: string;
  ownerEmail: string;
  ownerPassword: string;
  metaConfig?: TenantMetaConfig;
}

export interface UpdateTenantPayload {
  name?: string;
  status?: TenantStatus;
  metaConfig?: TenantMetaConfig;
}

export interface CreateTenantResponse {
  tenant: Tenant;
  owner: {
    _id: string;
    email: string;
    firstName: string;
    lastName: string;
    role: string;
    tenantId: string;
  };
}
