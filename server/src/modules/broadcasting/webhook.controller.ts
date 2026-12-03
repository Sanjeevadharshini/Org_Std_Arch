import { Request, Response, NextFunction } from 'express';
import { BroadcastService } from './broadcast.service.js';
import { BotRuntimeService } from '../bot-flows/bot-runtime.service.js';
import { TenantModel } from '../tenants/tenant.schema.js';
import { MetaHealthModel } from '../meta-health/meta-health.schema.js';
import { tenantContext } from '../../core/database/tenant-context.js';
import { getScopedModel } from '../../core/database/tenant-db.manager.js';
import { env } from '../../config/env.js';
import { ActivityLogService } from '../activity-logs/activity-log.service.js';

export class WebhookController {
  private readonly broadcastService = new BroadcastService();
  private readonly botRuntimeService = new BotRuntimeService();

  /**
   * Resolves the active tenant (tenantId, dbName, slug) for an incoming Meta webhook event
   * using WABA ID (`entry.id`) or Phone Number ID (`value.metadata.phone_number_id`).
   */
  private async resolveTenantForWebhook(wabaId?: string, phoneNumberId?: string): Promise<{
    tenantId: string;
    tenantSlug: string;
    dbName: string;
  } | null> {
    if (!wabaId && !phoneNumberId) return null;

    const orClauses: Record<string, string>[] = [];
    if (wabaId) orClauses.push({ 'metaConfig.wabaId': wabaId });
    if (phoneNumberId) orClauses.push({ 'metaConfig.phoneNumberId': phoneNumberId });

    const matchedTenant = await TenantModel.findOne({
      status: 'active',
      isDeleted: { $ne: true },
      $or: orClauses
    })
      .select('_id keyword slug dbName')
      .lean();

    if (matchedTenant) {
      return {
        tenantId: matchedTenant._id.toString(),
        tenantSlug: matchedTenant.keyword || matchedTenant.slug,
        dbName: matchedTenant.dbName
      };
    }

    // Fallback: inspect active tenants' dedicated MetaHealth collection (e.g. configured via Account Health page)
    const activeTenants = await TenantModel.find({
      status: 'active',
      isDeleted: { $ne: true }
    })
      .select('_id keyword slug dbName')
      .lean();

    for (const t of activeTenants) {
      const scopedMeta = getScopedModel(MetaHealthModel, t.dbName);
      const mhOr: Record<string, string>[] = [];
      if (wabaId) mhOr.push({ wabaId });
      if (phoneNumberId) mhOr.push({ phoneNumberId });
      const found = await scopedMeta.findOne({ $or: mhOr, isDeleted: { $ne: true } }).select('_id').lean();
      if (found) {
        return {
          tenantId: t._id.toString(),
          tenantSlug: t.keyword || t.slug,
          dbName: t.dbName
        };
      }
    }

    return null;
  }

  /**
   * Meta Webhook Verification Handshake (GET /api/webhook or /api/v1/webhook)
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
   * Meta Webhook Event Ingestion (POST /api/webhook or /api/v1/webhook)
   * Handles both delivery status updates and incoming customer messages/replies.
   */
  public async handleEvent(req: Request, res: Response, _next: NextFunction): Promise<void> {
    try {
      const body = req.body;

      // Meta sends 200 OK immediately to acknowledge receipt
      res.status(200).send('EVENT_RECEIVED');

      if (body.object === 'whatsapp_business_account' && body.entry) {
        for (const entry of body.entry) {
          const wabaId = entry.id as string | undefined;
          const changes = entry.changes || [];

          for (const change of changes) {
            const value = change.value;
            if (!value) continue;

            const phoneNumberId = value.metadata?.phone_number_id as string | undefined;
            const targetTenant = await this.resolveTenantForWebhook(wabaId, phoneNumberId);

            if (!targetTenant) {
              console.warn('[Meta Webhook] No matching active tenant found for WABA/Phone:', {
                wabaId,
                phoneNumberId
              });
              continue;
            }

            await tenantContext.run(
              {
                requestId: `wh_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
                tenantId: targetTenant.tenantId,
                tenantSlug: targetTenant.tenantSlug,
                dbName: targetTenant.dbName,
                userId: 'meta_webhook',
                userRole: 'SYSTEM_WEBHOOK'
              },
              async () => {
                // 1. Handle Message Delivery Statuses (sent, delivered, read, failed)
                const statuses = value.statuses || [];
                for (const statusObj of statuses) {
                  const statusStr = String(statusObj.status || '').toUpperCase();
                  const errInfo = statusObj.errors?.[0];
                  ActivityLogService.record({
                    level: statusStr === 'FAILED' ? 'ERROR' : 'INFO',
                    stage: 'META_WEBHOOK',
                    event: `Delivery Status: ${statusStr || 'UPDATE'}`,
                    message:
                      statusStr === 'FAILED'
                        ? `Delivery failed for ${statusObj.recipient_id || 'recipient'}: ${errInfo?.title || errInfo?.message || 'Unknown error'}`
                        : `Message ${statusStr.toLowerCase()} for ${statusObj.recipient_id || 'recipient'}`,
                    phone: statusObj.recipient_id,
                    wamid: statusObj.id,
                    code: errInfo?.code ? String(errInfo.code) : statusStr,
                    metadata: errInfo ? { error: errInfo } : undefined
                  });
                  await this.broadcastService.handleWebhookStatus(statusObj);
                }

                // 2. Handle Incoming Customer Messages & Interactive Button Replies
                const contacts = value.contacts || [];
                const incomingMessages = value.messages || [];
                for (const msgObj of incomingMessages) {
                  const matchedContact = contacts.find((c: any) => c.wa_id === msgObj.from);
                  const contactName = matchedContact?.profile?.name as string | undefined;
                  const tapText =
                    msgObj.button?.text ||
                    msgObj.interactive?.button_reply?.title ||
                    msgObj.interactive?.list_reply?.title ||
                    msgObj.text?.body ||
                    msgObj.type ||
                    'message';
                  ActivityLogService.record({
                    level: 'INFO',
                    stage: 'META_WEBHOOK',
                    event: 'Inbound Customer Event',
                    message: `Received "${tapText}" from ${contactName || msgObj.from}`,
                    phone: msgObj.from,
                    wamid: msgObj.id,
                    metadata: {
                      type: msgObj.type,
                      contactName,
                      buttonText: msgObj.button?.text || msgObj.interactive?.button_reply?.title,
                      contextWamid: msgObj.context?.id
                    }
                  });
                  const isNewInbound = await this.broadcastService.handleWebhookInboundMessage(msgObj, contactName);
                  if (isNewInbound) {
                    await this.botRuntimeService.processInboundBotReply(msgObj, contactName);
                  }
                }
              }
            );
          }
        }
      }
    } catch (error) {
      console.error('[Meta Webhook Error]', error);
    }
  }
}
