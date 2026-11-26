import { BaseTenantRepository } from '../../core/database/base-tenant.repository.js';
import { BotFlowDocument, BotFlowModel } from './bot-flow.schema.js';
import { tenantContext } from '../../core/database/tenant-context.js';

export class BotFlowRepository extends BaseTenantRepository<BotFlowDocument> {
  constructor() {
    super(BotFlowModel);
  }

  public async findByFlowId(flowId: string): Promise<BotFlowDocument | null> {
    const isSuper = tenantContext.isSuperAdmin();
    const tenantId = this.getTenantId();

    return this.activeModel.findOne({
      flowId,
      ...(isSuper ? {} : { tenantId }),
      isDeleted: { $ne: true }
    }).exec();
  }

  public async findByMetaTemplateName(metaTemplateName: string): Promise<BotFlowDocument | null> {
    const isSuper = tenantContext.isSuperAdmin();
    const tenantId = this.getTenantId();

    return this.activeModel.findOne({
      metaTemplateName,
      ...(isSuper ? {} : { tenantId }),
      isDeleted: { $ne: true }
    }).exec();
  }
}
