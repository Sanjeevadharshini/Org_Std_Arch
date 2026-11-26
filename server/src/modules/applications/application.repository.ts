import { BaseTenantRepository } from '../../core/database/base-tenant.repository.js';
import { ApplicationDocument, ApplicationModel } from './application.schema.js';
import { tenantContext } from '../../core/database/tenant-context.js';

export class ApplicationRepository extends BaseTenantRepository<ApplicationDocument> {
  constructor() {
    super(ApplicationModel);
  }

  public async findByAppId(appId: string): Promise<ApplicationDocument | null> {
    const isSuper = tenantContext.isSuperAdmin();
    const tenantId = this.getTenantId();
    return this.activeModel
      .findOne({
        ...(isSuper ? {} : { tenantId }),
        appId: appId.toLowerCase(),
        isDeleted: { $ne: true }
      })
      .exec();
  }

  public async findByApiKey(apiKey: string): Promise<ApplicationDocument | null> {
    const isSuper = tenantContext.isSuperAdmin();
    const tenantId = this.getTenantId();
    return this.activeModel
      .findOne({
        ...(isSuper ? {} : { tenantId }),
        apiKey,
        isDeleted: { $ne: true }
      })
      .exec();
  }

  public async countActive(): Promise<number> {
    const isSuper = tenantContext.isSuperAdmin();
    const tenantId = this.getTenantId();
    return this.activeModel.countDocuments({
      ...(isSuper ? {} : { tenantId }),
      isActive: true,
      isDeleted: { $ne: true }
    });
  }

  public async getStats(appIds?: string[]): Promise<{
    total: number;
    active: number;
    inactive: number;
    verified: number;
  }> {
    const baseFilter: Record<string, unknown> = {
      isDeleted: { $ne: true }
    };
    if (appIds !== undefined) {
      baseFilter.appId = { $in: appIds };
    }

    const [total, active, inactive, verified] = await Promise.all([
      this.activeModel.countDocuments(baseFilter),
      this.activeModel.countDocuments({ ...baseFilter, isActive: true }),
      this.activeModel.countDocuments({ ...baseFilter, isActive: false }),
      this.activeModel.countDocuments({ ...baseFilter, lastPingStatus: 'success' })
    ]);

    return { total, active, inactive, verified };
  }
}
