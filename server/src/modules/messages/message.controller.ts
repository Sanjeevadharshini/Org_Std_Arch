import { Request, Response, NextFunction } from 'express';
import { TemplateService } from '../templates/template.service.js';
import { TemplateModel } from '../templates/template.schema.js';
import { ApplicationModel } from '../applications/application.schema.js';
import { TenantModel } from '../tenants/tenant.schema.js';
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
      const startDate = req.query.startDate as string | undefined;
      const endDate = req.query.endDate as string | undefined;
      const search = (req.query.search as string | undefined)?.trim();

      if (startDate || endDate) {
        const createdAtFilter: Record<string, Date> = {};
        if (startDate) createdAtFilter.$gte = new Date(startDate);
        if (endDate) createdAtFilter.$lte = new Date(endDate);
        filter.createdAt = createdAtFilter;
      }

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

      // Enrich missing recipientName from known WhatsApp profile names stored for that phone
      const phonesNeedingName = Array.from(
        new Set(items.filter((item) => !item.recipientName).map((item) => item.recipientPhone))
      );

      if (phonesNeedingName.length > 0) {
        const namedDocs = await logModel
          .find({
            recipientPhone: { $in: phonesNeedingName },
            recipientName: { $exists: true, $ne: '' }
          })
          .sort({ createdAt: -1 })
          .select('recipientPhone recipientName')
          .lean();

        const phoneNameMap = new Map<string, string>();
        for (const doc of namedDocs) {
          if (doc.recipientName && !phoneNameMap.has(doc.recipientPhone)) {
            phoneNameMap.set(doc.recipientPhone, doc.recipientName);
          }
        }

        items.forEach((item) => {
          if (!item.recipientName) {
            const knownName = phoneNameMap.get(item.recipientPhone);
            if (knownName) {
              item.recipientName = knownName;
            }
          }
        });
      }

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
      const startDate = req.query.startDate as string | undefined;
      const endDate = req.query.endDate as string | undefined;

      if (startDate || endDate) {
        const createdAtFilter: Record<string, Date> = {};
        if (startDate) createdAtFilter.$gte = new Date(startDate);
        if (endDate) createdAtFilter.$lte = new Date(endDate);
        filter.createdAt = createdAtFilter;
      }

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
   * GET /v1/messages/conversation/:phone
   * Cursor-paginated chronological message history from DB for a specific phone number.
   * Supports `limit` (default 10) and `before` (ISO timestamp cursor for loading older messages).
   */
  public async getConversation(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      this.ensureTenantWorkspace(req);
      const dbName = tenantContext.getDbName();
      const logModel = getScopedModel(MessageLogModel, dbName);
      const templateModel = getScopedModel(TemplateModel, dbName);
      const allowedAppIds = resolveAllowedAppIds(req.user);

      const rawPhone = decodeURIComponent(req.params.phone as string).trim();
      if (!rawPhone) {
        throw new ValidationError('Phone number is required.');
      }

      const limit = Math.max(1, Math.min(50, Number(req.query.limit) || 10));
      const before = req.query.before as string | undefined;

      const baseFilter: Record<string, unknown> = {
        recipientPhone: rawPhone
      };
      if (allowedAppIds !== undefined) {
        baseFilter.applicationId = { $in: allowedAppIds };
      }

      const queryFilter: Record<string, unknown> = { ...baseFilter };
      if (before) {
        const beforeDate = new Date(before);
        if (!Number.isNaN(beforeDate.getTime())) {
          queryFilter.createdAt = { $lt: beforeDate };
        }
      }

      const [totalMessages, rawDocs, latestDoc, latestNamedDoc] = await Promise.all([
        logModel.countDocuments(baseFilter),
        logModel.find(queryFilter).sort({ createdAt: -1 }).limit(limit + 1).lean(),
        logModel.findOne(baseFilter).sort({ createdAt: -1 }).select('createdAt').lean(),
        logModel.findOne({ ...baseFilter, recipientName: { $exists: true, $ne: '' } }).sort({ createdAt: -1 }).select('recipientName').lean()
      ]);

      const hasMoreOlder = rawDocs.length > limit;
      const slicedDesc = hasMoreOlder ? rawDocs.slice(0, limit) : rawDocs;
      const messages = [...slicedDesc].reverse();

      // Fetch referenced templates from tenant DB to render exact message text
      const templateNames = Array.from(new Set(messages.map((m) => m.templateName).filter(Boolean)));
      const templates =
        templateNames.length > 0
          ? await templateModel.find({ name: { $in: templateNames } }).select('name components language category').lean()
          : [];
      const templateMap = new Map(templates.map((t) => [t.name, t]));

      const enrichedMessages = messages.map((m) => {
        const tpl = templateMap.get(m.templateName);
        const bodyComp = tpl?.components?.find((c: any) => c.type === 'BODY');
        const footerComp = tpl?.components?.find((c: any) => c.type === 'FOOTER');
        const headerComp = tpl?.components?.find((c: any) => c.type === 'HEADER');
        const buttonsComp = tpl?.components?.find((c: any) => c.type === 'BUTTONS');

        return {
          ...m,
          direction: m.direction || (m.source === 'INBOUND' ? 'INBOUND' : 'OUTBOUND'),
          templatePreview: tpl
            ? {
                category: tpl.category,
                language: tpl.language,
                headerFormat: headerComp?.format,
                headerText: headerComp?.text,
                bodyText: bodyComp?.text,
                footerText: footerComp?.text,
                buttons: buttonsComp?.buttons
              }
            : null
        };
      });

      const oldestCursor = messages.length > 0 ? messages[0].createdAt : null;
      const latestCursor = messages.length > 0 ? messages[messages.length - 1].createdAt : null;

      ResponseHelper.success(res, {
        phone: rawPhone,
        contactName: latestNamedDoc?.recipientName ?? null,
        totalMessages,
        hasMoreOlder,
        oldestCursor,
        latestCursor,
        lastActivityAt: latestDoc?.createdAt ?? null,
        messages: enrichedMessages
      });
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
        const activeTenants = await TenantModel.find({
          status: 'active',
          isDeleted: { $ne: true }
        })
          .select('_id keyword slug dbName')
          .lean();

        const matches = await Promise.all(
          activeTenants.map(async (t) => {
            const scopedAppModel = getScopedModel(ApplicationModel, t.dbName);
            const candidate = await scopedAppModel
              .findOne({
                apiKey: rawToken,
                isActive: true,
                isDeleted: { $ne: true }
              })
              .select('appId name')
              .lean();
            return candidate ? { app: candidate, tenant: t } : null;
          })
        );

        const foundMatch = matches.find(Boolean);
        const matchedApp = foundMatch?.app || null;
        const matchedTenant = foundMatch?.tenant || null;

        if (!matchedApp || !matchedTenant) {
          throw new UnauthorizedError('Invalid, inactive, or revoked Application API Key.');
        }

        // Verify target applicationId matches the key's application
        if (req.body.applicationId && req.body.applicationId !== matchedApp.appId) {
          throw new ForbiddenError(
            `API Key belongs to "${matchedApp.appId}". Cannot dispatch for "${req.body.applicationId}".`
          );
        }

        req.body.applicationId = matchedApp.appId;

        return await tenantContext.run(
          {
            requestId: (req.headers['x-request-id'] as string) || `req_api_${Date.now()}`,
            tenantId: matchedTenant._id.toString(),
            tenantSlug: matchedTenant.keyword || matchedTenant.slug,
            dbName: matchedTenant.dbName,
            userId: `app_${matchedApp.appId}`,
            userRole: 'APPLICATION_CLIENT'
          },
          async () => {
            const result = await this.templateService.sendTemplateMessage(req.body, undefined, 'API');
            ResponseHelper.success(res, result);
          }
        );
      }

      // 2. Otherwise verify as User JWT Access Token
      const payload = verifyToken<AuthUserPayload>(rawToken, env.JWT_ACCESS_SECRET);
      req.user = payload;

      const allowedPool = resolveAllowedAppIds(payload);

      return await tenantContext.run(
        {
          requestId: (req.headers['x-request-id'] as string) || `req_jwt_${Date.now()}`,
          tenantId: payload.tenantId,
          tenantSlug: payload.tenantSlug,
          dbName: payload.dbName,
          userId: payload.userId,
          userRole: payload.role,
          userEmail: payload.email
        },
        async () => {
          const result = await this.templateService.sendTemplateMessage(req.body, allowedPool, 'API');
          ResponseHelper.success(res, result);
        }
      );
    } catch (error) {
      next(error);
    }
  }
}
