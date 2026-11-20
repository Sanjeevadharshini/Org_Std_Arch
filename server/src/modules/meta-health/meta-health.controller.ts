import { Request, Response, NextFunction } from 'express';
import { MetaHealthService } from './meta-health.service.js';
import { ResponseHelper } from '../../utils/response.js';

export class MetaHealthController {
  constructor(private readonly metaService: MetaHealthService = new MetaHealthService()) {}

  public async getHealth(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const health = await this.metaService.getAccountHealth();
      ResponseHelper.success(res, health);
    } catch (error) {
      next(error);
    }
  }

  public async updateConfig(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const updated = await this.metaService.updateConfig(req.body);
      ResponseHelper.success(res, updated);
    } catch (error) {
      next(error);
    }
  }

  public async syncWithMeta(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await this.metaService.syncWithMeta();
      ResponseHelper.success(res, result.health, { message: result.message });
    } catch (error) {
      next(error);
    }
  }
}
