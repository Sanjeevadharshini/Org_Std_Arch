import { Request, Response, NextFunction } from 'express';
import { BroadcastService } from './broadcast.service.js';
import { env } from '../../config/env.js';

export class WebhookController {
  private readonly broadcastService = new BroadcastService();

  /**
   * Meta Webhook Verification Handshake (GET /api/v1/webhook)
   */
  public verify(req: Request, res: Response): void {
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];

    if (mode === 'subscribe' && token === env.META_WEBHOOK_VERIFY_TOKEN) {
      console.log('[Meta Webhook] Successfully verified webhook subscription handshake.');
      res.status(200).send(challenge);
      return;
    }

    console.warn('[Meta Webhook] Verification handshake failed. Invalid token.');
    res.status(403).send('Forbidden');
  }

  /**
   * Meta Webhook Event Ingestion (POST /api/v1/webhook)
   * Handles delivery status updates: sent, delivered, read (seen), failed
   */
  public async handleEvent(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const body = req.body;

      // Meta sends 200 OK immediately to acknowledge receipt
      res.status(200).send('EVENT_RECEIVED');

      if (body.object === 'whatsapp_business_account' && body.entry) {
        for (const entry of body.entry) {
          const changes = entry.changes || [];
          for (const change of changes) {
            const value = change.value;
            if (!value) continue;

            // Handle Message Delivery Statuses (sent, delivered, read, failed)
            const statuses = value.statuses || [];
            for (const statusObj of statuses) {
              console.log('[Meta Webhook Status Received]', statusObj.status, statusObj.id);
              await this.broadcastService.handleWebhookStatus(statusObj);
            }
          }
        }
      }
    } catch (error) {
      console.error('[Meta Webhook Error]', error);
      // Still return 200 to prevent Meta webhook retries
    }
  }
}
