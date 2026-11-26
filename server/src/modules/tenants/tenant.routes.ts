import { Router } from 'express';
import { TenantController } from './tenant.controller.js';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { requireRole } from '../../middlewares/role.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import {
  createTenantSchema,
  checkKeywordQuerySchema,
  updateTenantSchema,
  updateTenantStatusSchema,
  queryTenantSchema
} from './tenant.validator.js';

const router = Router();
const controller = new TenantController();

router.get(
  '/check-keyword',
  authenticate,
  requireRole('SUPER_ADMIN'),
  validate({ query: checkKeywordQuerySchema }),
  (req, res, next) => controller.checkKeyword(req, res, next)
);

router.post(
  '/',
  authenticate,
  requireRole('SUPER_ADMIN'),
  validate({ body: createTenantSchema }),
  (req, res, next) => controller.create(req, res, next)
);

router.get(
  '/',
  authenticate,
  requireRole('SUPER_ADMIN'),
  validate({ query: queryTenantSchema }),
  (req, res, next) => controller.list(req, res, next)
);

router.patch(
  '/:id',
  authenticate,
  requireRole('SUPER_ADMIN'),
  validate({ body: updateTenantSchema }),
  (req, res, next) => controller.update(req, res, next)
);

router.patch(
  '/:id/status',
  authenticate,
  requireRole('SUPER_ADMIN'),
  validate({ body: updateTenantStatusSchema }),
  (req, res, next) => controller.updateStatus(req, res, next)
);

router.delete(
  '/:id',
  authenticate,
  requireRole('SUPER_ADMIN'),
  (req, res, next) => controller.delete(req, res, next)
);

router.get(
  '/stats',
  authenticate,
  requireRole('SUPER_ADMIN'),
  (req, res, next) => controller.getStats(req, res, next)
);

router.get(
  '/:id',
  authenticate,
  (req, res, next) => controller.getById(req, res, next)
);

export const tenantRoutes = router;
