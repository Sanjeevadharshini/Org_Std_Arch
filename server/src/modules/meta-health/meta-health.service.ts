import { MetaHealthRepository } from './meta-health.repository.js';
import { MetaHealthDocument } from './meta-health.schema.js';
import {
  UpdateMetaConfigInput,
  SyncResult,
  WabaTier,
  NameStatus,
  CodeVerificationStatus,
  QualityRating
} from './meta-health.types.js';
import { NotFoundError } from '../../utils/errors.js';
import { env } from '../../config/env.js';

export class MetaHealthService {
  constructor(private readonly metaRepo: MetaHealthRepository = new MetaHealthRepository()) {}

  /**
   * Helper to map Meta messaging limit tier to numeric 24-hr message limit
   */
  private mapTierLimit(tier: string): number {
    switch (tier) {
      case 'TIER_50':
        return 50;
      case 'TIER_250':
        return 250;
      case 'TIER_1K':
        return 1000;
      case 'TIER_10K':
        return 10000;
      case 'TIER_100K':
        return 100000;
      case 'TIER_UNLIMITED':
        return 1000000;
      default:
        return 250;
    }
  }

  /**
   * Directly fetches real-time WhatsApp Cloud API status from Meta Graph API
   */
  public async fetchLiveMetaGraphData(
    phoneId: string,
    wabaId: string
  ): Promise<{
    phoneData?: {
      display_phone_number?: string;
      verified_name?: string;
      quality_rating?: QualityRating;
      messaging_limit_tier?: WabaTier;
      code_verification_status?: CodeVerificationStatus;
      name_status?: NameStatus;
      id?: string;
    };
    wabaData?: {
      id?: string;
      name?: string;
      account_review_status?: string;
      currency?: string;
    };
    error?: string;
  }> {
    const version = env.META_GRAPH_VERSION || 'v21.0';
    const token = env.META_ACCESS_TOKEN;

    if (!token) {
      return { error: 'META_ACCESS_TOKEN is not configured.' };
    }

    const headers = {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json'
    };

    let phoneData;
    let wabaData;

    try {
      // 1. Fetch Phone Number status
      const phoneRes = await fetch(
        `https://graph.facebook.com/${version}/${phoneId}?fields=id,display_phone_number,verified_name,quality_rating,messaging_limit_tier,code_verification_status,name_status`,
        { headers }
      );
      const pJson = (await phoneRes.json()) as any;
      if (!pJson.error) {
        phoneData = pJson;
      } else {
        console.warn('[MetaHealthService] Phone fetch warning:', pJson.error.message);
      }
    } catch (err: any) {
      console.warn('[MetaHealthService] Network error fetching Phone status:', err.message);
    }

    try {
      // 2. Fetch WABA status
      const wabaRes = await fetch(
        `https://graph.facebook.com/${version}/${wabaId}?fields=id,name,account_review_status,currency`,
        { headers }
      );
      const wJson = (await wabaRes.json()) as any;
      if (!wJson.error) {
        wabaData = wJson;
      } else {
        console.warn('[MetaHealthService] WABA fetch warning:', wJson.error.message);
      }
    } catch (err: any) {
      console.warn('[MetaHealthService] Network error fetching WABA status:', err.message);
    }

    return { phoneData, wabaData };
  }

  /**
   * Retrieves the current Meta Account Health for the active tenant.
   * Connects to live Meta account using credentials from env if not configured.
   */
  public async getAccountHealth(): Promise<MetaHealthDocument> {
    let health = await this.metaRepo.getTenantHealth();

    const targetPhoneId = env.DEFAULT_PHONE_NUMBER_ID || '1319986831209104';
    const targetWabaId = env.DEFAULT_WABA_ID || '2119684115586236';

    if (!health) {
      // Fetch live data on initial creation if token exists
      const live = await this.fetchLiveMetaGraphData(targetPhoneId, targetWabaId);

      const messagingTier = (live.phoneData?.messaging_limit_tier || 'TIER_250') as WabaTier;
      const tierLimit = this.mapTierLimit(messagingTier);

      health = await this.metaRepo.create({
        wabaId: targetWabaId,
        businessManagerId: targetWabaId,
        businessName: live.wabaData?.name || 'Test Messaging Account',
        phoneNumberId: targetPhoneId,
        displayPhoneNumber: live.phoneData?.display_phone_number || '+1 555-606-3433',
        verifiedName: live.phoneData?.verified_name || 'Test Number',
        nameStatus: (live.phoneData?.name_status || 'AVAILABLE_WITHOUT_REVIEW') as NameStatus,
        codeVerificationStatus: (live.phoneData?.code_verification_status || 'EXPIRED') as CodeVerificationStatus,
        messagingTier,
        tierLimit,
        current24HrUsage: 0,
        qualityRating: (live.phoneData?.quality_rating || 'GREEN') as QualityRating,
        isAccountRestricted: false,
        graphApiVersion: env.META_GRAPH_VERSION || 'v21.0',
        lastSyncedAt: new Date(),
        lastSyncStatus: live.phoneData ? 'success' : 'failed',
        tokenExpiresAt: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000)
      });
    } else if (health.wabaId.startsWith('waba_') || health.phoneNumberId.startsWith('phone_')) {
      // Auto-migrate old dummy records to the live Meta account credentials
      const live = await this.fetchLiveMetaGraphData(targetPhoneId, targetWabaId);
      const messagingTier = (live.phoneData?.messaging_limit_tier || 'TIER_250') as WabaTier;
      const tierLimit = this.mapTierLimit(messagingTier);

      const updated = await this.metaRepo.updateById(health._id.toString(), {
        wabaId: targetWabaId,
        businessManagerId: targetWabaId,
        businessName: live.wabaData?.name || 'Test Messaging Account',
        phoneNumberId: targetPhoneId,
        displayPhoneNumber: live.phoneData?.display_phone_number || '+1 555-606-3433',
        verifiedName: live.phoneData?.verified_name || 'Test Number',
        nameStatus: (live.phoneData?.name_status || 'AVAILABLE_WITHOUT_REVIEW') as NameStatus,
        codeVerificationStatus: (live.phoneData?.code_verification_status || 'EXPIRED') as CodeVerificationStatus,
        messagingTier,
        tierLimit,
        current24HrUsage: 0,
        qualityRating: (live.phoneData?.quality_rating || 'GREEN') as QualityRating,
        lastSyncedAt: new Date(),
        lastSyncStatus: live.phoneData ? 'success' : 'failed'
      });

      if (updated) {
        health = updated;
      }
    }

    return health;
  }

  /**
   * Updates Meta Configuration IDs & Phone settings
   */
  public async updateConfig(input: UpdateMetaConfigInput): Promise<MetaHealthDocument> {
    const health = await this.getAccountHealth();
    const updated = await this.metaRepo.updateById(health._id.toString(), input);

    if (!updated) {
      throw new NotFoundError('Meta Health Profile');
    }

    return updated;
  }

  /**
   * Syncs with Meta Graph API
   * Refreshes quality rating, tier status, and real account verification
   */
  public async syncWithMeta(): Promise<SyncResult> {
    const health = await this.getAccountHealth();

    const phoneId = health.phoneNumberId || env.DEFAULT_PHONE_NUMBER_ID || '1319986831209104';
    const wabaId = health.wabaId || env.DEFAULT_WABA_ID || '2119684115586236';

    const live = await this.fetchLiveMetaGraphData(phoneId, wabaId);

    const messagingTier = (live.phoneData?.messaging_limit_tier || health.messagingTier) as WabaTier;
    const tierLimit = this.mapTierLimit(messagingTier);

    const updatePayload: Record<string, unknown> = {
      lastSyncedAt: new Date(),
      lastSyncStatus: live.phoneData ? 'success' : 'failed',
      tierLimit,
      messagingTier
    };

    if (live.phoneData?.display_phone_number) {
      updatePayload.displayPhoneNumber = live.phoneData.display_phone_number;
    }
    if (live.phoneData?.verified_name) {
      updatePayload.verifiedName = live.phoneData.verified_name;
    }
    if (live.phoneData?.quality_rating) {
      updatePayload.qualityRating = live.phoneData.quality_rating as QualityRating;
    }
    if (live.phoneData?.name_status) {
      updatePayload.nameStatus = live.phoneData.name_status as NameStatus;
    }
    if (live.phoneData?.code_verification_status) {
      updatePayload.codeVerificationStatus = live.phoneData.code_verification_status as CodeVerificationStatus;
    }
    if (live.wabaData?.name) {
      updatePayload.businessName = live.wabaData.name;
    }

    const updated = await this.metaRepo.updateById(health._id.toString(), updatePayload);

    if (!updated) {
      throw new NotFoundError('Meta Health Profile');
    }

    return {
      success: true,
      message: `Account synchronized with Meta Graph API (${env.META_GRAPH_VERSION || 'v21.0'}). Phone: ${updated.displayPhoneNumber}, Rating: ${updated.qualityRating}`,
      syncedAt: new Date(),
      health: updated
    };
  }
}
