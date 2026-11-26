import { Request, Response, NextFunction } from 'express';
import { ApplicationService } from './application.service.js';
import { ResponseHelper } from '../../utils/response.js';
import { resolveAllowedAppIds } from '../../core/types/user.types.js';
import { ValidationError } from '../../utils/errors.js';

export class ApplicationController {
  constructor(private readonly appService: ApplicationService = new ApplicationService()) {}

  private ensureTenantWorkspace(req: Request): void {
    if (!req.tenantId || req.tenantId === 'system_root') {
      throw new ValidationError('Please select a tenant workspace first to manage applications.');
    }
  }

  public async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      this.ensureTenantWorkspace(req);
      const app = await this.appService.createApplication(req.body);
      ResponseHelper.created(res, app);
    } catch (error) {
      next(error);
    }
  }

  public async stats(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      this.ensureTenantWorkspace(req);
      const allowedAppIds = resolveAllowedAppIds(req.user);
      const stats = await this.appService.getApplicationStats(allowedAppIds);
      ResponseHelper.success(res, stats);
    } catch (error) {
      next(error);
    }
  }

  public async getById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      this.ensureTenantWorkspace(req);
      const app = await this.appService.getApplicationById(req.params.id as string);
      ResponseHelper.success(res, app);
    } catch (error) {
      next(error);
    }
  }

  public async list(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      this.ensureTenantWorkspace(req);
      const { page, limit, sortBy, sortOrder, search, isActive } = req.query;

      const allowedAppIds = resolveAllowedAppIds(req.user);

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
      this.ensureTenantWorkspace(req);
      const updated = await this.appService.updateApplication(req.params.id as string, req.body);
      ResponseHelper.success(res, updated);
    } catch (error) {
      next(error);
    }
  }

  public async regenerateApiKey(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      this.ensureTenantWorkspace(req);
      const result = await this.appService.regenerateApiKey(req.params.id as string);
      ResponseHelper.success(res, result);
    } catch (error) {
      next(error);
    }
  }

  public async regenerateWebhookSecret(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      this.ensureTenantWorkspace(req);
      const result = await this.appService.regenerateWebhookSecret(req.params.id as string);
      ResponseHelper.success(res, result);
    } catch (error) {
      next(error);
    }
  }

  public async pingTest(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      this.ensureTenantWorkspace(req);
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
      this.ensureTenantWorkspace(req);
      await this.appService.deleteApplication(req.params.id as string);
      ResponseHelper.success(res, { message: 'Application deleted successfully' });
    } catch (error) {
      next(error);
    }
  }
}
