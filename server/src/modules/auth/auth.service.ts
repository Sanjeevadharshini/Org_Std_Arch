import { UserRepository } from '../users/user.repository.js';
import { TenantRepository } from '../tenants/tenant.repository.js';
import { UserDirectoryModel } from '../users/user-directory.schema.js';
import { UserModel } from '../users/user.schema.js';
import { comparePassword, hashPassword } from '../../core/security/password.js';
import { signAccessToken, signRefreshToken, verifyToken } from '../../core/security/jwt.js';
import { hashToken } from '../../core/security/crypto.js';
import { getScopedModel } from '../../core/database/tenant-db.manager.js';
import { AuthTokens, AuthUserPayload, ClientPlatform } from '../../core/types/user.types.js';
import { env } from '../../config/env.js';
import { UnauthorizedError, ConflictError, NotFoundError, ValidationError } from '../../utils/errors.js';
import { logger } from '../../core/logger/index.js';

export interface LoginDevicePayload {
  platform?: ClientPlatform;
  deviceId?: string;
  deviceName?: string;
  fcmToken?: string;
}

export class AuthService {
  constructor(
    private readonly userRepo: UserRepository = new UserRepository(),
    private readonly tenantRepo: TenantRepository = new TenantRepository()
  ) {}

  public async login(data: {
    email: string;
    password: string;
    tenantSlug?: string;
    device?: LoginDevicePayload;
  }): Promise<{ user: AuthUserPayload; tokens: AuthTokens }> {
    const normalizedEmail = data.email.trim().toLowerCase();
    let tenantId: string | undefined;
    let tenantSlug: string | undefined;
    let dbName: string | undefined;

    if (data.tenantSlug) {
      const tenant = await this.tenantRepo.findBySlug(data.tenantSlug);
      if (!tenant) {
        throw new NotFoundError(`Tenant "${data.tenantSlug}"`);
      }
      if (tenant.status !== 'active') {
        throw new UnauthorizedError('Tenant account is not active.');
      }
      tenantId = tenant._id.toString();
      tenantSlug = tenant.keyword || tenant.slug;
      dbName = tenant.dbName;
    }

    // 1. If no tenantSlug provided, resolve location via Master User or UserDirectory
    let user = dbName
      ? await this.userRepo.findByEmailWithPassword(normalizedEmail, tenantId, dbName)
      : await this.userRepo.findByEmailWithPassword(normalizedEmail, undefined, undefined);

    if (!user && !data.tenantSlug) {
      const dirEntry = await UserDirectoryModel.findOne({ email: normalizedEmail }).lean().exec();
      if (dirEntry) {
        tenantId = dirEntry.tenantId;
        tenantSlug = dirEntry.tenantSlug;
        dbName = dirEntry.dbName;

        if (dirEntry.tenantId !== 'system_root') {
          const tenant = await this.tenantRepo.findById(dirEntry.tenantId);
          if (!tenant || tenant.status !== 'active') {
            throw new UnauthorizedError('Tenant account is not active.');
          }
          tenantSlug = tenant.keyword || tenant.slug;
          dbName = tenant.dbName;
        }

        user = await this.userRepo.findByEmailWithPassword(normalizedEmail, tenantId, dbName);
      }
    }

    if (!user) {
      throw new UnauthorizedError('Invalid email or password.');
    }

    if (!user.isActive) {
      throw new UnauthorizedError('User account has been deactivated.');
    }

    const isMatch = await comparePassword(data.password, user.password);
    if (!isMatch) {
      throw new UnauthorizedError('Invalid email or password.');
    }

    // If logging into a non-root tenant explicitly, verify tenant active & grab dbName
    if (user.tenantId !== 'system_root' && !dbName) {
      const tenant = await this.tenantRepo.findById(user.tenantId);
      if (tenant && tenant.status !== 'active') {
        throw new UnauthorizedError('Tenant account is not active.');
      }
      if (tenant) {
        tenantSlug = tenant.keyword || tenant.slug;
        dbName = tenant.dbName;
      }
    }

    const payload: AuthUserPayload = {
      userId: user._id.toString(),
      tenantId: user.tenantId,
      tenantSlug: user.tenantId === 'system_root' ? 'system_root' : tenantSlug,
      dbName,
      email: user.email,
      role: user.role,
      firstName: user.firstName,
      lastName: user.lastName,
      assignedApplications: user.assignedApplications ?? [],
      restrictions: user.restrictions
    };

    const accessToken = signAccessToken(payload, {
      secret: env.JWT_ACCESS_SECRET,
      expiresIn: env.JWT_ACCESS_EXPIRES_IN
    });

    const refreshToken = signRefreshToken(
      { userId: payload.userId, tenantId: payload.tenantId, tenantSlug: payload.tenantSlug, dbName: payload.dbName },
      {
        secret: env.JWT_REFRESH_SECRET,
        expiresIn: env.JWT_REFRESH_EXPIRES_IN
      }
    );

    // Upsert session into user's embedded sessions array in their active DB
    const platform = data.device?.platform || 'web';
    const hashedRefresh = hashToken(refreshToken);

    await this.userRepo.upsertSession(
      user._id.toString(),
      {
        platform,
        deviceId: data.device?.deviceId,
        deviceName: data.device?.deviceName,
        fcmToken: data.device?.fcmToken,
        refreshTokenHash: hashedRefresh,
        lastActiveAt: new Date()
      },
      dbName
    );

    return {
      user: payload,
      tokens: {
        accessToken,
        refreshToken,
        expiresIn: 900 // 15 mins in seconds
      }
    };
  }

  public async register(data: {
    email: string;
    password: string;
    firstName: string;
    lastName: string;
    tenantSlug: string;
    device?: LoginDevicePayload;
  }): Promise<{ user: AuthUserPayload; tokens: AuthTokens }> {
    const tenant = await this.tenantRepo.findBySlug(data.tenantSlug);
    if (!tenant) {
      throw new NotFoundError(`Tenant with slug "${data.tenantSlug}"`);
    }
    if (tenant.status !== 'active') {
      throw new UnauthorizedError('Tenant account is not active.');
    }

    const normalizedEmail = data.email.trim().toLowerCase();
    const dbName = tenant.dbName;

    const [existingInTenant, existingMaster, existingDir] = await Promise.all([
      this.userRepo.findByEmailWithPassword(normalizedEmail, tenant._id.toString(), dbName),
      UserModel.findOne({ email: normalizedEmail, isDeleted: { $ne: true } }).exec(),
      UserDirectoryModel.findOne({ email: normalizedEmail }).exec()
    ]);

    if (existingInTenant || existingMaster || existingDir) {
      throw new ConflictError('A user with this email address already exists on the platform.');
    }

    const hashedPassword = await hashPassword(data.password);
    const scopedUserModel = getScopedModel(UserModel, dbName);

    const newUser = await scopedUserModel.create({
      tenantId: tenant._id.toString(),
      email: normalizedEmail,
      password: hashedPassword,
      firstName: data.firstName,
      lastName: data.lastName,
      role: 'TENANT_MARKETING',
      isActive: true,
      isDeleted: false
    });

    const tenantSlug = tenant.keyword || tenant.slug;

    await UserDirectoryModel.create({
      email: normalizedEmail,
      userId: newUser._id.toString(),
      tenantId: tenant._id.toString(),
      tenantSlug,
      dbName,
      role: newUser.role,
      isActive: true
    });

    const payload: AuthUserPayload = {
      userId: newUser._id.toString(),
      tenantId: tenant._id.toString(),
      tenantSlug,
      dbName,
      email: newUser.email,
      role: newUser.role,
      firstName: newUser.firstName,
      lastName: newUser.lastName
    };

    const accessToken = signAccessToken(payload, {
      secret: env.JWT_ACCESS_SECRET,
      expiresIn: env.JWT_ACCESS_EXPIRES_IN
    });

    const refreshToken = signRefreshToken(
      { userId: payload.userId, tenantId: payload.tenantId, tenantSlug, dbName },
      {
        secret: env.JWT_REFRESH_SECRET,
        expiresIn: env.JWT_REFRESH_EXPIRES_IN
      }
    );

    const platform = data.device?.platform || 'web';
    const hashedRefresh = hashToken(refreshToken);

    await this.userRepo.upsertSession(
      newUser._id.toString(),
      {
        platform,
        deviceId: data.device?.deviceId,
        deviceName: data.device?.deviceName,
        fcmToken: data.device?.fcmToken,
        refreshTokenHash: hashedRefresh,
        lastActiveAt: new Date()
      },
      dbName
    );

    return {
      user: payload,
      tokens: {
        accessToken,
        refreshToken,
        expiresIn: 900
      }
    };
  }

  public async refreshToken(token: string): Promise<{ accessToken: string; expiresIn: number }> {
    try {
      const decoded = verifyToken<{ userId: string; tenantId: string; tenantSlug?: string; dbName?: string }>(
        token,
        env.JWT_REFRESH_SECRET
      );
      if (!decoded?.userId) {
        logger.warn('[AuthService] Refresh failed: malformed refresh token payload.');
        throw new UnauthorizedError('Your session has timed out. Please sign in again.');
      }

      const incomingHash = hashToken(token);
      const dbName = decoded.dbName;
      let tenantSlug = decoded.tenantSlug;

      if (decoded.tenantId && decoded.tenantId !== 'system_root') {
        const tenant = await this.tenantRepo.findById(decoded.tenantId);
        if (!tenant || tenant.status !== 'active') {
          throw new UnauthorizedError('Tenant workspace is inactive.');
        }
        tenantSlug = tenant.keyword;
      }

      // Verify user exists and is active in their respective DB
      const user = await this.userRepo.findByIdWithSessions(decoded.userId, dbName);
      if (!user || !user.isActive || user.isDeleted) {
        throw new UnauthorizedError('User account not found or deactivated.');
      }

      const sessions = user.sessions || [];
      const hasMatchingSession = sessions.some((s) => s.refreshTokenHash === incomingHash);

      if (sessions.length > 0 && !hasMatchingSession) {
        logger.warn('[AuthService] Refresh failed: no matching active session.');
        throw new UnauthorizedError('Your session has timed out. Please sign in again.');
      }

      if (hasMatchingSession) {
        await this.userRepo.touchSession(user._id.toString(), incomingHash, undefined, dbName);
      } else {
        await this.userRepo.upsertSession(
          user._id.toString(),
          {
            platform: 'web',
            refreshTokenHash: incomingHash,
            lastActiveAt: new Date()
          },
          dbName
        );
      }

      const payload: AuthUserPayload = {
        userId: user._id.toString(),
        tenantId: user.tenantId,
        tenantSlug,
        dbName,
        email: user.email,
        role: user.role,
        firstName: user.firstName,
        lastName: user.lastName,
        assignedApplications: user.assignedApplications ?? [],
        restrictions: user.restrictions
      };

      const accessToken = signAccessToken(payload, {
        secret: env.JWT_ACCESS_SECRET,
        expiresIn: env.JWT_ACCESS_EXPIRES_IN
      });

      return {
        accessToken,
        expiresIn: 900
      };
    } catch (error) {
      logger.error('[AuthService] Refresh token verification failed:', {
        error: error instanceof Error ? error.message : String(error)
      });
      throw new UnauthorizedError('Your session has timed out. Please sign in again.');
    }
  }

  public async changeOwnPassword(
    authUser: AuthUserPayload,
    data: { currentPassword: string; newPassword: string }
  ): Promise<void> {
    const dbName = authUser.dbName;
    const user = await this.userRepo.findByIdWithPassword(authUser.userId, dbName);
    if (!user) {
      throw new NotFoundError('User account');
    }

    const isMatch = await comparePassword(data.currentPassword, user.password);
    if (!isMatch) {
      throw new ValidationError('Current password is incorrect.');
    }

    if (data.currentPassword === data.newPassword) {
      throw new ValidationError('New password must be different from your current password.');
    }

    const hashed = await hashPassword(data.newPassword);
    await this.userRepo.updatePasswordHash(authUser.userId, hashed, false, dbName);
  }

  public async logout(userId?: string, refreshToken?: string, dbName?: string): Promise<void> {
    if (userId && refreshToken) {
      const incomingHash = hashToken(refreshToken);
      await this.userRepo.removeSession(userId, incomingHash, dbName);
    } else if (userId) {
      await this.userRepo.clearAllSessions(userId, dbName);
    }
  }
}
