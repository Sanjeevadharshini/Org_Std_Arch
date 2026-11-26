import { Request, Response, NextFunction } from 'express';
import { TemplateService } from './template.service.js';
import { ResponseHelper } from '../../utils/response.js';
import { resolveAllowedAppIds } from '../../core/types/user.types.js';
import { ValidationError } from '../../utils/errors.js';

export class TemplateController {
  constructor(private readonly templateService: TemplateService = new TemplateService()) {}

  private ensureTenantWorkspace(req: Request): void {
    if (!req.tenantId || req.tenantId === 'system_root') {
      throw new ValidationError('Please select a tenant workspace first to manage templates.');
    }
  }

  public async list(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      this.ensureTenantWorkspace(req);
      const { page, limit, sortBy, sortOrder, category, status, applicationId, search } = req.query;
      const allowedAppIds = resolveAllowedAppIds(req.user);

      const result = await this.templateService.listTemplates(
        {
          category: category as string,
          status: status as string,
          applicationId: applicationId as string,
          search: search as string
        },
        {
          page: Number(page) || 1,
          limit: Number(limit) || 20,
          sortBy: (sortBy as string) || 'updatedAt',
          sortOrder: (sortOrder as 'asc' | 'desc') || 'desc'
        },
        allowedAppIds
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

  public async stats(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      this.ensureTenantWorkspace(req);
      const allowedAppIds = resolveAllowedAppIds(req.user);
      const stats = await this.templateService.getTemplateStats(allowedAppIds);
      ResponseHelper.success(res, stats);
    } catch (error) {
      next(error);
    }
  }

  public async getByName(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      this.ensureTenantWorkspace(req);
      const template = await this.templateService.getTemplateByName(req.params.name as string);
      ResponseHelper.success(res, template);
    } catch (error) {
      next(error);
    }
  }

  public async sync(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      this.ensureTenantWorkspace(req);
      const result = await this.templateService.syncTemplatesWithMeta();
      ResponseHelper.success(res, result);
    } catch (error) {
      next(error);
    }
  }

  public async sendTestMessage(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      this.ensureTenantWorkspace(req);
      const isSuper = req.user?.role === 'SUPER_ADMIN';
      const allowedPool = isSuper ? undefined : req.user?.assignedApplications;

      const result = await this.templateService.sendTemplateMessage(req.body, allowedPool);
      ResponseHelper.success(res, result);
    } catch (error) {
      next(error);
    }
  }
}
