import { Router } from 'express';
import { MessageController } from './message.controller.js';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { requireRole } from '../../middlewares/role.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { sendTemplateMessageSchema } from '../templates/template.validator.js';

const router = Router();
const controller = new MessageController();

// Dashboard E2E Message Logs & Stats (Authenticated 5-tier roles)
router.get(
  '/logs',
  authenticate,
  requireRole('SUPER_ADMIN', 'TENANT_OWNER', 'TENANT_ADMIN', 'TENANT_TECH', 'TENANT_MARKETING'),
  (req, res, next) => controller.listLogs(req, res, next)
);

router.get(
  '/stats',
  authenticate,
  requireRole('SUPER_ADMIN', 'TENANT_OWNER', 'TENANT_ADMIN', 'TENANT_TECH', 'TENANT_MARKETING'),
  (req, res, next) => controller.getStats(req, res, next)
);

router.get(
  '/conversation/:phone',
  authenticate,
  requireRole('SUPER_ADMIN', 'TENANT_OWNER', 'TENANT_ADMIN', 'TENANT_TECH', 'TENANT_MARKETING'),
  (req, res, next) => controller.getConversation(req, res, next)
);

router.post(
  '/:id/retry',
  authenticate,
  requireRole('SUPER_ADMIN', 'TENANT_OWNER', 'TENANT_ADMIN', 'TENANT_TECH', 'TENANT_MARKETING'),
  (req, res, next) => controller.retry(req, res, next)
);

// POST /api/v1/messages/send-template (Dual Auth: API Key or JWT)
router.post(
  '/send-template',
  validate({ body: sendTemplateMessageSchema }),
  (req, res, next) => controller.sendTemplate(req, res, next)
);

export const messageRoutes = router;
