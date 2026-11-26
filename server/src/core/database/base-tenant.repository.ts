import { Model, Document, FilterQuery, UpdateQuery, ClientSession } from 'mongoose';
import { tenantContext } from './tenant-context.js';
import { getScopedModel } from './tenant-db.manager.js';

export interface BaseTenantDocument extends Document {
  tenantId: string;
  isDeleted?: boolean;
  deletedAt?: Date;
  deletedBy?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface QueryOptions {
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  populate?: string | string[];
}

export abstract class BaseTenantRepository<T extends BaseTenantDocument> {
  constructor(protected readonly model: Model<T>) {}

  /**
   * Resolves the active Mongoose Model scoped to the request's dedicated
   * tenant database (when present in AsyncLocalStorage context).
   */
  protected get activeModel(): Model<T> {
    return getScopedModel<T>(this.model, tenantContext.getDbName());
  }

  protected getTenantId(): string {
    return tenantContext.getTenantId();
  }

  protected getUserId(): string | undefined {
    return tenantContext.getUserId();
  }

  public async create(data: Partial<T>, options?: { session?: ClientSession }): Promise<T> {
    const tenantId = this.getTenantId();
    const userId = this.getUserId();
    const scopedModel = this.activeModel;

    const record = new scopedModel({
      ...data,
      tenantId,
      createdBy: userId,
      isDeleted: false
    });

    return record.save({ session: options?.session });
  }

  public async findById(id: string, options?: { session?: ClientSession }): Promise<T | null> {
    const isSuper = tenantContext.isSuperAdmin();
    const tenantId = this.getTenantId();
    const query = this.activeModel.findOne({
      _id: id,
      ...(isSuper ? {} : { tenantId }),
      isDeleted: { $ne: true }
    } as FilterQuery<T>);

    if (options?.session) {
      query.session(options.session);
    }
    return query.exec();
  }

  public async findOne(filter: FilterQuery<T>): Promise<T | null> {
    const isSuper = tenantContext.isSuperAdmin();
    const tenantId = this.getTenantId();
    return this.activeModel.findOne({
      ...filter,
      ...(isSuper ? {} : { tenantId }),
      isDeleted: { $ne: true }
    } as FilterQuery<T>).exec();
  }

  public async find(filter: FilterQuery<T> = {}, options: QueryOptions = {}): Promise<PaginatedResult<T>> {
    const isSuper = tenantContext.isSuperAdmin();
    const tenantId = this.getTenantId();
    const page = Math.max(1, options.page ?? 1);
    const limit = Math.min(100, Math.max(1, options.limit ?? 10));
    const skip = (page - 1) * limit;

    const sortBy = options.sortBy ?? 'createdAt';
    const sortOrder = options.sortOrder === 'asc' ? 1 : -1;
    const sort: Record<string, 1 | -1> = { [sortBy]: sortOrder };

    const scopedFilter = {
      ...filter,
      ...(isSuper ? {} : { tenantId }),
      isDeleted: { $ne: true }
    } as FilterQuery<T>;

    const scopedModel = this.activeModel;
    const [items, total] = await Promise.all([
      scopedModel.find(scopedFilter).sort(sort).skip(skip).limit(limit).exec(),
      scopedModel.countDocuments(scopedFilter).exec()
    ]);

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1
    };
  }

  public async updateById(
    id: string,
    update: UpdateQuery<T>,
    options?: { session?: ClientSession }
  ): Promise<T | null> {
    const isSuper = tenantContext.isSuperAdmin();
    const tenantId = this.getTenantId();
    const userId = this.getUserId();

    const query = this.activeModel.findOneAndUpdate(
      {
        _id: id,
        ...(isSuper ? {} : { tenantId }),
        isDeleted: { $ne: true }
      } as FilterQuery<T>,
      {
        ...update,
        updatedBy: userId
      },
      { new: true, runValidators: true }
    );

    if (options?.session) {
      query.session(options.session);
    }
    return query.exec();
  }

  public async softDeleteById(
    id: string,
    deletedBy?: string,
    options?: { session?: ClientSession }
  ): Promise<T | null> {
    const isSuper = tenantContext.isSuperAdmin();
    const tenantId = this.getTenantId();
    const userId = deletedBy ?? this.getUserId();

    const query = this.activeModel.findOneAndUpdate(
      {
        _id: id,
        ...(isSuper ? {} : { tenantId }),
        isDeleted: { $ne: true }
      } as FilterQuery<T>,
      {
        isDeleted: true,
        deletedAt: new Date(),
        deletedBy: userId
      },
      { new: true }
    );

    if (options?.session) {
      query.session(options.session);
    }
    return query.exec();
  }

  public async hardDeleteById(id: string): Promise<boolean> {
    const isSuper = tenantContext.isSuperAdmin();
    const tenantId = this.getTenantId();
    const result = await this.activeModel.deleteOne({
      _id: id,
      ...(isSuper ? {} : { tenantId })
    } as FilterQuery<T>).exec();
    return result.deletedCount > 0;
  }

  public async count(filter: FilterQuery<T> = {}): Promise<number> {
    const isSuper = tenantContext.isSuperAdmin();
    const tenantId = this.getTenantId();
    return this.activeModel.countDocuments({
      ...filter,
      ...(isSuper ? {} : { tenantId }),
      isDeleted: { $ne: true }
    } as FilterQuery<T>).exec();
  }
}
