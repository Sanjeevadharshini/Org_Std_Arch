import { Request, Response, NextFunction } from 'express';
import { verifyToken } from '../core/security/jwt.js';
import { AuthUserPayload } from '../core/types/user.types.js';
import { UserModel } from '../modules/users/user.schema.js';
import { tenantContext } from '../core/database/tenant-context.js';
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

    // CRITICAL LIVE SECURITY VERIFICATION:
    // Check if user still exists, is active, and is not soft-deleted in MongoDB
    const liveUser = await UserModel.findById(payload.userId)
      .select('isActive isDeleted role assignedApplications tenantId email')
      .lean();

    if (!liveUser || liveUser.isDeleted) {
      return next(new UnauthorizedError('User account not found or has been removed.'));
    }

    if (!liveUser.isActive) {
      return next(new UnauthorizedError('User account has been deactivated.'));
    }

    // Attach fresh live role & application permissions (in case admin modified them in real-time)
    req.user = {
      ...payload,
      role: liveUser.role,
      assignedApplications: liveUser.assignedApplications || [],
      tenantId: liveUser.tenantId
    };
    req.tenantId = liveUser.tenantId;

    // Update AsyncLocalStorage context with authenticated tenant and user
    const currentContext = tenantContext.getContext();
    if (currentContext) {
      currentContext.tenantId = liveUser.tenantId;
      currentContext.userId = payload.userId;
      currentContext.userRole = liveUser.role;
      currentContext.userEmail = liveUser.email || payload.email;
    }

    next();
  } catch (error) {
    next(new UnauthorizedError('Invalid or expired access token.'));
  }
}
