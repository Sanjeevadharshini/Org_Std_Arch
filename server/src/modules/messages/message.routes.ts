import { Router } from 'express';
import { MessageController } from './message.controller.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { sendTemplateMessageSchema } from '../templates/template.validator.js';

const router = Router();
const controller = new MessageController();

// POST /api/v1/messages/send-template (Dual Auth: API Key or JWT)
router.post(
  '/send-template',
  validate({ body: sendTemplateMessageSchema }),
  (req, res, next) => controller.sendTemplate(req, res, next)
);

export const messageRoutes = router;
