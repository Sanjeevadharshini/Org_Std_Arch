import { TenantRepository } from './tenant.repository.js';
import { TenantDocument } from './tenant.schema.js';
import { UserModel } from '../users/user.schema.js';
import { UserDirectoryModel } from '../users/user-directory.schema.js';
import { MetaHealthModel } from '../meta-health/meta-health.schema.js';
import { hashPassword } from '../../core/security/password.js';
import { buildTenantDbName, getScopedModel, normalizeTenantKeyword } from '../../core/database/tenant-db.manager.js';
import { ConflictError, NotFoundError, ValidationError } from '../../utils/errors.js';
import { PaginatedResult, QueryOptions } from '../../core/database/base-tenant.repository.js';
import { TenantMetaConfig, TenantStatus } from '../../core/types/tenant.types.js';

const RESERVED_KEYWORDS = new Set(['admin', 'root', 'test', 'local', 'hub']);

export class TenantService {
  constructor(private readonly tenantRepo: TenantRepository = new TenantRepository()) {}

  private async syncMetaHealthInTenantDb(
    tenantId: string,
    dbName: string,
    fallbackBusinessName: string,
    metaConfig?: TenantMetaConfig
  ): Promise<void> {
    if (!metaConfig) return;
    const wabaId = metaConfig.wabaId?.trim();
    const phoneNumberId = metaConfig.phoneNumberId?.trim();
    if (!wabaId || !phoneNumberId) {
      return;
    }

    const businessName = metaConfig.businessName?.trim() || fallbackBusinessName;
    const scopedMetaModel = getScopedModel(MetaHealthModel, dbName);
    await scopedMetaModel.findOneAndUpdate(
      { tenantId, wabaId },
      {
        tenantId,
        wabaId,
        businessManagerId: metaConfig.businessManagerId?.trim() || wabaId,
        businessName,
        phoneNumberId,
        displayPhoneNumber: metaConfig.displayPhoneNumber?.trim() || '',
        verifiedName: metaConfig.verifiedName?.trim() || businessName,
        isDeleted: false
      },
      { upsert: true, new: true }
    ).exec();
  }

  public async checkKeywordAvailability(rawKeyword: string): Promise<{
    keyword: string;
    available: boolean;
    reason?: string;
  }> {
    const keyword = normalizeTenantKeyword(rawKeyword);

    if (!keyword || keyword.length < 2 || keyword.length > 5 || !/^[a-z][a-z0-9_]{1,4}$/.test(keyword)) {
      return {
        keyword,
        available: false,
        reason: 'Keyword must start with a letter and be 2 to 5 characters (lowercase letters, numbers, or _).'
      };
    }

    if (RESERVED_KEYWORDS.has(keyword)) {
      return {
        keyword,
        available: false,
        reason: `Keyword "${keyword}" is reserved.`
      };
    }

    const existing = await this.tenantRepo.findByKeyword(keyword);
    if (existing) {
      return {
        keyword,
        available: false,
        reason: `Keyword "${keyword}" is already taken.`
      };
    }

    return {
      keyword,
      available: true
    };
  }

  public async createTenant(data: {
    name: string;
    keyword: string;
    plan?: 'free' | 'starter' | 'pro' | 'enterprise';
    ownerFirstName: string;
    ownerLastName: string;
    ownerEmail: string;
    ownerPassword: string;
    metaConfig?: TenantMetaConfig;
  }): Promise<{ tenant: TenantDocument; owner: Record<string, unknown> }> {
    const availability = await this.checkKeywordAvailability(data.keyword);
    if (!availability.available) {
      if (availability.reason?.includes('already taken')) {
        throw new ConflictError(availability.reason);
      }
      throw new ValidationError(availability.reason || 'Invalid tenant keyword.');
    }

    const normalizedEmail = data.ownerEmail.trim().toLowerCase();

    const [existingMasterUser, existingDir] = await Promise.all([
      UserModel.findOne({ email: normalizedEmail, isDeleted: { $ne: true } }).exec(),
      UserDirectoryModel.findOne({ email: normalizedEmail }).exec()
    ]);

    if (existingMasterUser || existingDir) {
      throw new ConflictError(`Email "${normalizedEmail}" is already registered on the platform.`);
    }

    const dbName = buildTenantDbName(availability.keyword);
    const tenant = await this.tenantRepo.create({
      name: data.name.trim(),
      slug: availability.keyword,
      keyword: availability.keyword,
      dbName,
      ownerEmail: normalizedEmail,
      ownerName: `${data.ownerFirstName.trim()} ${data.ownerLastName.trim()}`,
      metaConfig: data.metaConfig,
      status: 'active',
      plan: 'free',
      isDeleted: false
    });

    // Provision Dedicated Tenant DB & create the Initial Tenant Owner inside it
    const tenantUserModel = getScopedModel(UserModel, dbName);
    const hashedPassword = await hashPassword(data.ownerPassword);

    const owner = await tenantUserModel.create({
      tenantId: tenant._id.toString(),
      email: normalizedEmail,
      password: hashedPassword,
      firstName: data.ownerFirstName.trim(),
      lastName: data.ownerLastName.trim(),
      role: 'TENANT_OWNER',
      assignedApplications: [],
      isActive: true,
      isDeleted: false
    });

    // Seed Meta Cloud API config inside Dedicated Tenant DB when provided
    await this.syncMetaHealthInTenantDb(tenant._id.toString(), dbName, tenant.name, data.metaConfig);

    // Register global email route in Master UserDirectory
    await UserDirectoryModel.create({
      email: normalizedEmail,
      userId: owner._id.toString(),
      tenantId: tenant._id.toString(),
      tenantSlug: availability.keyword,
      dbName,
      role: 'TENANT_OWNER',
      isActive: true
    });

    return {
      tenant,
      owner: {
        _id: owner._id,
        email: owner.email,
        firstName: owner.firstName,
        lastName: owner.lastName,
        role: owner.role,
        tenantId: owner.tenantId
      }
    };
  }

  public async getTenantStats(): Promise<{
    total: number;
    active: number;
    inactive: number;
    metaConfigured: number;
  }> {
    const notDeleted = { isDeleted: { $ne: true } };
    const [total, active, inactive, metaConfigured] = await Promise.all([
      this.tenantRepo.count(notDeleted),
      this.tenantRepo.count({ ...notDeleted, status: 'active' }),
      this.tenantRepo.count({ ...notDeleted, status: 'inactive' }),
      this.tenantRepo.count({
        ...notDeleted,
        $or: [
          { 'metaConfig.wabaId': { $exists: true, $ne: '' } },
          { 'metaConfig.phoneNumberId': { $exists: true, $ne: '' } }
        ]
      })
    ]);

    return { total, active, inactive, metaConfigured };
  }

  public async getTenantById(id: string): Promise<TenantDocument> {
    const tenant = await this.tenantRepo.findOne({ _id: id, isDeleted: { $ne: true } });
    if (!tenant) {
      throw new NotFoundError('Tenant');
    }
    return tenant;
  }

  public async listTenants(
    filter: { search?: string; status?: string } = {},
    options: QueryOptions = {}
  ): Promise<PaginatedResult<TenantDocument>> {
    const query: Record<string, unknown> = { isDeleted: { $ne: true } };
    if (filter.status) {
      query.status = filter.status;
    }
    if (filter.search) {
      query.$or = [
        { name: { $regex: filter.search, $options: 'i' } },
        { keyword: { $regex: filter.search, $options: 'i' } },
        { ownerEmail: { $regex: filter.search, $options: 'i' } },
        { ownerName: { $regex: filter.search, $options: 'i' } }
      ];
    }
    return this.tenantRepo.find(query, options);
  }

  public async updateTenant(
    id: string,
    data: { name?: string; status?: TenantStatus; metaConfig?: TenantMetaConfig }
  ): Promise<TenantDocument> {
    const existing = await this.getTenantById(id);
    const updated = await this.tenantRepo.updateById(id, {
      ...(data.name !== undefined ? { name: data.name.trim() } : {}),
      ...(data.status !== undefined ? { status: data.status } : {}),
      ...(data.metaConfig !== undefined ? { metaConfig: data.metaConfig } : {})
    });

    if (!updated) {
      throw new NotFoundError('Tenant');
    }

    if (data.status !== undefined) {
      await UserDirectoryModel.updateMany(
        { tenantId: id },
        { $set: { isActive: data.status === 'active' } }
      ).exec();
    }

    if (data.metaConfig) {
      await this.syncMetaHealthInTenantDb(id, existing.dbName, updated.name, data.metaConfig);
    }

    return updated;
  }

  public async updateTenantStatus(id: string, status: TenantStatus): Promise<TenantDocument> {
    return this.updateTenant(id, { status });
  }

  public async deleteTenant(id: string): Promise<void> {
    await this.getTenantById(id);
    await this.tenantRepo.updateById(id, {
      isDeleted: true,
      deletedAt: new Date(),
      status: 'inactive'
    });
    await UserDirectoryModel.updateMany({ tenantId: id }, { $set: { isActive: false } }).exec();
  }
}
