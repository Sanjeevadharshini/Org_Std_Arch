import { Request, Response, NextFunction } from 'express';
import { UserService } from './user.service.js';
import { ResponseHelper } from '../../utils/response.js';

export class UserController {
  constructor(private readonly userService: UserService = new UserService()) {}

  private resolveManagerAllowedPool(req: Request): string[] | undefined {
    const role = req.user?.role;
    if (role === 'SUPER_ADMIN' || role === 'TENANT_OWNER') {
      return undefined;
    }
    const assigned = req.user?.assignedApplications;
    return assigned && assigned.length > 0 ? assigned : undefined;
  }

  public async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const allowedPool = this.resolveManagerAllowedPool(req);
      const user = await this.userService.createUser(req.body, allowedPool, req.user?.role);
      ResponseHelper.created(res, user);
    } catch (error) {
      next(error);
    }
  }

  public async getStats(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const allowedPool = this.resolveManagerAllowedPool(req);
      const stats = await this.userService.getUserStats(req.user?.role, allowedPool);
      ResponseHelper.success(res, stats);
    } catch (error) {
      next(error);
    }
  }

  public async getById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const user = await this.userService.getUserById(req.params.id as string);
      ResponseHelper.success(res, user);
    } catch (error) {
      next(error);
    }
  }

  public async list(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { page, limit, sortBy, sortOrder, role, isActive, search } = req.query;
      const allowedPool = this.resolveManagerAllowedPool(req);

      const result = await this.userService.listUsers(
        {
          role: role as string,
          isActive: typeof isActive === 'boolean' ? isActive : undefined,
          search: search as string,
          assignedApplications: allowedPool
        },
        {
          page: Number(page) || 1,
          limit: Number(limit) || 10,
          sortBy: sortBy as string,
          sortOrder: sortOrder as 'asc' | 'desc'
        },
        req.user?.role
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
      const allowedPool = this.resolveManagerAllowedPool(req);
      const user = await this.userService.updateUser(
        req.params.id as string,
        req.body,
        allowedPool,
        req.user?.role
      );
      ResponseHelper.success(res, user);
    } catch (error) {
      next(error);
    }
  }

  public async resetPassword(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await this.userService.resetUserPassword(
        req.params.id as string,
        req.body.newPassword,
        req.user?.role
      );
      ResponseHelper.success(res, { message: 'User password updated successfully.' });
    } catch (error) {
      next(error);
    }
  }

  public async delete(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await this.userService.deleteUser(req.params.id as string, req.user?.role);
      ResponseHelper.success(res, { message: 'User deactivated successfully.' });
    } catch (error) {
      next(error);
    }
  }
}
