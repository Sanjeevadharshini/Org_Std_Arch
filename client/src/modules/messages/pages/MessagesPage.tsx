import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  MessageSquareText,
  Send,
  CheckCircle2,
  CheckCheck,
  Check,
  AlertCircle,
  Search,
  X,
  FilterX,
  RotateCw,
  Eye,
  Building2,
  Clock,
  ArrowLeft,
  Phone,
  RefreshCw,
  Calendar
} from 'lucide-react';
import { toast } from 'sonner';

import { messageService } from '../../../services/message.service';
import { applicationService } from '../../../services/application.service';
import { templateService } from '../../../services/template.service';
import { authService } from '../../../services/auth.service';
import { tenantService } from '../../../services/tenant.service';
import { getErrorMessage } from '../../../services/api';
import type { CustomerConversation, MessageLogItem, MessageLogStats } from '../../../types/message.types';
import type { Application } from '../../../types/application.types';
import type { Template } from '../../../types/template.types';
import type { Tenant } from '../../../types/tenant.types';
import { useDisclosure } from '../../../hooks';
import { Button, Input, Dropdown, Badge, Skeleton, Modal, Pagination } from '../../../components/ui';
import { StatCard } from '../../../components/data-display';
import { PageHeader, EmptyState } from '../../../components/common';

type DateRangePreset = 'TODAY' | 'THIS_WEEK' | 'THIS_MONTH' | 'CUSTOM';

const IST_OFFSET_MS = 330 * 60 * 1000; // UTC+05:30

const getIstTodayDateString = (): string => {
  const istNow = new Date(Date.now() + IST_OFFSET_MS);
  const y = istNow.getUTCFullYear();
  const m = String(istNow.getUTCMonth() + 1).padStart(2, '0');
  const d = String(istNow.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const computeIstDateRange = (
  preset: DateRangePreset,
  customFrom: string,
  customTo: string
): { startDate: string; endDate: string; label: string } => {
  const nowMs = Date.now();
  const istNow = new Date(nowMs + IST_OFFSET_MS);
  const y = istNow.getUTCFullYear();
  const m = istNow.getUTCMonth();
  const d = istNow.getUTCDate();
  const dayOfWeek = istNow.getUTCDay();

  const fmtIst = (ms: number) =>
    new Date(ms).toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    });

  const endOfTodayMs = Date.UTC(y, m, d, 23, 59, 59, 999) - IST_OFFSET_MS;

  if (preset === 'TODAY') {
    const startMs = Date.UTC(y, m, d, 0, 0, 0, 0) - IST_OFFSET_MS;
    return {
      startDate: new Date(startMs).toISOString(),
      endDate: new Date(endOfTodayMs).toISOString(),
      label: `${fmtIst(startMs)} – ${fmtIst(endOfTodayMs)} (IST)`
    };
  }

  if (preset === 'THIS_WEEK') {
    const startMs = Date.UTC(y, m, d - dayOfWeek, 0, 0, 0, 0) - IST_OFFSET_MS;
    return {
      startDate: new Date(startMs).toISOString(),
      endDate: new Date(endOfTodayMs).toISOString(),
      label: `${fmtIst(startMs)} – ${fmtIst(endOfTodayMs)} (IST)`
    };
  }

  if (preset === 'THIS_MONTH') {
    const startMs = Date.UTC(y, m, 1, 0, 0, 0, 0) - IST_OFFSET_MS;
    return {
      startDate: new Date(startMs).toISOString(),
      endDate: new Date(endOfTodayMs).toISOString(),
      label: `${fmtIst(startMs)} – ${fmtIst(endOfTodayMs)} (IST)`
    };
  }

  const fromStr = customFrom || getIstTodayDateString();
  const toStr = customTo || fromStr;
  const [fy, fm, fd] = fromStr.split('-').map(Number);
  const [ty, tm, td] = toStr.split('-').map(Number);
  const startMs = Date.UTC(fy, fm - 1, fd, 0, 0, 0, 0) - IST_OFFSET_MS;
  const endMs = Date.UTC(ty, tm - 1, td, 23, 59, 59, 999) - IST_OFFSET_MS;
  return {
    startDate: new Date(startMs).toISOString(),
    endDate: new Date(endMs).toISOString(),
    label: `${fromStr} to ${toStr} (IST)`
  };
};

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
  const [templates, setTemplates] = useState<Template[]>([]);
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

  // IST Date Range Filter State (Default: TODAY)
  const [datePreset, setDatePreset] = useState<DateRangePreset>('TODAY');
  const [customFromDate, setCustomFromDate] = useState<string>(() => getIstTodayDateString());
  const [customToDate, setCustomToDate] = useState<string>(() => getIstTodayDateString());
  const activeDateRange = useMemo(
    () => computeIstDateRange(datePreset, customFromDate, customToDate),
    [datePreset, customFromDate, customToDate]
  );

  // Detail Modal
  const { isOpen: isDetailOpen, onOpen: onOpenDetail, onClose: onCloseDetail } = useDisclosure();
  const [selectedLog, setSelectedLog] = useState<MessageLogItem | null>(null);

  // WhatsApp-style Conversation View State (Cursor Paginated, 10 at a time)
  const [activeChatPhone, setActiveChatPhone] = useState<string | null>(null);
  const [conversation, setConversation] = useState<CustomerConversation | null>(null);
  const [loadingChat, setLoadingChat] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [refreshingChat, setRefreshingChat] = useState(false);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);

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
    setActiveChatPhone(null);
    setConversation(null);
    setPage(1);
    setSearch('');
    setSubmittedSearch('');
    setStatusFilter(null);
    setSourceFilter(null);
    setAppFilter(null);
    setDatePreset('TODAY');
  };

  const openConversation = useCallback(async (phone: string) => {
    try {
      setActiveChatPhone(phone);
      setLoadingChat(true);
      const data = await messageService.getConversation(phone, { limit: 10 });
      setConversation(data);
      requestAnimationFrame(() => {
        if (chatScrollRef.current) {
          chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
        }
      });
    } catch (err: unknown) {
      toast.error('Failed to load conversation', { description: getErrorMessage(err) });
      setActiveChatPhone(null);
      setConversation(null);
    } finally {
      setLoadingChat(false);
    }
  }, []);

  const loadOlderMessages = useCallback(async () => {
    if (!activeChatPhone || !conversation?.hasMoreOlder || !conversation.oldestCursor || loadingOlder) {
      return;
    }
    const container = chatScrollRef.current;
    const prevScrollHeight = container ? container.scrollHeight : 0;
    const prevScrollTop = container ? container.scrollTop : 0;

    try {
      setLoadingOlder(true);
      const older = await messageService.getConversation(activeChatPhone, {
        limit: 10,
        before: conversation.oldestCursor
      });

      setConversation((prev) => {
        if (!prev) return older;
        const existingIds = new Set(prev.messages.map((m) => m._id));
        const uniqueOlder = older.messages.filter((m) => !existingIds.has(m._id));
        return {
          ...prev,
          totalMessages: older.totalMessages,
          hasMoreOlder: older.hasMoreOlder,
          oldestCursor: older.oldestCursor ?? prev.oldestCursor,
          messages: [...uniqueOlder, ...prev.messages]
        };
      });

      requestAnimationFrame(() => {
        if (container) {
          const newScrollHeight = container.scrollHeight;
          container.scrollTop = prevScrollTop + (newScrollHeight - prevScrollHeight);
        }
      });
    } catch (err: unknown) {
      toast.error('Failed to load older messages', { description: getErrorMessage(err) });
    } finally {
      setLoadingOlder(false);
    }
  }, [activeChatPhone, conversation, loadingOlder]);

  const refreshConversation = useCallback(async () => {
    if (!activeChatPhone || refreshingChat) return;
    try {
      setRefreshingChat(true);
      const latest = await messageService.getConversation(activeChatPhone, { limit: 10 });

      setConversation((prev) => {
        if (!prev) return latest;
        const latestMap = new Map(latest.messages.map((m) => [m._id, m]));
        // 1. Update status/fields on already-loaded messages without losing older scrolled history
        const updatedExisting = prev.messages.map((m) => latestMap.get(m._id) ?? m);
        const existingIds = new Set(updatedExisting.map((m) => m._id));
        // 2. Append any brand-new messages at the bottom
        const newlyArrived = latest.messages.filter((m) => !existingIds.has(m._id));

        return {
          ...prev,
          contactName: latest.contactName ?? prev.contactName,
          totalMessages: latest.totalMessages,
          lastActivityAt: latest.lastActivityAt ?? prev.lastActivityAt,
          latestCursor: latest.latestCursor ?? prev.latestCursor,
          messages: [...updatedExisting, ...newlyArrived]
        };
      });
    } catch (err: unknown) {
      toast.error('Failed to refresh chat', { description: getErrorMessage(err) });
    } finally {
      setRefreshingChat(false);
    }
  }, [activeChatPhone, refreshingChat]);

  const renderTemplateText = (text: string, variables?: Record<string, string>, fallbackHeaderVal?: string) => {
    let rendered = text;
    if (variables && Object.keys(variables).length > 0) {
      Object.entries(variables).forEach(([key, val]) => {
        rendered = rendered.replace(new RegExp(`\\{\\{${key}\\}\\}`, 'g'), String(val));
      });
    }
    if (fallbackHeaderVal && /\{\{1\}\}/.test(rendered)) {
      rendered = rendered.replace(/\{\{1\}\}/g, fallbackHeaderVal);
    }
    return rendered;
  };

  const renderChatTick = (status: MessageLogItem['status']) => {
    if (status === 'READ') {
      return <CheckCheck size={14} style={{ color: 'var(--primary)' }} />;
    }
    if (status === 'DELIVERED') {
      return <CheckCheck size={14} style={{ color: 'var(--text-muted)' }} />;
    }
    if (status === 'SENT') {
      return <Check size={14} style={{ color: 'var(--text-muted)' }} />;
    }
    if (status === 'FAILED') {
      return <AlertCircle size={14} style={{ color: 'var(--danger)' }} />;
    }
    return <Clock size={13} style={{ color: 'var(--text-muted)' }} />;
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
    if (isSuperAdmin && !selectedTenantId) {
      setTemplates([]);
      return;
    }
    templateService
      .getTemplates({ limit: 100 })
      .then((res) => setTemplates(res.items || []))
      .catch(() => setTemplates([]));
  }, [fetchApplications, isSuperAdmin, selectedTenantId]);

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
          startDate: activeDateRange.startDate,
          endDate: activeDateRange.endDate,
          search: submittedSearch || undefined
        }),
        messageService
          .getStats({
            applicationId: appFilter || undefined,
            source: sourceFilter || undefined,
            startDate: activeDateRange.startDate,
            endDate: activeDateRange.endDate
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
  }, [isSuperAdmin, selectedTenantId, page, limit, statusFilter, sourceFilter, appFilter, activeDateRange, submittedSearch]);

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
    setDatePreset('TODAY');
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
      { label: 'Developer API', value: 'API' },
      { label: 'Bot Auto-Reply', value: 'BOT' },
      { label: 'Inbound Reply', value: 'INBOUND' }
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
            ? `Inspecting real-time message dispatches and WhatsApp conversation history for "${activeTenant.name}" (${activeTenant.keyword}).`
            : 'Track every WhatsApp message dispatched across Broadcasts, Template Playground, and Developer APIs. Click any mobile number to open WhatsApp chat history.'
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
            description="Choose a tenant from the workspace selector above to view its WhatsApp message logs and customer conversations."
            icon={<Building2 size={32} style={{ color: 'var(--primary)' }} />}
          />
        </div>
      ) : activeChatPhone ? (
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
          {/* WhatsApp-style Chat Header */}
          <div
            style={{
              padding: '14px 18px',
              backgroundColor: 'var(--table-header-bg)',
              borderBottom: '1px solid var(--border)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
              flexWrap: 'wrap'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setActiveChatPhone(null);
                  setConversation(null);
                }}
                icon={<ArrowLeft size={14} />}
              >
                Back to Logs
              </Button>
              <div
                style={{
                  width: '38px',
                  height: '38px',
                  borderRadius: '50%',
                  backgroundColor: 'var(--primary-light)',
                  color: 'var(--primary)',
                  border: '1px solid var(--primary-border)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 700,
                  fontSize: '14px'
                }}
              >
                {(conversation?.contactName?.[0] ?? activeChatPhone[0] ?? 'U').toUpperCase()}
              </div>
              <div>
                <div style={{ fontWeight: 700, fontSize: '14.5px', color: 'var(--text-primary)' }}>
                  {conversation?.contactName ?? 'N/A'}
                </div>
                <div style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Phone size={11} />
                  <span style={{ fontFamily: 'monospace' }}>{activeChatPhone}</span>
                  <span>•</span>
                  <span>
                    {conversation
                      ? `Showing ${conversation.messages.length} of ${conversation.totalMessages} message(s)`
                      : 'Loading...'}
                  </span>
                </div>
              </div>
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={refreshConversation}
              loading={refreshingChat}
              icon={<RefreshCw size={13} />}
            >
              Refresh Chat
            </Button>
          </div>

          {/* WhatsApp-style Message Timeline (Scroll up to load older, Refresh merges latest 10) */}
          <div
            ref={chatScrollRef}
            onScroll={(e) => {
              if (e.currentTarget.scrollTop <= 24 && conversation?.hasMoreOlder && !loadingOlder) {
                loadOlderMessages();
              }
            }}
            className="custom-scrollbar"
            style={{
              padding: '20px',
              minHeight: '360px',
              maxHeight: '600px',
              overflowY: 'auto',
              backgroundColor: 'var(--bg-body)',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px'
            }}
          >
            {conversation?.hasMoreOlder && !loadingChat && (
              <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '4px' }}>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={loadOlderMessages}
                  loading={loadingOlder}
                >
                  {loadingOlder ? 'Loading older messages...' : 'Load Older Messages (10)'}
                </Button>
              </div>
            )}

            {loadingChat ? (
              <Skeleton count={4} height={76} />
            ) : !conversation || conversation.messages.length === 0 ? (
              <EmptyState
                title="No Messages in Conversation"
                description="No stored messages found in the database for this mobile number."
                icon={<MessageSquareText size={32} style={{ color: 'var(--primary)' }} />}
              />
            ) : (
              conversation.messages.map((msg) => {
                const isInbound = msg.direction === 'INBOUND' || msg.source === 'INBOUND';
                const headerText = msg.templatePreview?.headerText
                  ? renderTemplateText(msg.templatePreview.headerText, msg.variables, msg.headerContent)
                  : null;
                const bodyText = isInbound
                  ? msg.textBody ?? msg.templateName
                  : msg.templatePreview?.bodyText
                  ? renderTemplateText(msg.templatePreview.bodyText, msg.variables)
                  : null;
                const timeText = msg.createdAt
                  ? new Date(msg.createdAt).toLocaleString(undefined, {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit'
                    })
                  : 'N/A';

                return (
                  <div
                    key={msg._id}
                    style={{
                      alignSelf: isInbound ? 'flex-start' : 'flex-end',
                      maxWidth: 'min(520px, 88%)',
                      backgroundColor: isInbound ? 'var(--table-header-bg)' : 'var(--bg-surface)',
                      border: `1px solid ${msg.status === 'FAILED' ? 'var(--danger)' : 'var(--border)'}`,
                      borderRadius: isInbound ? '12px 12px 12px 2px' : '12px 12px 2px 12px',
                      padding: '12px 14px',
                      boxShadow: 'var(--card-shadow)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '6px'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '11.5px', fontWeight: 700, color: isInbound ? 'var(--success)' : 'var(--primary)' }}>
                        {isInbound ? 'Customer Reply' : msg.templateName}
                      </span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Badge variant="neutral" size="sm">
                          {getAppName(msg.applicationId)}
                        </Badge>
                        <Badge variant={isInbound ? 'success' : 'info'} size="sm">
                          {msg.source ?? 'N/A'}
                        </Badge>
                      </div>
                    </div>

                    {!isInbound && headerText && (
                      <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-primary)' }}>
                        {headerText}
                      </div>
                    )}

                    {bodyText ? (
                      <div style={{ fontSize: '13.5px', color: 'var(--text-primary)', whiteSpace: 'pre-wrap', lineHeight: 1.45 }}>
                        {bodyText}
                      </div>
                    ) : (
                      <div style={{ fontSize: '12.5px', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                        Template content unavailable (template not synced in local catalog).
                      </div>
                    )}

                    {!isInbound && msg.templatePreview?.footerText && (
                      <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                        {msg.templatePreview.footerText}
                      </div>
                    )}

                    {!isInbound && msg.templatePreview?.buttons && msg.templatePreview.buttons.length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '2px' }}>
                        {msg.templatePreview.buttons.map((btn, idx) => (
                          <span
                            key={idx}
                            style={{
                              fontSize: '11.5px',
                              fontWeight: 600,
                              padding: '4px 10px',
                              borderRadius: '6px',
                              backgroundColor: 'var(--table-header-bg)',
                              border: '1px solid var(--border)',
                              color: 'var(--primary)'
                            }}
                          >
                            {btn.text}
                          </span>
                        ))}
                      </div>
                    )}

                    {msg.status === 'FAILED' && msg.failureReason && (
                      <div style={{ fontSize: '11.5px', color: 'var(--danger)', marginTop: '2px' }}>
                        {msg.failureReason}
                      </div>
                    )}

                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '6px', marginTop: '2px' }}>
                      <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{timeText}</span>
                      {!isInbound && renderChatTick(msg.status)}
                    </div>
                  </div>
                );
              })
            )}
          </div>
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

          {/* IST Date Range Filter Bar (Default: Today) */}
          <div
            style={{
              padding: '10px 16px',
              marginBottom: '12px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
              flexWrap: 'wrap',
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid var(--border)',
              borderRadius: '10px',
              boxShadow: 'var(--card-shadow)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                <Calendar size={14} /> Period (IST):
              </span>
              {(
                [
                  { key: 'TODAY', label: 'Today' },
                  { key: 'THIS_WEEK', label: 'This Week' },
                  { key: 'THIS_MONTH', label: 'This Month' },
                  { key: 'CUSTOM', label: 'Custom' }
                ] as const
              ).map((item) => {
                const isActive = datePreset === item.key;
                return (
                  <Button
                    key={item.key}
                    variant={isActive ? 'primary' : 'outline'}
                    size="sm"
                    onClick={() => {
                      setDatePreset(item.key);
                      setPage(1);
                    }}
                  >
                    {item.label}
                  </Button>
                );
              })}

              {datePreset === 'CUSTOM' && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginLeft: '4px' }}>
                  <input
                    type="date"
                    value={customFromDate}
                    max={customToDate || undefined}
                    onChange={(e) => {
                      setCustomFromDate(e.target.value);
                      setPage(1);
                    }}
                    style={{
                      padding: '5px 8px',
                      borderRadius: '6px',
                      border: '1px solid var(--border)',
                      backgroundColor: 'var(--bg-surface)',
                      color: 'var(--text-primary)',
                      fontSize: '12px'
                    }}
                  />
                  <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>to</span>
                  <input
                    type="date"
                    value={customToDate}
                    min={customFromDate || undefined}
                    onChange={(e) => {
                      setCustomToDate(e.target.value);
                      setPage(1);
                    }}
                    style={{
                      padding: '5px 8px',
                      borderRadius: '6px',
                      border: '1px solid var(--border)',
                      backgroundColor: 'var(--bg-surface)',
                      color: 'var(--text-primary)',
                      fontSize: '12px'
                    }}
                  />
                </div>
              )}
            </div>

            <span style={{ fontSize: '11.5px', color: 'var(--text-muted)', fontWeight: 500 }}>
              {activeDateRange.label}
            </span>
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
                          <button
                            type="button"
                            onClick={() => openConversation(log.recipientPhone)}
                            title="Open WhatsApp conversation history"
                            style={{
                              background: 'none',
                              border: 'none',
                              padding: 0,
                              marginTop: '2px',
                              fontSize: '12px',
                              fontFamily: 'monospace',
                              color: 'var(--primary)',
                              cursor: 'pointer',
                              textDecoration: 'underline',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px'
                            }}
                          >
                            <Phone size={11} />
                            {log.recipientPhone}
                          </button>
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
        {selectedLog && (() => {
          const matchedTpl = templates.find((t) => t.name === selectedLog.templateName);
          const tplHeader = matchedTpl?.components?.find((c) => c.type === 'HEADER');
          const tplBody = matchedTpl?.components?.find((c) => c.type === 'BODY');
          const tplFooter = matchedTpl?.components?.find((c) => c.type === 'FOOTER');
          const tplButtons = matchedTpl?.components?.find((c) => c.type === 'BUTTONS')?.buttons || [];

          const varsMap = selectedLog.variables || {};
          const interpolateText = (raw?: string) => {
            if (!raw) return '';
            return raw.replace(/\{\{([a-zA-Z0-9_-]+)\}\}/g, (match, key) =>
              varsMap[key] !== undefined && String(varsMap[key]).trim() !== ''
                ? String(varsMap[key])
                : match
            );
          };

          const resolvedHeaderMedia =
            selectedLog.headerContent && /^https?:\/\//i.test(selectedLog.headerContent)
              ? selectedLog.headerContent
              : tplHeader?.example?.header_handle?.[0] && /^https?:\/\//i.test(tplHeader.example.header_handle[0])
                ? tplHeader.example.header_handle[0]
                : undefined;

          let resolvedHeaderText = '';
          if (selectedLog.headerContent && !/^https?:\/\//i.test(selectedLog.headerContent)) {
            if (tplHeader?.format === 'TEXT' && tplHeader.text && /\{\{\d+\}\}/.test(tplHeader.text)) {
              resolvedHeaderText = tplHeader.text.replace(/\{\{\d+\}\}/g, selectedLog.headerContent);
            } else {
              resolvedHeaderText = selectedLog.headerContent;
            }
          } else if (tplHeader?.format === 'TEXT' && tplHeader.text) {
            resolvedHeaderText = interpolateText(tplHeader.text);
          }

          const resolvedBodyText =
            selectedLog.textBody || interpolateText(tplBody?.text || '');
          const resolvedFooterText = tplFooter?.text || '';
          const timeLabel = selectedLog.sentAt
            ? new Date(selectedLog.sentAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            : new Date(selectedLog.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

          return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '13px' }}>
              {/* Actual WhatsApp Bubble Preview */}
              {(resolvedBodyText || resolvedHeaderMedia || resolvedHeaderText) && (
                <div
                  style={{
                    padding: '14px',
                    borderRadius: '12px',
                    backgroundColor: 'var(--bg-page)',
                    border: '1px solid var(--border)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                    <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                      WhatsApp Message Preview
                    </span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Badge variant={selectedLog.direction === 'INBOUND' ? 'info' : 'primary'} size="sm">
                        {selectedLog.direction === 'INBOUND' ? 'Customer Inbound' : 'Outbound'}
                      </Badge>
                      {selectedLog.source && (
                        <Badge variant="neutral" size="sm">
                          {selectedLog.source}
                        </Badge>
                      )}
                    </div>
                  </div>

                  <div
                    style={{
                      alignSelf: selectedLog.direction === 'INBOUND' ? 'flex-start' : 'flex-end',
                      width: '100%',
                      maxWidth: '380px',
                      backgroundColor: 'var(--bg-surface)',
                      border: '1px solid var(--border)',
                      borderRadius: '10px',
                      overflow: 'hidden',
                      boxShadow: 'var(--card-shadow)'
                    }}
                  >
                    {resolvedHeaderMedia && (
                      <img
                        src={resolvedHeaderMedia}
                        alt="Message header media"
                        style={{
                          maxHeight: '190px',
                          width: '100%',
                          objectFit: 'cover',
                          display: 'block'
                        }}
                      />
                    )}

                    <div style={{ padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      {resolvedHeaderText && (
                        <div style={{ fontWeight: 700, fontSize: '13.5px', color: 'var(--text-primary)' }}>
                          {resolvedHeaderText}
                        </div>
                      )}

                      {resolvedBodyText && (
                        <div style={{ color: 'var(--text-primary)', lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>
                          {resolvedBodyText}
                        </div>
                      )}

                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginTop: '2px' }}>
                        <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                          {resolvedFooterText}
                        </span>
                        <span style={{ fontSize: '10.5px', color: 'var(--text-muted)', marginLeft: 'auto' }}>
                          {timeLabel}
                        </span>
                      </div>
                    </div>

                    {tplButtons.length > 0 && selectedLog.direction !== 'INBOUND' && (
                      <div style={{ borderTop: '1px solid var(--border)' }}>
                        {tplButtons.map((btn, idx) => (
                          <div
                            key={idx}
                            style={{
                              padding: '8px 12px',
                              textAlign: 'center',
                              fontSize: '12.5px',
                              fontWeight: 600,
                              color: 'var(--primary)',
                              borderTop: idx > 0 ? '1px solid var(--border)' : 'none'
                            }}
                          >
                            {btn.text}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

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
          );
        })()}
      </Modal>
    </div>
  );
};
