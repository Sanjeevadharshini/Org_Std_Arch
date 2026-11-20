import { UserRepository } from '../users/user.repository.js';
import { TenantRepository } from '../tenants/tenant.repository.js';
import { comparePassword, hashPassword } from '../../core/security/password.js';
import { signAccessToken, signRefreshToken, verifyToken } from '../../core/security/jwt.js';
import { hashToken } from '../../core/security/crypto.js';
import { AuthTokens, AuthUserPayload, ClientPlatform } from '../../core/types/user.types.js';
import { env } from '../../config/env.js';
import { UnauthorizedError, ConflictError, NotFoundError } from '../../utils/errors.js';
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
    let tenantId: string | undefined;

    if (data.tenantSlug) {
      const tenant = await this.tenantRepo.findBySlug(data.tenantSlug);
      if (!tenant) {
        throw new NotFoundError(`Tenant "${data.tenantSlug}"`);
      }
      if (tenant.status !== 'active') {
        throw new UnauthorizedError('Tenant account is not active.');
      }
      tenantId = tenant._id.toString();
    }

    const user = await this.userRepo.findByEmailWithPassword(data.email, tenantId);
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

    if (!data.tenantSlug && user.tenantId !== 'system_root') {
      const tenant = await this.tenantRepo.findById(user.tenantId);
      if (tenant && tenant.status !== 'active') {
        throw new UnauthorizedError('Tenant account is not active.');
      }
    }

    const payload: AuthUserPayload = {
      userId: user._id.toString(),
      tenantId: user.tenantId,
      email: user.email,
      role: user.role,
      firstName: user.firstName,
      lastName: user.lastName,
      assignedApplications: user.assignedApplications || []
    };

    const accessToken = signAccessToken(payload, {
      secret: env.JWT_ACCESS_SECRET,
      expiresIn: env.JWT_ACCESS_EXPIRES_IN
    });

    const refreshToken = signRefreshToken(
      { userId: payload.userId, tenantId: payload.tenantId },
      {
        secret: env.JWT_REFRESH_SECRET,
        expiresIn: env.JWT_REFRESH_EXPIRES_IN
      }
    );

    // Upsert session into user's embedded sessions array (1 Web + 1 Mobile maximum)
    const platform = data.device?.platform || 'web';
    const hashedRefresh = hashToken(refreshToken);

    await this.userRepo.upsertSession(user._id.toString(), {
      platform,
      deviceId: data.device?.deviceId,
      deviceName: data.device?.deviceName,
      fcmToken: data.device?.fcmToken,
      refreshTokenHash: hashedRefresh,
      lastActiveAt: new Date()
    });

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

    const existingUser = await this.userRepo.findByEmailWithPassword(data.email, tenant._id.toString());
    if (existingUser) {
      throw new ConflictError('A user with this email address already exists in this tenant.');
    }

    const hashedPassword = await hashPassword(data.password);

    const newUser = await this.userRepo.create({
      tenantId: tenant._id.toString(),
      email: data.email.toLowerCase(),
      password: hashedPassword,
      firstName: data.firstName,
      lastName: data.lastName,
      role: 'USER',
      isActive: true
    });

    const payload: AuthUserPayload = {
      userId: newUser._id.toString(),
      tenantId: tenant._id.toString(),
      email: newUser.email,
      role: newUser.role
    };

    const accessToken = signAccessToken(payload, {
      secret: env.JWT_ACCESS_SECRET,
      expiresIn: env.JWT_ACCESS_EXPIRES_IN
    });

    const refreshToken = signRefreshToken(
      { userId: payload.userId, tenantId: payload.tenantId },
      {
        secret: env.JWT_REFRESH_SECRET,
        expiresIn: env.JWT_REFRESH_EXPIRES_IN
      }
    );

    const platform = data.device?.platform || 'web';
    const hashedRefresh = hashToken(refreshToken);

    await this.userRepo.upsertSession(newUser._id.toString(), {
      platform,
      deviceId: data.device?.deviceId,
      deviceName: data.device?.deviceName,
      fcmToken: data.device?.fcmToken,
      refreshTokenHash: hashedRefresh,
      lastActiveAt: new Date()
    });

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
      const decoded = verifyToken<{ userId: string; tenantId: string }>(token, env.JWT_REFRESH_SECRET);
      if (!decoded?.userId) {
        throw new UnauthorizedError('Malformed refresh token payload.');
      }

      const incomingHash = hashToken(token);

      // Verify user exists and is active
      const user = await this.userRepo.findByIdWithSessions(decoded.userId);
      if (!user || !user.isActive || user.isDeleted) {
        throw new UnauthorizedError('User account not found or deactivated.');
      }

      const sessions = user.sessions || [];
      const hasMatchingSession = sessions.some((s) => s.refreshTokenHash === incomingHash);

      // If user has sessions registered, ensure this session has not been revoked
      if (sessions.length > 0 && !hasMatchingSession) {
        throw new UnauthorizedError('Invalid, expired, or revoked refresh token.');
      }

      // If session exists, touch it. If user had no sessions yet (transitioning from earlier login), record it.
      if (hasMatchingSession) {
        await this.userRepo.touchSession(user._id.toString(), incomingHash);
      } else {
        await this.userRepo.upsertSession(user._id.toString(), {
          platform: 'web',
          refreshTokenHash: incomingHash,
          lastActiveAt: new Date()
        });
      }

      const payload: AuthUserPayload = {
        userId: user._id.toString(),
        tenantId: user.tenantId,
        email: user.email,
        role: user.role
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
      throw new UnauthorizedError('Invalid or expired refresh token.');
    }
  }

  public async logout(userId?: string, refreshToken?: string): Promise<void> {
    if (userId && refreshToken) {
      const incomingHash = hashToken(refreshToken);
      await this.userRepo.removeSession(userId, incomingHash);
    } else if (userId) {
      await this.userRepo.clearAllSessions(userId);
    }
  }
}
