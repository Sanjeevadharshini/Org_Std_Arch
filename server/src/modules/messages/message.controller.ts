import { Request, Response, NextFunction } from 'express';
import { TemplateService } from '../templates/template.service.js';
import { ApplicationModel } from '../applications/application.schema.js';
import { MessageLogModel } from '../broadcasting/broadcast.schema.js';
import { BroadcastService } from '../broadcasting/broadcast.service.js';
import { tenantContext } from '../../core/database/tenant-context.js';
import { getScopedModel } from '../../core/database/tenant-db.manager.js';
import { verifyToken } from '../../core/security/jwt.js';
import { AuthUserPayload, resolveAllowedAppIds } from '../../core/types/user.types.js';
import { env } from '../../config/env.js';
import { UnauthorizedError, ForbiddenError, ValidationError } from '../../utils/errors.js';
import { ResponseHelper } from '../../utils/response.js';

export class MessageController {
  private readonly templateService = new TemplateService();
  private readonly broadcastService = new BroadcastService();

  private ensureTenantWorkspace(req: Request): void {
    if (!req.tenantId || req.tenantId === 'system_root') {
      throw new ValidationError('Please select a tenant workspace first to view messages.');
    }
  }

  /**
   * GET /v1/messages/logs
   * Paginated message logs from active tenant's dedicated DB, scoped by allowed applications.
   */
  public async listLogs(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      this.ensureTenantWorkspace(req);
      const dbName = tenantContext.getDbName();
      const logModel = getScopedModel(MessageLogModel, dbName);
      const allowedAppIds = resolveAllowedAppIds(req.user);

      const page = Math.max(1, Number(req.query.page) || 1);
      const limit = Math.max(1, Math.min(100, Number(req.query.limit) || 10));
      const skip = (page - 1) * limit;

      const filter: Record<string, unknown> = {};
      const status = req.query.status as string | undefined;
      const source = req.query.source as string | undefined;
      const applicationId = req.query.applicationId as string | undefined;
      const search = (req.query.search as string | undefined)?.trim();

      if (status && status !== 'ALL') {
        filter.status = status;
      }
      if (source && source !== 'ALL') {
        filter.source = source;
      }

      if (allowedAppIds !== undefined) {
        if (applicationId && applicationId !== 'ALL') {
          if (!allowedAppIds.includes(applicationId)) {
            throw new ForbiddenError('You do not have access to messages for this application.');
          }
          filter.applicationId = applicationId;
        } else {
          filter.applicationId = { $in: allowedAppIds };
        }
      } else if (applicationId && applicationId !== 'ALL') {
        filter.applicationId = applicationId;
      }

      if (search) {
        filter.$or = [
          { recipientPhone: { $regex: search, $options: 'i' } },
          { recipientName: { $regex: search, $options: 'i' } },
          { templateName: { $regex: search, $options: 'i' } },
          { wamid: { $regex: search, $options: 'i' } }
        ];
      }

      const [items, total] = await Promise.all([
        logModel.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
        logModel.countDocuments(filter)
      ]);

      ResponseHelper.success(res, items, {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /v1/messages/stats
   * Live DB delivery counts for active tenant's dedicated DB.
   */
  public async getStats(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      this.ensureTenantWorkspace(req);
      const dbName = tenantContext.getDbName();
      const logModel = getScopedModel(MessageLogModel, dbName);
      const allowedAppIds = resolveAllowedAppIds(req.user);

      const filter: Record<string, unknown> = {};
      const applicationId = req.query.applicationId as string | undefined;
      const source = req.query.source as string | undefined;

      if (source && source !== 'ALL') {
        filter.source = source;
      }
      if (allowedAppIds !== undefined) {
        if (applicationId && applicationId !== 'ALL') {
          filter.applicationId = allowedAppIds.includes(applicationId) ? applicationId : '__none__';
        } else {
          filter.applicationId = { $in: allowedAppIds };
        }
      } else if (applicationId && applicationId !== 'ALL') {
        filter.applicationId = applicationId;
      }

      const [total, sent, delivered, read, failed] = await Promise.all([
        logModel.countDocuments(filter),
        logModel.countDocuments({ ...filter, status: 'SENT' }),
        logModel.countDocuments({ ...filter, status: 'DELIVERED' }),
        logModel.countDocuments({ ...filter, status: 'READ' }),
        logModel.countDocuments({ ...filter, status: 'FAILED' })
      ]);

      ResponseHelper.success(res, { total, sent, delivered, read, failed });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /v1/messages/:id/retry
   * Retries a failed message inside the active tenant's dedicated DB.
   */
  public async retry(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      this.ensureTenantWorkspace(req);
      const result = await this.broadcastService.retryMessage(req.params.id as string);
      ResponseHelper.success(res, result);
    } catch (error) {
      next(error);
    }
  }

  /**
   * Dual Authentication: Supports either API Key (External backend services)
   * or JWT Access Token (Portal Dashboard users).
   */
  public async sendTemplate(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const authHeader = req.headers.authorization;
      const xApiKey = req.headers['x-api-key'] as string;
      let rawToken = xApiKey;

      if (!rawToken && authHeader && authHeader.startsWith('Bearer ')) {
        rawToken = authHeader.split(' ')[1];
      }

      if (!rawToken && req.cookies && req.cookies.accessToken) {
        rawToken = req.cookies.accessToken;
      }

      if (!rawToken) {
        throw new UnauthorizedError('Authentication required. Provide API Key or Bearer Token.');
      }

      // 1. Check if token is an Application API Key (e.g. app_live_...)
      if (rawToken.startsWith('app_live_')) {
        const app = await ApplicationModel.findOne({
          apiKey: rawToken,
          isActive: true,
          isDeleted: { $ne: true }
        });

        if (!app) {
          throw new UnauthorizedError('Invalid, inactive, or revoked Application API Key.');
        }

        // Verify target applicationId matches the key's application
        if (req.body.applicationId && req.body.applicationId !== app.appId) {
          throw new ForbiddenError(`API Key belongs to "${app.appId}". Cannot dispatch for "${req.body.applicationId}".`);
        }

        req.body.applicationId = app.appId;

        return await tenantContext.run(
          {
            requestId: (req.headers['x-request-id'] as string) || `req_api_${Date.now()}`,
            tenantId: app.tenantId,
            userId: `app_${app.appId}`,
            userRole: 'APPLICATION_CLIENT'
          },
          async () => {
            const result = await this.templateService.sendTemplateMessage(req.body);
            ResponseHelper.success(res, result);
          }
        );
      }

      // 2. Otherwise verify as User JWT Access Token
      const payload = verifyToken<AuthUserPayload>(rawToken, env.JWT_ACCESS_SECRET);
      req.user = payload;

      const isSuper = payload.role === 'SUPER_ADMIN';
      const allowedPool = isSuper ? undefined : payload.assignedApplications;

      const result = await this.templateService.sendTemplateMessage(req.body, allowedPool);
      ResponseHelper.success(res, result);
    } catch (error) {
      next(error);
    }
  }
}
