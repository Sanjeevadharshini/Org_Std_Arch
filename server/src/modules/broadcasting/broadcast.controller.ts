import { Request, Response, NextFunction } from 'express';
import { BroadcastService } from './broadcast.service.js';
import { ResponseHelper } from '../../utils/response.js';
import { AuthUserPayload, resolveAllowedAppIds } from '../../core/types/user.types.js';
import { ValidationError } from '../../utils/errors.js';

export class BroadcastController {
  private readonly service = new BroadcastService();

  private ensureTenantWorkspace(req: Request): void {
    if (!req.tenantId || req.tenantId === 'system_root') {
      throw new ValidationError('Please select a tenant workspace first to use Broadcasting.');
    }
  }

  public async dispatch(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      this.ensureTenantWorkspace(req);
      const user = req.user as AuthUserPayload | undefined;
      const allowedPool = resolveAllowedAppIds(user);
      const dailySendLimit =
        user?.role === 'TENANT_MARKETING' ? user.restrictions?.dailySendLimit : undefined;

      const result = await this.service.dispatchBroadcast(req.body, allowedPool, {
        senderUserId: user?.userId,
        dailySendLimit
      });
      ResponseHelper.created(res, result);
    } catch (error) {
      next(error);
    }
  }

  public async getLogs(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      this.ensureTenantWorkspace(req);
      const result = await this.service.getLogs({
        page: Number(req.query.page) || 1,
        limit: Number(req.query.limit) || 10,
        status: req.query.status as string,
        applicationId: req.query.applicationId as string,
        campaignId: req.query.campaignId as string,
        source: req.query.source as string,
        startDate: req.query.startDate as string,
        endDate: req.query.endDate as string,
        search: req.query.search as string
      });
      ResponseHelper.success(res, result);
    } catch (error) {
      next(error);
    }
  }

  public async getStats(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      this.ensureTenantWorkspace(req);
      const result = await this.service.getStats(
        req.query.applicationId as string,
        req.query.source as string,
        req.query.startDate as string,
        req.query.endDate as string
      );
      ResponseHelper.success(res, result);
    } catch (error) {
      next(error);
    }
  }

  public async getCampaigns(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      this.ensureTenantWorkspace(req);
      const result = await this.service.getCampaigns({
        page: Number(req.query.page) || 1,
        limit: Number(req.query.limit) || 10,
        applicationId: req.query.applicationId as string
      });
      ResponseHelper.success(res, result);
    } catch (error) {
      next(error);
    }
  }

  public async retryMessage(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      this.ensureTenantWorkspace(req);
      const result = await this.service.retryMessage(req.params.id as string);
      ResponseHelper.success(res, result);
    } catch (error) {
      next(error);
    }
  }

  public async retryCampaignFailed(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      this.ensureTenantWorkspace(req);
      const result = await this.service.retryCampaignFailed(req.params.id as string);
      ResponseHelper.success(res, result);
    } catch (error) {
      next(error);
    }
  }

  public async syncStatuses(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      this.ensureTenantWorkspace(req);
      const result = await this.service.syncPendingStatuses();
      ResponseHelper.success(res, result);
    } catch (error) {
      next(error);
    }
  }
}
