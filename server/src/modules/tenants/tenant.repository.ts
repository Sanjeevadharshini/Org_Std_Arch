import { BaseSystemRepository } from '../../core/database/base-system.repository.js';
import { TenantDocument, TenantModel } from './tenant.schema.js';

export class TenantRepository extends BaseSystemRepository<TenantDocument> {
  constructor() {
    super(TenantModel);
  }

  public async findBySlug(slug: string): Promise<TenantDocument | null> {
    const normalized = slug.trim().toLowerCase();
    return this.model
      .findOne({ $or: [{ slug: normalized }, { keyword: normalized }], isDeleted: { $ne: true } })
      .exec();
  }

  public async findByKeyword(keyword: string): Promise<TenantDocument | null> {
    const normalized = keyword.trim().toLowerCase();
    return this.model
      .findOne({ $or: [{ keyword: normalized }, { slug: normalized }] })
      .exec();
  }

  public async count(filter: Record<string, unknown> = {}): Promise<number> {
    return this.model.countDocuments(filter).exec();
  }
}
