import { Router } from 'express';
import { WebhookController } from './webhook.controller.js';

const router = Router();
const controller = new WebhookController();

// GET /api/v1/webhook - Meta handshake verification
router.get('/', (req, res) => controller.verify(req, res));

// POST /api/v1/webhook - Meta event notification
router.post('/', (req, res, next) => controller.handleEvent(req, res, next));

export const webhookRoutes = router;
