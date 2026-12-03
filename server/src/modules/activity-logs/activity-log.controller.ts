import { Request, Response, NextFunction } from 'express';
import { ActivityLogService } from './activity-log.service.js';
import { resolveAllowedAppIds } from '../../core/types/user.types.js';
import { ValidationError } from '../../utils/errors.js';
import { ResponseHelper } from '../../utils/response.js';

export class ActivityLogController {
  private readonly service = new ActivityLogService();

  private ensureTenantWorkspace(req: Request): void {
    if (!req.tenantId || req.tenantId === 'system_root') {
      throw new ValidationError('Please select a tenant workspace first to view activity logs.');
    }
  }

  public async listLogs(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      this.ensureTenantWorkspace(req);
      const data = await this.service.listLogs({
        page: Number(req.query.page) || 1,
        limit: Number(req.query.limit) || 25,
        level: req.query.level as string | undefined,
        stage: req.query.stage as string | undefined,
        applicationId: req.query.applicationId as string | undefined,
        search: req.query.search as string | undefined,
        startDate: req.query.startDate as string | undefined,
        endDate: req.query.endDate as string | undefined,
        allowedAppIds: resolveAllowedAppIds(req.user)
      });
      ResponseHelper.success(res, data);
    } catch (err) {
      next(err);
    }
  }

  public async getStats(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      this.ensureTenantWorkspace(req);
      const data = await this.service.getStats({
        stage: req.query.stage as string | undefined,
        applicationId: req.query.applicationId as string | undefined,
        search: req.query.search as string | undefined,
        startDate: req.query.startDate as string | undefined,
        endDate: req.query.endDate as string | undefined,
        allowedAppIds: resolveAllowedAppIds(req.user)
      });
      ResponseHelper.success(res, data);
    } catch (err) {
      next(err);
    }
  }

  public async getTrace(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      this.ensureTenantWorkspace(req);
      const requestId = String(req.params.requestId || '').trim();
      if (!requestId) {
        throw new ValidationError('requestId is required.');
      }
      const items = await this.service.getTraceByRequestId(requestId);
      ResponseHelper.success(res, items);
    } catch (err) {
      next(err);
    }
  }
}
