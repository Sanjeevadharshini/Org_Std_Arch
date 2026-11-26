import { Request, Response, NextFunction } from 'express';
import { verifyToken } from '../core/security/jwt.js';
import { AuthUserPayload } from '../core/types/user.types.js';
import { UserModel } from '../modules/users/user.schema.js';
import { TenantModel } from '../modules/tenants/tenant.schema.js';
import { tenantContext } from '../core/database/tenant-context.js';
import { getScopedModel } from '../core/database/tenant-db.manager.js';
import { env } from '../config/env.js';
import { UnauthorizedError } from '../utils/errors.js';

declare global {
  namespace Express {
    interface Request {
      user?: AuthUserPayload;
      tenantId?: string;
    }
  }
}

export async function authenticate(req: Request, _res: Response, next: NextFunction): Promise<void> {
  let token: string | undefined;

  // 1. Check Bearer Authorization header (Mobile apps, Bruno, etc.)
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.split(' ')[1];
  }

  // 2. Fallback to HttpOnly cookie (Web browsers)
  if (!token && req.cookies && req.cookies.accessToken) {
    token = req.cookies.accessToken;
  }

  if (!token) {
    return next(new UnauthorizedError('Authentication token is missing from authorization header and cookies.'));
  }

  try {
    const payload = verifyToken<AuthUserPayload>(token, env.JWT_ACCESS_SECRET);

    // Resolve the user's dedicated DB (or Master DB for system_root)
    let authDbName = payload.dbName;
    let authTenantSlug = payload.tenantSlug;

    if (payload.tenantId && payload.tenantId !== 'system_root') {
      const tenant = await TenantModel.findById(payload.tenantId).select('status dbName keyword slug').lean();
      if (!tenant || tenant.status !== 'active') {
        return next(new UnauthorizedError('Tenant workspace is inactive or no longer available.'));
      }
      authDbName = tenant.dbName;
      authTenantSlug = tenant.keyword || tenant.slug;
    }

    const userModelForAuth = getScopedModel(UserModel, authDbName);

    // CRITICAL LIVE SECURITY VERIFICATION against the user's own DB
    const liveUser = await userModelForAuth
      .findById(payload.userId)
      .select('isActive isDeleted role assignedApplications restrictions tenantId email')
      .lean();

    if (!liveUser || liveUser.isDeleted) {
      return next(new UnauthorizedError('User account not found or has been removed.'));
    }

    if (!liveUser.isActive) {
      return next(new UnauthorizedError('User account has been deactivated.'));
    }

    // Super Admin workspace inspection switch via x-tenant-id header
    let effectiveTenantId = liveUser.tenantId;
    let effectiveTenantSlug = authTenantSlug;
    let effectiveDbName = authDbName;

    const requestedTenantId = req.headers['x-tenant-id'] as string | undefined;
    if (liveUser.role === 'SUPER_ADMIN' && requestedTenantId && requestedTenantId !== 'system_root') {
      const targetTenant = await TenantModel.findById(requestedTenantId).select('status dbName keyword slug').lean();
      if (targetTenant) {
        effectiveTenantId = targetTenant._id.toString();
        effectiveTenantSlug = targetTenant.keyword || targetTenant.slug;
        effectiveDbName = targetTenant.dbName;
      }
    }

    // Attach fresh live role & application permissions (in case admin modified them in real-time)
    req.user = {
      ...payload,
      role: liveUser.role,
      assignedApplications: liveUser.assignedApplications || [],
      restrictions: liveUser.restrictions,
      tenantId: liveUser.tenantId,
      tenantSlug: authTenantSlug,
      dbName: authDbName
    };
    req.tenantId = effectiveTenantId;

    // Update AsyncLocalStorage context with active workspace tenant/DB and authenticated user
    const currentContext = tenantContext.getContext();
    if (currentContext) {
      currentContext.tenantId = effectiveTenantId;
      currentContext.tenantSlug = effectiveTenantSlug;
      currentContext.dbName = effectiveDbName;
      currentContext.userId = payload.userId;
      currentContext.userRole = liveUser.role;
      currentContext.userEmail = liveUser.email || payload.email;
    }

    next();
  } catch (error) {
    next(new UnauthorizedError('Invalid or expired access token.'));
  }
}
