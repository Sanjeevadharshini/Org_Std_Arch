import { Router } from 'express';
import { ActivityLogController } from './activity-log.controller.js';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { requireRole } from '../../middlewares/role.middleware.js';

const router = Router();
const controller = new ActivityLogController();

const ALLOWED_ROLES = [
  'SUPER_ADMIN',
  'TENANT_OWNER',
  'TENANT_ADMIN',
  'TENANT_TECH',
  'TENANT_MARKETING'
];

router.get('/', authenticate, requireRole(...ALLOWED_ROLES), (req, res, next) =>
  controller.listLogs(req, res, next)
);

router.get('/stats', authenticate, requireRole(...ALLOWED_ROLES), (req, res, next) =>
  controller.getStats(req, res, next)
);

router.get('/trace/:requestId', authenticate, requireRole(...ALLOWED_ROLES), (req, res, next) =>
  controller.getTrace(req, res, next)
);

export const activityLogRoutes = router;
