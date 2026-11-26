import { Request, Response, NextFunction } from 'express';
import { TenantService } from './tenant.service.js';
import { ResponseHelper } from '../../utils/response.js';

export class TenantController {
  constructor(private readonly tenantService: TenantService = new TenantService()) {}

  public async checkKeyword(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const keyword = String(req.query.keyword || '');
      const result = await this.tenantService.checkKeywordAvailability(keyword);
      ResponseHelper.success(res, result);
    } catch (error) {
      next(error);
    }
  }

  public async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await this.tenantService.createTenant(req.body);
      ResponseHelper.created(res, result);
    } catch (error) {
      next(error);
    }
  }

  public async updateStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const tenant = await this.tenantService.updateTenantStatus(req.params.id as string, req.body.status);
      ResponseHelper.success(res, tenant);
    } catch (error) {
      next(error);
    }
  }

  public async getStats(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const stats = await this.tenantService.getTenantStats();
      ResponseHelper.success(res, stats);
    } catch (error) {
      next(error);
    }
  }

  public async getById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const tenant = await this.tenantService.getTenantById(req.params.id as string);
      ResponseHelper.success(res, tenant);
    } catch (error) {
      next(error);
    }
  }

  public async list(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { page, limit, sortBy, sortOrder, search, status } = req.query;
      const result = await this.tenantService.listTenants(
        {
          search: search as string | undefined,
          status: status as string | undefined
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
      const tenant = await this.tenantService.updateTenant(req.params.id as string, req.body);
      ResponseHelper.success(res, tenant);
    } catch (error) {
      next(error);
    }
  }

  public async delete(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await this.tenantService.deleteTenant(req.params.id as string);
      ResponseHelper.success(res, { message: 'Tenant removed successfully.' });
    } catch (error) {
      next(error);
    }
  }
}
