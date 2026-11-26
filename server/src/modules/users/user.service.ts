import { UserRepository } from './user.repository.js';
import { UserDocument, UserModel } from './user.schema.js';
import { UserDirectoryModel } from './user-directory.schema.js';
import { ApplicationModel } from '../applications/application.schema.js';
import { hashPassword } from '../../core/security/password.js';
import { ConflictError, NotFoundError, ValidationError, ForbiddenError } from '../../utils/errors.js';
import { PaginatedResult, QueryOptions } from '../../core/database/base-tenant.repository.js';
import { tenantContext } from '../../core/database/tenant-context.js';
import { getScopedModel } from '../../core/database/tenant-db.manager.js';
import { UserRole, UserRestrictions } from '../../core/types/user.types.js';

const OWNER_MANAGEABLE_ROLES: UserRole[] = ['TENANT_ADMIN', 'TENANT_TECH', 'TENANT_MARKETING'];
const ADMIN_MANAGEABLE_ROLES: UserRole[] = ['TENANT_TECH', 'TENANT_MARKETING'];

export class UserService {
  constructor(private readonly userRepo: UserRepository = new UserRepository()) {}

  private getManageableRoles(actorRole?: string): UserRole[] {
    if (actorRole === 'SUPER_ADMIN') {
      return ['SUPER_ADMIN', 'TENANT_OWNER', 'TENANT_ADMIN', 'TENANT_TECH', 'TENANT_MARKETING'];
    }
    if (actorRole === 'TENANT_OWNER') {
      return OWNER_MANAGEABLE_ROLES;
    }
    if (actorRole === 'TENANT_ADMIN') {
      return ADMIN_MANAGEABLE_ROLES;
    }
    return [];
  }

  /**
   * Validates that all assigned applications exist, are currently ACTIVE,
   * belong to the requester's tenant (unless requester is Super Admin),
   * and are included in the requester's authorized application pool (for Tenant Admins).
   */
  private async validateActiveApplications(appIds?: string[], allowedPool?: string[]): Promise<void> {
    if (!appIds || appIds.length === 0) return;

    const isSuper = tenantContext.isSuperAdmin();
    const tenantId = tenantContext.getTenantId();

    // Tenant Admins with explicitly assigned app pools can only assign from their own pool
    if (!isSuper && allowedPool && allowedPool.length > 0) {
      const unauthorizedApp = appIds.find((id) => !allowedPool.includes(id));
      if (unauthorizedApp) {
        throw new ForbiddenError(`You do not have access to manage or assign application "${unauthorizedApp}".`);
      }
    }

    const scopedAppModel = getScopedModel(ApplicationModel, tenantContext.getDbName());
    const activeApps = await scopedAppModel.find({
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
      role?: UserRole;
      assignedApplications?: string[];
      restrictions?: UserRestrictions;
    },
    allowedPool?: string[],
    actorRole?: string
  ): Promise<UserDocument> {
    const isSuper = tenantContext.isSuperAdmin();
    const targetRole: UserRole = data.role ?? 'TENANT_MARKETING';

    if (!tenantContext.getDbName() && targetRole !== 'SUPER_ADMIN') {
      throw new ValidationError('Select a dedicated Tenant workspace first before creating tenant-level users.');
    }

    if (!isSuper) {
      const allowedRoles = this.getManageableRoles(actorRole);
      if (!allowedRoles.includes(targetRole)) {
        throw new ForbiddenError(`Your role cannot create users with role "${targetRole}".`);
      }
    }

    const normalizedEmail = data.email.trim().toLowerCase();
    const [existingInActiveDb, existingMasterUser, existingDir] = await Promise.all([
      this.userRepo.findByEmailWithPassword(normalizedEmail),
      UserModel.findOne({ email: normalizedEmail, isDeleted: { $ne: true } }).exec(),
      UserDirectoryModel.findOne({ email: normalizedEmail }).exec()
    ]);

    if (existingInActiveDb || existingMasterUser || existingDir) {
      throw new ConflictError(`User with email "${normalizedEmail}" already exists.`);
    }

    if (data.assignedApplications && data.assignedApplications.length > 0) {
      await this.validateActiveApplications(data.assignedApplications, allowedPool);
    }

    const hashedPassword = await hashPassword(data.password);
    const assignedApps = data.assignedApplications ?? [];
    const normalizedRestrictions: UserRestrictions | undefined =
      targetRole === 'TENANT_MARKETING'
        ? {
            allowedApps: data.restrictions?.allowedApps ?? assignedApps,
            allowedTabs: data.restrictions?.allowedTabs ?? ['templates', 'broadcasting'],
            dailySendLimit: data.restrictions?.dailySendLimit
          }
        : undefined;

    const createdUser = await this.userRepo.create({
      email: normalizedEmail,
      password: hashedPassword,
      firstName: data.firstName,
      lastName: data.lastName,
      role: targetRole,
      assignedApplications: assignedApps,
      ...(normalizedRestrictions ? { restrictions: normalizedRestrictions } : {}),
      isActive: true
    });

    // Register in Master UserDirectory for global email-based routing
    await UserDirectoryModel.findOneAndUpdate(
      { email: normalizedEmail },
      {
        email: normalizedEmail,
        userId: createdUser._id.toString(),
        tenantId: createdUser.tenantId,
        tenantSlug: tenantContext.getTenantSlug(),
        dbName: tenantContext.getDbName(),
        role: createdUser.role,
        isActive: createdUser.isActive
      },
      { upsert: true, new: true }
    ).exec();

    return createdUser;
  }

  public async getUserStats(
    actorRole?: string,
    allowedPool?: string[]
  ): Promise<{
    total: number;
    active: number;
    inactive: number;
    superAdmins: number;
    ownersAndAdmins: number;
    techUsers: number;
    marketingUsers: number;
  }> {
    const isSuper = tenantContext.isSuperAdmin();
    const allowedRoles = this.getManageableRoles(actorRole);
    const queryFilter: Record<string, unknown> = isSuper ? {} : { role: { $in: allowedRoles } };

    if (!isSuper && allowedPool && allowedPool.length > 0) {
      queryFilter.assignedApplications = { $in: allowedPool };
    }

    const [total, active, inactive, superAdmins, ownersAndAdmins, techUsers, marketingUsers] =
      await Promise.all([
        this.userRepo.count(queryFilter),
        this.userRepo.count({ ...queryFilter, isActive: true }),
        this.userRepo.count({ ...queryFilter, isActive: false }),
        this.userRepo.count({ ...queryFilter, role: 'SUPER_ADMIN' }),
        this.userRepo.count({ ...queryFilter, role: { $in: ['TENANT_OWNER', 'TENANT_ADMIN'] } }),
        this.userRepo.count({ ...queryFilter, role: 'TENANT_TECH' }),
        this.userRepo.count({ ...queryFilter, role: 'TENANT_MARKETING' })
      ]);

    return {
      total,
      active,
      inactive,
      superAdmins,
      ownersAndAdmins,
      techUsers,
      marketingUsers
    };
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
    options: QueryOptions = {},
    actorRole?: string
  ): Promise<PaginatedResult<UserDocument>> {
    const isSuper = tenantContext.isSuperAdmin();
    const queryFilter: Record<string, unknown> = {};

    if (!isSuper) {
      const allowedRoles = this.getManageableRoles(actorRole);
      if (filter.role && allowedRoles.includes(filter.role as UserRole)) {
        queryFilter.role = filter.role;
      } else {
        queryFilter.role = { $in: allowedRoles };
      }
      if (filter.assignedApplications && Array.isArray(filter.assignedApplications) && filter.assignedApplications.length > 0) {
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
    allowedPool?: string[],
    actorRole?: string
  ): Promise<UserDocument> {
    const targetUser = await this.getUserById(id);
    const isSuper = tenantContext.isSuperAdmin();

    // Non-superadmins can only manage roles below their tier
    if (!isSuper) {
      const allowedRoles = this.getManageableRoles(actorRole);
      if (!allowedRoles.includes(targetUser.role)) {
        throw new ForbiddenError(`You are not authorized to modify a "${targetUser.role}" user.`);
      }
      if (data.role && !allowedRoles.includes(data.role)) {
        throw new ForbiddenError(`You are not authorized to assign role "${data.role}".`);
      }
    }

    if (data.assignedApplications && data.assignedApplications.length > 0) {
      await this.validateActiveApplications(data.assignedApplications, allowedPool);
    }

    const effectiveRole = (data.role ?? targetUser.role) as UserRole;
    const updatePayload: Partial<UserDocument> = { ...data };

    if (effectiveRole === 'TENANT_MARKETING') {
      const nextAssignedApps = data.assignedApplications ?? targetUser.assignedApplications ?? [];
      updatePayload.restrictions = {
        allowedApps: data.restrictions?.allowedApps ?? nextAssignedApps,
        allowedTabs: data.restrictions?.allowedTabs ?? targetUser.restrictions?.allowedTabs ?? ['templates', 'broadcasting'],
        dailySendLimit:
          data.restrictions?.dailySendLimit !== undefined
            ? data.restrictions.dailySendLimit
            : targetUser.restrictions?.dailySendLimit
      };
    } else if (data.role && data.role !== 'TENANT_MARKETING') {
      updatePayload.restrictions = undefined;
    }

    const updated = await this.userRepo.updateById(id, updatePayload);
    if (!updated) {
      throw new NotFoundError('User');
    }

    // Keep Master UserDirectory synchronized with live role/status
    await UserDirectoryModel.updateOne(
      { email: updated.email.toLowerCase() },
      {
        $set: {
          role: updated.role,
          isActive: updated.isActive
        }
      }
    ).exec();

    return updated;
  }

  public async resetUserPassword(id: string, newPassword: string, actorRole?: string): Promise<void> {
    const targetUser = await this.getUserById(id);
    const isSuper = tenantContext.isSuperAdmin();

    if (!isSuper) {
      const allowedRoles = this.getManageableRoles(actorRole);
      if (!allowedRoles.includes(targetUser.role)) {
        throw new ForbiddenError(`You are not authorized to reset password for "${targetUser.role}".`);
      }
    }

    const hashedPassword = await hashPassword(newPassword);
    await this.userRepo.updatePasswordHash(id, hashedPassword, true);
  }

  public async deleteUser(id: string, actorRole?: string): Promise<void> {
    const targetUser = await this.getUserById(id);
    const isSuper = tenantContext.isSuperAdmin();

    if (!isSuper) {
      const allowedRoles = this.getManageableRoles(actorRole);
      if (!allowedRoles.includes(targetUser.role)) {
        throw new ForbiddenError(`You are not authorized to delete "${targetUser.role}".`);
      }
    }

    await this.userRepo.softDeleteById(id);
    await UserDirectoryModel.deleteOne({ email: targetUser.email.toLowerCase() }).exec();
  }
}
