import { Router } from 'express';
import { BotFlowController } from './bot-flow.controller.js';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { requireRole } from '../../middlewares/role.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import {
  queryBotFlowSchema,
  createBotFlowSchema,
  updateBotFlowSchema
} from './bot-flow.validator.js';

const router = Router();
const controller = new BotFlowController();

// Protected routes (Dashboard users: Super Admin, Owner, Admin, Tech)
router.use(authenticate);
router.use(requireRole('SUPER_ADMIN', 'TENANT_OWNER', 'TENANT_ADMIN', 'TENANT_TECH'));

// 1. List Bot Flows with search and filters
router.get(
  '/',
  validate({ query: queryBotFlowSchema }),
  (req, res, next) => controller.list(req, res, next)
);

// 2. Get Single Flow by ID or flowId
router.get(
  '/:id',
  (req, res, next) => controller.getById(req, res, next)
);

// 3. Create Bot Flow (with 1-to-1 Meta Template uniqueness lock)
router.post(
  '/',
  validate({ body: createBotFlowSchema }),
  (req, res, next) => controller.create(req, res, next)
);

// 4. Update Bot Flow
router.put(
  '/:id',
  validate({ body: updateBotFlowSchema }),
  (req, res, next) => controller.update(req, res, next)
);

// 5. Delete Bot Flow (Soft delete)
router.delete(
  '/:id',
  (req, res, next) => controller.delete(req, res, next)
);

export const botFlowRoutes = router;
