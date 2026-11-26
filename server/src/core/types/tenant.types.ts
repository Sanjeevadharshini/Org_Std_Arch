export type TenantStatus = 'active' | 'inactive';

export interface TenantMetaConfig {
  businessName?: string;
  verifiedName?: string;
  displayPhoneNumber?: string;
  wabaId?: string;
  businessManagerId?: string;
  phoneNumberId?: string;
}

export interface ITenant {
  id: string;
  name: string;
  slug: string;
  keyword: string;
  dbName: string;
  ownerEmail?: string;
  ownerName?: string;
  metaConfig?: TenantMetaConfig;
  status: TenantStatus;
  plan: 'free' | 'starter' | 'pro' | 'enterprise';
  isDeleted?: boolean;
  deletedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}
