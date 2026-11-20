import { UserRepository } from './user.repository.js';
import { UserDocument } from './user.schema.js';
import { ApplicationModel } from '../applications/application.schema.js';
import { hashPassword } from '../../core/security/password.js';
import { ConflictError, NotFoundError, ValidationError, ForbiddenError } from '../../utils/errors.js';
import { PaginatedResult, QueryOptions } from '../../core/database/base-tenant.repository.js';
import { tenantContext } from '../../core/database/tenant-context.js';

export class UserService {
  constructor(private readonly userRepo: UserRepository = new UserRepository()) {}

  /**
   * Validates that all assigned applications exist, are currently ACTIVE,
   * belong to the requester's tenant (unless requester is Super Admin),
   * and are included in the requester's authorized application pool (for Tenant Admins).
   */
  private async validateActiveApplications(appIds?: string[], allowedPool?: string[]): Promise<void> {
    if (!appIds || appIds.length === 0) return;

    const isSuper = tenantContext.isSuperAdmin();
    const tenantId = tenantContext.getTenantId();

    // Tenant Admins can only assign applications from their own assigned pool
    if (!isSuper && allowedPool) {
      const unauthorizedApp = appIds.find((id) => !allowedPool.includes(id));
      if (unauthorizedApp) {
        throw new ForbiddenError(`You do not have access to manage or assign application "${unauthorizedApp}".`);
      }
    }

    const activeApps = await ApplicationModel.find({
      appId: { $in: appIds },
      ...(isSuper ? {} : { tenantId }),
      isActive: true,
      isDeleted: { $ne: true }
    });

    const activeAppIds = new Set(activeApps.map((a) => a.appId));
    const invalidApp = appIds.find((id) => !activeAppIds.has(id));
    if (invalidApp) {
      throw new ValidationError(`Cannot assign inactive, non-existent, or unauthorized application "${invalidApp}".`);
    }
  }

  public async createUser(
    data: {
      email: string;
      password: string;
      firstName: string;
      lastName: string;
      role?: 'SUPER_ADMIN' | 'TENANT_ADMIN' | 'USER';
      assignedApplications?: string[];
    },
    allowedPool?: string[]
  ): Promise<UserDocument> {
    const isSuper = tenantContext.isSuperAdmin();

    // Tenant Admins can strictly create 'USER' role only
    if (!isSuper && data.role && data.role !== 'USER') {
      throw new ValidationError('Tenant Admins are only authorized to create Application Users.');
    }

    const existing = await this.userRepo.findByEmailWithPassword(data.email);
    if (existing) {
      throw new ConflictError(`User with email "${data.email}" already exists.`);
    }

    if (data.assignedApplications && data.assignedApplications.length > 0) {
      await this.validateActiveApplications(data.assignedApplications, allowedPool);
    }

    const hashedPassword = await hashPassword(data.password);

    return this.userRepo.create({
      email: data.email.toLowerCase(),
      password: hashedPassword,
      firstName: data.firstName,
      lastName: data.lastName,
      role: data.role ?? 'USER',
      assignedApplications: data.assignedApplications ?? [],
      isActive: true
    });
  }

  public async getUserById(id: string): Promise<UserDocument> {
    const user = await this.userRepo.findById(id);
    if (!user) {
      throw new NotFoundError('User');
    }
    return user;
  }

  public async listUsers(
    filter: Record<string, unknown> = {},
    options: QueryOptions = {}
  ): Promise<PaginatedResult<UserDocument>> {
    const isSuper = tenantContext.isSuperAdmin();
    const queryFilter: Record<string, unknown> = {};

    if (!isSuper) {
      // Non-superadmins (Tenant Admins) strictly only manage 'USER' role members
      queryFilter.role = 'USER';
      if (filter.assignedApplications && Array.isArray(filter.assignedApplications)) {
        queryFilter.assignedApplications = { $in: filter.assignedApplications };
      }
    } else if (filter.role) {
      queryFilter.role = filter.role;
    }

    if (filter.isActive !== undefined) queryFilter.isActive = filter.isActive;
    if (filter.search) {
      queryFilter.$or = [
        { firstName: { $regex: filter.search, $options: 'i' } },
        { lastName: { $regex: filter.search, $options: 'i' } },
        { email: { $regex: filter.search, $options: 'i' } }
      ];
    }

    return this.userRepo.find(queryFilter, options);
  }

  public async updateUser(
    id: string,
    data: Partial<UserDocument>,
    allowedPool?: string[]
  ): Promise<UserDocument> {
    const targetUser = await this.getUserById(id);
    const isSuper = tenantContext.isSuperAdmin();

    // Non-superadmins cannot modify a Super Admin user
    if (!isSuper && targetUser.role === 'SUPER_ADMIN') {
      throw new ForbiddenError('You are not authorized to modify a Super Admin user.');
    }

    // Non-superadmins cannot promote any user to SUPER_ADMIN or TENANT_ADMIN
    if (!isSuper && data.role && data.role !== 'USER') {
      throw new ValidationError('Tenant Admins are only authorized to manage Application Users.');
    }

    if (data.assignedApplications && data.assignedApplications.length > 0) {
      await this.validateActiveApplications(data.assignedApplications, allowedPool);
    }

    const updated = await this.userRepo.updateById(id, data);
    if (!updated) {
      throw new NotFoundError('User');
    }
    return updated;
  }

  public async deleteUser(id: string): Promise<void> {
    const targetUser = await this.getUserById(id);
    const isSuper = tenantContext.isSuperAdmin();

    if (!isSuper && targetUser.role === 'SUPER_ADMIN') {
      throw new ForbiddenError('You cannot delete a Super Admin user.');
    }

    await this.userRepo.softDeleteById(id);
  }
}
