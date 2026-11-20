import { Request, Response, NextFunction } from 'express';
import { TemplateService } from '../templates/template.service.js';
import { ApplicationModel } from '../applications/application.schema.js';
import { tenantContext } from '../../core/database/tenant-context.js';
import { verifyToken } from '../../core/security/jwt.js';
import { AuthUserPayload } from '../../core/types/user.types.js';
import { env } from '../../config/env.js';
import { UnauthorizedError, ForbiddenError } from '../../utils/errors.js';
import { ResponseHelper } from '../../utils/response.js';

export class MessageController {
  private readonly templateService = new TemplateService();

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
