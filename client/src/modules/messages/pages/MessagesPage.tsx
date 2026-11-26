import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  MessageSquareText,
  Send,
  CheckCircle2,
  CheckCheck,
  AlertCircle,
  Search,
  X,
  FilterX,
  RotateCw,
  Eye,
  Building2,
  Clock
} from 'lucide-react';
import { toast } from 'sonner';

import { messageService } from '../../../services/message.service';
import { applicationService } from '../../../services/application.service';
import { authService } from '../../../services/auth.service';
import { tenantService } from '../../../services/tenant.service';
import { getErrorMessage } from '../../../services/api';
import type { MessageLogItem, MessageLogStats } from '../../../types/message.types';
import type { Application } from '../../../types/application.types';
import type { Tenant } from '../../../types/tenant.types';
import { useDisclosure } from '../../../hooks';
import { Button, Input, Dropdown, Badge, Skeleton, Modal, Pagination } from '../../../components/ui';
import { StatCard } from '../../../components/data-display';
import { PageHeader, EmptyState } from '../../../components/common';

export const MessagesPage: React.FC = () => {
  const currentUser = authService.getCurrentUser();
  const isSuperAdmin = currentUser?.role === 'SUPER_ADMIN';

  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [selectedTenantId, setSelectedTenantId] = useState<string | null>(() =>
    isSuperAdmin ? localStorage.getItem('triune_active_tenant_id') : null
  );
  const activeTenant = useMemo(
    () => (selectedTenantId ? tenants.find((t) => t._id === selectedTenantId) || null : null),
    [tenants, selectedTenantId]
  );

  const [logs, setLogs] = useState<MessageLogItem[]>([]);
  const [applications, setApplications] = useState<Application[]>([]);
  const [stats, setStats] = useState<MessageLogStats>({
    total: 0,
    sent: 0,
    delivered: 0,
    read: 0,
    failed: 0
  });
  const [statsLoaded, setStatsLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryingId, setRetryingId] = useState<string | null>(null);

  // Filters & Pagination
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  const [search, setSearch] = useState('');
  const [submittedSearch, setSubmittedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string | null>(null);
  const [sourceFilter, setSourceFilter] = useState<string | null>(null);
  const [appFilter, setAppFilter] = useState<string | null>(null);

  // Detail Modal
  const { isOpen: isDetailOpen, onOpen: onOpenDetail, onClose: onCloseDetail } = useDisclosure();
  const [selectedLog, setSelectedLog] = useState<MessageLogItem | null>(null);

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
    setSubmittedSearch('');
    setStatusFilter(null);
    setSourceFilter(null);
    setAppFilter(null);
  };

  const fetchApplications = useCallback(async () => {
    if (isSuperAdmin && !selectedTenantId) {
      setApplications([]);
      return;
    }
    try {
      const res = await applicationService.getApplications({ limit: 100 });
      setApplications(res.items);
    } catch {
      // Non-blocking
    }
  }, [isSuperAdmin, selectedTenantId]);

  useEffect(() => {
    fetchApplications();
  }, [fetchApplications]);

  const fetchMessages = useCallback(async () => {
    if (isSuperAdmin && !selectedTenantId) {
      setLogs([]);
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

      const [res, liveStats] = await Promise.all([
        messageService.getLogs({
          page,
          limit,
          status: statusFilter || undefined,
          source: sourceFilter || undefined,
          applicationId: appFilter || undefined,
          search: submittedSearch || undefined
        }),
        messageService
          .getStats({
            applicationId: appFilter || undefined,
            source: sourceFilter || undefined
          })
          .catch(() => null)
      ]);

      setLogs(res.items);
      setTotalPages(res.totalPages);
      setTotalCount(res.total);
      if (liveStats) {
        setStats(liveStats);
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
      toast.error('Failed to load message logs', { description: msg });
    } finally {
      setLoading(false);
    }
  }, [isSuperAdmin, selectedTenantId, page, limit, statusFilter, sourceFilter, appFilter, submittedSearch]);

  useEffect(() => {
    fetchMessages();
  }, [fetchMessages]);

  const handleTriggerSearch = () => {
    setPage(1);
    setSubmittedSearch(search.trim());
  };

  const handleClearSearch = () => {
    setSearch('');
    setSubmittedSearch('');
    setPage(1);
  };

  const handleResetFilters = () => {
    setSearch('');
    setSubmittedSearch('');
    setStatusFilter(null);
    setSourceFilter(null);
    setAppFilter(null);
    setPage(1);
  };

  const handleRetry = async (log: MessageLogItem) => {
    try {
      setRetryingId(log._id);
      const res = await messageService.retryMessage(log._id);
      toast.success(res.message);
      fetchMessages();
    } catch (err: unknown) {
      toast.error('Retry failed', { description: getErrorMessage(err) });
    } finally {
      setRetryingId(null);
    }
  };

  const getAppName = (appId: string) => {
    const found = applications.find((a) => a.appId === appId);
    return found ? found.name : appId || 'N/A';
  };

  const getStatusBadge = (status: MessageLogItem['status']) => {
    switch (status) {
      case 'READ':
        return <Badge variant="success">Read</Badge>;
      case 'DELIVERED':
        return <Badge variant="info">Delivered</Badge>;
      case 'SENT':
        return <Badge variant="primary">Sent</Badge>;
      case 'FAILED':
        return <Badge variant="danger">Failed</Badge>;
      default:
        return <Badge variant="neutral">{status}</Badge>;
    }
  };

  const statusOptions = useMemo(
    () => [
      { label: 'Sent', value: 'SENT' },
      { label: 'Delivered', value: 'DELIVERED' },
      { label: 'Read', value: 'READ' },
      { label: 'Failed', value: 'FAILED' }
    ],
    []
  );

  const sourceOptions = useMemo(
    () => [
      { label: 'Broadcast', value: 'BROADCAST' },
      { label: 'Playground', value: 'PLAYGROUND' },
      { label: 'Developer API', value: 'API' }
    ],
    []
  );

  const appOptions = useMemo(
    () => applications.map((a) => ({ label: a.name, value: a.appId })),
    [applications]
  );

  const isFiltering = Boolean(submittedSearch || statusFilter || sourceFilter || appFilter);

  return (
    <div className="page-container" style={{ maxWidth: '1440px' }}>
      <PageHeader
        title="Customer Messages & E2E Delivery Logs"
        description={
          isSuperAdmin && activeTenant
            ? `Inspecting real-time message dispatches and 24-hour delivery logs for "${activeTenant.name}" (${activeTenant.keyword}).`
            : 'Track every WhatsApp message dispatched across Broadcasts, Template Playground, and Developer APIs.'
        }
        badge={
          <Badge variant="primary" size="sm">
            Live Logs
          </Badge>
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
              Message logs are scoped per tenant workspace. Select one above.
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
            description="Choose a tenant from the workspace selector above to view its WhatsApp message logs and delivery status."
            icon={<Building2 size={32} style={{ color: 'var(--primary)' }} />}
          />
        </div>
      ) : (
        <>
          {/* Live DB StatCards */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))',
              gap: '12px',
              marginBottom: '18px'
            }}
          >
            <StatCard
              compact
              title="Total Dispatched"
              value={statsLoaded ? stats.total : 'N/A'}
              icon={<MessageSquareText size={18} style={{ color: 'var(--primary)' }} />}
            />
            <StatCard
              compact
              title="Sent (Accepted)"
              value={statsLoaded ? stats.sent : 'N/A'}
              icon={<Send size={18} style={{ color: 'var(--info)' }} />}
            />
            <StatCard
              compact
              title="Delivered"
              value={statsLoaded ? stats.delivered : 'N/A'}
              icon={<CheckCircle2 size={18} style={{ color: 'var(--success)' }} />}
            />
            <StatCard
              compact
              title="Read / Seen"
              value={statsLoaded ? stats.read : 'N/A'}
              icon={<CheckCheck size={18} style={{ color: 'var(--success)' }} />}
            />
            <StatCard
              compact
              title="Failed"
              value={statsLoaded ? stats.failed : 'N/A'}
              icon={<AlertCircle size={18} style={{ color: 'var(--danger)' }} />}
            />
          </div>

          {/* Search & Filters */}
          <div
            style={{
              padding: '12px 16px',
              marginBottom: '16px',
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
                placeholder="Search by phone, recipient, template, or WAMID... (Enter)"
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

            <div style={{ flex: '1 1 150px', minWidth: '140px' }}>
              <Dropdown
                options={sourceOptions}
                value={sourceFilter}
                onChange={(val) => {
                  setSourceFilter(val);
                  setPage(1);
                }}
                placeholder="Source"
              />
            </div>

            <div style={{ flex: '1 1 170px', minWidth: '150px' }}>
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
          </div>

          {/* Logs Table */}
          <div
            className="card"
            style={{
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid var(--border)',
              borderRadius: '12px',
              boxShadow: 'var(--card-shadow)',
              overflow: 'hidden'
            }}
          >
            {loading ? (
              <div style={{ padding: '24px' }}>
                <Skeleton count={6} height={52} />
              </div>
            ) : error ? (
              <div style={{ padding: '48px', textAlign: 'center' }}>
                <AlertCircle size={36} style={{ color: 'var(--danger)', margin: '0 auto 16px' }} />
                <p style={{ color: 'var(--danger)', fontWeight: 600, marginBottom: '16px' }}>{error}</p>
                <Button variant="outline" onClick={fetchMessages}>
                  Try Again
                </Button>
              </div>
            ) : logs.length === 0 ? (
              <div style={{ padding: '48px 20px' }}>
                <EmptyState
                  title={isFiltering ? 'No Matching Messages Found' : 'No Messages Dispatched Yet'}
                  description={
                    isFiltering
                      ? 'No message logs match your active filters. Try clearing your filters.'
                      : 'Dispatched messages from Template Playground, Broadcasts, and Developer APIs will appear here.'
                  }
                  actionText={isFiltering ? 'Clear Filters' : undefined}
                  onAction={isFiltering ? handleResetFilters : undefined}
                  actionVariant="outline"
                  icon={
                    isFiltering ? (
                      <FilterX size={32} style={{ color: 'var(--text-muted)' }} />
                    ) : (
                      <MessageSquareText size={32} style={{ color: 'var(--primary)' }} />
                    )
                  }
                />
              </div>
            ) : (
              <div className="table-responsive">
                <table className="table" style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                  <thead>
                    <tr style={{ backgroundColor: 'var(--table-header-bg)', borderBottom: '1px solid var(--border)' }}>
                      <th style={{ padding: '14px 18px', fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)' }}>
                        RECIPIENT
                      </th>
                      <th style={{ padding: '14px 18px', fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)' }}>
                        TEMPLATE & SOURCE
                      </th>
                      <th style={{ padding: '14px 18px', fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)' }}>
                        APPLICATION
                      </th>
                      <th style={{ padding: '14px 18px', fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)' }}>
                        STATUS
                      </th>
                      <th style={{ padding: '14px 18px', fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)' }}>
                        DISPATCHED AT
                      </th>
                      <th style={{ padding: '14px 18px', fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', textAlign: 'right' }}>
                        ACTIONS
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {logs.map((log) => (
                      <tr key={log._id} style={{ borderBottom: '1px solid var(--border)' }}>
                        <td style={{ padding: '14px 18px' }}>
                          <div style={{ fontWeight: 600, fontSize: '13.5px', color: 'var(--text-primary)' }}>
                            {log.recipientName ?? 'N/A'}
                          </div>
                          <div style={{ fontSize: '12px', fontFamily: 'monospace', color: 'var(--text-muted)' }}>
                            {log.recipientPhone}
                          </div>
                        </td>
                        <td style={{ padding: '14px 18px' }}>
                          <div style={{ fontWeight: 600, fontSize: '13px', color: 'var(--text-primary)' }}>
                            {log.templateName}
                          </div>
                          <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
                            Source: {log.source ?? 'N/A'}
                          </div>
                        </td>
                        <td style={{ padding: '14px 18px' }}>
                          <Badge variant="neutral" size="sm">
                            {getAppName(log.applicationId)}
                          </Badge>
                        </td>
                        <td style={{ padding: '14px 18px' }}>
                          {getStatusBadge(log.status)}
                        </td>
                        <td style={{ padding: '14px 18px', fontSize: '12px', color: 'var(--text-muted)' }}>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                            <Clock size={12} />
                            {log.createdAt ? new Date(log.createdAt).toLocaleString() : 'N/A'}
                          </span>
                        </td>
                        <td style={{ padding: '14px 18px', textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                            {log.status === 'FAILED' && (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => handleRetry(log)}
                                loading={retryingId === log._id}
                                icon={<RotateCw size={13} />}
                              >
                                Retry
                              </Button>
                            )}
                            <button
                              type="button"
                              className="btn-icon"
                              onClick={() => {
                                setSelectedLog(log);
                                onOpenDetail();
                              }}
                              title="Inspect Message Details"
                              style={{ padding: '6px', borderRadius: '6px', color: 'var(--primary)' }}
                            >
                              <Eye size={16} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {!loading && logs.length > 0 && (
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
        </>
      )}

      {/* Message Detail Modal */}
      <Modal
        isOpen={isDetailOpen}
        onClose={onCloseDetail}
        title="Message Dispatch Details"
        size="md"
      >
        {selectedLog && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '13px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--text-muted)' }}>Recipient:</span>
              <strong>{selectedLog.recipientName ?? 'N/A'} ({selectedLog.recipientPhone})</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--text-muted)' }}>Template:</span>
              <code>{selectedLog.templateName}</code>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--text-muted)' }}>Status:</span>
              {getStatusBadge(selectedLog.status)}
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px' }}>
              <span style={{ color: 'var(--text-muted)' }}>Meta WAMID:</span>
              <code style={{ wordBreak: 'break-all', textAlign: 'right' }}>{selectedLog.wamid ?? 'N/A'}</code>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--text-muted)' }}>Sent At:</span>
              <span>{selectedLog.sentAt ? new Date(selectedLog.sentAt).toLocaleString() : 'N/A'}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--text-muted)' }}>Delivered At:</span>
              <span>{selectedLog.deliveredAt ? new Date(selectedLog.deliveredAt).toLocaleString() : 'N/A'}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--text-muted)' }}>Read At:</span>
              <span>{selectedLog.readAt ? new Date(selectedLog.readAt).toLocaleString() : 'N/A'}</span>
            </div>
            {selectedLog.failureReason && (
              <div
                style={{
                  padding: '10px 12px',
                  borderRadius: '8px',
                  backgroundColor: 'var(--table-header-bg)',
                  border: '1px solid var(--danger)',
                  color: 'var(--danger)'
                }}
              >
                <strong>Failure Reason:</strong> {selectedLog.failureReason}
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '8px' }}>
              <Button variant="outline" onClick={onCloseDetail}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
