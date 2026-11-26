import { Request, Response, NextFunction } from 'express';
import { BotFlowService } from './bot-flow.service.js';
import { ResponseHelper } from '../../utils/response.js';

export class BotFlowController {
  constructor(private readonly flowService: BotFlowService = new BotFlowService()) {}

  public async list(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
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

      const isSuper = req.user?.role === 'SUPER_ADMIN';
      let allowedAppIds: string[] | undefined;

      if (!isSuper) {
        if (req.user?.role === 'USER') {
          allowedAppIds = req.user.assignedApplications || [];
        } else if (req.user?.role === 'TENANT_ADMIN' && req.user.assignedApplications && req.user.assignedApplications.length > 0) {
          allowedAppIds = req.user.assignedApplications;
        }
      }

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
      const flow = await this.flowService.getBotFlowById(req.params.id as string);
      ResponseHelper.success(res, flow);
    } catch (error) {
      next(error);
    }
  }

  public async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const flow = await this.flowService.createBotFlow(req.body);
      ResponseHelper.created(res, flow);
    } catch (error) {
      next(error);
    }
  }

  public async update(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const flow = await this.flowService.updateBotFlow(req.params.id as string, req.body);
      ResponseHelper.success(res, flow);
    } catch (error) {
      next(error);
    }
  }

  public async delete(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await this.flowService.deleteBotFlow(req.params.id as string);
      ResponseHelper.success(res, { message: 'Bot flow deleted successfully.' });
    } catch (error) {
      next(error);
    }
  }
}
