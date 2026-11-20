import { BaseTenantRepository } from '../../core/database/base-tenant.repository.js';
import { TemplateDocument, TemplateModel } from './template.schema.js';
import { tenantContext } from '../../core/database/tenant-context.js';

export class TemplateRepository extends BaseTenantRepository<TemplateDocument> {
  constructor() {
    super(TemplateModel);
  }

  public async findByName(name: string): Promise<TemplateDocument | null> {
    const isSuper = tenantContext.isSuperAdmin();
    const tenantId = this.getTenantId();

    return this.model.findOne({
      name,
      ...(isSuper ? {} : { tenantId }),
      isDeleted: { $ne: true }
    }).exec();
  }

  public async upsertSyncedTemplate(data: {
    tenantId: string;
    metaId: string;
    name: string;
    category: 'MARKETING' | 'UTILITY' | 'AUTHENTICATION';
    language: string;
    status: 'APPROVED' | 'PENDING' | 'REJECTED' | 'PAUSED';
    components: any[];
    applicationId: string;
    applicationIds: string[];
  }): Promise<TemplateDocument> {
    return this.model.findOneAndUpdate(
      { tenantId: data.tenantId, name: data.name },
      {
        $set: {
          ...data,
          lastSyncedAt: new Date(),
          isDeleted: false
        }
      },
      { upsert: true, new: true }
    ).exec() as Promise<TemplateDocument>;
  }
}
