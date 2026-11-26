import { Request, Response, NextFunction } from 'express';
import { MetaHealthService } from './meta-health.service.js';
import { ResponseHelper } from '../../utils/response.js';
import { ValidationError } from '../../utils/errors.js';

export class MetaHealthController {
  constructor(private readonly metaService: MetaHealthService = new MetaHealthService()) {}

  private ensureTenantWorkspace(req: Request): void {
    if (!req.tenantId || req.tenantId === 'system_root') {
      throw new ValidationError('Please select a tenant workspace first to view Meta Account Health.');
    }
  }

  public async getHealth(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      this.ensureTenantWorkspace(req);
      const health = await this.metaService.getAccountHealth();
      ResponseHelper.success(res, health);
    } catch (error) {
      next(error);
    }
  }

  public async updateConfig(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      this.ensureTenantWorkspace(req);
      const updated = await this.metaService.updateConfig(req.body);
      ResponseHelper.success(res, updated);
    } catch (error) {
      next(error);
    }
  }

  public async syncWithMeta(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      this.ensureTenantWorkspace(req);
      const result = await this.metaService.syncWithMeta();
      ResponseHelper.success(res, {
        health: result.health,
        message: result.message,
        success: result.success
      });
    } catch (error) {
      next(error);
    }
  }
}
