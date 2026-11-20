import { Router } from 'express';
import { MetaHealthController } from './meta-health.controller.js';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { requireRole } from '../../middlewares/role.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { updateMetaConfigSchema } from './meta-health.validator.js';

const router = Router();
const controller = new MetaHealthController();

// All routes require authentication
router.use(authenticate);

// Get Meta live health
router.get(
  '/',
  requireRole('TENANT_ADMIN', 'STAFF', 'USER'),
  (req, res, next) => controller.getHealth(req, res, next)
);

// Sync with Meta Graph API
router.post(
  '/sync',
  requireRole('TENANT_ADMIN', 'STAFF'),
  (req, res, next) => controller.syncWithMeta(req, res, next)
);

// Update Meta IDs configuration
router.patch(
  '/config',
  requireRole('TENANT_ADMIN', 'STAFF'),
  validate({ body: updateMetaConfigSchema }),
  (req, res, next) => controller.updateConfig(req, res, next)
);

export const metaHealthRoutes = router;
