import { Router } from 'express';
import { BroadcastController } from './broadcast.controller.js';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { requireRole } from '../../middlewares/role.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { dispatchBroadcastSchema } from './broadcast.validator.js';

const router = Router();
const controller = new BroadcastController();

// Protected dashboard routes — Owner, Admin & Marketing only (Dev blocked from bulk campaigns)
router.use(authenticate);
router.use(requireRole('SUPER_ADMIN', 'TENANT_OWNER', 'TENANT_ADMIN', 'TENANT_MARKETING'));

// 1. Dispatch single or bulk broadcast
router.post(
  '/dispatch',
  validate({ body: dispatchBroadcastSchema }),
  (req, res, next) => controller.dispatch(req, res, next)
);

// 2. Get Paginated Message Logs (with status, app, search filters)
router.get(
  '/logs',
  (req, res, next) => controller.getLogs(req, res, next)
);

// 3. Get Aggregated Delivery Stats
router.get(
  '/stats',
  (req, res, next) => controller.getStats(req, res, next)
);

// 4. Get Past Broadcast Campaigns List
router.get(
  '/campaigns',
  (req, res, next) => controller.getCampaigns(req, res, next)
);

// 5. Retry Single Failed Message
router.post(
  '/retry/:id',
  (req, res, next) => controller.retryMessage(req, res, next)
);

// 6. Retry All Failed Messages in a Campaign
router.post(
  '/campaigns/:id/retry-failed',
  (req, res, next) => controller.retryCampaignFailed(req, res, next)
);

// 7. Sync Pending Webhook Statuses
router.post(
  '/sync-statuses',
  (req, res, next) => controller.syncStatuses(req, res, next)
);

export const broadcastRoutes = router;
