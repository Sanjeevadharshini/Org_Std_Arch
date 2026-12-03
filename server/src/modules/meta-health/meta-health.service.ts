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
import { NotFoundError, ValidationError } from '../../utils/errors.js';
import { env } from '../../config/env.js';
import { ActivityLogService } from '../activity-logs/activity-log.service.js';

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
   * Returns null when the tenant has not configured Meta Cloud API credentials yet.
   */
  public async getAccountHealth(): Promise<MetaHealthDocument | null> {
    return this.metaRepo.getTenantHealth();
  }

  /**
   * Creates or updates Meta Configuration IDs & Phone settings for the active tenant.
   */
  public async updateConfig(input: UpdateMetaConfigInput): Promise<MetaHealthDocument> {
    const existing = await this.metaRepo.getTenantHealth();

    if (!existing) {
      if (!input.wabaId || !input.phoneNumberId) {
        throw new ValidationError('WABA ID and Phone Number ID are required to configure Meta Cloud API.');
      }

      const live = await this.fetchLiveMetaGraphData(input.phoneNumberId, input.wabaId);
      const messagingTier = (live.phoneData?.messaging_limit_tier || 'TIER_250') as WabaTier;
      const tierLimit = this.mapTierLimit(messagingTier);

      return this.metaRepo.create({
        wabaId: input.wabaId,
        businessManagerId: input.businessManagerId || input.wabaId,
        businessName: input.businessName || live.wabaData?.name || 'N/A',
        phoneNumberId: input.phoneNumberId,
        displayPhoneNumber: input.displayPhoneNumber || live.phoneData?.display_phone_number || 'N/A',
        verifiedName: input.verifiedName || live.phoneData?.verified_name || 'N/A',
        nameStatus: (live.phoneData?.name_status || 'PENDING') as NameStatus,
        codeVerificationStatus: (live.phoneData?.code_verification_status || 'NOT_VERIFIED') as CodeVerificationStatus,
        messagingTier,
        tierLimit,
        current24HrUsage: 0,
        qualityRating: (live.phoneData?.quality_rating || 'UNKNOWN') as QualityRating,
        isAccountRestricted: false,
        graphApiVersion: env.META_GRAPH_VERSION || 'v21.0',
        lastSyncedAt: new Date(),
        lastSyncStatus: live.phoneData ? 'success' : 'failed'
      });
    }

    const updated = await this.metaRepo.updateById(existing._id.toString(), input);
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
    const health = await this.metaRepo.getTenantHealth();
    if (!health || !health.phoneNumberId || !health.wabaId) {
      throw new ValidationError('Meta Cloud API credentials are not configured for this workspace yet.');
    }

    const live = await this.fetchLiveMetaGraphData(health.phoneNumberId, health.wabaId);
    const syncSucceeded = Boolean(live.phoneData);

    const messagingTier = (live.phoneData?.messaging_limit_tier || health.messagingTier) as WabaTier;
    const tierLimit = this.mapTierLimit(messagingTier);

    const updatePayload: Record<string, unknown> = {
      lastSyncedAt: new Date(),
      lastSyncStatus: syncSucceeded ? 'success' : 'failed',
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

    const message = syncSucceeded
      ? `Account synchronized with Meta Graph API (${env.META_GRAPH_VERSION || 'v21.0'}). Phone: ${updated.displayPhoneNumber}, Rating: ${updated.qualityRating}`
      : live.error || 'Could not reach Meta Graph API. Check META_ACCESS_TOKEN and configured IDs.';

    ActivityLogService.record({
      level: syncSucceeded ? 'INFO' : 'WARN',
      stage: 'META_HEALTH',
      event: syncSucceeded ? 'Meta Health Synced' : 'Meta Health Sync Failed',
      message,
      code: syncSucceeded ? updated.qualityRating || 'SYNCED' : 'SYNC_FAILED',
      metadata: {
        phoneNumberId: health.phoneNumberId,
        wabaId: health.wabaId,
        messagingTier: updated.messagingTier,
        codeVerificationStatus: updated.codeVerificationStatus
      }
    });

    return {
      success: syncSucceeded,
      message,
      syncedAt: new Date(),
      health: updated
    };
  }
}
