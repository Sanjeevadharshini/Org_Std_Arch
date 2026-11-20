export type WabaTier = 'TIER_50' | 'TIER_250' | 'TIER_1K' | 'TIER_10K' | 'TIER_100K' | 'TIER_UNLIMITED';
export type QualityRating = 'GREEN' | 'YELLOW' | 'RED' | 'UNKNOWN';
export type NameStatus = 'APPROVED' | 'PENDING' | 'REJECTED' | 'AVAILABLE_WITHOUT_REVIEW';
export type CodeVerificationStatus = 'VERIFIED' | 'EXPIRED' | 'NOT_VERIFIED';

export interface MetaHealth {
  _id: string;
  tenantId: string;
  wabaId: string;
  businessManagerId: string;
  businessName: string;
  phoneNumberId: string;
  displayPhoneNumber: string;
  verifiedName: string;
  nameStatus: NameStatus;
  codeVerificationStatus: CodeVerificationStatus;
  messagingTier: WabaTier;
  tierLimit: number;
  current24HrUsage: number;
  qualityRating: QualityRating;
  isAccountRestricted: boolean;
  restrictionReason?: string;
  graphApiVersion: string;
  lastSyncedAt: string;
  lastSyncStatus: 'success' | 'failed';
  tokenExpiresAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface UpdateMetaConfigPayload {
  wabaId?: string;
  businessManagerId?: string;
  businessName?: string;
  phoneNumberId?: string;
  displayPhoneNumber?: string;
  verifiedName?: string;
}
