import { Request, Response, NextFunction } from 'express';
import { BotFlowService } from './bot-flow.service.js';
import { ResponseHelper } from '../../utils/response.js';
import { resolveAllowedAppIds } from '../../core/types/user.types.js';
import { ValidationError } from '../../utils/errors.js';

export class BotFlowController {
  constructor(private readonly flowService: BotFlowService = new BotFlowService()) {}

  private ensureTenantWorkspace(req: Request): void {
    if (!req.tenantId || req.tenantId === 'system_root') {
      throw new ValidationError('Please select a tenant workspace first to manage bot flows.');
    }
  }

  public async list(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      this.ensureTenantWorkspace(req);
      const {
        page,
        limit,
        sortBy,
        sortOrder,
        search,
        applicationId,
        category,
        status,
        isActive,
        isDraft
      } = req.query;

      const allowedAppIds = resolveAllowedAppIds(req.user);

      const result = await this.flowService.listBotFlows(
        {
          search: search as string,
          applicationId: applicationId as string,
          category: category as string,
          status: status as string,
          isActive: isActive as boolean | undefined,
          isDraft: isDraft as boolean | undefined
        },
        {
          page: Number(page) || 1,
          limit: Number(limit) || 6,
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

  public async getById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      this.ensureTenantWorkspace(req);
      const flow = await this.flowService.getBotFlowById(req.params.id as string);
      ResponseHelper.success(res, flow);
    } catch (error) {
      next(error);
    }
  }

  public async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      this.ensureTenantWorkspace(req);
      const flow = await this.flowService.createBotFlow(req.body);
      ResponseHelper.created(res, flow);
    } catch (error) {
      next(error);
    }
  }

  public async update(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      this.ensureTenantWorkspace(req);
      const flow = await this.flowService.updateBotFlow(req.params.id as string, req.body);
      ResponseHelper.success(res, flow);
    } catch (error) {
      next(error);
    }
  }

  public async delete(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      this.ensureTenantWorkspace(req);
      await this.flowService.deleteBotFlow(req.params.id as string);
      ResponseHelper.success(res, { message: 'Bot flow deleted successfully.' });
    } catch (error) {
      next(error);
    }
  }
}
