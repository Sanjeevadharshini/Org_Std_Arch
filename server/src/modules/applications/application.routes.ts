import { Router } from 'express';
import { ApplicationController } from './application.controller.js';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { requireRole } from '../../middlewares/role.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import {
  createApplicationSchema,
  updateApplicationSchema,
  queryApplicationSchema,
  pingTestSchema
} from './application.validator.js';

const router = Router();
const controller = new ApplicationController();

// All application routes require authentication
router.use(authenticate);

// Create application: Tenant Admin, Staff
router.post(
  '/',
  requireRole('TENANT_ADMIN', 'STAFF'),
  validate({ body: createApplicationSchema }),
  (req, res, next) => controller.create(req, res, next)
);

// List applications: Tenant Admin, Staff, User
router.get(
  '/',
  requireRole('TENANT_ADMIN', 'STAFF', 'USER'),
  validate({ query: queryApplicationSchema }),
  (req, res, next) => controller.list(req, res, next)
);

// Get application by ID
router.get(
  '/:id',
  requireRole('TENANT_ADMIN', 'STAFF', 'USER'),
  (req, res, next) => controller.getById(req, res, next)
);

// Update application
router.patch(
  '/:id',
  requireRole('TENANT_ADMIN', 'STAFF'),
  validate({ body: updateApplicationSchema }),
  (req, res, next) => controller.update(req, res, next)
);

// Regenerate API Key
router.post(
  '/:id/regenerate-key',
  requireRole('TENANT_ADMIN'),
  (req, res, next) => controller.regenerateApiKey(req, res, next)
);

// Regenerate Webhook Secret
router.post(
  '/:id/regenerate-secret',
  requireRole('TENANT_ADMIN'),
  (req, res, next) => controller.regenerateWebhookSecret(req, res, next)
);

// Webhook Ping Test
router.post(
  '/:id/ping',
  requireRole('TENANT_ADMIN', 'STAFF'),
  validate({ body: pingTestSchema }),
  (req, res, next) => controller.pingTest(req, res, next)
);

// Delete application
router.delete(
  '/:id',
  requireRole('TENANT_ADMIN'),
  (req, res, next) => controller.delete(req, res, next)
);

export const applicationRoutes = router;
