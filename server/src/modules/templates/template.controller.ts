import { Request, Response, NextFunction } from 'express';
import { TemplateService } from './template.service.js';
import { ResponseHelper } from '../../utils/response.js';

export class TemplateController {
  constructor(private readonly templateService: TemplateService = new TemplateService()) {}

  public async list(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { page, limit, sortBy, sortOrder, category, status, applicationId, search } = req.query;
      const isSuper = req.user?.role === 'SUPER_ADMIN';
      let allowedAppIds: string[] | undefined;
      if (!isSuper) {
        if (req.user?.role === 'USER') {
          allowedAppIds = req.user.assignedApplications || [];
        } else if (req.user?.role === 'TENANT_ADMIN' && req.user.assignedApplications && req.user.assignedApplications.length > 0) {
          allowedAppIds = req.user.assignedApplications;
        }
      }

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

  public async getByName(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const template = await this.templateService.getTemplateByName(req.params.name as string);
      ResponseHelper.success(res, template);
    } catch (error) {
      next(error);
    }
  }

  public async sync(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await this.templateService.syncTemplatesWithMeta();
      ResponseHelper.success(res, result);
    } catch (error) {
      next(error);
    }
  }

  public async sendTestMessage(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const isSuper = req.user?.role === 'SUPER_ADMIN';
      const allowedPool = isSuper ? undefined : req.user?.assignedApplications;

      const result = await this.templateService.sendTemplateMessage(req.body, allowedPool);
      ResponseHelper.success(res, result);
    } catch (error) {
      next(error);
    }
  }
}
