import React, { useEffect, useMemo, useState } from 'react';
import {
  Code2,
  Copy,
  Check,
  Terminal,
  Webhook,
  Send,
  ShieldCheck,
  AlertTriangle
} from 'lucide-react';
import { toast } from 'sonner';

import { Modal, Tabs, Button, Badge, Dropdown } from '../ui';
import type { TabItem } from '../ui/Tabs/Tabs';
import type { DropdownOption } from '../ui/Dropdown/Dropdown.types';
import { env } from '../../config/env';
import { templateService } from '../../services/template.service';
import type { BotFlow } from '../../types/bot-flow.types';
import type { Application } from '../../types/application.types';
import type { Template } from '../../types/template.types';

export interface ApiIntegrationModalProps {
  isOpen: boolean;
  onClose: () => void;
  application?: Application | null;
  flow?: BotFlow | null;
  availableFlows?: BotFlow[];
  rootTemplate?: Template | null;
  approvedTemplates?: Template[];
  showCallbackTab?: boolean;
}

type DocTab = 'trigger' | 'callback';
type LangTab = 'nodejs' | 'curl';

const extractPlaceholderKeys = (text?: string): string[] => {
  if (!text) return [];
  const matches = Array.from(text.matchAll(/\{\{([a-zA-Z0-9_-]+)\}\}/g)).map((m) => m[1]);
  const unique = Array.from(new Set(matches));
  const allNumeric = unique.every((k) => /^\d+$/.test(k));
  return allNumeric ? unique.sort((a, b) => Number(a) - Number(b)) : unique;
};

interface CodeCardProps {
  label: string;
  badgeText: string;
  badgeVariant?: 'primary' | 'success' | 'danger' | 'info' | 'neutral';
  code: string;
  copied: boolean;
  onCopy: () => void;
  maxHeight?: string;
}

const CodeCard: React.FC<CodeCardProps> = ({
  label,
  badgeText,
  badgeVariant = 'neutral',
  code,
  copied,
  onCopy,
  maxHeight = '260px'
}) => (
  <div
    style={{
      borderRadius: '10px',
      border: '1px solid var(--code-border)',
      backgroundColor: 'var(--code-bg)',
      overflow: 'hidden',
      display: 'flex',
      flexDirection: 'column'
    }}
  >
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '8px 12px',
        backgroundColor: 'var(--code-header-bg)',
        borderBottom: '1px solid var(--code-border)',
        gap: '8px'
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <Badge variant={badgeVariant} size="sm">
          {badgeText}
        </Badge>
        <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--code-text)' }}>
          {label}
        </span>
      </div>
      <button
        type="button"
        onClick={onCopy}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '5px',
          padding: '4px 10px',
          borderRadius: '6px',
          border: '1px solid var(--code-border)',
          backgroundColor: copied ? 'var(--success)' : 'transparent',
          color: 'var(--code-text)',
          fontSize: '11px',
          fontWeight: 600,
          cursor: 'pointer'
        }}
      >
        {copied ? <Check size={12} /> : <Copy size={12} />}
        <span>{copied ? 'Copied' : 'Copy'}</span>
      </button>
    </div>
    <pre
      style={{
        margin: 0,
        padding: '12px 14px',
        fontFamily: 'monospace',
        fontSize: '12px',
        lineHeight: 1.55,
        color: 'var(--code-text)',
        overflowX: 'auto',
        overflowY: 'auto',
        maxHeight,
        whiteSpace: 'pre'
      }}
    >
      {code}
    </pre>
  </div>
);

export const ApiIntegrationModal: React.FC<ApiIntegrationModalProps> = ({
  isOpen,
  onClose,
  application,
  flow,
  availableFlows = [],
  rootTemplate,
  approvedTemplates = [],
  showCallbackTab = true
}) => {
  const [activeTab, setActiveTab] = useState<DocTab>('trigger');
  const [lang, setLang] = useState<LangTab>('nodejs');
  const [selectedFlowId, setSelectedFlowId] = useState<string>('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [fetchedTemplates, setFetchedTemplates] = useState<Template[]>([]);

  useEffect(() => {
    if (!isOpen || approvedTemplates.length > 0) return;
    let cancelled = false;
    templateService
      .getTemplates({ status: 'APPROVED', limit: 100 })
      .then((res) => {
        if (!cancelled) setFetchedTemplates(res.items || []);
      })
      .catch(() => {
        // Non-blocking fallback
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, approvedTemplates.length]);

  const allTemplates = approvedTemplates.length > 0 ? approvedTemplates : fetchedTemplates;

  const activeFlow = useMemo(() => {
    if (flow) return flow;
    if (selectedFlowId) {
      return availableFlows.find((f) => f.flowId === selectedFlowId) || availableFlows[0] || null;
    }
    return availableFlows[0] || null;
  }, [flow, selectedFlowId, availableFlows]);

  const flowOptions: DropdownOption[] = useMemo(
    () =>
      availableFlows.map((f) => ({
        value: f.flowId,
        label: `${f.name} (${f.metaTemplateName})`
      })),
    [availableFlows]
  );

  const apiBaseUrl = useMemo(() => {
    const base = env.API_BASE_URL;
    if (base.startsWith('http://') || base.startsWith('https://')) {
      return `${base.replace(/\/+$/, '')}/v1`;
    }
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    return `${origin}${base.startsWith('/') ? '' : '/'}${base.replace(/\/+$/, '')}/v1`;
  }, []);

  const appId = application?.appId || activeFlow?.applicationId || rootTemplate?.applicationId || '';
  const callbackUrlDisplay = application?.callbackUrl || '';
  const templateName = activeFlow?.metaTemplateName || rootTemplate?.name || '';

  // Never expose real API keys or webhook secrets in integration docs
  const apiKeyPlaceholder = 'YOUR_APP_API_KEY';
  const webhookSecretPlaceholder = 'YOUR_WEBHOOK_SECRET';

  const resolvedRootTemplate = useMemo(
    () => rootTemplate || allTemplates.find((t) => t.name === templateName) || null,
    [rootTemplate, allTemplates, templateName]
  );

  const templateId = resolvedRootTemplate?.metaId || '';

  // Inspect root template components (DB examples if present, otherwise empty string)
  const rootMeta = useMemo(() => {
    const headerComp = resolvedRootTemplate?.components?.find((c) => c.type === 'HEADER');
    const bodyComp = resolvedRootTemplate?.components?.find((c) => c.type === 'BODY');
    const carouselComp = resolvedRootTemplate?.components?.find(
      (c) => (c.type as string) === 'CAROUSEL'
    ) as any;
    const buttonsComp = resolvedRootTemplate?.components?.find((c) => c.type === 'BUTTONS');

    const bodyVars = extractPlaceholderKeys(bodyComp?.text);
    const headerFormat = headerComp?.format || 'NONE';
    const hasHeaderTextVar = headerFormat === 'TEXT' && /\{\{([a-zA-Z0-9_-]+)\}\}/.test(headerComp?.text || '');
    const hasHeaderMedia = ['IMAGE', 'VIDEO', 'DOCUMENT'].includes(headerFormat);
    const hasCarousel = Boolean(carouselComp?.cards?.length);
    const dynamicUrlBtn = buttonsComp?.buttons?.find(
      (b) => b.type === 'URL' && /\{\{([a-zA-Z0-9_-]+)\}\}/.test(b.url || '')
    );

    const sampleBodyVars: Record<string, string> = {};
    const exampleArr = bodyComp?.example?.body_text?.[0] || [];
    const namedExampleMap: Record<string, string> = {};
    (bodyComp?.example?.body_text_named_params || []).forEach((p) => {
      if (p?.param_name) namedExampleMap[p.param_name] = p.example || '';
    });
    bodyVars.forEach((k, idx) => {
      sampleBodyVars[k] = namedExampleMap[k] ?? exampleArr[idx] ?? '';
    });

    return {
      bodyVars,
      sampleBodyVars,
      headerFormat,
      hasHeaderTextVar,
      headerTextExample:
        headerComp?.example?.header_text?.[0] ||
        headerComp?.example?.header_text_named_params?.[0]?.example ||
        '',
      hasHeaderMedia,
      headerMediaExample: headerComp?.example?.header_handle?.[0] || '',
      hasCarousel,
      carouselCount: carouselComp?.cards?.length || 0,
      hasDynamicUrlButton: Boolean(dynamicUrlBtn),
      dynamicUrlExample: dynamicUrlBtn?.example?.[0] || ''
    };
  }, [resolvedRootTemplate]);

  // Inspect first configured sub-template / linked template for Callback schema
  const callbackTarget = useMemo(() => {
    const firstBtn = activeFlow?.buttons?.find((b) => b.subTemplate);
    const st = firstBtn?.subTemplate;
    const linkedName = st?.linkedTemplateName;
    const linkedTpl = linkedName ? allTemplates.find((t) => t.name === linkedName) : undefined;

    const headerComp = linkedTpl?.components?.find((c) => c.type === 'HEADER');
    const bodyComp = linkedTpl?.components?.find((c) => c.type === 'BODY');

    const targetBodyText = bodyComp?.text || st?.bodyText || '';
    const requiredBodyVariables = extractPlaceholderKeys(targetBodyText);
    const headerType = linkedTpl ? headerComp?.format || 'NONE' : st?.headerType || 'NONE';
    const headerTextRaw = linkedTpl ? headerComp?.text || '' : st?.headerText || '';
    const requiresHeaderText = headerType === 'TEXT' && /\{\{([a-zA-Z0-9_-]+)\}\}/.test(headerTextRaw);
    const requiresHeaderMedia = ['IMAGE', 'VIDEO', 'DOCUMENT'].includes(headerType);

    const responseVars: Record<string, string> = {};
    const dbExamples = bodyComp?.example?.body_text?.[0] || [];
    const dbNamedExamples: Record<string, string> = {};
    (bodyComp?.example?.body_text_named_params || []).forEach((p) => {
      if (p?.param_name) dbNamedExamples[p.param_name] = p.example || '';
    });
    requiredBodyVariables.forEach((k, idx) => {
      responseVars[k] = st?.sampleVariables?.[k] || dbNamedExamples[k] || dbExamples[idx] || '';
    });

    return {
      buttonText: firstBtn?.buttonText || '',
      buttonId: firstBtn?.buttonId || '',
      targetTemplateName: linkedName || (templateName ? `${templateName}_reply` : ''),
      targetTemplateId: linkedTpl?.metaId || '',
      requiredBodyVariables,
      requiresHeaderText,
      requiresHeaderMedia,
      headerMediaType: requiresHeaderMedia ? headerType : null,
      responseVars,
      sampleHeaderText: requiresHeaderText
        ? headerComp?.example?.header_text?.[0] ||
          headerComp?.example?.header_text_named_params?.[0]?.example ||
          ''
        : undefined,
      sampleHeaderMediaUrl: requiresHeaderMedia ? st?.headerMediaUrl || '' : undefined
    };
  }, [activeFlow, allTemplates, templateName]);

  // Standard Common Trigger Request JSON
  const triggerRequestObj = useMemo(() => {
    const payload: Record<string, any> = {
      applicationId: appId,
      recipientPhone: '',
      templateName,
      ...(templateId ? { templateId } : {}),
      ...(resolvedRootTemplate?.language ? { language: resolvedRootTemplate.language } : {})
    };

    if (Object.keys(rootMeta.sampleBodyVars).length > 0) {
      payload.variables = rootMeta.sampleBodyVars;
    } else if (!resolvedRootTemplate) {
      payload.variables = {};
    }

    if (rootMeta.hasHeaderTextVar) {
      payload.headerText = rootMeta.headerTextExample;
    }

    if (rootMeta.hasHeaderMedia) {
      payload.headerMediaUrl = rootMeta.headerMediaExample;
    }

    if (rootMeta.hasCarousel) {
      payload.carouselCardMediaUrls = Array.from({ length: rootMeta.carouselCount }, () => '');
      payload.carouselCardUrlParams = Array.from({ length: rootMeta.carouselCount }, () => '');
      payload.carouselCardButtonPayloads = Array.from({ length: rootMeta.carouselCount }, () => '');
    }

    if (rootMeta.hasDynamicUrlButton) {
      payload.buttonUrlParam = rootMeta.dynamicUrlExample;
    }

    return payload;
  }, [appId, templateName, templateId, rootMeta, resolvedRootTemplate]);

  const triggerRequestJson = useMemo(() => JSON.stringify(triggerRequestObj, null, 2), [triggerRequestObj]);

  const triggerSuccessResponseJson = useMemo(
    () =>
      JSON.stringify(
        {
          success: true,
          data: {
            success: true,
            requestId: 'req_...',
            wamid: 'wamid....',
            status: 'accepted',
            applicationId: appId,
            recipient: '<recipientPhone>',
            template: templateName,
            ...(templateId ? { templateId } : {}),
            source: 'API',
            dispatchedAt: '<ISO-8601 timestamp>'
          }
        },
        null,
        2
      ),
    [appId, templateName, templateId]
  );

  const triggerErrorResponseJson = useMemo(
    () =>
      JSON.stringify(
        {
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: '<Error details from Hub or Meta Cloud API>',
            requestId: 'req_...',
            timestamp: '<ISO-8601 timestamp>'
          }
        },
        null,
        2
      ),
    []
  );

  // Callback Webhook Request & Standard Envelope Responses
  const callbackRequestJson = useMemo(
    () =>
      JSON.stringify(
        {
          event: 'bot.reply',
          requestId: 'req_...',
          applicationId: appId,
          phone: '<customer_whatsapp_number>',
          contactName: '<whatsapp_profile_name>',
          buttonText: callbackTarget.buttonText,
          buttonId: callbackTarget.buttonId,
          buttonPayload: '<card_or_button_payload>',
          contextWamid: '<wamid_of_tapped_message>',
          previousMessageVariables: {},
          flowId: activeFlow?.flowId || '',
          flowName: activeFlow?.name || '',
          targetTemplateName: callbackTarget.targetTemplateName,
          targetTemplateId: callbackTarget.targetTemplateId || null,
          requiredBodyVariables: callbackTarget.requiredBodyVariables,
          requiresHeaderText: callbackTarget.requiresHeaderText,
          requiresHeaderMedia: callbackTarget.requiresHeaderMedia,
          headerMediaType: callbackTarget.headerMediaType,
          timestamp: '<ISO-8601 timestamp>'
        },
        null,
        2
      ),
    [appId, activeFlow, callbackTarget]
  );

  const callbackSuccessResponseJson = useMemo(() => {
    const dataObj: Record<string, any> = {
      status: 'OK',
      replyMode: 'planned', // 'planned' (bot/approved template) | 'custom' (plain bodyText only, no media/buttons)
      variables: callbackTarget.responseVars
    };
    if (callbackTarget.requiresHeaderText) {
      dataObj.headerText = callbackTarget.sampleHeaderText ?? '';
    }
    if (callbackTarget.requiresHeaderMedia) {
      dataObj.headerMediaUrl = callbackTarget.sampleHeaderMediaUrl ?? '';
    }
    return JSON.stringify(
      {
        success: true,
        requestId: 'req_...',
        timestamp: '<ISO-8601 timestamp>',
        data: dataObj
      },
      null,
      2
    );
  }, [callbackTarget]);

  const callbackCustomReplyResponseJson = useMemo(
    () =>
      JSON.stringify(
        {
          success: true,
          requestId: 'req_...',
          timestamp: '<ISO-8601 timestamp>',
          data: {
            status: 'OK',
            replyMode: 'custom',
            bodyText: '<Plain text message only — skips template media & buttons>'
          }
        },
        null,
        2
      ),
    []
  );

  const callbackErrorResponseJson = useMemo(
    () =>
      JSON.stringify(
        {
          success: false,
          requestId: 'req_...',
          timestamp: '<ISO-8601 timestamp>',
          error: {
            code: 'NOT_FOUND',
            message: '<Reason why dynamic variables could not be resolved>'
          }
        },
        null,
        2
      ),
    []
  );

  // Snippets (Node.js & cURL Only)
  const triggerCurl = useMemo(
    () => `curl -X POST "${apiBaseUrl}/messages/send-template" \\
  -H "Content-Type: application/json" \\
  -H "X-API-Key: ${apiKeyPlaceholder}" \\
  -d '${triggerRequestJson}'`,
    [apiBaseUrl, triggerRequestJson]
  );

  const triggerNodeJs = useMemo(
    () => `import axios from 'axios';

const sendWhatsAppTemplate = async () => {
  try {
    const { data } = await axios.post(
      '${apiBaseUrl}/messages/send-template',
      ${triggerRequestJson.replace(/\n/g, '\n      ')},
      {
        headers: {
          'Content-Type': 'application/json',
          'X-API-Key': process.env.TTM_APP_API_KEY
        }
      }
    );

    return data; // { success: true, data: { requestId, wamid, status, ... } }
  } catch (err) {
    const apiError = err.response?.data || { success: false, error: { message: err.message } };
    throw apiError;
  }
};`,
    [apiBaseUrl, triggerRequestJson]
  );

  const callbackCurl = useMemo(
    () => `curl -X POST "${callbackUrlDisplay || '<YOUR_APPLICATION_CALLBACK_URL>'}" \\
  -H "Content-Type: application/json" \\
  -H "X-TTM-Event: bot.reply" \\
  -d '${callbackRequestJson}'`,
    [callbackUrlDisplay, callbackRequestJson]
  );

  const callbackNodeJs = useMemo(
    () => `import crypto from 'crypto';
import express from 'express';

const app = express();
app.use(express.json({
  verify: (req, _res, buf) => { req.rawBody = buf.toString(); }
}));

app.post('/api/whatsapp/bot-callback', async (req, res) => {
  const { requestId, phone, buttonText, targetTemplateName, requiredBodyVariables } = req.body;
  const signature = req.headers['x-hub-signature-256'];
  const expected = 'sha256=' + crypto
    .createHmac('sha256', process.env.TTM_WEBHOOK_SECRET || '${webhookSecretPlaceholder}')
    .update(req.rawBody || JSON.stringify(req.body))
    .digest('hex');

  if (signature !== expected) {
    return res.status(401).json({
      success: false,
      requestId,
      timestamp: new Date().toISOString(),
      error: { code: 'UNAUTHORIZED', message: 'Invalid signature' }
    });
  }

  // Fetch live data from your application DB for this phone & buttonText
  return res.json(${callbackSuccessResponseJson.replace(/\n/g, '\n  ')});
});`,
    [callbackSuccessResponseJson]
  );

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      toast.success('Copied to clipboard');
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      toast.error('Failed to copy');
    }
  };

  const tabItems: TabItem<DocTab>[] = showCallbackTab
    ? [
        { key: 'trigger', label: '1. Send / Trigger Template API', icon: Send },
        { key: 'callback', label: '2. Live Bot Callback (Variables)', icon: Webhook }
      ]
    : [{ key: 'trigger', label: 'Send / Trigger Template API', icon: Send }];

  const langItems: TabItem<LangTab>[] = [
    { key: 'nodejs', label: 'Node.js (Axios / Express)', icon: Code2 },
    { key: 'curl', label: 'cURL', icon: Terminal }
  ];

  const effectiveTab: DocTab = showCallbackTab ? activeTab : 'trigger';
  const activeSnippet =
    effectiveTab === 'trigger'
      ? lang === 'nodejs'
        ? triggerNodeJs
        : triggerCurl
      : lang === 'nodejs'
        ? callbackNodeJs
        : callbackCurl;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Developer API Integration"
      size="xl"
      footer={
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            width: '100%',
            flexWrap: 'wrap',
            gap: '8px'
          }}
        >
          <div
            style={{
              fontSize: '12px',
              color: 'var(--text-muted)',
              display: 'flex',
              alignItems: 'center',
              gap: '6px'
            }}
          >
            <ShieldCheck size={14} style={{ color: 'var(--success)' }} />
            <span>
              Copy your <strong>API Key</strong> &amp; <strong>Webhook Secret</strong> from{' '}
              <strong>Applications &rarr; View Details</strong>.
            </span>
          </div>
          <Button variant="primary" size="sm" onClick={onClose}>
            Done
          </Button>
        </div>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        {/* Context Strip */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            padding: '12px 14px',
            borderRadius: '10px',
            backgroundColor: 'var(--table-header-bg)',
            border: '1px solid var(--border)'
          }}
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '16px' }}>
            {appId && (
              <div>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Application ID</div>
                <code style={{ fontSize: '12px', fontWeight: 600, color: 'var(--primary)' }}>
                  {appId}
                </code>
              </div>
            )}
            {templateName && (
              <div>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Template Name</div>
                <code style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-primary)' }}>
                  {templateName}
                </code>
              </div>
            )}
            {templateId && (
              <div>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Template ID</div>
                <code style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)' }}>
                  {templateId}
                </code>
              </div>
            )}
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Badge variant="primary" size="sm">
                source: API
              </Badge>
              {showCallbackTab && (
                <Badge variant="success" size="sm">
                  source: BOT
                </Badge>
              )}
            </div>
          </div>

          {!flow && availableFlows.length > 0 && (
            <div style={{ minWidth: '240px' }}>
              <Dropdown
                options={flowOptions}
                value={activeFlow?.flowId || ''}
                onChange={(val) => setSelectedFlowId(val || '')}
                placeholder="Select Bot Flow..."
              />
            </div>
          )}
        </div>

        {/* Main Integration Tabs */}
        <Tabs items={tabItems} activeKey={effectiveTab} onChange={setActiveTab} hideIfSingle />

        {/* Callback URL Warning if not configured */}
        {effectiveTab === 'callback' && !application?.callbackUrl && (
          <div
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: '10px',
              padding: '10px 12px',
              borderRadius: '8px',
              backgroundColor: 'var(--warning-light)',
              border: '1px solid var(--warning-border)',
              color: 'var(--text-primary)',
              fontSize: '12px'
            }}
          >
            <AlertTriangle
              size={16}
              style={{ color: 'var(--warning)', flexShrink: 0, marginTop: '2px' }}
            />
            <div>
              <strong>Callback URL not configured on this Application yet.</strong> Set a{' '}
              <code>Callback URL</code> in Applications &rarr; Edit to receive live button-tap
              variable requests.
            </div>
          </div>
        )}

        {/* Section 1: Request & Responses (Clearly Separated Terminal Cards) */}
        <CodeCard
          label={
            effectiveTab === 'trigger'
              ? 'Request Body JSON (POST /v1/messages/send-template)'
              : 'Webhook Request JSON (TTM Hub POSTs to your Callback URL)'
          }
          badgeText="REQUEST"
          badgeVariant="primary"
          code={effectiveTab === 'trigger' ? triggerRequestJson : callbackRequestJson}
          copied={copiedKey === 'req'}
          onCopy={() =>
            handleCopy('req', effectiveTab === 'trigger' ? triggerRequestJson : callbackRequestJson)
          }
        />

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
            gap: '12px'
          }}
        >
          <CodeCard
            label={
              effectiveTab === 'trigger'
                ? 'Success Response (200 OK)'
                : 'Expected Success Response (replyMode: "planned")'
            }
            badgeText="200 OK"
            badgeVariant="success"
            code={
              effectiveTab === 'trigger' ? triggerSuccessResponseJson : callbackSuccessResponseJson
            }
            copied={copiedKey === 'res_ok'}
            onCopy={() =>
              handleCopy(
                'res_ok',
                effectiveTab === 'trigger'
                  ? triggerSuccessResponseJson
                  : callbackSuccessResponseJson
              )
            }
          />

          <CodeCard
            label={
              effectiveTab === 'trigger'
                ? 'Error Response (4xx / 5xx)'
                : 'Error Response (Your App Returns on Failure)'
            }
            badgeText="ERROR"
            badgeVariant="danger"
            code={
              effectiveTab === 'trigger' ? triggerErrorResponseJson : callbackErrorResponseJson
            }
            copied={copiedKey === 'res_err'}
            onCopy={() =>
              handleCopy(
                'res_err',
                effectiveTab === 'trigger' ? triggerErrorResponseJson : callbackErrorResponseJson
              )
            }
          />
        </div>

        {effectiveTab === 'callback' && (
          <CodeCard
            label='Custom Plain-Text Reply Response (replyMode: "custom" — No Attachments or Buttons)'
            badgeText="TEXT ONLY"
            badgeVariant="primary"
            code={callbackCustomReplyResponseJson}
            copied={copiedKey === 'res_custom'}
            onCopy={() => handleCopy('res_custom', callbackCustomReplyResponseJson)}
          />
        )}

        {/* Section 2: Language Toggle & Implementation Code Block */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <Tabs items={langItems} activeKey={lang} onChange={setLang} />
          <CodeCard
            label={
              lang === 'nodejs'
                ? effectiveTab === 'trigger'
                  ? 'Node.js (Axios) Integration'
                  : 'Node.js (Express) Callback Handler'
                : effectiveTab === 'trigger'
                  ? 'cURL Request Command'
                  : 'cURL Callback Test Command'
            }
            badgeText={lang === 'nodejs' ? 'NODE.JS' : 'cURL'}
            badgeVariant="info"
            code={activeSnippet}
            copied={copiedKey === 'snippet'}
            onCopy={() => handleCopy('snippet', activeSnippet)}
            maxHeight="340px"
          />
        </div>
      </div>
    </Modal>
  );
};
