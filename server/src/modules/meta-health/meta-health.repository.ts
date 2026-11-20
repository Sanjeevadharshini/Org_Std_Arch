import { BaseTenantRepository } from '../../core/database/base-tenant.repository.js';
import { MetaHealthDocument, MetaHealthModel } from './meta-health.schema.js';

export class MetaHealthRepository extends BaseTenantRepository<MetaHealthDocument> {
  constructor() {
    super(MetaHealthModel);
  }

  public async getTenantHealth(): Promise<MetaHealthDocument | null> {
    const list = await this.find({}, { limit: 1, sortBy: 'createdAt', sortOrder: 'desc' });
    return list.items[0] || null;
  }

  public async findByWabaId(wabaId: string): Promise<MetaHealthDocument | null> {
    return this.findOne({ wabaId });
  }
}
