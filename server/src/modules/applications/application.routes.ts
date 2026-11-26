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

// Create application: Platform & Tenant Technical/Admin/Owner
router.post(
  '/',
  requireRole('SUPER_ADMIN', 'TENANT_OWNER', 'TENANT_ADMIN', 'TENANT_TECH'),
  validate({ body: createApplicationSchema }),
  (req, res, next) => controller.create(req, res, next)
);

// List applications: All authenticated 5-tier roles (Marketing sees assignedApps only)
router.get(
  '/',
  requireRole('SUPER_ADMIN', 'TENANT_OWNER', 'TENANT_ADMIN', 'TENANT_TECH', 'TENANT_MARKETING'),
  validate({ query: queryApplicationSchema }),
  (req, res, next) => controller.list(req, res, next)
);

// Get live application stats: All authenticated 5-tier roles
router.get(
  '/stats',
  requireRole('SUPER_ADMIN', 'TENANT_OWNER', 'TENANT_ADMIN', 'TENANT_TECH', 'TENANT_MARKETING'),
  (req, res, next) => controller.stats(req, res, next)
);

// Get application by ID: All authenticated 5-tier roles
router.get(
  '/:id',
  requireRole('SUPER_ADMIN', 'TENANT_OWNER', 'TENANT_ADMIN', 'TENANT_TECH', 'TENANT_MARKETING'),
  (req, res, next) => controller.getById(req, res, next)
);

// Update application: Platform & Tenant Technical/Admin/Owner
router.patch(
  '/:id',
  requireRole('SUPER_ADMIN', 'TENANT_OWNER', 'TENANT_ADMIN', 'TENANT_TECH'),
  validate({ body: updateApplicationSchema }),
  (req, res, next) => controller.update(req, res, next)
);

// Regenerate API Key: Platform & Tenant Technical/Admin/Owner
router.post(
  '/:id/regenerate-key',
  requireRole('SUPER_ADMIN', 'TENANT_OWNER', 'TENANT_ADMIN', 'TENANT_TECH'),
  (req, res, next) => controller.regenerateApiKey(req, res, next)
);

// Regenerate Webhook Secret: Platform & Tenant Technical/Admin/Owner
router.post(
  '/:id/regenerate-secret',
  requireRole('SUPER_ADMIN', 'TENANT_OWNER', 'TENANT_ADMIN', 'TENANT_TECH'),
  (req, res, next) => controller.regenerateWebhookSecret(req, res, next)
);

// Webhook Ping Test: Platform & Tenant Technical/Admin/Owner
router.post(
  '/:id/ping',
  requireRole('SUPER_ADMIN', 'TENANT_OWNER', 'TENANT_ADMIN', 'TENANT_TECH'),
  validate({ body: pingTestSchema }),
  (req, res, next) => controller.pingTest(req, res, next)
);

// Delete application: Platform & Tenant Owner/Admin
router.delete(
  '/:id',
  requireRole('SUPER_ADMIN', 'TENANT_OWNER', 'TENANT_ADMIN'),
  (req, res, next) => controller.delete(req, res, next)
);

export const applicationRoutes = router;
