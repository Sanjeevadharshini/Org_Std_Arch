import { Request, Response, NextFunction } from 'express';
import { AuthService } from './auth.service.js';
import { ResponseHelper } from '../../utils/response.js';
import { env } from '../../config/env.js';
import { ClientPlatform } from '../../core/types/user.types.js';

export class AuthController {
  constructor(private readonly authService: AuthService = new AuthService()) {}

  private setTokenCookies(res: Response, accessToken: string, refreshToken: string): void {
    const isProduction = env.NODE_ENV === 'production';

    res.cookie('accessToken', accessToken, {
      httpOnly: true,
      secure: isProduction,
      sameSite: 'lax',
      path: '/',
      maxAge: 15 * 60 * 1000 // 15 mins
    });

    res.cookie('refreshToken', refreshToken, {
      httpOnly: true,
      secure: isProduction,
      sameSite: 'lax',
      path: '/',
      maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
    });
  }

  public async login(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const headerPlatform = req.headers['x-client-platform'] as ClientPlatform | undefined;
      const platform: ClientPlatform =
        headerPlatform === 'mobile' || headerPlatform === 'web'
          ? headerPlatform
          : req.body?.device?.platform || 'web';

      const device = {
        platform,
        deviceId: req.body?.device?.deviceId || (req.headers['x-device-id'] as string | undefined),
        deviceName: req.body?.device?.deviceName || (req.headers['x-device-name'] as string | undefined),
        fcmToken: req.body?.device?.fcmToken
      };

      const result = await this.authService.login({
        ...req.body,
        device
      });

      this.setTokenCookies(res, result.tokens.accessToken, result.tokens.refreshToken);
      ResponseHelper.success(res, result);
    } catch (error) {
      next(error);
    }
  }

  public async register(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const headerPlatform = req.headers['x-client-platform'] as ClientPlatform | undefined;
      const platform: ClientPlatform =
        headerPlatform === 'mobile' || headerPlatform === 'web'
          ? headerPlatform
          : req.body?.device?.platform || 'web';

      const device = {
        platform,
        deviceId: req.body?.device?.deviceId || (req.headers['x-device-id'] as string | undefined),
        deviceName: req.body?.device?.deviceName || (req.headers['x-device-name'] as string | undefined),
        fcmToken: req.body?.device?.fcmToken
      };

      const result = await this.authService.register({
        ...req.body,
        device
      });

      this.setTokenCookies(res, result.tokens.accessToken, result.tokens.refreshToken);
      ResponseHelper.created(res, result);
    } catch (error) {
      next(error);
    }
  }

  public async refresh(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const refreshToken = req.cookies?.refreshToken || req.body?.refreshToken;
      if (!refreshToken) {
        res.status(401).json({
          success: false,
          error: { code: 'UNAUTHORIZED', message: 'Your session has timed out. Please sign in again.' }
        });
        return;
      }

      const result = await this.authService.refreshToken(refreshToken);

      res.cookie('accessToken', result.accessToken, {
        httpOnly: true,
        secure: env.NODE_ENV === 'production',
        sameSite: 'lax',
        path: '/',
        maxAge: 15 * 60 * 1000
      });

      ResponseHelper.success(res, result);
    } catch (error) {
      next(error);
    }
  }

  public async logout(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const refreshToken = req.cookies?.refreshToken || req.body?.refreshToken;
      await this.authService.logout(req.user?.userId, refreshToken, req.user?.dbName);

      res.clearCookie('accessToken', { path: '/' });
      res.clearCookie('refreshToken', { path: '/' });

      ResponseHelper.success(res, { message: 'Logged out successfully.' });
    } catch (error) {
      next(error);
    }
  }

  public async changePassword(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({
          success: false,
          error: { code: 'UNAUTHORIZED', message: 'Authentication required.' }
        });
        return;
      }

      await this.authService.changeOwnPassword(req.user, req.body);
      ResponseHelper.success(res, { message: 'Your password has been updated successfully.' });
    } catch (error) {
      next(error);
    }
  }

  public async getProfile(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      ResponseHelper.success(res, req.user);
    } catch (error) {
      next(error);
    }
  }
}
