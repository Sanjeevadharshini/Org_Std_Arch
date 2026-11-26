import { TemplateRepository } from './template.repository.js';
import { TemplateDocument } from './template.schema.js';
import { ApplicationModel } from '../applications/application.schema.js';
import { MetaHealthRepository } from '../meta-health/meta-health.repository.js';
import { PaginatedResult, QueryOptions } from '../../core/database/base-tenant.repository.js';
import { tenantContext } from '../../core/database/tenant-context.js';
import { getScopedModel } from '../../core/database/tenant-db.manager.js';
import { NotFoundError, ValidationError, ForbiddenError } from '../../utils/errors.js';
import { env } from '../../config/env.js';
import { SendTemplateMessagePayload, SendTemplateResponse } from './template.types.js';
import { MessageLogModel } from '../broadcasting/broadcast.schema.js';

export class TemplateService {
  constructor(
    private readonly templateRepo: TemplateRepository = new TemplateRepository(),
    private readonly metaHealthRepo: MetaHealthRepository = new MetaHealthRepository()
  ) {}

  /**
   * 1-Click Sync with Official Meta Graph API
   */
  public async syncTemplatesWithMeta(): Promise<{
    count: number;
    syncedAt: string;
    source: 'live_meta';
    message: string;
  }> {
    const tenantId = tenantContext.getTenantId();
    const dbName = tenantContext.getDbName();
    const version = env.META_GRAPH_VERSION || 'v21.0';
    const token = env.META_ACCESS_TOKEN;

    if (!token) {
      throw new ValidationError('META_ACCESS_TOKEN is not configured in server environment.');
    }

    const metaHealth = await this.metaHealthRepo.getTenantHealth();
    if (!metaHealth?.wabaId) {
      throw new ValidationError('Meta WABA ID is not configured for this workspace. Please configure it in Account Health first.');
    }
    const wabaId = metaHealth.wabaId;

    const scopedAppModel = getScopedModel(ApplicationModel, dbName);

    // Load all active registered applications for dynamic template tagging
    const registeredApps = await scopedAppModel.find({
      isActive: true,
      isDeleted: { $ne: true }
    }).select('appId name templateKeywords').lean();

    let metaTemplates: any[] = [];

    try {
      const res = await fetch(`https://graph.facebook.com/${version}/${wabaId}/message_templates?limit=100`, {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });
      const json = (await res.json()) as any;

      if (json.error) {
        throw new ValidationError(`Meta API Error (${json.error.code}): ${json.error.message}`);
      }

      if (json.data && Array.isArray(json.data)) {
        metaTemplates = json.data;
      }
    } catch (err: any) {
      if (err instanceof ValidationError) throw err;
      throw new ValidationError(`Failed to connect to Meta Cloud API: ${err.message}`);
    }

    // Prune templates in DB that were removed from Meta WABA
    const activeMetaNames = metaTemplates.map((t) => t.name);
    await this.templateRepo.deleteRemovedTemplates(tenantId, activeMetaNames);

    let syncedCount = 0;

    for (const t of metaTemplates) {
      const tName = (t.name || '').toLowerCase();
      const matchedAppIds: string[] = [];

      // Dynamically match template to registered applications based on keywords & app identifiers
      for (const app of registeredApps) {
        const keywords = ((app as any).templateKeywords || []).map((k: string) => k.toLowerCase().trim()).filter(Boolean);
        const idKeyword = app.appId.toLowerCase().replace(/^app_/, '');
        const nameKeyword = app.name.toLowerCase().replace(/[^a-z0-9]/g, '');
        const allKeywords = [...keywords, idKeyword, nameKeyword].filter((k: string) => k.length > 2);

        const hasMatch = allKeywords.some((kw: string) => tName.startsWith(kw) || tName.includes(kw));
        if (hasMatch) {
          matchedAppIds.push(app.appId);
        }
      }

      // If template is explicitly named common, hello_world, or no specific app matched, tag as COMMON
      if (
        matchedAppIds.length === 0 ||
        tName.startsWith('common') ||
        tName.includes('hello_world')
      ) {
        if (!matchedAppIds.includes('COMMON')) {
          matchedAppIds.push('COMMON');
        }
      }

      await this.templateRepo.upsertSyncedTemplate({
        tenantId,
        metaId: t.id || `meta_${Date.now()}_${syncedCount}`,
        name: t.name,
        category: (t.category as any) || 'MARKETING',
        language: t.language || 'en_US',
        status: (t.status as any) || 'APPROVED',
        components: t.components || [],
        applicationId: matchedAppIds[0] || 'COMMON',
        applicationIds: matchedAppIds
      });

      syncedCount++;
    }

    return {
      count: syncedCount,
      syncedAt: new Date().toISOString(),
      source: 'live_meta',
      message: `Successfully synchronized ${syncedCount} approved templates from Meta Cloud WABA (${wabaId}).`
    };
  }

  /**
   * List templates with filters and role-based application scoping
   */
  public async listTemplates(
    filter: {
      category?: string;
      status?: string;
      applicationId?: string;
      search?: string;
    } = {},
    options: QueryOptions = {},
    allowedAppIds?: string[]
  ): Promise<PaginatedResult<TemplateDocument>> {
    const isSuper = tenantContext.isSuperAdmin();
    const queryFilter: Record<string, unknown> = {};

    if (filter.category && filter.category !== 'ALL') {
      queryFilter.category = filter.category;
    }

    if (filter.status && filter.status !== 'ALL') {
      queryFilter.status = filter.status;
    }

    if (filter.search) {
      queryFilter.name = { $regex: filter.search, $options: 'i' };
    }

    // Role-based application scoping (Assigned Applications + COMMON)
    if (!isSuper && allowedAppIds) {
      queryFilter.$or = [
        { applicationIds: { $in: [...allowedAppIds, 'COMMON'] } },
        { applicationId: { $in: [...allowedAppIds, 'ALL', 'COMMON'] } }
      ];
    } else if (filter.applicationId && filter.applicationId !== 'ALL') {
      queryFilter.$or = [
        { applicationIds: { $in: [filter.applicationId, 'COMMON'] } },
        { applicationId: filter.applicationId }
      ];
    }

    return this.templateRepo.find(queryFilter, options);
  }

  public async getTemplateStats(allowedAppIds?: string[]): Promise<{
    total: number;
    approved: number;
    utility: number;
    marketing: number;
    authentication: number;
  }> {
    return this.templateRepo.getStats(allowedAppIds);
  }

  /**
   * Re-tag existing templates whenever an application is registered or updated
   */
  public async reTagTemplatesForApplication(appId: string, keywords: string[]): Promise<void> {
    const cleanKws = (keywords || []).map((k) => k.toLowerCase().trim()).filter(Boolean);
    const idKeyword = appId.toLowerCase().replace(/^app_/, '');
    const allKws = [...cleanKws, idKeyword].filter((k) => k.length > 2);

    if (allKws.length === 0) return;

    const regexes = allKws.map((k) => new RegExp(k, 'i'));
    await this.templateRepo.reTagByKeywords(appId, regexes);
  }

  /**
   * Get template by Name
   */
  public async getTemplateByName(name: string): Promise<TemplateDocument> {
    const template = await this.templateRepo.findByName(name);
    if (!template) {
      throw new NotFoundError(`Template "${name}"`);
    }
    return template;
  }

  /**
   * Dispatch Live Template Message via Meta Cloud API (Playground & Developer API)
   */
  public async sendTemplateMessage(
    payload: SendTemplateMessagePayload,
    allowedPool?: string[]
  ): Promise<SendTemplateResponse> {
    const isSuper = tenantContext.isSuperAdmin();
    const dbName = tenantContext.getDbName();
    const scopedAppModel = getScopedModel(ApplicationModel, dbName);
    const scopedMessageLogModel = getScopedModel(MessageLogModel, dbName);

    // 1. Verify Application exists, is active, and requester has access
    const app = await scopedAppModel.findOne({
      appId: payload.applicationId,
      isActive: true,
      isDeleted: { $ne: true }
    });

    if (!app) {
      throw new ValidationError(`Application "${payload.applicationId}" is invalid, inactive, or not registered.`);
    }

    if (!isSuper && allowedPool && !allowedPool.includes(app.appId)) {
      throw new ForbiddenError(`You do not have permission to dispatch messages for application "${app.name}".`);
    }

    // 2. Verify Template exists and is APPROVED
    const template = await this.getTemplateByName(payload.templateName);
    if (template.status !== 'APPROVED') {
      throw new ValidationError(`Template "${template.name}" is currently ${template.status}. Only APPROVED templates can be dispatched.`);
    }

    const cleanPhone = payload.recipientPhone.replace(/[^0-9]/g, '');
    if (cleanPhone.length < 8) {
      throw new ValidationError('Invalid recipient phone number.');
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

    // 3. Construct Meta Cloud API components structure
    const components: any[] = [];

    // Body Variables Mapping (e.g. {{1}}, {{2}})
    if (payload.variables && Object.keys(payload.variables).length > 0) {
      const sortedKeys = Object.keys(payload.variables).sort((a, b) => Number(a) - Number(b));
      const parameters = sortedKeys.map((key) => ({
        type: 'text',
        text: String(payload.variables![key])
      }));

      components.push({
        type: 'body',
        parameters
      });
    }

    // Header Text Variable or Media URL Mapping
    const headerComp = template.components?.find((c) => c.type === 'HEADER');
    if (headerComp?.format === 'TEXT') {
      const hasHeaderVariables = /\{\{([a-zA-Z0-9_-]+)\}\}/.test(headerComp.text || '');
      if (hasHeaderVariables && payload.headerText) {
        components.push({
          type: 'header',
          parameters: [{ type: 'text', text: payload.headerText }]
        });
      }
    } else if (payload.headerMediaUrl) {
      const format = (headerComp?.format || 'IMAGE').toLowerCase();
      components.push({
        type: 'header',
        parameters: [
          {
            type: format,
            [format]: { link: payload.headerMediaUrl }
          }
        ]
      });
    }

    // Carousel Template Cards Handling (for Playground tests)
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
          const link = payload.carouselCardMediaUrls?.[idx] || fallbackCardImages[idx % fallbackCardImages.length];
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
          if (payload.buttonUrlParam) {
            components.push({
              type: 'button',
              sub_type: 'url',
              index: idx,
              parameters: [{ type: 'text', text: payload.buttonUrlParam }]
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
        name: payload.templateName,
        language: { code: payload.language || template.language || 'en_US' }
      }
    };

    if (components.length > 0) {
      metaPayload.template.components = components;
    }

    // 4. Dispatch directly to Meta Cloud API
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
      const tenantId = tenantContext.getTenantId();
      const headerComp = template.components?.find((c) => c.type === 'HEADER');
      const headerType = (headerComp?.format as any) || 'NONE';

      if (json.messages && json.messages[0]?.id) {
        const wamid = json.messages[0].id;
        await scopedMessageLogModel.create({
          tenantId,
          source: 'PLAYGROUND',
          campaignTitle: 'Template Playground Test',
          applicationId: app.appId,
          templateName: payload.templateName,
          recipientPhone: cleanPhone,
          variables: payload.variables || {},
          headerType,
          headerContent: payload.headerMediaUrl,
          wamid,
          status: 'SENT',
          retryCount: 0,
          sentAt: new Date()
        });

        return {
          success: true,
          wamid,
          status: json.messages[0].message_status || 'accepted',
          recipient: cleanPhone,
          template: payload.templateName,
          dispatchedAt: new Date().toISOString()
        };
      }

      if (json.error) {
        const errMsg = `Meta API Error (${json.error.code}): ${json.error.message}`;
        await scopedMessageLogModel.create({
          tenantId,
          source: 'PLAYGROUND',
          campaignTitle: 'Template Playground Test',
          applicationId: app.appId,
          templateName: payload.templateName,
          recipientPhone: cleanPhone,
          variables: payload.variables || {},
          headerType,
          headerContent: payload.headerMediaUrl,
          status: 'FAILED',
          failureReason: errMsg,
          retryCount: 0,
          failedAt: new Date()
        });
        throw new ValidationError(errMsg);
      }

      throw new ValidationError('Unexpected response received from Meta Cloud API.');
    } catch (err: any) {
      if (err instanceof ValidationError) throw err;
      throw new ValidationError(`Failed to dispatch message via Meta Cloud API: ${err.message}`);
    }
  }
}
