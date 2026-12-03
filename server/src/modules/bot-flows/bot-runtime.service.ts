import crypto from 'crypto';
import { BroadcastCampaignModel, MessageLogModel } from '../broadcasting/broadcast.schema.js';
import { BotFlowModel } from './bot-flow.schema.js';
import { TemplateModel } from '../templates/template.schema.js';
import { TemplateService } from '../templates/template.service.js';
import { MetaHealthRepository } from '../meta-health/meta-health.repository.js';
import { tenantContext } from '../../core/database/tenant-context.js';
import { getScopedModel } from '../../core/database/tenant-db.manager.js';
import { env } from '../../config/env.js';
import { ActivityLogService } from '../activity-logs/activity-log.service.js';

export interface InboundWebhookMessage {
  id: string;
  from: string;
  type?: string;
  context?: { id?: string };
  text?: { body?: string };
  button?: { text?: string; payload?: string };
  interactive?: {
    type?: string;
    button_reply?: { id?: string; title?: string };
    list_reply?: { id?: string; title?: string };
  };
}

export class BotRuntimeService {
  private readonly metaHealthRepo = new MetaHealthRepository();

  /**
   * Process Live Bot Auto-Reply for an incoming customer message or button tap.
   * Uses a single MongoDB Aggregation pipeline to load active BotFlows joined with
   * their Application & Linked Meta Templates, fetches live variables from callbackUrl,
   * and dispatches either a Linked Approved Template or 24h Interactive Sub-Template.
   */
  public async processInboundBotReply(
    msgObj: InboundWebhookMessage,
    contactName?: string
  ): Promise<void> {
    try {
      const dbName = tenantContext.getDbName();
      const tenantId = tenantContext.getTenantId();
      const logModel = getScopedModel(MessageLogModel, dbName);
      const botFlowModel = getScopedModel(BotFlowModel, dbName);
      const templateModel = getScopedModel(TemplateModel, dbName);

      // Ensure campaign model is registered on the connection if needed elsewhere
      void BroadcastCampaignModel;

      const clickedButtonId =
        msgObj.interactive?.button_reply?.id || msgObj.interactive?.list_reply?.id;
      const clickedButtonText = (
        msgObj.button?.text ||
        msgObj.interactive?.button_reply?.title ||
        msgObj.interactive?.list_reply?.title ||
        ''
      ).trim();
      const freeText = (msgObj.text?.body || '').trim();
      const inputText = clickedButtonText || freeText;

      if (!inputText && !clickedButtonId) return;

      // 1. Identify the previous outbound message the customer is replying to (uses indexed wamid or phone+direction)
      const prevMsg: any = msgObj.context?.id
        ? await logModel
            .findOne({ wamid: msgObj.context.id })
            .select('applicationId templateName wamid variables')
            .lean()
        : await logModel
            .findOne({ recipientPhone: msgObj.from, direction: { $ne: 'INBOUND' } })
            .sort({ createdAt: -1 })
            .select('applicationId templateName wamid variables')
            .lean();

      const prevAppId =
        prevMsg?.applicationId && prevMsg.applicationId !== 'INBOUND'
          ? prevMsg.applicationId
          : undefined;
      const prevTemplateName = prevMsg?.templateName;

      // 2. Single Aggregation: Fetch active BotFlows joined with their active Application
      const flowMatch: Record<string, any> = {
        isDeleted: { $ne: true },
        isActive: true,
        status: { $ne: 'INACTIVE' }
      };
      if (prevAppId) {
        flowMatch.applicationId = prevAppId;
      }

      const activeFlows = await botFlowModel.aggregate([
        { $match: flowMatch },
        {
          $lookup: {
            from: 'applications',
            let: { flowAppId: '$applicationId' },
            pipeline: [
              {
                $match: {
                  $expr: { $eq: ['$appId', '$$flowAppId'] },
                  isDeleted: { $ne: true },
                  isActive: true
                }
              },
              {
                $project: {
                  appId: 1,
                  name: 1,
                  callbackUrl: 1,
                  webhookSecret: 1
                }
              }
            ],
            as: 'appInfo'
          }
        },
        {
          $addFields: {
            app: { $arrayElemAt: ['$appInfo', 0] }
          }
        },
        { $match: { app: { $ne: null } } },
        { $project: { appInfo: 0 } }
      ]);

      if (!activeFlows.length) return;

      // Helper to recursively search buttons & childButtons for a match
      const findMatchingButton = (
        buttons: any[] = [],
        targetId?: string,
        targetText?: string
      ): { buttonId?: string; buttonText?: string; subTemplate?: any } | null => {
        const normText = (targetText || '').trim().toLowerCase();
        for (const btn of buttons) {
          const btnIdMatch = Boolean(targetId && btn.buttonId === targetId);
          const btnTextMatch = Boolean(
            normText && (btn.buttonText || '').trim().toLowerCase() === normText
          );
          if (btnIdMatch || btnTextMatch) {
            return btn;
          }
          if (btn.subTemplate?.childButtons?.length) {
            const nested = findMatchingButton(btn.subTemplate.childButtons, targetId, targetText);
            if (nested) return nested;
          }
        }
        return null;
      };

      // Prioritize the flow matching prevTemplateName first
      const orderedFlows = [...activeFlows].sort((a: any, b: any) => {
        const aMatch = a.metaTemplateName === prevTemplateName ? 0 : 1;
        const bMatch = b.metaTemplateName === prevTemplateName ? 0 : 1;
        return aMatch - bMatch;
      });

      let matchedFlow: any = null;
      let matchedButton: any = null;
      let matchedSubTemplate: any = null;

      for (const flow of orderedFlows) {
        const btn = findMatchingButton(flow.buttons || [], clickedButtonId, inputText);
        if (btn?.subTemplate) {
          matchedFlow = flow;
          matchedButton = btn;
          matchedSubTemplate = btn.subTemplate;
          break;
        }
      }

      // If no button matched and customer sent free text, use fallbackTemplate of the active flow
      if (!matchedSubTemplate && freeText) {
        const fallbackFlow = orderedFlows.find((f: any) => f.fallbackTemplate?.bodyText);
        if (fallbackFlow) {
          matchedFlow = fallbackFlow;
          matchedSubTemplate = fallbackFlow.fallbackTemplate;
        }
      }

      if (!matchedFlow || !matchedSubTemplate || !matchedFlow.app) return;

      const app = matchedFlow.app;

      ActivityLogService.record({
        level: 'INFO',
        stage: 'BOT_RUNTIME',
        event: 'Bot Flow Matched',
        message: `Matched flow "${matchedFlow.name}" on "${inputText}"`,
        applicationId: app.appId,
        applicationName: app.name,
        phone: msgObj.from,
        templateName: matchedFlow.metaTemplateName,
        metadata: {
          flowId: matchedFlow.flowId,
          buttonText: inputText,
          targetTemplateName: matchedSubTemplate.linkedTemplateName || `${matchedFlow.metaTemplateName}_reply`
        }
      });

      // 3. Extract required Body, Header & Carousel metadata
      const extractVarKeys = (text?: string): string[] => {
        if (!text) return [];
        const matches = [...text.matchAll(/\{\{([a-zA-Z0-9_-]+)\}\}/g)].map((m) => m[1]);
        const unique = Array.from(new Set(matches));
        const allNumeric = unique.every((k) => /^\d+$/.test(k));
        return allNumeric ? unique.sort((a, b) => Number(a) - Number(b)) : unique;
      };

      const targetTemplateName =
        matchedSubTemplate.linkedTemplateName || `${matchedFlow.metaTemplateName}_reply`;
      let targetTemplateId: string | undefined;
      let bodyTextForVars = matchedSubTemplate.bodyText || '';
      let headerType = matchedSubTemplate.headerType || 'NONE';
      let headerTextForVars = matchedSubTemplate.headerText || '';
      const metaExampleVars: Record<string, string> = {};
      let metaExampleHeaderText: string | undefined;
      let metaExampleHeaderMediaUrl: string | undefined;

      if (matchedSubTemplate.linkedTemplateName) {
        const linkedMetaTpl: any = await templateModel
          .findOne({ name: matchedSubTemplate.linkedTemplateName, status: 'APPROVED' })
          .select('metaId components')
          .lean();
        if (linkedMetaTpl) {
          targetTemplateId = linkedMetaTpl.metaId || linkedMetaTpl._id?.toString();
          const bodyComp = linkedMetaTpl.components?.find((c: any) => c.type === 'BODY');
          const headerComp = linkedMetaTpl.components?.find((c: any) => c.type === 'HEADER');
          if (bodyComp?.text) bodyTextForVars = bodyComp.text;
          if (Array.isArray(bodyComp?.example?.body_text?.[0])) {
            bodyComp.example.body_text[0].forEach((val: string, idx: number) => {
              if (val) metaExampleVars[String(idx + 1)] = String(val);
            });
          }
          if (Array.isArray(bodyComp?.example?.body_text_named_params)) {
            bodyComp.example.body_text_named_params.forEach((p: any) => {
              if (p?.param_name && p?.example !== undefined) {
                metaExampleVars[String(p.param_name)] = String(p.example);
              }
            });
          }
          if (headerComp) {
            headerType = headerComp.format || 'TEXT';
            headerTextForVars = headerComp.text || '';
            if (headerComp.example?.header_text?.[0]) {
              metaExampleHeaderText = String(headerComp.example.header_text[0]);
            } else if (headerComp.example?.header_text_named_params?.[0]?.example) {
              metaExampleHeaderText = String(headerComp.example.header_text_named_params[0].example);
            }
            const handleUrl = headerComp.example?.header_handle?.[0];
            if (typeof handleUrl === 'string' && /^https?:\/\//i.test(handleUrl)) {
              metaExampleHeaderMediaUrl = handleUrl;
            }
          }
        }
      }

      const requiredBodyVariables = extractVarKeys(bodyTextForVars);
      const requiresHeaderText = headerType === 'TEXT' && /\{\{([a-zA-Z0-9_-]+)\}\}/.test(headerTextForVars);
      const requiresHeaderMedia = ['IMAGE', 'VIDEO', 'DOCUMENT'].includes(headerType);
      const headerMediaType = requiresHeaderMedia ? headerType : null;

      // 4. Resolve variables: Meta template examples -> stored sampleVariables -> live callbackUrl
      const resolvedVariables: Record<string, string> = {
        ...metaExampleVars,
        ...(matchedSubTemplate.sampleVariables || {})
      };
      let resolvedHeaderText: string | undefined =
        matchedSubTemplate.headerText || metaExampleHeaderText || undefined;
      let resolvedHeaderMediaUrl: string | undefined =
        matchedSubTemplate.headerMediaUrl || metaExampleHeaderMediaUrl || undefined;
      let resolvedCarouselMediaUrls: string[] | undefined;
      let resolvedCarouselUrlParams: string[] | undefined;
      let resolvedCarouselButtonPayloads: string[] | undefined;
      let customBodyOverride: string | undefined;
      let replyMode: 'planned' | 'custom' = 'planned';

      if (app.callbackUrl) {
        try {
          const requestId = tenantContext.getRequestId() || `cb_${Date.now()}`;
          const callbackPayload = {
            event: 'bot.reply',
            requestId,
            applicationId: app.appId,
            phone: msgObj.from,
            contactName: contactName || '',
            buttonText: inputText,
            buttonId: clickedButtonId || matchedButton?.buttonId || '',
            buttonPayload: msgObj.button?.payload || '',
            contextWamid: msgObj.context?.id || prevMsg?.wamid || null,
            previousMessageVariables: prevMsg?.variables || {},
            flowId: matchedFlow.flowId,
            flowName: matchedFlow.name,
            targetTemplateName,
            targetTemplateId: targetTemplateId || null,
            requiredBodyVariables,
            requiresHeaderText,
            requiresHeaderMedia,
            headerMediaType,
            timestamp: new Date().toISOString()
          };
          const rawBody = JSON.stringify(callbackPayload);
          const headers: Record<string, string> = {
            'Content-Type': 'application/json',
            'X-TTM-Event': 'bot.reply',
            'X-Request-Id': requestId
          };
          if (app.webhookSecret) {
            const sig = crypto
              .createHmac('sha256', app.webhookSecret)
              .update(rawBody)
              .digest('hex');
            headers['X-Hub-Signature-256'] = `sha256=${sig}`;
          }

          const cbStart = Date.now();
          const cbRes = await fetch(app.callbackUrl, {
            method: 'POST',
            headers,
            body: rawBody,
            signal: AbortSignal.timeout(6000)
          });
          const cbLatency = Date.now() - cbStart;

          if (cbRes.ok) {
            const cbJson: any = await cbRes.json();
            if (cbJson?.success === false) {
              console.warn(
                `[Bot Runtime] Callback returned error for app ${app.appId}:`,
                cbJson?.error?.message || 'Unknown callback error'
              );
              ActivityLogService.record({
                level: 'ERROR',
                stage: 'APP_CALLBACK',
                event: 'App Callback Error',
                message: cbJson?.error?.message || 'Callback returned success=false',
                applicationId: app.appId,
                applicationName: app.name,
                phone: msgObj.from,
                templateName: targetTemplateName,
                httpStatus: cbRes.status,
                latencyMs: cbLatency,
                code: cbJson?.error?.code || 'CALLBACK_ERROR',
                metadata: { callbackUrl: app.callbackUrl, buttonText: inputText }
              });
            } else {
              const cbData: any = cbJson?.data && typeof cbJson.data === 'object' ? cbJson.data : cbJson;
              if (cbData?.skip === true || cbData?.status === 'SKIP') {
                ActivityLogService.record({
                  level: 'WARN',
                  stage: 'APP_CALLBACK',
                  event: 'App Callback Skipped Reply',
                  message: cbData?.message || 'App callback requested SKIP (no reply sent)',
                  applicationId: app.appId,
                  applicationName: app.name,
                  phone: msgObj.from,
                  templateName: targetTemplateName,
                  httpStatus: cbRes.status,
                  latencyMs: cbLatency,
                  code: cbData?.code || 'SKIP'
                });
                return;
              }
              const cbMode =
                typeof cbData?.replyMode === 'string' && cbData.replyMode.trim().toLowerCase() === 'custom'
                  ? 'custom'
                  : 'planned';
              ActivityLogService.record({
                level: cbData?.code && cbData.code !== 'OK' ? 'WARN' : 'INFO',
                stage: 'APP_CALLBACK',
                event: cbMode === 'custom' ? 'App Callback Custom Text' : 'App Callback Resolved',
                message:
                  cbMode === 'custom'
                    ? `${cbData?.code ? `[${cbData.code}] ` : ''}${cbData?.bodyText || cbData?.message || 'Custom text reply'}`
                    : `Resolved variables for "${targetTemplateName}" (${cbLatency}ms)`,
                applicationId: app.appId,
                applicationName: app.name,
                phone: msgObj.from,
                templateName: targetTemplateName,
                httpStatus: cbRes.status,
                latencyMs: cbLatency,
                code: cbData?.code || cbMode.toUpperCase(),
                metadata: {
                  replyMode: cbMode,
                  buttonText: inputText,
                  variables: cbData?.variables
                }
              });
              if (cbData?.variables && typeof cbData.variables === 'object') {
                for (const [k, v] of Object.entries(cbData.variables)) {
                  if (v !== undefined && v !== null) {
                    resolvedVariables[k] = String(v);
                  }
                }
              }
              if (typeof cbData?.headerText === 'string' && cbData.headerText.trim()) {
                resolvedHeaderText = cbData.headerText.trim();
              }
              if (typeof cbData?.headerMediaUrl === 'string' && cbData.headerMediaUrl.trim()) {
                resolvedHeaderMediaUrl = cbData.headerMediaUrl.trim();
              }
              if (Array.isArray(cbData?.carouselCardMediaUrls)) {
                resolvedCarouselMediaUrls = cbData.carouselCardMediaUrls.map(String);
              }
              if (Array.isArray(cbData?.carouselCardUrlParams)) {
                resolvedCarouselUrlParams = cbData.carouselCardUrlParams.map(String);
              }
              if (Array.isArray(cbData?.carouselCardButtonPayloads)) {
                resolvedCarouselButtonPayloads = cbData.carouselCardButtonPayloads.map(String);
              }
              const rawReplyMode =
                typeof cbData?.replyMode === 'string' ? cbData.replyMode.trim().toLowerCase() : '';
              if (rawReplyMode === 'custom') {
                replyMode = 'custom';
              }
              const bodyOverride =
                typeof cbData?.bodyText === 'string' && cbData.bodyText.trim()
                  ? cbData.bodyText.trim()
                  : typeof cbData?.message === 'string' && cbData.message.trim()
                  ? cbData.message.trim()
                  : undefined;
              if (bodyOverride) {
                customBodyOverride = bodyOverride;
              }
            }
          } else {
            console.warn(
              `[Bot Runtime] Callback returned HTTP ${cbRes.status} for app ${app.appId}`
            );
            ActivityLogService.record({
              level: 'ERROR',
              stage: 'APP_CALLBACK',
              event: `App Callback HTTP ${cbRes.status}`,
              message: `Callback endpoint returned HTTP ${cbRes.status}`,
              applicationId: app.appId,
              applicationName: app.name,
              phone: msgObj.from,
              templateName: targetTemplateName,
              httpStatus: cbRes.status,
              latencyMs: cbLatency,
              code: `HTTP_${cbRes.status}`,
              metadata: { callbackUrl: app.callbackUrl, buttonText: inputText }
            });
          }
        } catch (cbErr: any) {
          console.warn(
            '[Bot Runtime] Callback URL fetch failed, using stored defaults:',
            cbErr.message
          );
          ActivityLogService.record({
            level: 'ERROR',
            stage: 'APP_CALLBACK',
            event: 'App Callback Failed',
            message: cbErr.message || 'Callback URL fetch failed',
            applicationId: app.appId,
            applicationName: app.name,
            phone: msgObj.from,
            templateName: targetTemplateName,
            code: cbErr.name === 'AbortError' ? 'TIMEOUT' : 'FETCH_ERROR',
            metadata: { callbackUrl: app.callbackUrl, buttonText: inputText }
          });
        }
      }

      // 5. Dispatch Reply!
      const isCustomTextOnly = replyMode === 'custom';
      if (isCustomTextOnly && !customBodyOverride) {
        console.warn(
          `[Bot Runtime] Callback returned replyMode='custom' without bodyText/message for app ${app.appId}; skipping reply.`
        );
        return;
      }

      if (!isCustomTextOnly && matchedSubTemplate.linkedTemplateName) {
        const tplService = new TemplateService();
        await tplService.sendTemplateMessage(
          {
            applicationId: app.appId,
            recipientPhone: msgObj.from,
            templateName: matchedSubTemplate.linkedTemplateName,
            variables: resolvedVariables,
            headerText: resolvedHeaderText,
            headerMediaUrl: resolvedHeaderMediaUrl,
            carouselCardMediaUrls: resolvedCarouselMediaUrls,
            carouselCardUrlParams: resolvedCarouselUrlParams,
            carouselCardButtonPayloads: resolvedCarouselButtonPayloads
          },
          undefined,
          'BOT'
        );
        return;
      }

      // Custom 24h Sub-Template Reply
      const health = await this.metaHealthRepo.getTenantHealth();
      const phoneId = health?.phoneNumberId || env.DEFAULT_PHONE_NUMBER_ID;
      const accessToken = env.META_ACCESS_TOKEN;
      if (!phoneId || !accessToken) return;

      const interpolate = (text: string) =>
        text.replace(/\{\{([a-zA-Z0-9_-]+)\}\}/g, (_, key) => resolvedVariables[key] ?? `{{${key}}}`);

      const finalBody = interpolate(customBodyOverride || matchedSubTemplate.bodyText || '');
      const finalHeaderText =
        headerType === 'TEXT' && (resolvedHeaderText || headerTextForVars)
          ? interpolate(resolvedHeaderText || headerTextForVars)
          : undefined;
      const childButtons = Array.isArray(matchedSubTemplate.childButtons)
        ? matchedSubTemplate.childButtons.slice(0, 3)
        : [];

      const metaPayload: any = {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: msgObj.from
      };

      if (isCustomTextOnly) {
        metaPayload.type = 'text';
        metaPayload.text = { body: customBodyOverride };
      } else if (childButtons.length > 0) {
        const interactive: any = {
          type: 'button',
          body: { text: finalBody },
          action: {
            buttons: childButtons.map((b: any, i: number) => ({
              type: 'reply',
              reply: {
                id: b.buttonId || `child_${i}`,
                title: String(b.buttonText || `Option ${i + 1}`).slice(0, 20)
              }
            }))
          }
        };
        if (headerType === 'TEXT' && finalHeaderText) {
          interactive.header = { type: 'text', text: finalHeaderText };
        } else if (requiresHeaderMedia && resolvedHeaderMediaUrl) {
          const mediaKey = headerType.toLowerCase();
          interactive.header = {
            type: mediaKey,
            [mediaKey]: { link: resolvedHeaderMediaUrl }
          };
        }
        if (matchedSubTemplate.footerText) {
          interactive.footer = { text: matchedSubTemplate.footerText };
        }
        metaPayload.type = 'interactive';
        metaPayload.interactive = interactive;
      } else if (requiresHeaderMedia && resolvedHeaderMediaUrl) {
        const mediaKey = headerType.toLowerCase();
        metaPayload.type = mediaKey;
        metaPayload[mediaKey] = {
          link: resolvedHeaderMediaUrl,
          ...(finalBody ? { caption: finalBody } : {})
        };
      } else {
        const combinedText = [finalHeaderText, finalBody, matchedSubTemplate.footerText]
          .filter(Boolean)
          .join('\n\n');
        metaPayload.type = 'text';
        metaPayload.text = { body: combinedText };
      }

      const graphUrl = `https://graph.facebook.com/${env.META_GRAPH_VERSION || 'v21.0'}/${phoneId}/messages`;
      const metaStart = Date.now();
      const metaRes = await fetch(graphUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(metaPayload)
      });
      const metaLatency = Date.now() - metaStart;
      const metaJson: any = await metaRes.json();
      const wamid = metaJson?.messages?.[0]?.id;

      ActivityLogService.record({
        level: metaRes.ok ? 'INFO' : 'ERROR',
        stage: 'BOT_RUNTIME',
        event: isCustomTextOnly
          ? metaRes.ok
            ? 'Custom Text Reply Sent'
            : 'Custom Text Reply Failed'
          : metaRes.ok
          ? 'Bot 24h Reply Sent'
          : 'Bot 24h Reply Failed',
        message: metaRes.ok
          ? `Sent ${isCustomTextOnly ? 'custom text' : '24h bot'} reply to ${msgObj.from}`
          : metaJson?.error?.message || 'Meta Bot Reply Failed',
        applicationId: app.appId,
        applicationName: app.name,
        phone: msgObj.from,
        templateName: matchedFlow.metaTemplateName || matchedFlow.name,
        wamid: wamid || undefined,
        httpStatus: metaRes.status,
        latencyMs: metaLatency,
        code: metaRes.ok ? 'SENT' : String(metaJson?.error?.code || 'META_ERROR'),
        metadata: { replyMode, textBody: isCustomTextOnly ? customBodyOverride : finalBody }
      });

      await logModel.create({
        tenantId,
        applicationId: app.appId,
        applicationName: app.name,
        direction: 'OUTBOUND',
        source: 'BOT',
        campaignTitle: 'Bot Flow Auto-Reply',
        recipientPhone: msgObj.from,
        recipientName: contactName || undefined,
        templateName: matchedFlow.metaTemplateName || matchedFlow.name,
        templateCategory: matchedFlow.category || 'MARKETING',
        wamid: wamid || undefined,
        status: metaRes.ok ? 'SENT' : 'FAILED',
        failureReason: metaRes.ok ? undefined : metaJson?.error?.message || 'Meta Bot Reply Failed',
        textBody: isCustomTextOnly ? customBodyOverride : finalBody,
        variables: isCustomTextOnly ? undefined : resolvedVariables,
        headerContent: isCustomTextOnly ? undefined : resolvedHeaderMediaUrl || finalHeaderText || undefined,
        footerText: isCustomTextOnly ? undefined : matchedSubTemplate.footerText || undefined,
        sentAt: new Date()
      });
    } catch (err: any) {
      console.error('[Bot Runtime Error]:', err.message);
    }
  }
}
