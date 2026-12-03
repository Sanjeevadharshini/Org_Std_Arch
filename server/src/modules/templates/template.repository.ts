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

    return this.activeModel.findOne({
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
    parameterFormat?: 'POSITIONAL' | 'NAMED';
    status: 'APPROVED' | 'PENDING' | 'REJECTED' | 'PAUSED';
    components: any[];
    applicationId: string;
    applicationIds: string[];
  }): Promise<TemplateDocument> {
    return this.activeModel.findOneAndUpdate(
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

  public async deleteRemovedTemplates(tenantId: string, activeMetaNames: string[]): Promise<void> {
    await this.activeModel.deleteMany({
      tenantId,
      name: { $nin: activeMetaNames }
    });
  }

  public async reTagByKeywords(appId: string, regexes: RegExp[]): Promise<void> {
    await this.activeModel.updateMany(
      {
        name: { $in: regexes },
        isDeleted: { $ne: true }
      },
      {
        $addToSet: { applicationIds: appId }
      }
    );
  }

  public async getStats(allowedAppIds?: string[]): Promise<{
    total: number;
    approved: number;
    utility: number;
    marketing: number;
    authentication: number;
  }> {
    const baseFilter: Record<string, unknown> = {
      isDeleted: { $ne: true }
    };

    if (allowedAppIds !== undefined) {
      baseFilter.$or = [
        { applicationIds: { $in: [...allowedAppIds, 'COMMON'] } },
        { applicationId: { $in: [...allowedAppIds, 'ALL', 'COMMON'] } }
      ];
    }

    const [total, approved, utility, marketing, authentication] = await Promise.all([
      this.activeModel.countDocuments(baseFilter),
      this.activeModel.countDocuments({ ...baseFilter, status: 'APPROVED' }),
      this.activeModel.countDocuments({ ...baseFilter, category: 'UTILITY' }),
      this.activeModel.countDocuments({ ...baseFilter, category: 'MARKETING' }),
      this.activeModel.countDocuments({ ...baseFilter, category: 'AUTHENTICATION' })
    ]);

    return { total, approved, utility, marketing, authentication };
  }
}
