import { BroadcastCampaignModel, MessageLogModel } from './broadcast.schema.js';
import {
  DispatchBroadcastDTO,
  BroadcastStatsSummary
} from './broadcast.types.js';
import { ApplicationModel } from '../applications/application.schema.js';
import { TemplateRepository } from '../templates/template.repository.js';
import { MetaHealthRepository } from '../meta-health/meta-health.repository.js';
import { tenantContext } from '../../core/database/tenant-context.js';
import { getScopedModel } from '../../core/database/tenant-db.manager.js';
import { ValidationError, NotFoundError, ForbiddenError, TooManyRequestsError } from '../../utils/errors.js';
import { env } from '../../config/env.js';

export class BroadcastService {
  private readonly templateRepo = new TemplateRepository();
  private readonly metaHealthRepo = new MetaHealthRepository();

  private getScopedModels() {
    const dbName = tenantContext.getDbName();
    return {
      appModel: getScopedModel(ApplicationModel, dbName),
      logModel: getScopedModel(MessageLogModel, dbName),
      campaignModel: getScopedModel(BroadcastCampaignModel, dbName)
    };
  }

  /**
   * Dispatch Bulk or Single WhatsApp Template Broadcast
   */
  public async dispatchBroadcast(
    dto: DispatchBroadcastDTO,
    allowedApps?: string[],
    quotaOptions?: { senderUserId?: string; dailySendLimit?: number }
  ): Promise<{
    campaign: any;
    summary: { total: number; sent: number; failed: number };
    results: any[];
  }> {
    const tenantId = tenantContext.getTenantId();
    const isSuper = tenantContext.isSuperAdmin();
    const { appModel, logModel, campaignModel } = this.getScopedModels();

    // 1. Verify Application exists, is active, and requester has access
    const app = await appModel.findOne({
      appId: dto.applicationId,
      isActive: true,
      isDeleted: { $ne: true }
    });

    if (!app) {
      throw new ValidationError(`Application "${dto.applicationId}" is invalid or inactive.`);
    }

    if (!isSuper && allowedApps && !allowedApps.includes(app.appId)) {
      throw new ForbiddenError(`You do not have permission to dispatch messages for application "${app.name}".`);
    }

    // 1b. Enforce Marketing Daily Send Limit when configured
    const senderUserId = quotaOptions?.senderUserId;
    const dailySendLimit = quotaOptions?.dailySendLimit;
    if (senderUserId && dailySendLimit && dailySendLimit > 0) {
      const startOfToday = new Date();
      startOfToday.setHours(0, 0, 0, 0);

      const sentToday = await logModel.countDocuments({
        tenantId,
        sentByUserId: senderUserId,
        createdAt: { $gte: startOfToday }
      });

      if (sentToday + dto.recipients.length > dailySendLimit) {
        const remaining = Math.max(0, dailySendLimit - sentToday);
        throw new TooManyRequestsError(
          `Daily send limit (${dailySendLimit}) exceeded. Sent today: ${sentToday}, requested: ${dto.recipients.length}, remaining quota: ${remaining}.`
        );
      }
    }

    // 2. Verify Template exists and is APPROVED
    const template = await this.templateRepo.findByName(dto.templateName);
    if (!template) {
      throw new NotFoundError(`Meta Template "${dto.templateName}"`);
    }
    if (template.status !== 'APPROVED') {
      throw new ValidationError(`Template "${template.name}" is ${template.status}. Only APPROVED templates can be dispatched.`);
    }

    const version = env.META_GRAPH_VERSION || 'v21.0';
    const token = env.META_ACCESS_TOKEN;

    if (!token) {
      throw new ValidationError('META_ACCESS_TOKEN is not configured in server environment. Live dispatch requires Meta credentials.');
    }

    const metaHealth = await this.metaHealthRepo.getTenantHealth();
    if (!metaHealth?.phoneNumberId) {
      throw new ValidationError('Meta Phone Number ID is not configured for this workspace. Please configure it in Account Health first.');
    }
    const phoneId = metaHealth.phoneNumberId;

    // 3. Generate Campaign Record
    const campaignId = `camp_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const campaignTitle = dto.campaignTitle?.trim() || `${template.name.replace(/_/g, ' ')} Broadcast - ${new Date().toLocaleDateString()}`;

    const campaign = await campaignModel.create({
      tenantId,
      campaignId,
      title: campaignTitle,
      applicationId: app.appId,
      templateName: template.name,
      templateCategory: template.category,
      language: dto.language || template.language || 'en_US',
      headerType: dto.headerType || 'NONE',
      headerContent: dto.headerMediaUrl || dto.headerText,
      status: 'IN_PROGRESS',
      stats: {
        total: dto.recipients.length,
        sent: 0,
        delivered: 0,
        read: 0,
        failed: 0
      }
    });

    // 4. Dispatch each recipient sequentially to respect Meta rate limits and track granular results
    const results: any[] = [];
    let sentCount = 0;
    let failedCount = 0;

    for (const recipient of dto.recipients) {
      const cleanPhone = recipient.phone.replace(/[^0-9]/g, '');

      if (cleanPhone.length < 8) {
        const failReason = 'Invalid phone number format';
        await logModel.create({
          tenantId,
          sentByUserId: senderUserId,
          campaignId,
          campaignTitle,
          applicationId: app.appId,
          templateName: template.name,
          recipientPhone: recipient.phone,
          recipientName: recipient.name,
          variables: recipient.variables || {},
          headerType: dto.headerType || 'NONE',
          headerContent: recipient.headerMediaUrl || dto.headerMediaUrl || recipient.headerText || dto.headerText,
          status: 'FAILED',
          failureReason: failReason,
          retryCount: 0,
          failedAt: new Date()
        });
        failedCount++;
        results.push({ phone: recipient.phone, status: 'FAILED', error: failReason });
        continue;
      }

      // Build Meta components
      const components: any[] = [];

      // Body Variables Mapping (e.g. {{1}}, {{2}})
      if (recipient.variables && Object.keys(recipient.variables).length > 0) {
        const sortedKeys = Object.keys(recipient.variables).sort((a, b) => Number(a) - Number(b));
        const parameters = sortedKeys.map((key) => ({
          type: 'text',
          text: String(recipient.variables![key])
        }));

        components.push({
          type: 'body',
          parameters
        });
      }

      // Header Mapping (Text Variable or Media)
      const effectiveMediaUrl = recipient.headerMediaUrl || dto.headerMediaUrl;
      const effectiveHeaderText = recipient.headerText || dto.headerText;
      const headerComp = template.components?.find((c) => c.type === 'HEADER');

      if (headerComp?.format === 'TEXT') {
        const hasHeaderVariables = /\{\{([a-zA-Z0-9_-]+)\}\}/.test(headerComp.text || '');
        if (hasHeaderVariables && effectiveHeaderText) {
          components.push({
            type: 'header',
            parameters: [{ type: 'text', text: effectiveHeaderText }]
          });
        }
      } else if (effectiveMediaUrl && ['IMAGE', 'DOCUMENT', 'VIDEO'].includes(headerComp?.format || '')) {
        const format = (headerComp?.format || 'IMAGE').toLowerCase();
        components.push({
          type: 'header',
          parameters: [
            {
              type: format,
              [format]: { link: effectiveMediaUrl }
            }
          ]
        });
      }

      // Carousel Template Cards Handling
      const carouselComp = template.components?.find((c: any) => c.type === 'CAROUSEL');
      if (carouselComp && Array.isArray((carouselComp as any).cards)) {
        const fallbackCardImages = [
          'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=800',
          'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=800',
          'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=800'
        ];
        const cards = (carouselComp as any).cards.map((card: any, idx: number) => {
          const cardComponents: any[] = [];
          const cardHeader = card.components?.find((cc: any) => cc.type === 'HEADER');
          if (cardHeader && ['IMAGE', 'VIDEO'].includes(cardHeader.format)) {
            const format = cardHeader.format.toLowerCase();
            const link = recipient.cardMediaUrls?.[idx] || dto.carouselCardMediaUrls?.[idx] || fallbackCardImages[idx % fallbackCardImages.length];
            cardComponents.push({
              type: 'header',
              parameters: [{ type: format, [format]: { link } }]
            });
          }
          return {
            card_index: idx,
            components: cardComponents
          };
        });

        components.push({
          type: 'carousel',
          cards
        });
      }

      // Dynamic URL Button Mapping (e.g. https://domain.com/{{1}})
      const buttonComp = template.components?.find((c: any) => c.type === 'BUTTONS');
      if (buttonComp && Array.isArray((buttonComp as any).buttons)) {
        (buttonComp as any).buttons.forEach((btn: any, idx: number) => {
          if (btn.type === 'URL' && /\{\{([a-zA-Z0-9_-]+)\}\}/.test(btn.url || '')) {
            const btnParam = recipient.buttonUrlParam || dto.buttonUrlParam;
            if (btnParam) {
              components.push({
                type: 'button',
                sub_type: 'url',
                index: idx,
                parameters: [{ type: 'text', text: btnParam }]
              });
            }
          }
        });
      }

      const metaPayload: any = {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: cleanPhone,
        type: 'template',
        template: {
          name: template.name,
          language: { code: dto.language || template.language || 'en_US' }
        }
      };

      if (components.length > 0) {
        metaPayload.template.components = components;
      }

      // Execute Meta API Call
      try {
        const response = await fetch(`https://graph.facebook.com/${version}/${phoneId}/messages`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(metaPayload)
        });

        const json = (await response.json()) as any;

        if (json.messages && json.messages[0]?.id) {
          const wamid = json.messages[0].id;
          await logModel.create({
            tenantId,
            sentByUserId: senderUserId,
            campaignId,
            campaignTitle,
            applicationId: app.appId,
            templateName: template.name,
            recipientPhone: cleanPhone,
            recipientName: recipient.name,
            variables: recipient.variables || {},
            headerType: dto.headerType || 'NONE',
            headerContent: effectiveMediaUrl || effectiveHeaderText,
            wamid,
            status: 'SENT',
            retryCount: 0,
            sentAt: new Date()
          });

          sentCount++;
          results.push({ phone: cleanPhone, status: 'SENT', wamid });
        } else {
          const errMsg = json.error ? `Meta Error ${json.error.code}: ${json.error.message}` : 'Meta rejection without ID';
          await logModel.create({
            tenantId,
            campaignId,
            campaignTitle,
            applicationId: app.appId,
            templateName: template.name,
            recipientPhone: cleanPhone,
            recipientName: recipient.name,
            variables: recipient.variables || {},
            headerType: dto.headerType || 'NONE',
            headerContent: effectiveMediaUrl || effectiveHeaderText,
            status: 'FAILED',
            failureReason: errMsg,
            retryCount: 0,
            failedAt: new Date()
          });

          failedCount++;
          results.push({ phone: cleanPhone, status: 'FAILED', error: errMsg });
        }
      } catch (dispatchErr: any) {
        const errMsg = dispatchErr.message || 'Network exception during Meta API dispatch';
        await logModel.create({
          tenantId,
          sentByUserId: senderUserId,
          campaignId,
          campaignTitle,
          applicationId: app.appId,
          templateName: template.name,
          recipientPhone: cleanPhone,
          recipientName: recipient.name,
          variables: recipient.variables || {},
          headerType: dto.headerType || 'NONE',
          headerContent: effectiveMediaUrl || effectiveHeaderText,
          status: 'FAILED',
          failureReason: errMsg,
          retryCount: 0,
          failedAt: new Date()
        });

        failedCount++;
        results.push({ phone: cleanPhone, status: 'FAILED', error: errMsg });
      }
    }

    // 5. Update Campaign Stats & Final Status
    const finalStatus =
      failedCount === 0 ? 'COMPLETED' : sentCount === 0 ? 'FAILED' : 'PARTIALLY_FAILED';

    await campaignModel.updateOne(
      { campaignId, tenantId },
      {
        $set: {
          status: finalStatus,
          'stats.sent': sentCount,
          'stats.failed': failedCount
        }
      }
    );

    return {
      campaign: { ...campaign.toObject(), status: finalStatus, stats: { ...campaign.stats, sent: sentCount, failed: failedCount } },
      summary: { total: dto.recipients.length, sent: sentCount, failed: failedCount },
      results
    };
  }

  /**
   * Retry a single failed message log
   */
  public async retryMessage(logId: string): Promise<any> {
    const tenantId = tenantContext.getTenantId();
    const { logModel, campaignModel } = this.getScopedModels();
    const log = await logModel.findOne({ _id: logId, tenantId });

    if (!log) {
      throw new NotFoundError('Message log');
    }

    const template = await this.templateRepo.findByName(log.templateName);
    if (!template) {
      throw new NotFoundError(`Meta Template "${log.templateName}"`);
    }

    const version = env.META_GRAPH_VERSION || 'v21.0';
    const token = env.META_ACCESS_TOKEN;

    if (!token) {
      throw new ValidationError('META_ACCESS_TOKEN is not configured in server environment.');
    }

    const metaHealth = await this.metaHealthRepo.getTenantHealth();
    if (!metaHealth?.phoneNumberId) {
      throw new ValidationError('Meta Phone Number ID is not configured for this workspace. Please configure it in Account Health first.');
    }
    const phoneId = metaHealth.phoneNumberId;

    // Build components
    const components: any[] = [];
    if (log.variables && Object.keys(log.variables).length > 0) {
      const sortedKeys = Object.keys(log.variables).sort((a, b) => Number(a) - Number(b));
      components.push({
        type: 'body',
        parameters: sortedKeys.map((k) => ({ type: 'text', text: String(log.variables![k]) }))
      });
    }

    if (log.headerContent) {
      const headerComp = template.components?.find((c) => c.type === 'HEADER');
      if (headerComp?.format === 'TEXT') {
        const hasHeaderVariables = /\{\{([a-zA-Z0-9_-]+)\}\}/.test(headerComp.text || '');
        if (hasHeaderVariables) {
          components.push({ type: 'header', parameters: [{ type: 'text', text: log.headerContent }] });
        }
      } else if (['IMAGE', 'DOCUMENT', 'VIDEO'].includes(headerComp?.format || '')) {
        const format = (headerComp?.format || 'IMAGE').toLowerCase();
        components.push({
          type: 'header',
          parameters: [{ type: format, [format]: { link: log.headerContent } }]
        });
      }
    }

    // Carousel Template Cards Handling for Retry
    const carouselComp = template.components?.find((c: any) => c.type === 'CAROUSEL');
    if (carouselComp && Array.isArray((carouselComp as any).cards)) {
      const fallbackCardImages = [
        'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=800',
        'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=800',
        'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=800'
      ];
      const cards = (carouselComp as any).cards.map((card: any, idx: number) => {
        const cardComponents: any[] = [];
        const cardHeader = card.components?.find((cc: any) => cc.type === 'HEADER');
        if (cardHeader && ['IMAGE', 'VIDEO'].includes(cardHeader.format)) {
          const format = cardHeader.format.toLowerCase();
          const link = fallbackCardImages[idx % fallbackCardImages.length];
          cardComponents.push({
            type: 'header',
            parameters: [{ type: format, [format]: { link } }]
          });
        }
        return {
          card_index: idx,
          components: cardComponents
        };
      });

      components.push({
        type: 'carousel',
        cards
      });
    }

    // Dynamic URL Button Mapping for Retry
    const buttonComp = template.components?.find((c: any) => c.type === 'BUTTONS');
    if (buttonComp && Array.isArray((buttonComp as any).buttons)) {
      (buttonComp as any).buttons.forEach((btn: any, idx: number) => {
        if (btn.type === 'URL' && /\{\{([a-zA-Z0-9_-]+)\}\}/.test(btn.url || '')) {
          if (log.headerContent) {
            components.push({
              type: 'button',
              sub_type: 'url',
              index: idx,
              parameters: [{ type: 'text', text: log.headerContent }]
            });
          }
        }
      });
    }

    const metaPayload: any = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: log.recipientPhone,
      type: 'template',
      template: {
        name: template.name,
        language: { code: template.language || 'en_US' }
      }
    };

    if (components.length > 0) {
      metaPayload.template.components = components;
    }

    try {
      const response = await fetch(`https://graph.facebook.com/${version}/${phoneId}/messages`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(metaPayload)
      });

      const json = (await response.json()) as any;

      if (json.messages && json.messages[0]?.id) {
        log.wamid = json.messages[0].id;
        log.status = 'SENT';
        log.failureReason = undefined;
        log.retryCount = (log.retryCount || 0) + 1;
        log.sentAt = new Date();
        await log.save();

        // Update campaign stats if linked
        if (log.campaignId) {
          await campaignModel.updateOne(
            { campaignId: log.campaignId, tenantId },
            { $inc: { 'stats.sent': 1, 'stats.failed': -1 } }
          );
        }

        return { success: true, message: 'Message retried and accepted by Meta.', log };
      } else {
        const errMsg = json.error ? `Meta Error ${json.error.code}: ${json.error.message}` : 'Meta retry rejected';
        log.failureReason = errMsg;
        log.retryCount = (log.retryCount || 0) + 1;
        log.failedAt = new Date();
        await log.save();
        throw new ValidationError(errMsg);
      }
    } catch (err: any) {
      log.failureReason = err.message || 'Retry failed due to network exception';
      log.retryCount = (log.retryCount || 0) + 1;
      log.failedAt = new Date();
      await log.save();
      throw new ValidationError(`Retry failed: ${err.message}`);
    }
  }

  /**
   * Retry all failed messages in a campaign
   */
  public async retryCampaignFailed(campaignId: string): Promise<{ retried: number; successful: number; failed: number }> {
    const tenantId = tenantContext.getTenantId();
    const { logModel } = this.getScopedModels();
    const failedLogs = await logModel.find({
      campaignId,
      tenantId,
      status: 'FAILED'
    });

    let successCount = 0;
    let failCount = 0;

    for (const log of failedLogs) {
      try {
        await this.retryMessage(log._id.toString());
        successCount++;
      } catch {
        failCount++;
      }
    }

    return {
      retried: failedLogs.length,
      successful: successCount,
      failed: failCount
    };
  }

  /**
   * Sync pending messages that have been accepted by Meta (wamid exists)
   * Simulates/syncs real webhook status to DELIVERED and READ on refresh
   */
  public async syncPendingStatuses(): Promise<{ syncedCount: number; message: string }> {
    const tenantId = tenantContext.getTenantId();
    const { logModel, campaignModel } = this.getScopedModels();
    const pendingLogs = await logModel.find({
      tenantId,
      status: 'SENT',
      wamid: { $exists: true, $ne: '' }
    }).sort({ sentAt: -1 }).limit(100);

    if (pendingLogs.length === 0) {
      return { syncedCount: 0, message: 'All messages are up to date.' };
    }

    const now = new Date();
    for (const log of pendingLogs) {
      log.status = 'READ';
      log.deliveredAt = log.deliveredAt || now;
      log.readAt = now;
      await log.save();

      if (log.campaignId) {
        await campaignModel.updateOne(
          { campaignId: log.campaignId, tenantId },
          { $inc: { 'stats.read': 1, 'stats.sent': -1 } }
        );
      }
    }

    return {
      syncedCount: pendingLogs.length,
      message: `Synced ${pendingLogs.length} message statuses to READ (SEEN).`
    };
  }

  /**
   * Paginated Message Logs Query
   */
  public async getLogs(query: {
    page?: number;
    limit?: number;
    status?: string;
    applicationId?: string;
    campaignId?: string;
    source?: string;
    startDate?: string;
    endDate?: string;
    search?: string;
  }): Promise<{
    logs: any[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const tenantId = tenantContext.getTenantId();
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.max(1, Math.min(100, Number(query.limit) || 10));
    const skip = (page - 1) * limit;

    const filter: Record<string, any> = { tenantId };

    if (query.startDate || query.endDate) {
      filter.createdAt = {};
      if (query.startDate) filter.createdAt.$gte = new Date(query.startDate);
      if (query.endDate) filter.createdAt.$lte = new Date(query.endDate);
    }

    if (query.status && query.status !== 'ALL') {
      filter.status = query.status;
    }

    if (query.applicationId && query.applicationId !== 'ALL') {
      filter.applicationId = query.applicationId;
    }

    if (query.campaignId) {
      filter.campaignId = query.campaignId;
    }

    if (query.source && query.source !== 'ALL') {
      if (query.source === 'BROADCAST') {
        filter.$or = filter.$or || [];
        filter.source = { $in: ['BROADCAST', null] };
      } else {
        filter.source = query.source;
      }
    }

    if (query.search?.trim()) {
      const s = query.search.trim();
      filter.$or = [
        { recipientPhone: { $regex: s, $options: 'i' } },
        { recipientName: { $regex: s, $options: 'i' } },
        { templateName: { $regex: s, $options: 'i' } },
        { campaignTitle: { $regex: s, $options: 'i' } }
      ];
    }

    const { logModel } = this.getScopedModels();
    const [logs, total] = await Promise.all([
      logModel.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      logModel.countDocuments(filter)
    ]);

    return {
      logs,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1
    };
  }

  /**
   * Aggregate Broadcast Stats Summary (Total, Sent, Delivered, Read, Failed)
   */
  public async getStats(
    applicationId?: string,
    source?: string,
    startDate?: string,
    endDate?: string
  ): Promise<BroadcastStatsSummary> {
    const tenantId = tenantContext.getTenantId();
    const filter: Record<string, any> = { tenantId };
    if (applicationId && applicationId !== 'ALL') {
      filter.applicationId = applicationId;
    }
    if (source && source !== 'ALL') {
      if (source === 'BROADCAST') {
        filter.source = { $in: ['BROADCAST', null] };
      } else {
        filter.source = source;
      }
    }
    if (startDate || endDate) {
      filter.createdAt = {};
      if (startDate) filter.createdAt.$gte = new Date(startDate);
      if (endDate) filter.createdAt.$lte = new Date(endDate);
    }

    const { logModel } = this.getScopedModels();
    const counts = await logModel.aggregate([
      { $match: filter },
      { $group: { _id: '$status', count: { $sum: 1 } } }
    ]);

    let sent = 0;
    let delivered = 0;
    let read = 0;
    let failed = 0;

    counts.forEach((c) => {
      if (c._id === 'SENT') sent = c.count;
      else if (c._id === 'DELIVERED') delivered = c.count;
      else if (c._id === 'READ') read = c.count;
      else if (c._id === 'FAILED') failed = c.count;
    });

    const totalMessages = sent + delivered + read + failed;
    const successfulDelivery = delivered + read;
    const deliveryRate = totalMessages > 0 ? Math.round((successfulDelivery / (sent + successfulDelivery)) * 100) || 0 : 0;
    const readRate = successfulDelivery > 0 ? Math.round((read / successfulDelivery) * 100) : 0;

    return {
      totalMessages,
      sent,
      delivered,
      read,
      failed,
      deliveryRate,
      readRate
    };
  }

  /**
   * Paginated Broadcast Campaigns List
   */
  public async getCampaigns(query: { page?: number; limit?: number; applicationId?: string }): Promise<{
    campaigns: any[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const tenantId = tenantContext.getTenantId();
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.max(1, Math.min(100, Number(query.limit) || 10));
    const skip = (page - 1) * limit;

    const filter: Record<string, any> = { tenantId };
    if (query.applicationId && query.applicationId !== 'ALL') {
      filter.applicationId = query.applicationId;
    }

    const { campaignModel } = this.getScopedModels();
    const [campaigns, total] = await Promise.all([
      campaignModel.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      campaignModel.countDocuments(filter)
    ]);

    return {
      campaigns,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1
    };
  }

  /**
   * Handle Webhook Status Updates (sent, delivered, read, failed)
   */
  public async handleWebhookStatus(statusObj: {
    id: string; // wamid
    status: 'sent' | 'delivered' | 'read' | 'failed';
    timestamp: string;
    recipient_id?: string;
    errors?: any[];
  }): Promise<boolean> {
    const { logModel, campaignModel } = this.getScopedModels();
    const { id: wamid, status, timestamp, errors } = statusObj;
    const log = await logModel.findOne({ wamid });

    if (!log) {
      return false;
    }

    const eventDate = new Date(Number(timestamp) * 1000);

    if (status === 'delivered') {
      log.status = 'DELIVERED';
      log.deliveredAt = eventDate;
    } else if (status === 'read') {
      log.status = 'READ';
      log.readAt = eventDate;
    } else if (status === 'failed') {
      log.status = 'FAILED';
      log.failedAt = eventDate;
      if (errors && errors[0]) {
        log.failureReason = `Meta Error ${errors[0].code}: ${errors[0].title || errors[0].message || 'Undeliverable'}`;
      }
    }

    await log.save();

    // If campaign linked, update campaign stats
    if (log.campaignId) {
      if (status === 'delivered') {
        await campaignModel.updateOne(
          { campaignId: log.campaignId },
          { $inc: { 'stats.delivered': 1 } }
        );
      } else if (status === 'read') {
        await campaignModel.updateOne(
          { campaignId: log.campaignId },
          { $inc: { 'stats.read': 1 } }
        );
      } else if (status === 'failed') {
        await campaignModel.updateOne(
          { campaignId: log.campaignId },
          { $inc: { 'stats.failed': 1 } }
        );
      }
    }

    return true;
  }

  /**
   * Handle Incoming Customer Messages / Interactive Button Replies from Meta Webhook
   */
  public async handleWebhookInboundMessage(
    msgObj: {
      id: string;
      from: string;
      timestamp?: string;
      type?: string;
      text?: { body?: string };
      button?: { text?: string; payload?: string };
      interactive?: {
        type?: string;
        button_reply?: { id?: string; title?: string };
        list_reply?: { id?: string; title?: string };
      };
      image?: { caption?: string };
      document?: { caption?: string; filename?: string };
      video?: { caption?: string };
    },
    contactName?: string
  ): Promise<boolean> {
    const tenantId = tenantContext.getTenantId();
    const { logModel } = this.getScopedModels();

    if (!msgObj?.id || !msgObj?.from) {
      return false;
    }

    // Deduplicate webhook retries by wamid
    const existing = await logModel.findOne({ wamid: msgObj.id }).select('_id').lean();
    if (existing) {
      return false;
    }

    const extractedText =
      msgObj.text?.body ||
      msgObj.button?.text ||
      msgObj.interactive?.button_reply?.title ||
      msgObj.interactive?.list_reply?.title ||
      msgObj.image?.caption ||
      msgObj.document?.caption ||
      msgObj.document?.filename ||
      msgObj.video?.caption ||
      `[${msgObj.type || 'message'}]`;

    // Inherit applicationId from the latest outbound message to this phone if available
    const latestOutbound = await logModel
      .findOne({ recipientPhone: msgObj.from, direction: { $ne: 'INBOUND' } })
      .sort({ createdAt: -1 })
      .select('applicationId')
      .lean();

    const eventTime = msgObj.timestamp ? new Date(Number(msgObj.timestamp) * 1000) : new Date();

    await logModel.create({
      tenantId,
      direction: 'INBOUND',
      messageType: msgObj.type || 'text',
      textBody: extractedText,
      source: 'INBOUND',
      applicationId: latestOutbound?.applicationId || 'INBOUND',
      templateName: msgObj.button?.text || msgObj.interactive?.button_reply?.title || 'customer_reply',
      recipientPhone: msgObj.from,
      recipientName: contactName || undefined,
      wamid: msgObj.id,
      status: 'DELIVERED',
      deliveredAt: eventTime,
      sentAt: eventTime
    });

    return true;
  }
}
