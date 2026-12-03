import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  Plus,
  Trash2,
  Search,
  Key,
  Copy,
  Check,
  RefreshCw,
  Eye,
  EyeOff,
  Radio,
  Send,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Clock,
  Sparkles,
  Pencil,
  Power,
  X,
  FilterX,
  Building2,
  Code2
} from 'lucide-react';
import { toast } from 'sonner';
import Swal from 'sweetalert2';

import { applicationService } from '../../../services/application.service';
import { botFlowService } from '../../../services/bot-flow.service';
import { authService } from '../../../services/auth.service';
import { tenantService } from '../../../services/tenant.service';
import type { BotFlow } from '../../../types/bot-flow.types';
import { getErrorMessage, getApiFieldErrors } from '../../../services/api';
import type {
  Application,
  ApplicationStats,
  CreateApplicationPayload,
  UpdateApplicationPayload,
  ApplicationEvent
} from '../../../types/application.types';
import type { Tenant } from '../../../types/tenant.types';
import { useDisclosure } from '../../../hooks';
import {
  Button,
  Input,
  Dropdown,
  Badge,
  Skeleton,
  Modal,
  Pagination
} from '../../../components/ui';
import { StatCard } from '../../../components/data-display';
import { EmptyState, PageHeader, ApiIntegrationModal } from '../../../components/common';

export const ApplicationListPage: React.FC = () => {
  const currentUser = authService.getCurrentUser();
  const isSuperAdmin = currentUser?.role === 'SUPER_ADMIN';
  const canManageApps =
    currentUser?.role === 'SUPER_ADMIN' ||
    currentUser?.role === 'TENANT_OWNER' ||
    currentUser?.role === 'TENANT_ADMIN' ||
    currentUser?.role === 'TENANT_TECH';
  const canDeleteApps =
    currentUser?.role === 'SUPER_ADMIN' ||
    currentUser?.role === 'TENANT_OWNER' ||
    currentUser?.role === 'TENANT_ADMIN';

  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [selectedTenantId, setSelectedTenantId] = useState<string | null>(() =>
    isSuperAdmin ? localStorage.getItem('triune_active_tenant_id') : null
  );
  const activeTenant = useMemo(
    () => (selectedTenantId ? tenants.find((t) => t._id === selectedTenantId) || null : null),
    [tenants, selectedTenantId]
  );

  const [applications, setApplications] = useState<Application[]>([]);
  const [appStats, setAppStats] = useState<ApplicationStats>({
    total: 0,
    active: 0,
    inactive: 0,
    verified: 0
  });
  const [statsLoaded, setStatsLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters & Pagination state (Default display limit: 5)
  const [search, setSearch] = useState('');
  const [activeSearch, setActiveSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(5);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  // Key & Secret visibility toggles
  const [visibleKeys, setVisibleKeys] = useState<Record<string, boolean>>({});
  const [visibleSecrets, setVisibleSecrets] = useState<Record<string, boolean>>({});
  const [copiedKeyId, setCopiedKeyId] = useState<string | null>(null);
  const [pingingId, setPingingId] = useState<string | null>(null);

  // Explicit Search Handlers (Enter key or button click triggers API)
  const handleTriggerSearch = () => {
    setActiveSearch(search.trim());
    setPage(1);
  };

  const handleClearSearch = () => {
    setSearch('');
    setActiveSearch('');
    setPage(1);
  };

  // Modal disclosure hooks
  const { isOpen: isAddOpen, onOpen: onOpenAdd, onClose: onCloseAdd } = useDisclosure();
  const {
    isOpen: isKeyModalOpen,
    onOpen: onOpenKeyModal,
    onClose: onCloseKeyModal
  } = useDisclosure();

  // Active newly created credentials for reveal modal
  const [createdCredentials, setCreatedCredentials] = useState<{
    name: string;
    appId: string;
    apiKey: string;
    webhookSecret: string;
  } | null>(null);

  // Add application form state
  const [name, setName] = useState('');
  const [callbackUrl, setCallbackUrl] = useState('');
  const [description, setDescription] = useState('');
  const [templateKeywords, setTemplateKeywords] = useState('');
  const [rateLimit, setRateLimit] = useState('120');
  const [submitting, setSubmitting] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);
  const [callbackUrlError, setCallbackUrlError] = useState<string | null>(null);
  const [rateLimitError, setRateLimitError] = useState<string | null>(null);

  // Edit / Overview modal state
  const { isOpen: isEditOpen, onOpen: onOpenEdit, onClose: onCloseEdit } = useDisclosure();
  const [editingApp, setEditingApp] = useState<Application | null>(null);
  const [editName, setEditName] = useState('');
  const [editCallbackUrl, setEditCallbackUrl] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editTemplateKeywords, setEditTemplateKeywords] = useState('');
  const [editRateLimit, setEditRateLimit] = useState('120');
  const [editIsActive, setEditIsActive] = useState(true);
  const [editSubscribedEvents, setEditSubscribedEvents] = useState<ApplicationEvent[]>([]);
  const [editNameError, setEditNameError] = useState<string | null>(null);
  const [editCallbackUrlError, setEditCallbackUrlError] = useState<string | null>(null);
  const [editRateLimitError, setEditRateLimitError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  // API Integration Code Modal state
  const [apiCodeApp, setApiCodeApp] = useState<Application | null>(null);
  const [apiCodeFlows, setApiCodeFlows] = useState<BotFlow[]>([]);

  const handleOpenApiCode = async (app: Application) => {
    setApiCodeApp(app);
    setApiCodeFlows([]);
    try {
      const res = await botFlowService.getBotFlows({ applicationId: app.appId, limit: 20 });
      setApiCodeFlows(res.items || []);
    } catch {
      // Non-blocking: modal still shows Application credentials & schema
    }
  };

  // Read-only View Details modal state (for Tenant Admin & User)
  const { isOpen: isViewOpen, onOpen: onOpenView, onClose: onCloseView } = useDisclosure();
  const [viewingApp, setViewingApp] = useState<Application | null>(null);

  const handleOpenView = (app: Application) => {
    setViewingApp(app);
    onOpenView();
  };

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
    setPage(1);
    setSearch('');
    setActiveSearch('');
    setStatusFilter(null);
  };

  // Fetch applications list & live DB stats
  const fetchApplications = useCallback(async () => {
    if (isSuperAdmin && !selectedTenantId) {
      setApplications([]);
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

      const query: Record<string, unknown> = {
        page,
        limit,
        search: activeSearch || undefined
      };

      if (statusFilter === 'active') query.isActive = true;
      if (statusFilter === 'inactive') query.isActive = false;

      const [data, stats] = await Promise.all([
        applicationService.getApplications(query),
        applicationService.getApplicationStats().catch(() => null)
      ]);
      setApplications(data.items);
      setTotalPages(data.totalPages);
      setTotalCount(data.total);
      if (stats) {
        setAppStats(stats);
        setStatsLoaded(true);
      } else {
        setStatsLoaded(false);
      }
    } catch (err: unknown) {
      if ((err as any)?.response?.status === 403) {
        window.dispatchEvent(new CustomEvent('auth:session-changed'));
        return;
      }
      const msg = getErrorMessage(err);
      setError(msg);
      toast.error('Failed to load registered applications', { description: msg });
    } finally {
      setLoading(false);
    }
  }, [isSuperAdmin, selectedTenantId, page, limit, activeSearch, statusFilter]);

  useEffect(() => {
    fetchApplications();
  }, [fetchApplications]);

  // Copy to clipboard helper
  const handleCopy = (text: string, id: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKeyId(id);
    toast.success(`${label} copied to clipboard!`);
    setTimeout(() => setCopiedKeyId(null), 2000);
  };

  // Toggle API key visibility
  const toggleKeyVisibility = (id: string) => {
    setVisibleKeys((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  // Toggle Webhook secret visibility
  const toggleSecretVisibility = (id: string) => {
    setVisibleSecrets((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  // Reset modal form & errors
  const handleCloseAdd = () => {
    setName('');
    setCallbackUrl('');
    setDescription('');
    setTemplateKeywords('');
    setRateLimit('120');
    setNameError(null);
    setCallbackUrlError(null);
    setRateLimitError(null);
    onCloseAdd();
  };

  // Handle Create Application
  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    let hasError = false;

    if (!name.trim()) {
      setNameError('Application / Service name is required.');
      hasError = true;
    } else {
      setNameError(null);
    }

    if (callbackUrl.trim() && !/^https?:\/\/.+/i.test(callbackUrl.trim())) {
      setCallbackUrlError('Please enter a valid URL (starting with http:// or https://).');
      hasError = true;
    } else {
      setCallbackUrlError(null);
    }

    const rateNum = Number(rateLimit);
    if (isNaN(rateNum) || rateNum <= 0) {
      setRateLimitError('Rate limit must be a positive number.');
      hasError = true;
    } else {
      setRateLimitError(null);
    }

    if (hasError) return;

    try {
      setSubmitting(true);
      const parsedKeywords = templateKeywords
        .split(',')
        .map((k) => k.trim().toLowerCase())
        .filter(Boolean);

      const payload: CreateApplicationPayload = {
        name: name.trim(),
        callbackUrl: callbackUrl.trim() || undefined,
        description: description.trim() || undefined,
        templateKeywords: parsedKeywords,
        rateLimitPerMinute: Number(rateLimit) || 120,
        subscribedEvents: [
          'messages.sent',
          'messages.delivered',
          'messages.read',
          'messages.failed'
        ]
      };

      const created = await applicationService.createApplication(payload);
      toast.success(`Application "${created.name}" created successfully!`);

      // Store credentials to reveal once
      setCreatedCredentials({
        name: created.name,
        appId: created.appId,
        apiKey: created.apiKey,
        webhookSecret: created.webhookSecret
      });

      // Reset form
      handleCloseAdd();
      onOpenKeyModal();

      fetchApplications();
    } catch (err: unknown) {
      const msg = getErrorMessage(err);
      toast.error('Failed to create application', { description: msg });

      // Highlight the exact invalid field in the modal with red border & red helper text
      const fieldErrors = getApiFieldErrors(err);
      if (fieldErrors['name']) setNameError(fieldErrors['name']);
      if (fieldErrors['callbackUrl']) setCallbackUrlError(fieldErrors['callbackUrl']);
      if (fieldErrors['rateLimitPerMinute'] || fieldErrors['rateLimit']) {
        setRateLimitError(fieldErrors['rateLimitPerMinute'] || fieldErrors['rateLimit']);
      }
    } finally {
      setSubmitting(false);
    }
  };

  // Open Edit & Overview modal
  const handleOpenEdit = (app: Application) => {
    setEditingApp(app);
    setEditName(app.name);
    setEditCallbackUrl(app.callbackUrl || '');
    setEditDescription(app.description || '');
    setEditTemplateKeywords((app.templateKeywords || []).join(', '));
    setEditRateLimit(String(app.rateLimitPerMinute || 120));
    setEditIsActive(app.isActive);
    setEditSubscribedEvents(app.subscribedEvents || []);
    setEditNameError(null);
    setEditCallbackUrlError(null);
    setEditRateLimitError(null);
    onOpenEdit();
  };

  // Save Edit Application
  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingApp) return;

    let hasError = false;
    if (!editName.trim()) {
      setEditNameError('Application / Service name is required.');
      hasError = true;
    } else {
      setEditNameError(null);
    }

    if (editCallbackUrl.trim() && !/^https?:\/\/.+/i.test(editCallbackUrl.trim())) {
      setEditCallbackUrlError('Please enter a valid URL (starting with http:// or https://).');
      hasError = true;
    } else {
      setEditCallbackUrlError(null);
    }

    const rateNum = Number(editRateLimit);
    if (isNaN(rateNum) || rateNum < 10 || rateNum > 10000) {
      setEditRateLimitError('Rate limit must be between 10 and 10,000 req/min.');
      hasError = true;
    } else {
      setEditRateLimitError(null);
    }

    if (hasError) return;

    try {
      setSavingEdit(true);
      const parsedEditKeywords = editTemplateKeywords
        .split(',')
        .map((k) => k.trim().toLowerCase())
        .filter(Boolean);

      const payload: UpdateApplicationPayload = {
        name: editName.trim(),
        callbackUrl: editCallbackUrl.trim() || undefined,
        description: editDescription.trim() || undefined,
        templateKeywords: parsedEditKeywords,
        rateLimitPerMinute: Number(editRateLimit) || 120,
        isActive: editIsActive,
        subscribedEvents: editSubscribedEvents
      };

      const updated = await applicationService.updateApplication(editingApp._id, payload);
      toast.success(`Application "${updated.name}" updated successfully!`);
      onCloseEdit();
      fetchApplications();
    } catch (err: unknown) {
      const msg = getErrorMessage(err);
      toast.error('Failed to update application', { description: msg });

      const fieldErrors = getApiFieldErrors(err);
      if (fieldErrors['name']) setEditNameError(fieldErrors['name']);
      if (fieldErrors['callbackUrl']) setEditCallbackUrlError(fieldErrors['callbackUrl']);
      if (fieldErrors['rateLimitPerMinute'] || fieldErrors['rateLimit']) {
        setEditRateLimitError(fieldErrors['rateLimitPerMinute'] || fieldErrors['rateLimit']);
      }
    } finally {
      setSavingEdit(false);
    }
  };

  // Handle Webhook Ping Test
  const handlePingTest = async (app: Application) => {
    if (!app.callbackUrl) {
      toast.warning('No callback URL configured for this application to test.');
      return;
    }

    try {
      setPingingId(app._id);
      const res = await applicationService.pingTest(app._id);

      if (res.success) {
        Swal.fire({
          title: 'Webhook Ping Succeeded!',
          html: `
            <div style="text-align: left; font-size: 13px; line-height: 1.6;">
              <p><strong>URL Tested:</strong> <code style="word-break: break-all;">${res.testedUrl}</code></p>
              <p><strong>Status:</strong> <span style="color: var(--success); font-weight: 600;">HTTP ${res.statusCode} OK</span></p>
              <p><strong>Latency:</strong> ${res.latencyMs} ms</p>
              <p style="color: var(--text-muted); margin-top: 8px;">HMAC signature (<code>X-Hub-Signature-256</code>) was successfully transmitted and accepted.</p>
            </div>
          `,
          icon: 'success',
          confirmButtonColor: 'var(--primary)',
          background: 'var(--bg-surface)',
          color: 'var(--text-primary)'
        });
      } else {
        Swal.fire({
          title: 'Webhook Ping Failed',
          html: `
            <div style="text-align: left; font-size: 13px; line-height: 1.6;">
              <p><strong>URL Tested:</strong> <code style="word-break: break-all;">${res.testedUrl}</code></p>
              <p><strong>Error:</strong> <span style="color: var(--danger); font-weight: 600;">${res.message}</span></p>
              <p><strong>Latency:</strong> ${res.latencyMs} ms</p>
              <p style="color: var(--text-muted); margin-top: 8px;">Please verify your endpoint is reachable over public HTTPS and returns HTTP 200.</p>
            </div>
          `,
          icon: 'error',
          confirmButtonColor: 'var(--primary)',
          background: 'var(--bg-surface)',
          color: 'var(--text-primary)'
        });
      }

      fetchApplications();
    } catch (err: unknown) {
      const msg = getErrorMessage(err);
      toast.error('Ping test failed', { description: msg });
    } finally {
      setPingingId(null);
    }
  };

  // 1-Click Toggle Active / Inactive Status with SweetAlert2 Confirmation
  const handleToggleAppStatus = async (app: Application) => {
    const isActivating = !app.isActive;

    const result = await Swal.fire({
      title: isActivating ? 'Activate Application?' : 'Deactivate Application?',
      text: isActivating
        ? `Are you sure you want to activate "${app.name}"? API message dispatches will resume and team members can be assigned.`
        : `Are you sure you want to deactivate "${app.name}"? API message dispatches will immediately be blocked and team members cannot be assigned.`,
      icon: isActivating ? 'question' : 'warning',
      showCancelButton: true,
      confirmButtonColor: isActivating ? 'var(--success)' : 'var(--danger)',
      cancelButtonColor: 'var(--neutral)',
      confirmButtonText: isActivating ? 'Yes, Activate' : 'Yes, Deactivate',
      cancelButtonText: 'Cancel',
      background: 'var(--bg-surface)',
      color: 'var(--text-primary)'
    });

    if (result.isConfirmed) {
      try {
        await applicationService.updateApplication(app._id, { isActive: isActivating });
        toast.success(`Application "${app.name}" is now ${isActivating ? 'Active' : 'Disabled'}.`);
        fetchApplications();
      } catch (err: unknown) {
        const msg = getErrorMessage(err);
        toast.error('Failed to update application status', { description: msg });
      }
    }
  };

  // Handle Regenerate API Key
  const handleRegenerateKey = async (app: Application) => {
    const result = await Swal.fire({
      title: 'Regenerate API Key?',
      text: `Any external service currently using the existing key for "${app.name}" will immediately be rejected!`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: 'var(--danger)',
      cancelButtonColor: 'var(--neutral)',
      confirmButtonText: 'Yes, Regenerate Key',
      cancelButtonText: 'Cancel',
      background: 'var(--bg-surface)',
      color: 'var(--text-primary)'
    });

    if (result.isConfirmed) {
      try {
        const { apiKey } = await applicationService.regenerateApiKey(app._id);
        toast.success('New API key generated successfully!');
        setCreatedCredentials({
          name: app.name,
          appId: app.appId,
          apiKey,
          webhookSecret: app.webhookSecret
        });
        onOpenKeyModal();
        fetchApplications();
      } catch (err: unknown) {
        toast.error('Failed to regenerate key', { description: getErrorMessage(err) });
      }
    }
  };

  // Handle Delete Application
  const handleDelete = async (app: Application) => {
    const result = await Swal.fire({
      title: 'Delete Application?',
      text: `Are you sure you want to remove "${app.name}"? API access will be permanently revoked.`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: 'var(--danger)',
      cancelButtonColor: 'var(--neutral)',
      confirmButtonText: 'Yes, Delete',
      cancelButtonText: 'Cancel',
      background: 'var(--bg-surface)',
      color: 'var(--text-primary)'
    });

    if (result.isConfirmed) {
      try {
        await applicationService.deleteApplication(app._id);
        toast.success(`Application "${app.name}" removed.`);
        fetchApplications();
      } catch (err: unknown) {
        toast.error('Failed to delete application', { description: getErrorMessage(err) });
      }
    }
  };

  // Status Filter Options (No redundant "All" items; clearing resets filter)
  const statusOptions = useMemo(
    () => [
      { label: 'Active', value: 'active' },
      { label: 'Inactive', value: 'inactive' }
    ],
    []
  );

  // Live DB summary stats (show 'N/A' if stats failed to load)
  const totalStat = statsLoaded ? appStats.total : 'N/A';
  const activeCount = statsLoaded ? appStats.active : 'N/A';
  const verifiedCount = statsLoaded ? appStats.verified : 'N/A';
  const inactiveCount = statsLoaded ? appStats.inactive : 'N/A';

  // Check if any filter or search is active
  const isFiltering = Boolean(activeSearch || statusFilter);

  const getEmptyStateDescription = () => {
    if (activeSearch && statusFilter) {
      const statusLabel = statusFilter === 'active' ? 'Active' : 'Inactive';
      return `No applications found with status "${statusLabel}" matching "${activeSearch}". Try clearing your filters.`;
    }
    if (statusFilter) {
      const statusLabel = statusFilter === 'active' ? 'Active' : 'Inactive';
      return `There are currently no applications with status "${statusLabel}". Try clearing your status filter.`;
    }
    if (activeSearch) {
      return `No applications match your search term "${activeSearch}". Try searching with a different name or ID.`;
    }
    return 'Generate your first API key to connect Lead Engine CRM, ERP, or custom webhooks.';
  };

  const handleResetFilters = () => {
    setSearch('');
    setActiveSearch('');
    setStatusFilter(null);
    setPage(1);
  };

  return (
    <div className="page-container" style={{ maxWidth: '1440px' }}>
      {/* High-UI Header with Outline Button */}
      <PageHeader
        title="Applications & Webhook Hub"
        description={
          isSuperAdmin && activeTenant
            ? `Managing developer API keys & webhooks inside workspace "${activeTenant.name}" (${activeTenant.keyword}).`
            : 'Provision live developer API keys, register external services, and verify real-time webhook endpoints.'
        }
        actions={
          canManageApps && (!isSuperAdmin || Boolean(selectedTenantId)) ? (
            <Button
              variant="outline"
              onClick={onOpenAdd}
              icon={<Plus size={16} />}
            >
              Register Application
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
              Applications are scoped to each tenant's dedicated database. Select a workspace above.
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
            description="Choose a tenant from the workspace selector above to view, register, or test its applications."
            icon={<Building2 size={32} style={{ color: 'var(--primary)' }} />}
          />
        </div>
      ) : (
        <>
      {/* Analytics Stat Cards - Slim & Compact for Data Density */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: '12px',
          marginBottom: '16px'
        }}
      >
        <StatCard
          compact
          title="Total Registered Apps"
          value={totalStat}
          icon={<Key size={18} />}
        />
        <StatCard
          compact
          title="Active Integrations"
          value={activeCount}
          icon={<Radio size={18} style={{ color: 'var(--success)' }} />}
        />
        <StatCard
          compact
          title="Webhooks Verified"
          value={verifiedCount}
          icon={<ShieldCheck size={18} style={{ color: 'var(--primary)' }} />}
        />
        <StatCard
          compact
          title="Inactive"
          value={inactiveCount}
          icon={<Power size={18} style={{ color: 'var(--danger)' }} />}
        />
      </div>

      {/* Filter and Search Bar with Clean Translucent Glass */}
      <div
        style={{
          padding: '12px 16px',
          marginBottom: '16px',
          display: 'flex',
          gap: '14px',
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
        <div style={{ flex: '1 1 280px' }}>
          <Input
            placeholder="Search by application name, ID, or callback URL... (Press Enter)"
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
                    style={{
                      width: '22px',
                      height: '22px',
                      padding: '2px',
                      color: 'var(--text-muted)'
                    }}
                  >
                    <X size={14} />
                  </button>
                )}
                <button
                  type="button"
                  className="btn-icon"
                  onClick={handleTriggerSearch}
                  title="Search (or press Enter)"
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
        <div style={{ flex: '1 1 200px', minWidth: '160px' }}>
          <Dropdown
            options={statusOptions}
            value={statusFilter}
            onChange={(val) => {
              setStatusFilter(val);
              setPage(1);
            }}
            placeholder="Filter by status"
          />
        </div>
      </div>

      {/* Main Table Content */}
      <div
        className="card"
        style={{
          backgroundColor: 'var(--bg-surface)',
          border: '1px solid var(--border)',
          borderRadius: '12px',
          overflow: 'hidden',
          boxShadow: 'var(--card-shadow)',
          backdropFilter: 'blur(12px)'
        }}
      >
        {loading ? (
          <div style={{ padding: '28px' }}>
            <Skeleton count={5} height={52} />
          </div>
        ) : error ? (
          <div style={{ padding: '48px', textAlign: 'center' }}>
            <p style={{ color: 'var(--danger)', marginBottom: '18px', fontWeight: 500 }}>{error}</p>
            <Button variant="outline" onClick={fetchApplications}>
              Try Again
            </Button>
          </div>
        ) : applications.length === 0 ? (
          <EmptyState
            title={isFiltering ? 'No Matching Applications Found' : 'No applications registered yet'}
            description={getEmptyStateDescription()}
            actionText={isFiltering ? 'Clear Filters' : canManageApps ? 'Register Application' : undefined}
            onAction={isFiltering ? handleResetFilters : canManageApps ? onOpenAdd : undefined}
            actionVariant={isFiltering ? 'outline' : 'primary'}
            icon={
              isFiltering ? (
                <FilterX size={32} style={{ color: 'var(--text-muted)' }} />
              ) : (
                <Sparkles size={32} style={{ color: 'var(--primary)' }} />
              )
            }
          />
        ) : (
          <div className="table-responsive">
            <table className="table">
              <thead>
                <tr>
                  <th>Application</th>
                  <th>API Live Key</th>
                  <th>Callback Webhook</th>
                  <th>Ping Status</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {applications.map((app) => {
                  const isKeyVisible = visibleKeys[app._id];
                  const isSecretVisible = visibleSecrets[app._id];
                  const isPinging = pingingId === app._id;

                  return (
                    <tr key={app._id} style={{ transition: 'background-color 0.15s ease' }}>
                      <td>
                        <div style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '14px' }}>
                          {app.name}
                        </div>
                        <div
                          style={{
                            fontSize: '11px',
                            color: 'var(--text-muted)',
                            fontFamily: 'monospace',
                            marginTop: '2px',
                            letterSpacing: '0.02em'
                          }}
                        >
                          {app.appId}
                        </div>
                      </td>

                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span
                            style={{
                              fontFamily: 'monospace',
                              fontSize: '12.5px',
                              padding: '4px 10px',
                              backgroundColor: 'var(--table-header-bg)',
                              borderRadius: '6px',
                              border: '1px solid var(--border)',
                              color: 'var(--text-primary)',
                              letterSpacing: '0.04em'
                            }}
                          >
                            {isKeyVisible
                              ? app.apiKey
                              : `${app.apiKey.slice(0, 12)}••••••••••••••••`}
                          </span>

                          <button
                            className="btn-icon"
                            onClick={() => toggleKeyVisibility(app._id)}
                            title={isKeyVisible ? 'Hide Key' : 'Reveal Key'}
                          >
                            {isKeyVisible ? <EyeOff size={14} /> : <Eye size={14} />}
                          </button>

                          <button
                            className="btn-icon"
                            onClick={() => handleCopy(app.apiKey, app._id, 'API Key')}
                            title="Copy API Key"
                          >
                            {copiedKeyId === app._id ? (
                              <Check size={14} style={{ color: 'var(--success)' }} />
                            ) : (
                              <Copy size={14} />
                            )}
                          </button>
                        </div>
                      </td>

                      <td>
                        {app.callbackUrl ? (
                          <div
                            style={{
                              fontSize: '12.5px',
                              fontFamily: 'monospace',
                              color: 'var(--text-primary)',
                              maxWidth: '280px',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap'
                            }}
                            title={app.callbackUrl}
                          >
                            {app.callbackUrl}
                          </div>
                        ) : (
                          <span style={{ fontSize: '12px', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                            None configured
                          </span>
                        )}

                        {/* Webhook HMAC Secret (X-Hub-Signature-256) */}
                        {app.webhookSecret && (
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '6px',
                              marginTop: '4px'
                            }}
                          >
                            <span
                              style={{
                                fontSize: '11px',
                                color: 'var(--text-muted)',
                                fontFamily: 'monospace',
                                backgroundColor: 'var(--table-header-bg)',
                                padding: '2px 7px',
                                borderRadius: '4px',
                                border: '1px solid var(--border)',
                                letterSpacing: '0.02em'
                              }}
                            >
                              {isSecretVisible
                                ? app.webhookSecret
                                : `${app.webhookSecret.slice(0, 10)}••••••••••••`}
                            </span>

                            <button
                              className="btn-icon"
                              style={{ padding: '2px', width: '22px', height: '22px' }}
                              onClick={() => toggleSecretVisibility(app._id)}
                              title={isSecretVisible ? 'Hide Secret' : 'Reveal Secret'}
                            >
                              {isSecretVisible ? <EyeOff size={12} /> : <Eye size={12} />}
                            </button>

                            <button
                              className="btn-icon"
                              style={{ padding: '2px', width: '22px', height: '22px' }}
                              onClick={() => handleCopy(app.webhookSecret, `${app._id}_sec`, 'Webhook Secret')}
                              title="Copy Webhook Secret"
                            >
                              {copiedKeyId === `${app._id}_sec` ? (
                                <Check size={12} style={{ color: 'var(--success)' }} />
                              ) : (
                                <Copy size={12} />
                              )}
                            </button>
                          </div>
                        )}
                      </td>

                      <td>
                        {app.lastPingStatus === 'success' ? (
                          <Badge variant="success" dot>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                              <CheckCircle2 size={12} /> Verified
                            </span>
                          </Badge>
                        ) : app.lastPingStatus === 'failed' ? (
                          <Badge variant="danger" dot>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                              <XCircle size={12} /> Unreachable
                            </span>
                          </Badge>
                        ) : (
                          <Badge variant="neutral" dot>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                              <Clock size={12} /> Untested
                            </span>
                          </Badge>
                        )}
                      </td>

                      <td>
                        {canManageApps ? (
                          <button
                            type="button"
                            onClick={() => handleToggleAppStatus(app)}
                            title={`Click to ${app.isActive ? 'Deactivate' : 'Activate'}`}
                            style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer' }}
                          >
                            {app.isActive ? (
                              <Badge variant="success">Active</Badge>
                            ) : (
                              <Badge variant="neutral">Disabled</Badge>
                            )}
                          </button>
                        ) : (
                          app.isActive ? (
                            <Badge variant="success">Active</Badge>
                          ) : (
                            <Badge variant="neutral">Disabled</Badge>
                          )
                        )}
                      </td>

                      <td style={{ textAlign: 'right' }}>
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'flex-end',
                            gap: '8px'
                          }}
                        >
                          {/* High-UI Outline Transparent Ping Test Button */}
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handlePingTest(app)}
                            disabled={!app.callbackUrl || isPinging}
                            icon={
                              isPinging ? (
                                <RefreshCw size={13} className="animate-spin" />
                              ) : (
                                <Send size={13} />
                              )
                            }
                            title="Send instant HMAC test webhook"
                          >
                            {isPinging ? 'Pinging...' : 'Ping Test'}
                          </Button>

                          <button
                            className="btn-icon"
                            onClick={() => handleOpenApiCode(app)}
                            title="API Integration Code & Bot Webhook Docs"
                            style={{ color: 'var(--primary)' }}
                          >
                            <Code2 size={15} />
                          </button>

                          {canManageApps ? (
                            <>
                              <button
                                className="btn-icon"
                                onClick={() => handleOpenEdit(app)}
                                title="Edit & Credentials Overview"
                              >
                                <Pencil size={15} />
                              </button>

                              <button
                                className="btn-icon"
                                onClick={() => handleToggleAppStatus(app)}
                                title={app.isActive ? 'Deactivate Application' : 'Activate Application'}
                                style={{ color: app.isActive ? 'var(--warning)' : 'var(--success)' }}
                              >
                                <Power size={15} />
                              </button>

                              <button
                                className="btn-icon"
                                onClick={() => handleRegenerateKey(app)}
                                title="Regenerate API Key"
                              >
                                <RefreshCw size={15} />
                              </button>

                              {canDeleteApps && (
                                <button
                                  className="btn-icon"
                                  onClick={() => handleDelete(app)}
                                  title="Delete Application"
                                  style={{ color: 'var(--danger)' }}
                                >
                                  <Trash2 size={15} />
                                </button>
                              )}
                            </>
                          ) : (
                            <button
                              className="btn-icon"
                              onClick={() => handleOpenView(app)}
                              title="View Application Details"
                              style={{ color: 'var(--primary)' }}
                            >
                              <Eye size={16} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Footer */}
        {!loading && applications.length > 0 && (
          <div
            style={{
              padding: '12px 20px',
              borderTop: '1px solid var(--border)',
              backgroundColor: 'var(--table-header-bg)'
            }}
          >
            <Pagination
              page={page}
              totalPages={totalPages}
              total={totalCount}
              limit={limit}
              onPageChange={setPage}
              onLimitChange={(newLimit) => {
                setLimit(newLimit);
                setPage(1);
              }}
            />
          </div>
        )}
      </div>

      {/* Register Application Modal */}
      <Modal
        isOpen={isAddOpen}
        onClose={handleCloseAdd}
        title="Register New External Application"
      >
        <form onSubmit={handleCreate} noValidate>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
            <Input
              label="Application / Service Name"
              placeholder="e.g. TTM Matrimony Service or ERP Admissions"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (nameError) setNameError(null);
              }}
              error={nameError || undefined}
              required
            />

            <Input
              label="Callback Webhook URL (Optional)"
              placeholder="https://crm.yourcompany.com/api/whatsapp-webhook"
              value={callbackUrl}
              onChange={(e) => {
                setCallbackUrl(e.target.value);
                if (callbackUrlError) setCallbackUrlError(null);
              }}
              error={callbackUrlError || undefined}
              helperText="Target URL where delivery receipts and incoming replies will be dispatched."
            />

            <Input
              label="Description (Optional)"
              placeholder="Brief note about what system connects here"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />

            <Input
              label="Template Keywords (Optional)"
              placeholder="e.g. matrimony, wedding, biodata (comma separated)"
              value={templateKeywords}
              onChange={(e) => setTemplateKeywords(e.target.value)}
              helperText="Meta approved templates matching these keywords will be linked to this application automatically."
            />

            <Input
              label="Rate Limit (Requests / Minute)"
              type="number"
              value={rateLimit}
              onChange={(e) => {
                setRateLimit(e.target.value);
                if (rateLimitError) setRateLimitError(null);
              }}
              error={rateLimitError || undefined}
              helperText="Burst throttle protection for this API key (default: 120)."
            />

            <div
              style={{
                display: 'flex',
                justifyContent: 'flex-end',
                gap: '12px',
                marginTop: '14px'
              }}
            >
              <Button variant="secondary" onClick={handleCloseAdd} type="button">
                Cancel
              </Button>
              <Button variant="primary" type="submit" loading={submitting}>
                Generate Keys & Register
              </Button>
            </div>
          </div>
        </form>
      </Modal>

      {/* Reveal Credentials Modal (One-time Display) */}
      <Modal
        isOpen={isKeyModalOpen}
        onClose={onCloseKeyModal}
        title="Application Credentials Generated"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          <div
            style={{
              padding: '14px 18px',
              backgroundColor: 'var(--primary-light)',
              borderRadius: '8px',
              border: '1px solid var(--primary-border)',
              fontSize: '13px',
              color: 'var(--text-primary)',
              lineHeight: 1.5
            }}
          >
            Please copy these credentials now. Keep your <strong>API Key</strong> and <strong>Webhook Secret</strong> confidential.
          </div>

          <div>
            <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)' }}>
              Application ID
            </label>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '10px 14px',
                backgroundColor: 'var(--table-header-bg)',
                borderRadius: '8px',
                border: '1px solid var(--border)',
                marginTop: '6px',
                fontFamily: 'monospace',
                fontSize: '13px'
              }}
            >
              <span>{createdCredentials?.appId}</span>
              <button
                className="btn-icon"
                onClick={() =>
                  createdCredentials &&
                  handleCopy(createdCredentials.appId, 'appId', 'App ID')
                }
              >
                <Copy size={15} />
              </button>
            </div>
          </div>

          <div>
            <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)' }}>
              Live API Key (Bearer Header: Authorization)
            </label>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '10px 14px',
                backgroundColor: 'var(--table-header-bg)',
                borderRadius: '8px',
                border: '1px solid var(--border)',
                marginTop: '6px',
                fontFamily: 'monospace',
                fontSize: '13px',
                wordBreak: 'break-all'
              }}
            >
              <span>{createdCredentials?.apiKey}</span>
              <button
                className="btn-icon"
                onClick={() =>
                  createdCredentials &&
                  handleCopy(createdCredentials.apiKey, 'apiKey', 'API Key')
                }
              >
                <Copy size={15} />
              </button>
            </div>
          </div>

          <div>
            <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)' }}>
              Webhook HMAC Secret (X-Hub-Signature-256)
            </label>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '10px 14px',
                backgroundColor: 'var(--table-header-bg)',
                borderRadius: '8px',
                border: '1px solid var(--border)',
                marginTop: '6px',
                fontFamily: 'monospace',
                fontSize: '13px',
                wordBreak: 'break-all'
              }}
            >
              <span>{createdCredentials?.webhookSecret}</span>
              <button
                className="btn-icon"
                onClick={() =>
                  createdCredentials &&
                  handleCopy(createdCredentials.webhookSecret, 'secret', 'Webhook Secret')
                }
              >
                <Copy size={15} />
              </button>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '10px' }}>
            <Button variant="outline" onClick={onCloseKeyModal}>
              Done & Secured
            </Button>
          </div>
        </div>
      </Modal>

      {/* Edit Application & Credentials Overview Modal */}
      <Modal
        isOpen={isEditOpen}
        onClose={onCloseEdit}
        title="Application Overview & Configuration"
      >
        {editingApp && (
          <form onSubmit={handleSaveEdit} noValidate>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
              {/* Credentials Reference Card (Always Accessible) */}
              <div
                style={{
                  padding: '14px 16px',
                  backgroundColor: 'var(--table-header-bg)',
                  border: '1px solid var(--border)',
                  borderRadius: '8px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                    Application ID
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <code style={{ fontSize: '12px', color: 'var(--text-primary)' }}>{editingApp.appId}</code>
                    <button
                      type="button"
                      className="btn-icon"
                      style={{ padding: '2px', width: '20px', height: '20px' }}
                      onClick={() => handleCopy(editingApp.appId, 'edit-appid', 'App ID')}
                      title="Copy App ID"
                    >
                      {copiedKeyId === 'edit-appid' ? <Check size={12} style={{ color: 'var(--success)' }} /> : <Copy size={12} />}
                    </button>
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                    Live API Key
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <code style={{ fontSize: '12px', color: 'var(--text-primary)' }}>
                      {editingApp.apiKey.slice(0, 10)}••••••••••••
                    </code>
                    <button
                      type="button"
                      className="btn-icon"
                      style={{ padding: '2px', width: '20px', height: '20px' }}
                      onClick={() => handleCopy(editingApp.apiKey, 'edit-apikey', 'API Key')}
                      title="Copy API Key"
                    >
                      {copiedKeyId === 'edit-apikey' ? <Check size={12} style={{ color: 'var(--success)' }} /> : <Copy size={12} />}
                    </button>
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                    Webhook HMAC Secret
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <code style={{ fontSize: '12px', color: 'var(--text-primary)' }}>
                      {editingApp.webhookSecret.slice(0, 10)}••••••••••••
                    </code>
                    <button
                      type="button"
                      className="btn-icon"
                      style={{ padding: '2px', width: '20px', height: '20px' }}
                      onClick={() => handleCopy(editingApp.webhookSecret, 'edit-whsec', 'Webhook Secret')}
                      title="Copy Webhook Secret"
                    >
                      {copiedKeyId === 'edit-whsec' ? <Check size={12} style={{ color: 'var(--success)' }} /> : <Copy size={12} />}
                    </button>
                  </div>
                </div>
              </div>

              {/* Editable Fields */}
              <Input
                label="Application / Service Name"
                value={editName}
                onChange={(e) => {
                  setEditName(e.target.value);
                  if (editNameError) setEditNameError(null);
                }}
                error={editNameError || undefined}
                required
              />

              <Input
                label="Callback Webhook URL"
                value={editCallbackUrl}
                onChange={(e) => {
                  setEditCallbackUrl(e.target.value);
                  if (editCallbackUrlError) setEditCallbackUrlError(null);
                }}
                error={editCallbackUrlError || undefined}
                placeholder="https://crm.yourcompany.com/api/whatsapp-webhook"
                helperText="Target URL where delivery receipts and incoming replies will be dispatched."
              />

              <Input
                label="Description"
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                placeholder="Brief note about what system connects here"
              />

              <Input
                label="Template Keywords"
                value={editTemplateKeywords}
                onChange={(e) => setEditTemplateKeywords(e.target.value)}
                placeholder="e.g. matrimony, wedding, biodata (comma separated)"
                helperText="Meta approved templates matching these keywords link to this application automatically."
              />

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', alignItems: 'flex-start' }}>
                <Input
                  label="Rate Limit (req/min)"
                  type="number"
                  value={editRateLimit}
                  onChange={(e) => {
                    setEditRateLimit(e.target.value);
                    if (editRateLimitError) setEditRateLimitError(null);
                  }}
                  error={editRateLimitError || undefined}
                  helperText="Default: 120 (Max 10,000)"
                />

                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <label className="input-label">Integration Status</label>
                  <label
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px',
                      cursor: 'pointer',
                      padding: '8px 12px',
                      backgroundColor: 'var(--input-bg)',
                      border: '1px solid var(--border)',
                      borderRadius: '6px',
                      height: '40px',
                      boxSizing: 'border-box'
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={editIsActive}
                      onChange={(e) => setEditIsActive(e.target.checked)}
                      style={{ cursor: 'pointer', accentColor: 'var(--primary)' }}
                    />
                    <span style={{ fontSize: '13px', fontWeight: 500, color: 'var(--text-primary)' }}>
                      {editIsActive ? 'Active (Allow API Dispatch)' : 'Disabled (Block Dispatch)'}
                    </span>
                  </label>
                </div>
              </div>

              {/* Subscribed Events Selector */}
              <div>
                <label className="input-label" style={{ marginBottom: '8px', display: 'block' }}>
                  Subscribed Webhook Events
                </label>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  {[
                    { id: 'messages.sent', label: 'messages.sent' },
                    { id: 'messages.delivered', label: 'messages.delivered' },
                    { id: 'messages.read', label: 'messages.read' },
                    { id: 'messages.failed', label: 'messages.failed' },
                    { id: 'bot.reply', label: 'bot.reply' }
                  ].map((evt) => {
                    const isChecked = editSubscribedEvents.includes(evt.id as ApplicationEvent);
                    return (
                      <label
                        key={evt.id}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          padding: '6px 10px',
                          borderRadius: '6px',
                          border: `1px solid ${isChecked ? 'var(--primary)' : 'var(--border)'}`,
                          backgroundColor: isChecked ? 'var(--primary-light)' : 'var(--bg-surface)',
                          color: isChecked ? 'var(--primary)' : 'var(--text-primary)',
                          cursor: 'pointer',
                          fontSize: '12px',
                          fontFamily: 'monospace'
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setEditSubscribedEvents([...editSubscribedEvents, evt.id as ApplicationEvent]);
                            } else {
                              setEditSubscribedEvents(editSubscribedEvents.filter((ev) => ev !== evt.id));
                            }
                          }}
                          style={{ accentColor: 'var(--primary)' }}
                        />
                        {evt.label}
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Action Buttons */}
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'flex-end',
                  gap: '12px',
                  marginTop: '10px'
                }}
              >
                <Button variant="secondary" onClick={onCloseEdit} type="button">
                  Cancel
                </Button>
                <Button variant="primary" type="submit" loading={savingEdit}>
                  Save Changes
                </Button>
              </div>
            </div>
          </form>
        )}
      </Modal>

      {/* View Application Details Modal (for Tenant Admin & User) */}
      <Modal
        isOpen={isViewOpen}
        onClose={onCloseView}
        title={viewingApp ? `Application: ${viewingApp.name}` : 'Application Details'}
        size="lg"
      >
        {viewingApp && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '14px 16px',
                backgroundColor: 'var(--table-header-bg)',
                borderRadius: '8px',
                border: '1px solid var(--border)'
              }}
            >
              <div>
                <div style={{ fontSize: '15px', fontWeight: 700, color: 'var(--text-primary)' }}>{viewingApp.name}</div>
                <div style={{ fontSize: '12px', color: 'var(--text-muted)', fontFamily: 'monospace', marginTop: '2px' }}>
                  {viewingApp.appId}
                </div>
              </div>
              <Badge variant={viewingApp.isActive ? 'success' : 'neutral'}>
                {viewingApp.isActive ? 'Active' : 'Disabled'}
              </Badge>
            </div>

            {/* API Live Key */}
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '4px' }}>
                API LIVE KEY
              </label>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '10px 12px',
                  backgroundColor: 'var(--table-header-bg)',
                  border: '1px solid var(--border)',
                  borderRadius: '8px',
                  fontFamily: 'monospace',
                  fontSize: '13px'
                }}
              >
                <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {visibleKeys[viewingApp._id] ? viewingApp.apiKey : `${viewingApp.apiKey.slice(0, 12)}••••••••••••••••••••`}
                </span>
                <button
                  type="button"
                  className="btn-icon"
                  onClick={() => toggleKeyVisibility(viewingApp._id)}
                  title="Toggle visibility"
                  style={{ width: '26px', height: '26px' }}
                >
                  {visibleKeys[viewingApp._id] ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
                <button
                  type="button"
                  className="btn-icon"
                  onClick={() => handleCopy(viewingApp.apiKey, `view-key-${viewingApp._id}`, 'API Key')}
                  title="Copy API key"
                  style={{ width: '26px', height: '26px' }}
                >
                  {copiedKeyId === `view-key-${viewingApp._id}` ? <Check size={14} style={{ color: 'var(--success)' }} /> : <Copy size={14} />}
                </button>
              </div>
            </div>

            {/* Webhook Callback URL */}
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '4px' }}>
                CALLBACK WEBHOOK URL
              </label>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '10px 12px',
                  backgroundColor: 'var(--table-header-bg)',
                  border: '1px solid var(--border)',
                  borderRadius: '8px',
                  fontSize: '13px'
                }}
              >
                <span
                  style={{
                    flex: 1,
                    fontFamily: viewingApp.callbackUrl ? 'monospace' : 'inherit',
                    color: viewingApp.callbackUrl ? 'var(--text-primary)' : 'var(--text-muted)'
                  }}
                >
                  {viewingApp.callbackUrl || 'No callback URL configured'}
                </span>
                {viewingApp.callbackUrl && (
                  <button
                    type="button"
                    className="btn-icon"
                    onClick={() => handleCopy(viewingApp.callbackUrl!, `view-url-${viewingApp._id}`, 'Callback URL')}
                    title="Copy URL"
                    style={{ width: '26px', height: '26px' }}
                  >
                    {copiedKeyId === `view-url-${viewingApp._id}` ? <Check size={14} style={{ color: 'var(--success)' }} /> : <Copy size={14} />}
                  </button>
                )}
              </div>
            </div>

            {/* Template Keywords */}
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '6px' }}>
                LINKED TEMPLATE KEYWORDS
              </label>
              {viewingApp.templateKeywords && viewingApp.templateKeywords.length > 0 ? (
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  {viewingApp.templateKeywords.map((kw, idx) => (
                    <Badge key={idx} variant="info" style={{ fontSize: '12px', padding: '3px 8px' }}>
                      #{kw}
                    </Badge>
                  ))}
                </div>
              ) : (
                <div style={{ fontSize: '12.5px', color: 'var(--text-muted)' }}>None defined (assigned to common templates)</div>
              )}
            </div>

            {/* Rate limit & Ping */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                paddingTop: '10px',
                borderTop: '1px solid var(--border)',
                flexWrap: 'wrap',
                gap: '10px'
              }}
            >
              <div style={{ fontSize: '12.5px', color: 'var(--text-muted)' }}>
                Rate Limit: <strong style={{ color: 'var(--text-primary)' }}>{viewingApp.rateLimitPerMinute ?? 'N/A'} req/m</strong>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => handlePingTest(viewingApp)}
                disabled={!viewingApp.callbackUrl || pingingId === viewingApp._id}
                icon={pingingId === viewingApp._id ? <RefreshCw size={13} className="animate-spin" /> : <Send size={13} />}
              >
                {pingingId === viewingApp._id ? 'Pinging...' : 'Test Webhook Ping'}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Developer API & Live Bot Integration Modal */}
      <ApiIntegrationModal
        isOpen={Boolean(apiCodeApp)}
        onClose={() => {
          setApiCodeApp(null);
          setApiCodeFlows([]);
        }}
        application={apiCodeApp}
        availableFlows={apiCodeFlows}
      />
        </>
      )}
    </div>
  );
};
