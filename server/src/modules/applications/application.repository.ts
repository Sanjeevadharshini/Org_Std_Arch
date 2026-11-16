import { BaseTenantRepository } from '../../core/database/base-tenant.repository.js';
import { ApplicationDocument, ApplicationModel } from './application.schema.js';

export class ApplicationRepository extends BaseTenantRepository<ApplicationDocument> {
  constructor() {
    super(ApplicationModel);
  }

  public async findByAppId(appId: string): Promise<ApplicationDocument | null> {
    const tenantId = this.getTenantId();
    return this.model
      .findOne({
        tenantId,
        appId: appId.toLowerCase(),
        isDeleted: { $ne: true }
      })
      .exec();
  }

  public async findByApiKey(apiKey: string): Promise<ApplicationDocument | null> {
    const tenantId = this.getTenantId();
    return this.model
      .findOne({
        tenantId,
        apiKey,
        isDeleted: { $ne: true }
      })
      .exec();
  }

  public async countActive(): Promise<number> {
    const tenantId = this.getTenantId();
    return this.model.countDocuments({
      tenantId,
      isActive: true,
      isDeleted: { $ne: true }
    });
  }
}
