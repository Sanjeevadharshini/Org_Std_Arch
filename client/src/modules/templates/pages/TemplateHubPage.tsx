import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  RefreshCw,
  Send,
  Code2,
  Copy,
  Check,
  Search,
  X,
  FileCode2,
  Smartphone,
  MessageSquare,
  ShieldCheck,
  Zap,
  Eye,
  CheckCheck,
  Layers,
  FilterX,
  Building2
} from 'lucide-react';
import { toast } from 'sonner';

import { templateService } from '../../../services/template.service';
import { applicationService } from '../../../services/application.service';
import { authService } from '../../../services/auth.service';
import { tenantService } from '../../../services/tenant.service';
import { getErrorMessage } from '../../../services/api';
import type {
  Template,
  TemplateStats,
  SendTemplateResult
} from '../../../types/template.types';
import type { Application } from '../../../types/application.types';
import type { Tenant } from '../../../types/tenant.types';
import { useDisclosure } from '../../../hooks';
import { Button, Input, Dropdown, Badge, Skeleton, Modal, Pagination, Tabs, type TabItem } from '../../../components/ui';
import { StatCard } from '../../../components/data-display';
import { PageHeader, EmptyState } from '../../../components/common';

export const TemplateHubPage: React.FC = () => {
  const currentUser = authService.getCurrentUser();
  const isSuperAdmin = currentUser?.role === 'SUPER_ADMIN';
  const canSyncTemplates =
    currentUser?.role === 'SUPER_ADMIN' ||
    currentUser?.role === 'TENANT_OWNER' ||
    currentUser?.role === 'TENANT_ADMIN' ||
    currentUser?.role === 'TENANT_TECH';

  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [selectedTenantId, setSelectedTenantId] = useState<string | null>(() =>
    isSuperAdmin ? localStorage.getItem('triune_active_tenant_id') : null
  );
  const activeTenant = useMemo(
    () => (selectedTenantId ? tenants.find((t) => t._id === selectedTenantId) || null : null),
    [tenants, selectedTenantId]
  );

  // Navigation tabs: 'catalog' | 'playground'
  const [activeTab, setActiveTab] = useState<'catalog' | 'playground'>('catalog');

  // Templates list & live DB stats state
  const [templates, setTemplates] = useState<Template[]>([]);
  const [templateStats, setTemplateStats] = useState<TemplateStats>({
    total: 0,
    approved: 0,
    utility: 0,
    marketing: 0,
    authentication: 0
  });
  const [statsLoaded, setStatsLoaded] = useState(false);
  const [applications, setApplications] = useState<Application[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Filters & Pagination
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(6);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  const [search, setSearch] = useState('');
  const [submittedSearch, setSubmittedSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<string | null>(null);
  const [appFilter, setAppFilter] = useState<string | null>(null);

  // Preview Modal state
  const { isOpen: isPreviewOpen, onOpen: onOpenPreview, onClose: onClosePreview } = useDisclosure();
  const [previewTemplate, setPreviewTemplate] = useState<Template | null>(null);

  // Developer API Hub Modal state
  const { isOpen: isApiOpen, onOpen: onOpenApi, onClose: onCloseApi } = useDisclosure();
  const [apiTemplate, setApiTemplate] = useState<Template | null>(null);
  const [apiTab, setApiTab] = useState<'curl' | 'node'>('curl');
  const [copiedCode, setCopiedCode] = useState(false);

  // ----------------------------------------------------
  // Playground Form State
  // ----------------------------------------------------
  const [selectedAppId, setSelectedAppId] = useState<string>('');
  const [selectedTemplateName, setSelectedTemplateName] = useState<string>('');
  const [recipientPhone, setRecipientPhone] = useState<string>('919876543210');
  const [dynamicVariables, setDynamicVariables] = useState<Record<string, string>>({});
  const [headerMediaUrl, setHeaderMediaUrl] = useState<string>('');
  const [headerTextVar, setHeaderTextVar] = useState<string>('');
  const [carouselCardMediaUrls, setCarouselCardMediaUrls] = useState<string[]>([]);
  const [buttonUrlParam, setButtonUrlParam] = useState<string>('');
  const [sending, setSending] = useState(false);
  const [dispatchResult, setDispatchResult] = useState<SendTemplateResult | null>(null);

  const fetchTenants = useCallback(async () => {
    if (!isSuperAdmin) return;
    try {
      const res = await tenantService.getTenants({ limit: 100 });
      setTenants(res.items);
      const storedId = localStorage.getItem('triune_active_tenant_id');
      if (storedId && !res.items.some((t) => t._id === storedId)) {
        localStorage.removeItem('triune_active_tenant_id');
        setSelectedTenantId(null);
      }
    } catch {
      // Non-blocking
    }
  }, [isSuperAdmin]);

  useEffect(() => {
    fetchTenants();
  }, [fetchTenants]);

  const handleSelectTenant = (tenantId: string | null) => {
    if (tenantId) {
      localStorage.setItem('triune_active_tenant_id', tenantId);
    } else {
      localStorage.removeItem('triune_active_tenant_id');
    }
    setSelectedTenantId(tenantId);
    setSelectedAppId('');
    setSelectedTemplateName('');
    setPage(1);
    setSearch('');
    setSubmittedSearch('');
    setCategoryFilter(null);
    setStatusFilter(null);
    setAppFilter(null);
  };

  // Fetch Applications (for selector & tagging)
  const fetchApplications = useCallback(async () => {
    if (isSuperAdmin && !selectedTenantId) {
      setApplications([]);
      return;
    }
    try {
      const data = await applicationService.getApplications({ limit: 100 });
      setApplications(data.items);
      if (data.items.length > 0 && !selectedAppId) {
        setSelectedAppId(data.items[0].appId);
      }
    } catch {
      // Non-blocking
    }
  }, [isSuperAdmin, selectedTenantId, selectedAppId]);

  useEffect(() => {
    fetchApplications();
  }, [fetchApplications]);

  // Fetch Templates & live DB stats
  const fetchTemplates = useCallback(async () => {
    if (isSuperAdmin && !selectedTenantId) {
      setTemplates([]);
      setTotalPages(1);
      setTotalCount(0);
      setStatsLoaded(false);
      setError(null);
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);
      const [res, stats] = await Promise.all([
        templateService.getTemplates({
          page,
          limit,
          category: categoryFilter || undefined,
          status: statusFilter || undefined,
          applicationId: appFilter || undefined,
          search: submittedSearch || undefined
        }),
        templateService.getTemplateStats().catch(() => null)
      ]);

      setTemplates(res.items);
      setTotalPages(res.totalPages);
      setTotalCount(res.total);
      if (stats) {
        setTemplateStats(stats);
        setStatsLoaded(true);
      } else {
        setStatsLoaded(false);
      }

      // Pre-select first template for playground if none selected
      if (res.items.length > 0 && !selectedTemplateName) {
        setSelectedTemplateName(res.items[0].name);
      }
    } catch (err: unknown) {
      if ((err as any)?.response?.status === 403) {
        window.dispatchEvent(new CustomEvent('auth:session-changed'));
        return;
      }
      const msg = getErrorMessage(err);
      setError(msg);
      toast.error('Failed to load templates', { description: msg });
    } finally {
      setLoading(false);
    }
  }, [isSuperAdmin, selectedTenantId, page, limit, categoryFilter, statusFilter, appFilter, submittedSearch, selectedTemplateName]);

  useEffect(() => {
    fetchTemplates();
  }, [fetchTemplates]);

  // 1-Click Sync with Meta
  const handleSyncMeta = async () => {
    try {
      setSyncing(true);
      const result = await templateService.syncWithMeta();
      toast.success(result.message);
      fetchTemplates();
    } catch (err: unknown) {
      const msg = getErrorMessage(err);
      toast.error('Meta Template Sync Failed', { description: msg });
    } finally {
      setSyncing(false);
    }
  };

  // Search Triggers
  const handleTriggerSearch = () => {
    setPage(1);
    setSubmittedSearch(search.trim());
  };

  const handleClearSearch = () => {
    setSearch('');
    setSubmittedSearch('');
    setPage(1);
  };

  // Active selected template in Playground
  const currentPlaygroundTemplate = useMemo(() => {
    return templates.find((t) => t.name === selectedTemplateName) || templates[0] || null;
  }, [templates, selectedTemplateName]);

  // Extract variables ({{1}}, {{2}}...) from body text
  const extractedVariables = useMemo(() => {
    if (!currentPlaygroundTemplate) return [];
    const bodyComp = currentPlaygroundTemplate.components?.find((c) => c.type === 'BODY');
    if (!bodyComp || !bodyComp.text) return [];

    const matches = bodyComp.text.match(/\{\{(\d+)\}\}/g);
    if (!matches) return [];

    const uniqueNums = Array.from(new Set(matches.map((m) => m.replace(/[\{\}]/g, ''))));
    return uniqueNums.sort((a, b) => Number(a) - Number(b));
  }, [currentPlaygroundTemplate]);

  // Detect Header Text Variable, Carousel Cards, and Dynamic URL Button in Playground
  const playgroundHeaderTextComp = useMemo(() => {
    const h = currentPlaygroundTemplate?.components?.find((c) => c.type === 'HEADER' && c.format === 'TEXT');
    if (h && /\{\{([a-zA-Z0-9_-]+)\}\}/.test(h.text || '')) return h;
    return null;
  }, [currentPlaygroundTemplate]);

  const playgroundCarouselCards = useMemo(() => {
    const c = currentPlaygroundTemplate?.components?.find((comp) => comp.type === 'CAROUSEL');
    return c && Array.isArray(c.cards) ? c.cards : [];
  }, [currentPlaygroundTemplate]);

  const playgroundDynamicButton = useMemo(() => {
    const bComp = currentPlaygroundTemplate?.components?.find((c) => c.type === 'BUTTONS');
    return bComp?.buttons?.find((b) => b.type === 'URL' && /\{\{([a-zA-Z0-9_-]+)\}\}/.test(b.url || '')) || null;
  }, [currentPlaygroundTemplate]);

  // Auto-initialize default values for detected variables
  useEffect(() => {
    if (!currentPlaygroundTemplate) return;
    const bodyComp = currentPlaygroundTemplate.components?.find((c) => c.type === 'BODY');
    const sampleValues = bodyComp?.example?.body_text?.[0] || [];

    const initialVars: Record<string, string> = {};
    extractedVariables.forEach((num, index) => {
      initialVars[num] = sampleValues[index] || `Sample_${num}`;
    });

    setDynamicVariables(initialVars);

    // Header text variable example
    const headerComp = currentPlaygroundTemplate.components?.find((c) => c.type === 'HEADER');
    if (headerComp?.format === 'TEXT' && /\{\{([a-zA-Z0-9_-]+)\}\}/.test(headerComp.text || '')) {
      setHeaderTextVar(headerComp.example?.header_text?.[0] || 'Special Offer');
    } else {
      setHeaderTextVar('');
    }

    // Header media example if applicable
    if (headerComp?.format === 'IMAGE') {
      setHeaderMediaUrl('https://images.unsplash.com/photo-1579208575657-c595a053b9b7?q=80&w=800&auto=format&fit=crop');
    } else if (headerComp?.format === 'DOCUMENT') {
      setHeaderMediaUrl('https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf');
    } else {
      setHeaderMediaUrl('');
    }

    // Carousel card images
    if (playgroundCarouselCards.length > 0) {
      const fallback = [
        'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=800',
        'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=800',
        'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=800'
      ];
      setCarouselCardMediaUrls(playgroundCarouselCards.map((_, idx) => fallback[idx % fallback.length]));
    } else {
      setCarouselCardMediaUrls([]);
    }

    setButtonUrlParam('');
  }, [currentPlaygroundTemplate, extractedVariables, playgroundCarouselCards]);

  // Switch to Playground with a specific template pre-selected
  const handleOpenPlaygroundWith = (template: Template) => {
    setSelectedTemplateName(template.name);
    if (template.applicationId && template.applicationId !== 'ALL') {
      setSelectedAppId(template.applicationId);
    }
    setActiveTab('playground');
    window.scrollTo({ top: 380, behavior: 'smooth' });
  };

  // Open Developer API Modal for a template
  const handleOpenApiModal = (template: Template) => {
    setApiTemplate(template);
    setCopiedCode(false);
    onOpenApi();
  };

  // Open Chat Bubble Preview Modal
  const handleOpenPreviewModal = (template: Template) => {
    setPreviewTemplate(template);
    onOpenPreview();
  };

  // Dispatch Test Send from Playground
  const handleDispatchTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAppId) {
      toast.error('Please select an active application.');
      return;
    }
    if (!currentPlaygroundTemplate) {
      toast.error('Please select a valid template.');
      return;
    }
    if (!recipientPhone.trim()) {
      toast.error('Please enter a valid recipient phone number.');
      return;
    }
    if (playgroundDynamicButton && !buttonUrlParam.trim()) {
      toast.error('Dynamic Button URL suffix is required by Meta for this template.');
      return;
    }

    try {
      setSending(true);
      setDispatchResult(null);

      const result = await templateService.testSendTemplate({
        applicationId: selectedAppId,
        recipientPhone: recipientPhone.trim(),
        templateName: currentPlaygroundTemplate.name,
        language: currentPlaygroundTemplate.language || 'en_US',
        variables: dynamicVariables,
        headerMediaUrl: headerMediaUrl.trim() || undefined,
        headerText: playgroundHeaderTextComp ? headerTextVar.trim() || undefined : undefined,
        carouselCardMediaUrls: carouselCardMediaUrls.length > 0 ? carouselCardMediaUrls : undefined,
        buttonUrlParam: playgroundDynamicButton ? buttonUrlParam.trim() || undefined : undefined
      });

      setDispatchResult(result);
      toast.success(`Message successfully dispatched to +${recipientPhone.replace(/[^0-9]/g, '')}!`);
    } catch (err: unknown) {
      const msg = getErrorMessage(err);
      toast.error('Message Dispatch Failed', { description: msg });
    } finally {
      setSending(false);
    }
  };

  // Helper to find selected application
  const activeApp = applications.find((a) => a.appId === selectedAppId) || applications[0];

  // Helper to resolve application name
  const getAppName = (appId: string) => {
    if (appId === 'ALL' || appId === 'COMMON') return 'Common (All Applications)';
    const found = applications.find((a) => a.appId === appId);
    return found ? found.name : appId;
  };

  // Live DB StatCard counts (show 'N/A' if stats failed to load)
  const totalTemplatesStat = statsLoaded ? templateStats.total : 'N/A';
  const approvedCount = statsLoaded ? templateStats.approved : 'N/A';
  const utilityCount = statsLoaded ? templateStats.utility : 'N/A';
  const marketingCount = statsLoaded ? templateStats.marketing : 'N/A';
  const authCount = statsLoaded ? templateStats.authentication : 'N/A';

  const templateTabItems: TabItem<'catalog' | 'playground'>[] = useMemo(
    () => [
      {
        key: 'catalog',
        label: 'Templates Catalog & Preview',
        icon: FileCode2,
        badgeCount: statsLoaded ? templateStats.total : totalCount
      },
      {
        key: 'playground',
        label: 'Send Test Message & Live Preview',
        icon: Smartphone
      }
    ],
    [statsLoaded, templateStats.total, totalCount]
  );

  // Filter Dropdown Options (No redundant "All" items; clearing resets filter)
  const categoryOptions = useMemo(
    () => [
      { label: 'Authentication (OTP)', value: 'AUTHENTICATION' },
      { label: 'Utility (Alerts & Receipts)', value: 'UTILITY' },
      { label: 'Marketing (Promotions)', value: 'MARKETING' }
    ],
    []
  );

  const statusOptions = useMemo(
    () => [
      { label: 'Approved', value: 'APPROVED' },
      { label: 'Pending', value: 'PENDING' },
      { label: 'Rejected', value: 'REJECTED' },
      { label: 'Paused', value: 'PAUSED' }
    ],
    []
  );

  const appOptions = useMemo(
    () => applications.map((a) => ({ label: a.name, value: a.appId })),
    [applications]
  );

  // Check if any filter or search is actively applied
  const isFiltering = Boolean(submittedSearch || categoryFilter || statusFilter || appFilter);

  const getEmptyStateDescription = () => {
    const parts: string[] = [];
    if (categoryFilter) {
      const catLabel =
        categoryFilter === 'AUTHENTICATION'
          ? 'Authentication (OTP)'
          : categoryFilter === 'UTILITY'
          ? 'Utility'
          : 'Marketing';
      parts.push(`category "${catLabel}"`);
    }
    if (statusFilter) {
      const statusLabel = statusFilter.charAt(0) + statusFilter.slice(1).toLowerCase();
      parts.push(`status "${statusLabel}"`);
    }
    if (appFilter) {
      const app = applications.find((a) => a.appId === appFilter);
      parts.push(`application "${app ? app.name : appFilter}"`);
    }
    if (submittedSearch) {
      parts.push(`name "${submittedSearch}"`);
    }

    if (parts.length > 0) {
      return `No templates found matching ${parts.join(' and ')}. Try adjusting or clearing your filters.`;
    }
    return 'No templates synchronized yet. Click "Sync with Meta" above to pull approved templates.';
  };

  const handleResetFilters = () => {
    setSearch('');
    setSubmittedSearch('');
    setCategoryFilter(null);
    setStatusFilter(null);
    setAppFilter(null);
    setPage(1);
  };

  // ----------------------------------------------------
  // Dynamic Live Bubble Text Generation
  // ----------------------------------------------------
  const renderLiveBubbleBody = (template: Template | null, vars: Record<string, string>) => {
    if (!template) return '';
    const bodyComp = template.components?.find((c) => c.type === 'BODY');
    if (!bodyComp || !bodyComp.text) return 'No body text';

    let text = bodyComp.text;
    Object.keys(vars).forEach((key) => {
      const val = vars[key] || `{{${key}}}`;
      text = text.replace(new RegExp(`\\{\\{${key}\\}\\}`, 'g'), val);
    });
    return text;
  };

  // ----------------------------------------------------
  // Developer API Hub Code Snippet Generators (cURL & Node.js only)
  // ----------------------------------------------------
  const generateCurlCode = (template: Template | null) => {
    if (!template) return '';
    const appKey = activeApp?.apiKey || 'app_live_your_secret_key';
    const appId = activeApp?.appId || template.applicationId || 'your_application_id';

    const sampleVarsJson = JSON.stringify(dynamicVariables, null, 2).replace(/\n/g, '\n    ');

    return `curl -X POST "${window.location.origin}/api/v1/messages/send-template" \\
  -H "Authorization: Bearer ${appKey}" \\
  -H "Content-Type: application/json" \\
  -d '{
    "applicationId": "${appId}",
    "recipientPhone": "${recipientPhone || '919876543210'}",
    "templateName": "${template.name}",
    "language": "${template.language || 'en_US'}",
    "variables": ${sampleVarsJson}${headerMediaUrl ? `,\n    "headerMediaUrl": "${headerMediaUrl}"` : ''}
  }'`;
  };

  const generateNodeCode = (template: Template | null) => {
    if (!template) return '';
    const appKey = activeApp?.apiKey || 'app_live_your_secret_key';
    const appId = activeApp?.appId || template.applicationId || 'your_application_id';

    return `import axios from 'axios';

async function dispatchWhatsAppTemplate() {
  try {
    const response = await axios.post(
      '${window.location.origin}/api/v1/messages/send-template',
      {
        applicationId: '${appId}',
        recipientPhone: '${recipientPhone || '919876543210'}',
        templateName: '${template.name}',
        language: '${template.language || 'en_US'}',
        variables: ${JSON.stringify(dynamicVariables, null, 8).trim()}${headerMediaUrl ? `,\n        headerMediaUrl: '${headerMediaUrl}'` : ''}
      },
      {
        headers: {
          Authorization: 'Bearer ${appKey}',
          'Content-Type': 'application/json'
        }
      }
    );

    console.log('Dispatch Success:', response.data);
    console.log('Meta WAMID:', response.data.data.wamid);
  } catch (error) {
    console.error('Dispatch Failed:', error.response?.data || error.message);
  }
}

dispatchWhatsAppTemplate();`;
  };

  const handleCopyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(true);
    toast.success('Code snippet copied to clipboard!');
    setTimeout(() => setCopiedCode(false), 2000);
  };

  return (
    <div className="page-container" style={{ maxWidth: '1440px' }}>
      {/* Page Header */}
      <PageHeader
        title="WhatsApp Templates, Playground & Developer Hub"
        description={
          isSuperAdmin && activeTenant
            ? `Synchronize official Meta templates and test live dispatches for "${activeTenant.name}" (${activeTenant.keyword}).`
            : 'Synchronize official Meta-approved templates, test live message dispatches to real phone numbers, and generate integration API payloads.'
        }
        actions={
          canSyncTemplates && (!isSuperAdmin || Boolean(selectedTenantId)) ? (
            <Button variant="primary" onClick={handleSyncMeta} loading={syncing}>
              <RefreshCw size={15} className={syncing ? 'animate-spin' : ''} />
              <span>Sync with Meta</span>
            </Button>
          ) : undefined
        }
      />

      {/* Super Admin Tenant Workspace Selector */}
      {isSuperAdmin && (
        <div
          style={{
            padding: '14px 16px',
            marginBottom: '16px',
            backgroundColor: 'var(--bg-surface)',
            border: '1px solid var(--border)',
            borderRadius: '10px',
            boxShadow: 'var(--card-shadow)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '16px',
            flexWrap: 'wrap',
            position: 'relative',
            zIndex: 40,
            overflow: 'visible'
          }}
        >
          <div style={{ flex: '1 1 300px', maxWidth: '420px' }}>
            <Dropdown
              label="Select Tenant Workspace"
              options={tenants.map((t) => ({
                value: t._id,
                label: `${t.name} (${t.keyword})`,
                subLabel: `${t.ownerEmail ?? 'N/A'} • ${t.status.toUpperCase()}`
              }))}
              value={selectedTenantId}
              onChange={handleSelectTenant}
              placeholder="Choose a tenant workspace..."
              searchable
              clearable
            />
          </div>

          {activeTenant ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <Badge variant="primary">Keyword: {activeTenant.keyword}</Badge>
              <Badge variant={activeTenant.status === 'active' ? 'success' : 'neutral'}>
                {activeTenant.status === 'active' ? 'Active' : 'Inactive'}
              </Badge>
            </div>
          ) : (
            <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
              Templates are synced per tenant WABA. Select a workspace above.
            </span>
          )}
        </div>
      )}

      {isSuperAdmin && !selectedTenantId ? (
        <div
          className="card"
          style={{
            backgroundColor: 'var(--bg-surface)',
            border: '1px solid var(--border)',
            borderRadius: '12px',
            padding: '48px 20px',
            boxShadow: 'var(--card-shadow)'
          }}
        >
          <EmptyState
            title="Select a Tenant Workspace"
            description="Choose a tenant from the workspace selector above to view, sync, or test its WhatsApp templates."
            icon={<Building2 size={32} style={{ color: 'var(--primary)' }} />}
          />
        </div>
      ) : (
        <>
      {/* Stat Cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
          gap: '14px',
          marginBottom: '24px'
        }}
      >
        <StatCard
          compact
          title="Total Templates"
          value={totalTemplatesStat}
          icon={<FileCode2 size={18} style={{ color: 'var(--primary)' }} />}
        />
        <StatCard
          compact
          title="Approved by Meta"
          value={approvedCount}
          icon={<ShieldCheck size={18} style={{ color: 'var(--success)' }} />}
        />
        <StatCard
          compact
          title="Utility Templates"
          value={utilityCount}
          icon={<Layers size={18} style={{ color: 'var(--info)' }} />}
        />
        <StatCard
          compact
          title="Marketing Templates"
          value={marketingCount}
          icon={<Zap size={18} style={{ color: 'var(--primary)' }} />}
        />
        <StatCard
          compact
          title="Authentication (OTP)"
          value={authCount}
          icon={<MessageSquare size={18} style={{ color: 'var(--warning)' }} />}
        />
      </div>

      {/* Global Sub-Tab Switcher */}
      <Tabs items={templateTabItems} activeKey={activeTab} onChange={setActiveTab} />

      {/* ========================================================================= */}
      {/* TAB 1: TEMPLATES CATALOG */}
      {/* ========================================================================= */}
      {activeTab === 'catalog' && (
        <>
          {/* Search & Filter Bar */}
          <div
            style={{
              padding: '12px 16px',
              marginBottom: '18px',
              display: 'flex',
              gap: '12px',
              flexWrap: 'wrap',
              alignItems: 'center',
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid var(--border)',
              borderRadius: '10px',
              boxShadow: 'var(--card-shadow)',
              position: 'relative',
              zIndex: 30,
              overflow: 'visible'
            }}
          >
            <div style={{ flex: '1 1 260px' }}>
              <Input
                placeholder="Search templates by name... (Press Enter)"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleTriggerSearch();
                  }
                }}
                rightElement={
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    {search && (
                      <button
                        type="button"
                        className="btn-icon"
                        onClick={handleClearSearch}
                        title="Clear search"
                        style={{ width: '22px', height: '22px', padding: '2px', color: 'var(--text-muted)' }}
                      >
                        <X size={14} />
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn-icon"
                      onClick={handleTriggerSearch}
                      title="Search"
                      style={{
                        width: '28px',
                        height: '28px',
                        padding: '5px',
                        color: 'var(--primary)',
                        backgroundColor: 'var(--primary-light)',
                        borderRadius: '6px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        border: '1px solid var(--primary-border)',
                        cursor: 'pointer'
                      }}
                    >
                      <Search size={14} />
                    </button>
                  </div>
                }
              />
            </div>

            <div style={{ flex: '1 1 170px', minWidth: '150px' }}>
              <Dropdown
                options={categoryOptions}
                value={categoryFilter}
                onChange={(val) => {
                  setCategoryFilter(val);
                  setPage(1);
                }}
                placeholder="Category"
              />
            </div>

            <div style={{ flex: '1 1 150px', minWidth: '140px' }}>
              <Dropdown
                options={statusOptions}
                value={statusFilter}
                onChange={(val) => {
                  setStatusFilter(val);
                  setPage(1);
                }}
                placeholder="Status"
              />
            </div>

            {isSuperAdmin && (
              <div style={{ flex: '1 1 180px', minWidth: '160px' }}>
                <Dropdown
                  options={appOptions}
                  value={appFilter}
                  onChange={(val) => {
                    setAppFilter(val);
                    setPage(1);
                  }}
                  placeholder="Application"
                />
              </div>
            )}
          </div>

          {/* Templates Grid */}
          {loading ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: '16px' }}>
              <Skeleton count={6} height={180} />
            </div>
          ) : error ? (
            <div style={{ padding: '48px', textAlign: 'center', backgroundColor: 'var(--bg-surface)', borderRadius: '12px', border: '1px solid var(--border)' }}>
              <p style={{ color: 'var(--danger)', fontWeight: 600, marginBottom: '16px' }}>{error}</p>
              <Button variant="outline" onClick={fetchTemplates}>Try Again</Button>
            </div>
          ) : templates.length === 0 ? (
            <div style={{ padding: '48px 20px', backgroundColor: 'var(--bg-surface)', borderRadius: '12px', border: '1px solid var(--border)' }}>
              <EmptyState
                title={isFiltering ? 'No Matching Templates Found' : 'No Templates Synchronized Yet'}
                description={getEmptyStateDescription()}
                actionText={isFiltering ? 'Clear Filters' : isSuperAdmin ? 'Sync from Meta' : undefined}
                onAction={isFiltering ? handleResetFilters : isSuperAdmin ? handleSyncMeta : undefined}
                actionVariant={isFiltering ? 'outline' : 'primary'}
                icon={
                  isFiltering ? (
                    <FilterX size={32} style={{ color: 'var(--text-muted)' }} />
                  ) : (
                    <FileCode2 size={32} style={{ color: 'var(--primary)' }} />
                  )
                }
              />
            </div>
          ) : (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(360px, 1fr))',
                gap: '16px',
                marginBottom: '20px'
              }}
            >
              {templates.map((tmpl) => {
                const bodyText = tmpl.components?.find((c) => c.type === 'BODY')?.text || '';
                const headerComp = tmpl.components?.find((c) => c.type === 'HEADER');
                const buttons = tmpl.components?.find((c) => c.type === 'BUTTONS')?.buttons || [];

                return (
                  <div
                    key={tmpl._id}
                    className="card"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      border: '1px solid var(--border)',
                      borderRadius: '12px',
                      padding: '18px 20px',
                      boxShadow: 'var(--card-shadow)',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    {/* Top Row: Category, Status, Language */}
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <Badge
                            variant={
                              tmpl.category === 'AUTHENTICATION'
                                ? 'warning'
                                : tmpl.category === 'UTILITY'
                                ? 'info'
                                : 'neutral'
                            }
                          >
                            {tmpl.category}
                          </Badge>
                          <Badge variant="neutral" style={{ fontSize: '11px' }}>
                            {tmpl.language}
                          </Badge>
                        </div>

                        <Badge
                          variant={
                            tmpl.status === 'APPROVED'
                              ? 'success'
                              : tmpl.status === 'PENDING'
                              ? 'warning'
                              : 'danger'
                          }
                        >
                          {tmpl.status}
                        </Badge>
                      </div>

                      {/* Template Title */}
                      <h3
                        style={{
                          fontSize: '14.5px',
                          fontWeight: 700,
                          color: 'var(--text-primary)',
                          marginBottom: '4px',
                          wordBreak: 'break-all'
                        }}
                      >
                        {tmpl.name}
                      </h3>

                      {/* Associated Application Tag */}
                      <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
                        <span>Linked Apps:</span>
                        {tmpl.applicationIds && tmpl.applicationIds.length > 0 ? (
                          tmpl.applicationIds.map((id, i) => (
                            <Badge
                              key={i}
                              variant={id === 'COMMON' ? 'info' : 'neutral'}
                              style={{ fontSize: '11px', padding: '2px 6px' }}
                            >
                              {id === 'COMMON' ? 'Common (All Apps)' : getAppName(id)}
                            </Badge>
                          ))
                        ) : (
                          <strong style={{ color: 'var(--text-secondary)' }}>{getAppName(tmpl.applicationId)}</strong>
                        )}
                      </div>

                      {/* Body Preview with dynamic variable styling */}
                      <div className="template-body-preview custom-scrollbar">
                        {headerComp && (
                          <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--primary)', marginBottom: '4px' }}>
                            [{headerComp.format || 'HEADER'}] {headerComp.text || ''}
                          </div>
                        )}
                        <p style={{ whiteSpace: 'pre-line' }}>{bodyText}</p>
                      </div>

                      {/* Quick Buttons List */}
                      {buttons.length > 0 && (
                        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '14px' }}>
                          {buttons.map((b, idx) => (
                            <span
                              key={idx}
                              style={{
                                fontSize: '11px',
                                padding: '3px 8px',
                                borderRadius: '4px',
                                backgroundColor: 'var(--primary-light)',
                                color: 'var(--primary)',
                                border: '1px solid var(--primary-border)',
                                fontWeight: 500
                              }}
                            >
                              🔘 {b.text}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Bottom Action Footer */}
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        borderTop: '1px solid var(--border)',
                        paddingTop: '12px',
                        marginTop: '6px'
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => handleOpenPreviewModal(tmpl)}
                        style={{
                          background: 'none',
                          border: 'none',
                          fontSize: '12px',
                          fontWeight: 600,
                          color: 'var(--text-secondary)',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '5px',
                          cursor: 'pointer'
                        }}
                      >
                        <Eye size={14} />
                        <span>Preview</span>
                      </button>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <button
                          type="button"
                          onClick={() => handleOpenApiModal(tmpl)}
                          className="btn-icon"
                          title="Generate Developer API Snippets (cURL & Node.js)"
                          style={{
                            padding: '6px 8px',
                            borderRadius: '6px',
                            backgroundColor: 'var(--table-header-bg)',
                            color: 'var(--text-secondary)',
                            fontSize: '12px',
                            fontWeight: 600,
                            display: 'flex',
                            alignItems: 'center',
                            gap: '5px'
                          }}
                        >
                          <Code2 size={14} />
                          <span>API Code</span>
                        </button>

                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleOpenPlaygroundWith(tmpl)}
                          style={{ fontSize: '12px', fontWeight: 600 }}
                        >
                          <Send size={13} />
                          <span>Test</span>
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Pagination */}
          {!loading && templates.length > 0 && (
            <div style={{ marginTop: '16px' }}>
              <Pagination
                page={page}
                totalPages={totalPages}
                onPageChange={setPage}
                limit={limit}
                onLimitChange={(newLimit: number) => {
                  setLimit(newLimit);
                  setPage(1);
                }}
                pageSizeOptions={[6, 9, 15, 30]}
                total={totalCount}
              />
            </div>
          )}
        </>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: SEND TEST MESSAGE & LIVE PREVIEW */}
      {/* ========================================================================= */}
      {activeTab === 'playground' && (
        <div className="playground-grid">
          {/* Left Form: Dispatch Configuration */}
          <div
            className="card"
            style={{
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid var(--border)',
              borderRadius: '12px',
              padding: '24px 28px',
              boxShadow: 'var(--card-shadow)',
              overflow: 'visible',
              position: 'relative',
              zIndex: 10
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <div>
                <h3 style={{ fontSize: '16px', fontWeight: 700, color: 'var(--text-primary)' }}>
                  Test & Send WhatsApp Message
                </h3>
                <p style={{ fontSize: '12.5px', color: 'var(--text-muted)', marginTop: '2px' }}>
                  Select an application, provide recipient & template parameters, and send a live message.
                </p>
              </div>

              {currentPlaygroundTemplate && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleOpenApiModal(currentPlaygroundTemplate)}
                  style={{ fontSize: '12px', fontWeight: 600 }}
                >
                  <Code2 size={14} />
                  <span>Developer API</span>
                </Button>
              )}
            </div>

            <form onSubmit={handleDispatchTest} style={{ display: 'flex', flexDirection: 'column', gap: '16px', overflow: 'visible' }}>
              {/* Application Selector */}
              <div>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '6px' }}>
                  Consuming Application <span style={{ color: 'var(--danger)' }}>*</span>
                </label>
                <Dropdown
                  options={applications.map((a) => ({ label: `${a.name} (${a.appId})`, value: a.appId }))}
                  value={selectedAppId}
                  onChange={(val) => setSelectedAppId(val || '')}
                  placeholder="Select Application"
                />
              </div>

              {/* Template Selector */}
              <div>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '6px' }}>
                  Meta Template <span style={{ color: 'var(--danger)' }}>*</span>
                </label>
                <Dropdown
                  options={templates.map((t) => ({ label: `${t.name} [${t.category}]`, value: t.name }))}
                  value={selectedTemplateName}
                  onChange={(val) => setSelectedTemplateName(val || '')}
                  placeholder="Select Template"
                />
              </div>

              {/* Recipient Phone Number */}
              <div>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '6px' }}>
                  Recipient WhatsApp Number <span style={{ color: 'var(--danger)' }}>*</span>
                </label>
                <Input
                  placeholder="e.g. 919876543210 (Country code included, no spaces or +)"
                  value={recipientPhone}
                  onChange={(e) => setRecipientPhone(e.target.value)}
                  leftIcon={<span style={{ fontSize: '13px', color: 'var(--text-muted)', fontWeight: 600 }}>+</span>}
                />
                <span style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px', display: 'block' }}>
                  Include country code (e.g. 91 for India, 1 for USA).
                </span>
              </div>

              {/* Optional Header Media URL */}
              {currentPlaygroundTemplate?.components?.some((c) => c.type === 'HEADER' && c.format !== 'TEXT') && (
                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '6px' }}>
                    Header Media URL ({currentPlaygroundTemplate.components?.find((c) => c.type === 'HEADER')?.format})
                  </label>
                  <Input
                    placeholder="https://example.com/brochure.pdf or image.jpg"
                    value={headerMediaUrl}
                    onChange={(e) => setHeaderMediaUrl(e.target.value)}
                  />
                </div>
              )}

              {/* Header Text Variable */}
              {playgroundHeaderTextComp && (
                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '6px' }}>
                    Header Text Variable ({playgroundHeaderTextComp.text})
                  </label>
                  <Input
                    placeholder="Enter header variable value..."
                    value={headerTextVar}
                    onChange={(e) => setHeaderTextVar(e.target.value)}
                  />
                </div>
              )}

              {/* Carousel Card Image URLs */}
              {playgroundCarouselCards.length > 0 && (
                <div style={{ padding: '14px', backgroundColor: 'var(--table-header-bg)', borderRadius: '8px', border: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>
                    Carousel Card Images ({playgroundCarouselCards.length} Cards)
                  </div>
                  {playgroundCarouselCards.map((_, idx) => (
                    <div key={idx}>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: 500, color: 'var(--text-secondary)', marginBottom: '4px' }}>
                        Card #{idx + 1} Image URL
                      </label>
                      <Input
                        placeholder="https://images.unsplash.com/..."
                        value={carouselCardMediaUrls[idx] || ''}
                        onChange={(e) => {
                          const updated = [...carouselCardMediaUrls];
                          updated[idx] = e.target.value;
                          setCarouselCardMediaUrls(updated);
                        }}
                      />
                    </div>
                  ))}
                </div>
              )}

              {/* Dynamic Button URL Suffix */}
              {playgroundDynamicButton && (
                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '6px' }}>
                    Dynamic Button URL Suffix <span style={{ color: 'var(--danger)' }}>*</span>
                  </label>
                  <Input
                    placeholder="e.g. profile/101 or dashboard"
                    value={buttonUrlParam}
                    onChange={(e) => setButtonUrlParam(e.target.value)}
                  />
                  <span style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px', display: 'block' }}>
                    Appended to {playgroundDynamicButton.url}: {playgroundDynamicButton.url?.replace(/\{\{([a-zA-Z0-9_-]+)\}\}/, buttonUrlParam || '{{1}}')}
                  </span>
                </div>
              )}

              {/* Dynamic Variables Section */}
              {extractedVariables.length > 0 && (
                <div
                  style={{
                    padding: '16px',
                    backgroundColor: 'var(--table-header-bg)',
                    borderRadius: '8px',
                    border: '1px solid var(--border)'
                  }}
                >
                  <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '10px' }}>
                    Dynamic Template Variables ({extractedVariables.length})
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px' }}>
                    {extractedVariables.map((varNum) => (
                      <div key={varNum}>
                        <label style={{ display: 'block', fontSize: '12px', fontWeight: 500, color: 'var(--text-secondary)', marginBottom: '4px' }}>
                          Variable <code style={{ color: 'var(--primary)', fontWeight: 600 }}>{`{{${varNum}}}`}</code>
                        </label>
                        <Input
                          placeholder={`Value for {{${varNum}}}`}
                          value={dynamicVariables[varNum] || ''}
                          onChange={(e) =>
                            setDynamicVariables((prev) => ({
                              ...prev,
                              [varNum]: e.target.value
                            }))
                          }
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Action Buttons */}
              <div style={{ display: 'flex', gap: '12px', marginTop: '10px' }}>
                <Button
                  variant="primary"
                  type="submit"
                  loading={sending}
                  style={{ flex: 1, padding: '12px 20px', fontSize: '13.5px' }}
                >
                  <Send size={15} />
                  <span>Dispatch Test Message</span>
                </Button>
              </div>
            </form>

            {/* Live Response Output Console */}
            {dispatchResult && (
              <div
                style={{
                  marginTop: '20px',
                  padding: '16px',
                  backgroundColor: 'var(--table-header-bg)',
                  borderRadius: '8px',
                  border: '1px solid var(--border)',
                  fontSize: '12.5px'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--success)', fontWeight: 600 }}>
                    <CheckCheck size={16} />
                    <span>Meta Cloud API Accepted</span>
                  </div>
                  <Badge variant="success">{dispatchResult.status}</Badge>
                </div>
                <div style={{ fontFamily: 'monospace', fontSize: '12px', color: 'var(--text-primary)', lineHeight: 1.6 }}>
                  <div><strong>Recipient:</strong> +{dispatchResult.recipient}</div>
                  <div><strong>WAMID:</strong> <code style={{ color: 'var(--primary)' }}>{dispatchResult.wamid}</code></div>
                  <div><strong>Dispatched At:</strong> {new Date(dispatchResult.dispatchedAt).toLocaleTimeString()}</div>
                </div>
              </div>
            )}
          </div>

          {/* Right Panel: Smartphone WhatsApp Live Preview */}
          <div className="phone-mockup-wrapper">
            {/* Phone Outer Frame */}
            <div
              style={{
                width: '100%',
                maxWidth: '320px',
                height: '580px',
                backgroundColor: '#111827',
                borderRadius: '36px',
                padding: '12px',
                boxShadow: '0 20px 40px rgba(0,0,0,0.3), 0 0 0 2px #374151',
                display: 'flex',
                flexDirection: 'column'
              }}
            >
              {/* Top Speaker / Notch */}
              <div style={{ width: '80px', height: '4px', backgroundColor: '#374151', borderRadius: '4px', margin: '4px auto 10px' }} />

              {/* Screen Area */}
              <div
                style={{
                  flex: 1,
                  backgroundColor: '#efeae2',
                  borderRadius: '26px',
                  overflow: 'hidden',
                  display: 'flex',
                  flexDirection: 'column',
                  position: 'relative'
                }}
              >
                {/* WhatsApp Chat Top Header */}
                <div
                  style={{
                    backgroundColor: '#075e54',
                    color: '#ffffff',
                    padding: '10px 14px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px'
                  }}
                >
                  <div
                    style={{
                      width: '32px',
                      height: '32px',
                      borderRadius: '50%',
                      backgroundColor: '#25d366',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontWeight: 700,
                      fontSize: '14px',
                      color: '#ffffff'
                    }}
                  >
                    M
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: '13px', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <span>TTM Official</span>
                      <span style={{ fontSize: '10px', color: '#a7f3d0' }}>✓</span>
                    </div>
                    <div style={{ fontSize: '10px', color: '#d1fae5' }}>WhatsApp Business Account</div>
                  </div>
                </div>

                {/* Chat Messages Body Area */}
                <div
                  className="custom-scrollbar"
                  style={{
                    flex: 1,
                    padding: '14px 12px',
                    overflowY: 'auto',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'flex-start',
                    gap: '10px'
                  }}
                >
                  {/* WhatsApp Speech Bubble */}
                  <div
                    style={{
                      maxWidth: '92%',
                      backgroundColor: '#ffffff',
                      borderRadius: '8px 8px 8px 0',
                      boxShadow: '0 1px 1px rgba(0,0,0,0.12)',
                      padding: '10px 12px',
                      position: 'relative',
                      fontSize: '12px',
                      color: '#111827',
                      lineHeight: 1.45
                    }}
                  >
                    {/* Header preview if any */}
                    {headerMediaUrl && (
                      <div
                        style={{
                          marginBottom: '8px',
                          borderRadius: '6px',
                          overflow: 'hidden',
                          backgroundColor: '#e5e7eb',
                          maxHeight: '120px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center'
                        }}
                      >
                        <img
                          src={headerMediaUrl}
                          alt="Header media preview"
                          onError={(e) => {
                            (e.target as HTMLElement).style.display = 'none';
                          }}
                          style={{ width: '100%', height: 'auto', objectFit: 'cover' }}
                        />
                      </div>
                    )}

                    {/* Live Rendered Body Text */}
                    <div style={{ whiteSpace: 'pre-line', marginBottom: '6px' }}>
                      {renderLiveBubbleBody(currentPlaygroundTemplate, dynamicVariables)}
                    </div>

                    {/* Footer text */}
                    {currentPlaygroundTemplate?.components?.find((c) => c.type === 'FOOTER')?.text && (
                      <div style={{ fontSize: '10.5px', color: '#6b7280', marginBottom: '4px' }}>
                        {currentPlaygroundTemplate.components?.find((c) => c.type === 'FOOTER')?.text}
                      </div>
                    )}

                    {/* Timestamp + Blue Double Checks */}
                    <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '3px', fontSize: '9.5px', color: '#9ca3af' }}>
                      <span>12:00 PM</span>
                      <span style={{ color: '#3b82f6', fontWeight: 700 }}>✓✓</span>
                    </div>

                    {/* Action Buttons in speech bubble */}
                    {currentPlaygroundTemplate?.components?.find((c) => c.type === 'BUTTONS')?.buttons && (
                      <div
                        style={{
                          borderTop: '1px solid #e5e7eb',
                          marginTop: '8px',
                          paddingTop: '6px',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '6px'
                        }}
                      >
                        {currentPlaygroundTemplate.components?.find((c) => c.type === 'BUTTONS')?.buttons?.map((btn, idx) => (
                          <div
                            key={idx}
                            style={{
                              textAlign: 'center',
                              fontSize: '11px',
                              fontWeight: 600,
                              color: '#00a884',
                              padding: '4px 0',
                              borderBottom: idx < (currentPlaygroundTemplate.components?.find((c) => c.type === 'BUTTONS')?.buttons?.length || 0) - 1 ? '1px solid #f3f4f6' : 'none'
                            }}
                          >
                            {btn.text}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Chat Input Bar Preview */}
                <div
                  style={{
                    padding: '8px 10px',
                    backgroundColor: '#f0f2f5',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px'
                  }}
                >
                  <div
                    style={{
                      flex: 1,
                      backgroundColor: '#ffffff',
                      borderRadius: '16px',
                      padding: '6px 12px',
                      fontSize: '11px',
                      color: '#9ca3af'
                    }}
                  >
                    Type a message...
                  </div>
                </div>
              </div>
            </div>
            <span style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '8px' }}>
              Real-time Live WhatsApp Preview
            </span>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 1: WHATSAPP CHAT BUBBLE PREVIEW MODAL */}
      {/* ========================================================================= */}
      <Modal isOpen={isPreviewOpen} onClose={onClosePreview} title="WhatsApp Chat Bubble Preview" size="md">
        {previewTemplate && (
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '14px' }}>
              <Badge variant="info">{previewTemplate.category}</Badge>
              <Badge variant="neutral">{previewTemplate.language}</Badge>
              <Badge variant="success">{previewTemplate.status}</Badge>
              <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>{previewTemplate.name}</span>
            </div>

            {/* Bubble Container */}
            <div
              style={{
                backgroundColor: '#efeae2',
                padding: '24px 20px',
                borderRadius: '12px',
                marginBottom: '16px'
              }}
            >
              <div
                style={{
                  maxWidth: '360px',
                  backgroundColor: '#ffffff',
                  borderRadius: '10px 10px 10px 0',
                  boxShadow: '0 1px 2px rgba(0,0,0,0.15)',
                  padding: '12px 14px',
                  fontSize: '13px',
                  color: '#111827',
                  lineHeight: 1.5
                }}
              >
                {/* Header text or media */}
                {previewTemplate.components?.find((c) => c.type === 'HEADER') && (
                  <div style={{ fontWeight: 700, fontSize: '13.5px', color: '#111827', marginBottom: '6px' }}>
                    {previewTemplate.components.find((c) => c.type === 'HEADER')?.text || `[${previewTemplate.components.find((c) => c.type === 'HEADER')?.format} Header]`}
                  </div>
                )}

                {/* Body Text */}
                <div style={{ whiteSpace: 'pre-line', marginBottom: '6px' }}>
                  {previewTemplate.components?.find((c) => c.type === 'BODY')?.text || ''}
                </div>

                {/* Footer Text */}
                {previewTemplate.components?.find((c) => c.type === 'FOOTER')?.text && (
                  <div style={{ fontSize: '11px', color: '#6b7280', marginBottom: '6px' }}>
                    {previewTemplate.components.find((c) => c.type === 'FOOTER')?.text}
                  </div>
                )}

                {/* Checkmarks */}
                <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '4px', fontSize: '10.5px', color: '#9ca3af' }}>
                  <span>Now</span>
                  <span style={{ color: '#3b82f6', fontWeight: 700 }}>✓✓</span>
                </div>

                {/* Buttons */}
                {previewTemplate.components?.find((c) => c.type === 'BUTTONS')?.buttons && (
                  <div style={{ borderTop: '1px solid #e5e7eb', marginTop: '10px', paddingTop: '6px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {previewTemplate.components.find((c) => c.type === 'BUTTONS')?.buttons?.map((b, idx) => (
                      <div key={idx} style={{ textAlign: 'center', fontSize: '12px', fontWeight: 600, color: '#00a884', padding: '4px 0' }}>
                        {b.text}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <Button variant="outline" onClick={onClosePreview}>
                Close
              </Button>
              <Button
                variant="primary"
                onClick={() => {
                  onClosePreview();
                  handleOpenPlaygroundWith(previewTemplate);
                }}
              >
                <Send size={14} />
                <span>Test in Playground</span>
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* ========================================================================= */}
      {/* MODAL 2: DEVELOPER API HUB MODAL (cURL & Node.js only) */}
      {/* ========================================================================= */}
      <Modal isOpen={isApiOpen} onClose={onCloseApi} title="Developer API Hub (1-Click Integration)" size="lg">
        {apiTemplate && (
          <div>
            <div style={{ marginBottom: '14px' }}>
              <p style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
                Consuming applications (e.g. <strong>{getAppName(apiTemplate.applicationId)}</strong>) can trigger this template directly from their backend using these pre-configured code snippets:
              </p>
            </div>

            {/* Language Switcher Tabs (cURL & Node.js ONLY as requested) */}
            <div
              style={{
                display: 'flex',
                gap: '8px',
                padding: '4px',
                backgroundColor: 'var(--table-header-bg)',
                borderRadius: '8px',
                width: 'fit-content',
                marginBottom: '12px'
              }}
            >
              <button
                type="button"
                onClick={() => setApiTab('curl')}
                style={{
                  padding: '6px 14px',
                  borderRadius: '6px',
                  border: 'none',
                  fontSize: '12.5px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  backgroundColor: apiTab === 'curl' ? 'var(--primary)' : 'transparent',
                  color: apiTab === 'curl' ? '#ffffff' : 'var(--text-muted)'
                }}
              >
                cURL Command
              </button>
              <button
                type="button"
                onClick={() => setApiTab('node')}
                style={{
                  padding: '6px 14px',
                  borderRadius: '6px',
                  border: 'none',
                  fontSize: '12.5px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  backgroundColor: apiTab === 'node' ? 'var(--primary)' : 'transparent',
                  color: apiTab === 'node' ? '#ffffff' : 'var(--text-muted)'
                }}
              >
                Node.js (Axios)
              </button>
            </div>

            {/* Code Block */}
            <div
              style={{
                position: 'relative',
                backgroundColor: '#0f172a',
                color: '#f8fafc',
                borderRadius: '8px',
                padding: '16px',
                fontSize: '12px',
                fontFamily: 'monospace',
                overflowX: 'auto',
                lineHeight: 1.6,
                maxHeight: '340px'
              }}
            >
              <button
                type="button"
                onClick={() => handleCopyCode(apiTab === 'curl' ? generateCurlCode(apiTemplate) : generateNodeCode(apiTemplate))}
                style={{
                  position: 'absolute',
                  top: '12px',
                  right: '12px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  backgroundColor: copiedCode ? 'var(--success)' : '#1e293b',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '6px',
                  padding: '6px 10px',
                  fontSize: '11px',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                {copiedCode ? <Check size={13} /> : <Copy size={13} />}
                <span>{copiedCode ? 'Copied!' : 'Copy Code'}</span>
              </button>

              <pre style={{ margin: 0, whiteSpace: 'pre' }}>
                {apiTab === 'curl' ? generateCurlCode(apiTemplate) : generateNodeCode(apiTemplate)}
              </pre>
            </div>

            {/* Key notice */}
            <div
              style={{
                marginTop: '14px',
                padding: '10px 14px',
                backgroundColor: 'var(--table-header-bg)',
                borderRadius: '6px',
                fontSize: '12px',
                color: 'var(--text-muted)'
              }}
            >
              🔐 Replace <code style={{ color: 'var(--primary)', fontWeight: 600 }}>app_live_key</code> with your production API key configured in Applications Hub.
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '16px' }}>
              <Button variant="outline" onClick={onCloseApi}>
                Done
              </Button>
            </div>
          </div>
        )}
      </Modal>
        </>
      )}
    </div>
  );
};
