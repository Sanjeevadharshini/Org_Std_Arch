import { Request, Response, NextFunction } from 'express';
import { BroadcastService } from './broadcast.service.js';
import { ResponseHelper } from '../../utils/response.js';
import { tenantContext } from '../../core/database/tenant-context.js';
import { AuthUserPayload } from '../../core/types/user.types.js';

export class BroadcastController {
  private readonly service = new BroadcastService();

  public async dispatch(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const user = req.user as AuthUserPayload | undefined;
      const isSuper = user?.role === 'SUPER_ADMIN';
      const allowedPool = isSuper ? undefined : user?.assignedApplications;

      const result = await this.service.dispatchBroadcast(req.body, allowedPool);
      ResponseHelper.created(res, result);
    } catch (error) {
      next(error);
    }
  }

  public async getLogs(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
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
      const result = await this.service.retryMessage(req.params.id as string);
      ResponseHelper.success(res, result);
    } catch (error) {
      next(error);
    }
  }

  public async retryCampaignFailed(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await this.service.retryCampaignFailed(req.params.id as string);
      ResponseHelper.success(res, result);
    } catch (error) {
      next(error);
    }
  }

  public async syncStatuses(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await this.service.syncPendingStatuses();
      ResponseHelper.success(res, result);
    } catch (error) {
      next(error);
    }
  }
}
