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

// Create application: Super Admin Only
router.post(
  '/',
  requireRole('SUPER_ADMIN'),
  validate({ body: createApplicationSchema }),
  (req, res, next) => controller.create(req, res, next)
);

// List applications: Super Admin, Tenant Admin, Staff, User
router.get(
  '/',
  requireRole('SUPER_ADMIN', 'TENANT_ADMIN', 'STAFF', 'USER'),
  validate({ query: queryApplicationSchema }),
  (req, res, next) => controller.list(req, res, next)
);

// Get application by ID: Super Admin, Tenant Admin, Staff, User
router.get(
  '/:id',
  requireRole('SUPER_ADMIN', 'TENANT_ADMIN', 'STAFF', 'USER'),
  (req, res, next) => controller.getById(req, res, next)
);

// Update application: Super Admin Only
router.patch(
  '/:id',
  requireRole('SUPER_ADMIN'),
  validate({ body: updateApplicationSchema }),
  (req, res, next) => controller.update(req, res, next)
);

// Regenerate API Key: Super Admin Only
router.post(
  '/:id/regenerate-key',
  requireRole('SUPER_ADMIN'),
  (req, res, next) => controller.regenerateApiKey(req, res, next)
);

// Regenerate Webhook Secret: Super Admin Only
router.post(
  '/:id/regenerate-secret',
  requireRole('SUPER_ADMIN'),
  (req, res, next) => controller.regenerateWebhookSecret(req, res, next)
);

// Webhook Ping Test: Accessible to all roles
router.post(
  '/:id/ping',
  requireRole('SUPER_ADMIN', 'TENANT_ADMIN', 'STAFF', 'USER'),
  validate({ body: pingTestSchema }),
  (req, res, next) => controller.pingTest(req, res, next)
);

// Delete application: Super Admin Only
router.delete(
  '/:id',
  requireRole('SUPER_ADMIN'),
  (req, res, next) => controller.delete(req, res, next)
);

export const applicationRoutes = router;
