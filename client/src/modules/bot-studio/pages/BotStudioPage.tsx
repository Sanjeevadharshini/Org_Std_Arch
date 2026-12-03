import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  Plus,
  Trash2,
  Search,
  X,
  FilterX,
  Sparkles,
  Pencil,
  Power,
  MessageSquareCode,
  Layers,
  GitFork,
  Building2,
  Code2
  // Smartphone 
} from 'lucide-react';
import { toast } from 'sonner';
import Swal from 'sweetalert2';

import { botFlowService } from '../../../services/bot-flow.service';
import { applicationService } from '../../../services/application.service';
import { authService } from '../../../services/auth.service';
import { tenantService } from '../../../services/tenant.service';
import { getErrorMessage } from '../../../services/api';
import type { BotFlow } from '../../../types/bot-flow.types';
import type { Application } from '../../../types/application.types';
import type { Tenant } from '../../../types/tenant.types';
import {
  Button,
  Input,
  Dropdown,
  Badge,
  Skeleton,
  Pagination
} from '../../../components/ui';
import type { DropdownOption } from '../../../components/ui/Dropdown/Dropdown.types';
import { EmptyState, PageHeader, ApiIntegrationModal } from '../../../components/common';
import { BotFlowBuilder } from '../components/BotFlowBuilder';

export const BotStudioPage: React.FC = () => {
  const currentUser = authService.getCurrentUser();
  const isSuperAdmin = currentUser?.role === 'SUPER_ADMIN';
  const isAuthorized =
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

  // View Mode: 'catalog' (View A) vs 'builder' (View B Canvas)
  const [viewMode, setViewMode] = useState<'catalog' | 'builder'>('catalog');
  const [selectedFlowForEdit, setSelectedFlowForEdit] = useState<BotFlow | null>(null);

  // Catalog state
  const [flows, setFlows] = useState<BotFlow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Registered Applications lookup
  const [applications, setApplications] = useState<Application[]>([]);
  const [loadingApps, setLoadingApps] = useState(false);
  const [apiCodeFlow, setApiCodeFlow] = useState<BotFlow | null>(null);
  const [autoOpenSimulator, setAutoOpenSimulator] = useState(false);

  // Filters & Search state
  const [search, setSearch] = useState('');
  const [activeSearch, setActiveSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<string | null>(null);
  const [applicationFilter, setApplicationFilter] = useState<string | null>(null);

  // Pagination state
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(6);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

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
    setCategoryFilter(null);
    setStatusFilter(null);
    setApplicationFilter(null);
  };

  // Load applications for the dropdown filter
  const fetchApplications = useCallback(async () => {
    if (isSuperAdmin && !selectedTenantId) {
      setApplications([]);
      return;
    }
    try {
      setLoadingApps(true);
      const data = await applicationService.getApplications({ limit: 100 });
      setApplications(data.items);
    } catch (err: unknown) {
      console.warn('Could not load applications for filter:', err);
    } finally {
      setLoadingApps(false);
    }
  }, [isSuperAdmin, selectedTenantId]);

  useEffect(() => {
    fetchApplications();
  }, [fetchApplications]);

  // Load Bot Flows
  const fetchFlows = useCallback(async () => {
    if (isSuperAdmin && !selectedTenantId) {
      setFlows([]);
      setTotalPages(1);
      setTotalCount(0);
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

      if (categoryFilter) query.category = categoryFilter;
      if (statusFilter) query.status = statusFilter;
      if (applicationFilter) query.applicationId = applicationFilter;

      const data = await botFlowService.getBotFlows(query);
      setFlows(data.items);
      setTotalPages(data.totalPages);
      setTotalCount(data.total);
    } catch (err: unknown) {
      if ((err as any)?.response?.status === 403) {
        window.dispatchEvent(new CustomEvent('auth:session-changed'));
        return;
      }
      const msg = getErrorMessage(err);
      setError(msg);
      toast.error('Failed to load bot flows', { description: msg });
    } finally {
      setLoading(false);
    }
  }, [isSuperAdmin, selectedTenantId, page, limit, activeSearch, categoryFilter, statusFilter, applicationFilter]);

  useEffect(() => {
    fetchFlows();
  }, [fetchFlows]);

  // Search actions
  const handleTriggerSearch = () => {
    setActiveSearch(search.trim());
    setPage(1);
  };

  const handleClearSearch = () => {
    setSearch('');
    setActiveSearch('');
    setPage(1);
  };

  // Dropdown options matching Templates Hub design
  const categoryOptions: DropdownOption<string>[] = useMemo(
    () => [
      { label: 'Authentication (OTP)', value: 'AUTHENTICATION' },
      { label: 'Utility (Alerts & Receipts)', value: 'UTILITY' },
      { label: 'Marketing (Promotions)', value: 'MARKETING' }
    ],
    []
  );

  const statusOptions: DropdownOption<string>[] = useMemo(
    () => [
      { label: 'Active', value: 'ACTIVE' },
      { label: 'Draft', value: 'DRAFT' },
      { label: 'Inactive', value: 'INACTIVE' }
    ],
    []
  );

  const appOptions: DropdownOption<string>[] = useMemo(
    () => applications.map((a) => ({ label: a.name, value: a.appId })),
    [applications]
  );

  // Check if any filter or search is active
  const isFiltering = Boolean(
    activeSearch || categoryFilter || statusFilter || applicationFilter
  );

  // Reset all filters
  const handleClearFilters = () => {
    setSearch('');
    setActiveSearch('');
    setCategoryFilter(null);
    setStatusFilter(null);
    setApplicationFilter(null);
    setPage(1);
  };

  // Dynamic contextual description for empty filter state (README Rule 6)
  const getEmptyStateDescription = () => {
    const activeCriteria: string[] = [];

    if (activeSearch) {
      activeCriteria.push(`keyword "${activeSearch}"`);
    }

    if (categoryFilter) {
      activeCriteria.push(`category "${categoryFilter}"`);
    }

    if (statusFilter) {
      activeCriteria.push(`status "${statusFilter}"`);
    }

    if (applicationFilter) {
      const app = applications.find((a) => a.appId === applicationFilter);
      const appName = app?.name || applicationFilter;
      activeCriteria.push(`application "${appName}"`);
    }

    if (activeCriteria.length > 0) {
      return `No bot flows found matching ${activeCriteria.join(', ')}. Try resetting or clearing your filters.`;
    }

    return 'No bot flows match your selected filter criteria. Try clearing your filters.';
  };

  // Helper to map app ID to display name
  const getAppDisplayName = (appId: string) => {
    if (appId === 'GLOBAL' || appId === 'COMMON') return 'Common';
    const app = applications.find((a) => a.appId === appId);
    return app ? app.name : appId;
  };

  // Action: Create New Flow (Switch to View B Canvas)
  const handleCreateFlow = () => {
    setAutoOpenSimulator(false);
    setSelectedFlowForEdit(null);
    setViewMode('builder');
  };

  // Action: Edit Existing Flow (Switch to View B Canvas with flow data)
  const handleEditFlow = (flow: BotFlow) => {
    setAutoOpenSimulator(false);
    setSelectedFlowForEdit(flow);
    setViewMode('builder');
  };

  // Action: Quick Interactive Preview directly from Catalog Card (Hidden for now)
  const handlePreviewFlow = (flow: BotFlow) => {
    setSelectedFlowForEdit(flow);
    setAutoOpenSimulator(true);
    setViewMode('builder');
  };
  void handlePreviewFlow;

  // Action: 1-Click Toggle Active / Inactive Status with SweetAlert2 Confirmation
  const handleToggleFlowStatus = async (flow: BotFlow) => {
    const isActivating = !flow.isActive;

    const result = await Swal.fire({
      title: isActivating ? 'Activate Bot Flow?' : 'Deactivate Bot Flow?',
      text: isActivating
        ? `Are you sure you want to activate "${flow.name}"? This flow will handle 24h interactive replies for Meta template "${flow.metaTemplateName}".`
        : `Are you sure you want to deactivate "${flow.name}"? Interactive reply buttons will be paused.`,
      icon: isActivating ? 'question' : 'warning',
      showCancelButton: true,
      confirmButtonColor: isActivating ? 'var(--primary)' : 'var(--warning)',
      cancelButtonColor: 'var(--neutral)',
      confirmButtonText: isActivating ? 'Yes, Activate' : 'Yes, Deactivate',
      cancelButtonText: 'Cancel',
      background: 'var(--bg-surface)',
      color: 'var(--text-primary)'
    });

    if (result.isConfirmed) {
      try {
        await botFlowService.updateBotFlow(flow._id, {
          isActive: isActivating,
          status: isActivating ? 'ACTIVE' : 'INACTIVE'
        });
        toast.success(
          `Bot flow "${flow.name}" is now ${isActivating ? 'Active' : 'Inactive'}.`
        );
        fetchFlows();
      } catch (err: unknown) {
        const msg = getErrorMessage(err);
        toast.error('Failed to update bot flow status', { description: msg });
      }
    }
  };

  // Action: Delete Flow with SweetAlert2 confirmation
  const handleDeleteFlow = async (flow: BotFlow) => {
    const result = await Swal.fire({
      title: 'Delete Bot Flow?',
      text: `Are you sure you want to delete "${flow.name}"? This flow will no longer handle interactive button replies for Meta template "${flow.metaTemplateName}".`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: 'var(--danger)',
      cancelButtonColor: 'var(--neutral)',
      confirmButtonText: 'Yes, Delete Flow',
      cancelButtonText: 'Cancel',
      background: 'var(--bg-surface)',
      color: 'var(--text-primary)'
    });

    if (result.isConfirmed) {
      try {
        await botFlowService.deleteBotFlow(flow._id);
        toast.success(`Bot flow "${flow.name}" deleted successfully.`);
        fetchFlows();
      } catch (err: unknown) {
        const msg = getErrorMessage(err);
        toast.error('Failed to delete bot flow', { description: msg });
      }
    }
  };

  // If in View B (Interactive Flow Canvas)
  if (viewMode === 'builder') {
    return (
      <div className="page-container" style={{ maxWidth: '1440px' }}>
        <BotFlowBuilder
          key={selectedFlowForEdit?._id ?? 'new-flow'}
          initialFlow={selectedFlowForEdit}
          applications={applications}
          autoOpenSimulator={autoOpenSimulator}
          onOpenLinkedFlow={(flow) => {
            setAutoOpenSimulator(false);
            setSelectedFlowForEdit(flow);
          }}
          onBack={() => {
            setAutoOpenSimulator(false);
            setViewMode('catalog');
            setSelectedFlowForEdit(null);
          }}
          onSaved={() => {
            setAutoOpenSimulator(false);
            setViewMode('catalog');
            setSelectedFlowForEdit(null);
            fetchFlows();
          }}
        />
      </div>
    );
  }

  return (
    <div className="page-container" style={{ maxWidth: '1440px' }}>
      {/* Page Header */}
      <PageHeader
        title="Bot Flow Studio & Packs"
        description={
          isSuperAdmin && activeTenant
            ? `Configure 24-hour interactive reply flows and button trees for "${activeTenant.name}" (${activeTenant.keyword}).`
            : 'Configure 24-hour interactive automated reply flows, button trees, and sub-templates for WhatsApp Cloud API.'
        }
        badge={
          <Badge variant="primary" size="sm">
            Interactive 24h
          </Badge>
        }
        actions={
          isAuthorized && (!isSuperAdmin || Boolean(selectedTenantId)) ? (
            <Button
              variant="primary"
              icon={<Plus size={16} />}
              onClick={handleCreateFlow}
            >
              Create Bot Flow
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
              Bot flows are scoped per tenant workspace. Select one above.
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
            description="Choose a tenant from the workspace selector above to view, create, or edit its automated bot flows."
            icon={<Building2 size={32} style={{ color: 'var(--primary)' }} />}
          />
        </div>
      ) : (
        <>

      {/* Search & Filter Bar - Exactly matching Templates Hub layout & padding */}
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
        {/* Search Input with Search & Clear Buttons */}
        <div style={{ flex: '2 1 300px', minWidth: '260px' }}>
          <Input
            placeholder="Search flows by name or template... (Press Enter)"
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
                      color: 'var(--text-muted)',
                      background: 'transparent',
                      border: 'none',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}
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

        {/* Category Dropdown */}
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

        {/* Status Dropdown */}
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

        {/* Applications Dropdown */}
        <div style={{ flex: '1 1 180px', minWidth: '160px' }}>
          <Dropdown
            options={appOptions}
            value={applicationFilter}
            onChange={(val) => {
              setApplicationFilter(val);
              setPage(1);
            }}
            placeholder="Application"
            disabled={loadingApps}
          />
        </div>
      </div>

      {/* Main Content Area */}
      {loading ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: '16px' }}>
          <Skeleton count={6} height={180} />
        </div>
      ) : error ? (
        <EmptyState
          title="Failed to Load Bot Flows"
          description={error}
          actionText="Try Again"
          onAction={fetchFlows}
          actionVariant="primary"
          icon={<FilterX size={32} style={{ color: 'var(--danger)' }} />}
        />
      ) : flows.length === 0 ? (
        <EmptyState
          title={isFiltering ? 'No Matching Bot Flows Found' : 'No Bot Flows Configured Yet'}
          description={
            isFiltering
              ? getEmptyStateDescription()
              : 'Create your first automated 24-hour interactive reply flow linked to an approved Meta template.'
          }
          actionText={isFiltering ? 'Clear Filters' : isAuthorized ? 'Create Bot Flow' : undefined}
          onAction={isFiltering ? handleClearFilters : isAuthorized ? handleCreateFlow : undefined}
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
        <>
          {/* Card Catalog Grid */}
          <div className="bot-studio-grid">
            {flows.map((flow) => {
              // Count sub-templates configured inside buttons
              const subTemplateCount =
                flow.buttons?.filter((b) => b.actionType === 'SUB_TEMPLATE' && b.subTemplate).length || 0;

              return (
                <div key={flow._id} className="bot-flow-card">
                  {/* Card Header */}
                  <div className="bot-flow-card-header">
                    <div className="bot-flow-card-title-group">
                      <h3 className="bot-flow-card-title" title={flow.name}>
                        {flow.name}
                      </h3>
                      <span className="bot-flow-card-flowid">{flow.flowId}</span>
                    </div>

                    {/* Status Badge - Clickable to toggle Active/Inactive */}
                    {isAuthorized ? (
                      <button
                        type="button"
                        onClick={() => handleToggleFlowStatus(flow)}
                        title={`Click to ${flow.isActive ? 'Deactivate' : 'Activate'} Flow`}
                        style={{
                          background: 'none',
                          border: 'none',
                          padding: 0,
                          cursor: 'pointer'
                        }}
                      >
                        {flow.isActive ? (
                          <Badge variant="success" size="sm" dot>
                            Active
                          </Badge>
                        ) : flow.status === 'DRAFT' ? (
                          <Badge variant="warning" size="sm" dot>
                            Draft
                          </Badge>
                        ) : (
                          <Badge variant="neutral" size="sm">
                            Inactive
                          </Badge>
                        )}
                      </button>
                    ) : (
                      flow.isActive ? (
                        <Badge variant="success" size="sm" dot>
                          Active
                        </Badge>
                      ) : (
                        <Badge variant="neutral" size="sm">
                          Inactive
                        </Badge>
                      )
                    )}
                  </div>

                  {/* Meta Tags Row */}
                  <div className="bot-flow-meta-row">
                    <span className="bot-flow-app-badge" title="Associated Application">
                      <Layers size={11} /> {getAppDisplayName(flow.applicationId)}
                    </span>
                    <Badge variant="neutral" size="sm">
                      {flow.category}
                    </Badge>
                    <span
                      className="bot-flow-template-badge"
                      title="1-to-1 Linked Meta Template"
                    >
                      <MessageSquareCode size={11} /> {flow.metaTemplateName}
                    </span>
                  </div>

                  {/* Description */}
                  <p className="bot-flow-desc">
                    {flow.description || 'Automated 24-hour interactive reply flow linked to Meta template.'}
                  </p>

                  {/* Structure Preview Box */}
                  <div className="bot-flow-structure-box">
                    <div className="bot-flow-structure-stats">
                      <span className="bot-flow-stat-item" title="Interactive Quick Reply Buttons">
                        <Layers size={13} />
                        <span className="bot-flow-stat-highlight">
                          {flow.buttons?.length || 0}
                        </span>{' '}
                        Buttons
                      </span>
                      <span className="bot-flow-stat-item" title="Configured Sub-Templates">
                        <GitFork size={13} />
                        <span className="bot-flow-stat-highlight">
                          {subTemplateCount}
                        </span>{' '}
                        Sub-Flows
                      </span>
                      {flow.fallbackMessage && (
                        <span className="bot-flow-stat-item" title={`Fallback: "${flow.fallbackMessage}"`}>
                          <span>💬</span> Fallback
                        </span>
                      )}
                    </div>
                    <div className="bot-flow-updated-at">
                      {new Date(flow.updatedAt).toLocaleDateString()}
                    </div>
                  </div>

                  {/* Card Action Footer */}
                  <div className="bot-flow-card-actions">
                    <div className="bot-flow-action-left" style={{ display: 'flex', gap: '8px' }}>
                      {isAuthorized && (
                        <>
                          <Button
                            variant="outline"
                            size="sm"
                            icon={<Pencil size={14} />}
                            onClick={() => handleEditFlow(flow)}
                          >
                          </Button>

                          <Button
                            variant="outline"
                            size="sm"
                            icon={<Code2 size={14} />}
                            onClick={() => setApiCodeFlow(flow)}
                            title="View API Integration Code & Webhook Schema"
                          >
                          </Button>

                          <Button
                            variant="outline"
                            size="sm"
                            icon={<Power size={14} />}
                            style={{
                              color: flow.isActive ? 'var(--warning)' : 'var(--success)',
                              borderColor: flow.isActive ? 'var(--warning-border)' : 'var(--success-border)'
                            }}
                            onClick={() => handleToggleFlowStatus(flow)}
                            title={flow.isActive ? 'Deactivate Bot Flow' : 'Activate Bot Flow'}
                          >
                          </Button>
                        </>
                      )}
                    </div>

                    <div className="bot-flow-action-right" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                      {/* 
                      <Button
                        variant="outline"
                        size="sm"
                        icon={<Smartphone size={14} />}
                        onClick={() => handlePreviewFlow(flow)}
                        title="Interactive Preview"
                        aria-label="Interactive Preview"
                      />
                      */}
                      {isAuthorized && (
                        <Button
                          variant="ghost"
                          size="sm"
                          icon={<Trash2 size={14} />}
                          style={{ color: 'var(--danger)' }}
                          onClick={() => handleDeleteFlow(flow)}
                          title="Delete Flow"
                        >
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Pagination Bar */}
          {!loading && flows.length > 0 && (
            <div style={{ marginTop: '16px' }}>
              <Pagination
                page={page}
                totalPages={totalPages}
                total={totalCount}
                limit={limit}
                onPageChange={(newPage) => setPage(newPage)}
                onLimitChange={(newLimit) => {
                  setLimit(newLimit);
                  setPage(1);
                }}
                pageSizeOptions={[6, 9, 15, 30]}
              />
            </div>
          )}
        </>
      )}
        </>
      )}

      {/* Developer API & Live Bot Integration Modal */}
      <ApiIntegrationModal
        isOpen={Boolean(apiCodeFlow)}
        onClose={() => setApiCodeFlow(null)}
        flow={apiCodeFlow}
        application={
          apiCodeFlow
            ? applications.find((a) => a.appId === apiCodeFlow.applicationId) || null
            : null
        }
      />
    </div>
  );
};
