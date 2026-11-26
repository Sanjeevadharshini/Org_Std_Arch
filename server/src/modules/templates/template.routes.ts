import { Router } from 'express';
import { TemplateController } from './template.controller.js';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { requireRole } from '../../middlewares/role.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { queryTemplateSchema, sendTemplateMessageSchema } from './template.validator.js';

const router = Router();
const controller = new TemplateController();

// Protected routes (Dashboard users)
router.use(authenticate);

// 1. List Templates with filters
router.get(
  '/',
  requireRole('SUPER_ADMIN', 'TENANT_OWNER', 'TENANT_ADMIN', 'TENANT_TECH', 'TENANT_MARKETING'),
  validate({ query: queryTemplateSchema }),
  (req, res, next) => controller.list(req, res, next)
);

// 2. Live Template Stats
router.get(
  '/stats',
  requireRole('SUPER_ADMIN', 'TENANT_OWNER', 'TENANT_ADMIN', 'TENANT_TECH', 'TENANT_MARKETING'),
  (req, res, next) => controller.stats(req, res, next)
);

// 3. 1-Click Sync with Meta WABA (Admin/Owner/Tech)
router.post(
  '/sync',
  requireRole('SUPER_ADMIN', 'TENANT_OWNER', 'TENANT_ADMIN', 'TENANT_TECH'),
  (req, res, next) => controller.sync(req, res, next)
);

// 4. Get Template by Name
router.get(
  '/:name',
  requireRole('SUPER_ADMIN', 'TENANT_OWNER', 'TENANT_ADMIN', 'TENANT_TECH', 'TENANT_MARKETING'),
  (req, res, next) => controller.getByName(req, res, next)
);

// 5. Test Send (Playground)
router.post(
  '/test-send',
  requireRole('SUPER_ADMIN', 'TENANT_OWNER', 'TENANT_ADMIN', 'TENANT_TECH', 'TENANT_MARKETING'),
  validate({ body: sendTemplateMessageSchema }),
  (req, res, next) => controller.sendTestMessage(req, res, next)
);

export const templateRoutes = router;
