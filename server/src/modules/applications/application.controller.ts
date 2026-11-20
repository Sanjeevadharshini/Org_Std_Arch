import { Request, Response, NextFunction } from 'express';
import { ApplicationService } from './application.service.js';
import { ResponseHelper } from '../../utils/response.js';

export class ApplicationController {
  constructor(private readonly appService: ApplicationService = new ApplicationService()) {}

  public async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const app = await this.appService.createApplication(req.body);
      ResponseHelper.created(res, app);
    } catch (error) {
      next(error);
    }
  }

  public async getById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const app = await this.appService.getApplicationById(req.params.id as string);
      ResponseHelper.success(res, app);
    } catch (error) {
      next(error);
    }
  }

  public async list(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { page, limit, sortBy, sortOrder, search, isActive } = req.query;

      let allowedAppIds: string[] | undefined;
      if (req.user?.role === 'USER') {
        allowedAppIds = req.user.assignedApplications || [];
      } else if (req.user?.role === 'TENANT_ADMIN' && req.user.assignedApplications && req.user.assignedApplications.length > 0) {
        allowedAppIds = req.user.assignedApplications;
      }

      const result = await this.appService.listApplications(
        {
          search: search as string,
          isActive: typeof isActive === 'boolean' ? isActive : undefined,
          appIds: allowedAppIds
        },
        {
          page: Number(page) || 1,
          limit: Number(limit) || 10,
          sortBy: (sortBy as string) || 'createdAt',
          sortOrder: (sortOrder as 'asc' | 'desc') || 'desc'
        }
      );

      ResponseHelper.success(res, result.items, {
        page: result.page,
        limit: result.limit,
        total: result.total,
        totalPages: result.totalPages
      });
    } catch (error) {
      next(error);
    }
  }

  public async update(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const updated = await this.appService.updateApplication(req.params.id as string, req.body);
      ResponseHelper.success(res, updated);
    } catch (error) {
      next(error);
    }
  }

  public async regenerateApiKey(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await this.appService.regenerateApiKey(req.params.id as string);
      ResponseHelper.success(res, result);
    } catch (error) {
      next(error);
    }
  }

  public async regenerateWebhookSecret(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await this.appService.regenerateWebhookSecret(req.params.id as string);
      ResponseHelper.success(res, result);
    } catch (error) {
      next(error);
    }
  }

  public async pingTest(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await this.appService.pingTest(
        req.params.id as string,
        req.body?.callbackUrl
      );
      ResponseHelper.success(res, result);
    } catch (error) {
      next(error);
    }
  }

  public async delete(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await this.appService.deleteApplication(req.params.id as string);
      ResponseHelper.success(res, { message: 'Application deleted successfully' });
    } catch (error) {
      next(error);
    }
  }
}
