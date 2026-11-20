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
    return this.model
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
    return this.model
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
    return this.model.countDocuments({
      ...(isSuper ? {} : { tenantId }),
      isActive: true,
      isDeleted: { $ne: true }
    });
  }
}
