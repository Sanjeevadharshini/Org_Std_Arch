import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Search,
  RefreshCw,
  Terminal,
  Table2,
  Copy,
  FilterX,
  Clock,
  GitBranch,
  Building2
} from 'lucide-react';
import { toast } from 'sonner';

import { activityLogService } from '../../../services/activity-log.service';
import { applicationService } from '../../../services/application.service';
import { authService } from '../../../services/auth.service';
import { tenantService } from '../../../services/tenant.service';
import { getErrorMessage } from '../../../services/api';
import type {
  ActivityLogItem,
  ActivityLogLevel,
  ActivityLogStats
} from '../../../types/activity-log.types';
import type { Application } from '../../../types/application.types';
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
import { PageHeader, EmptyState } from '../../../components/common';

type DatePreset = '' | 'TODAY' | 'LAST_7_DAYS';
type ViewMode = 'TABLE' | 'CONSOLE';

const STAGE_LABELS: Record<string, string> = {
  API_DISPATCH: 'API Dispatch',
  META_API: 'Meta Graph API',
  META_WEBHOOK: 'Meta Webhook',
  BOT_RUNTIME: 'Bot Runtime',
  APP_CALLBACK: 'App Callback',
  TEMPLATE_SYNC: 'Template Sync',
  META_HEALTH: 'Meta Health',
  PING_TEST: 'Ping Test',
  BROADCAST: 'Broadcast'
};

const formatIstTimestamp = (iso: string): string => {
  const date = new Date(iso);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value || '00';
  return `${get('year')}-${get('month')}-${get('day')} ${get('hour')}:${get('minute')}:${get('second')} IST`;
};

const formatConsoleLine = (log: ActivityLogItem): string => {
  const lvl = log.level.padEnd(5, ' ');
  const parts = [`[${formatIstTimestamp(log.createdAt)}]`, `[${lvl}]`, `[${log.stage}]`, `${log.event}: ${log.message}`];
  if (log.requestId) parts.push(`requestId=${log.requestId}`);
  if (log.applicationName || log.applicationId) parts.push(`app=${log.applicationName || log.applicationId}`);
  if (log.templateName) parts.push(`template=${log.templateName}`);
  if (log.phone) parts.push(`phone=${log.phone}`);
  if (log.code) parts.push(`code=${log.code}`);
  if (log.httpStatus) parts.push(`http=${log.httpStatus}`);
  if (typeof log.latencyMs === 'number') parts.push(`latency=${log.latencyMs}ms`);
  return parts.join(' | ');
};

const getLevelBadgeVariant = (level: ActivityLogLevel): 'info' | 'warning' | 'danger' => {
  if (level === 'ERROR') return 'danger';
  if (level === 'WARN') return 'warning';
  return 'info';
};

export const ActivityLogsPage: React.FC = () => {
  const user = authService.getCurrentUser();
  const isSuperAdmin = user?.role === 'SUPER_ADMIN';

  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [selectedTenantId, setSelectedTenantId] = useState<string>(
    () => localStorage.getItem('selectedTenantId') || ''
  );
  const [applications, setApplications] = useState<Application[]>([]);

  const [logs, setLogs] = useState<ActivityLogItem[]>([]);
  const [stats, setStats] = useState<ActivityLogStats>({ total: 0, info: 0, warn: 0, error: 0 });
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const limit = 25;

  const [viewMode, setViewMode] = useState<ViewMode>('TABLE');
  const [autoRefresh, setAutoRefresh] = useState(false);

  const [searchInput, setSearchInput] = useState('');
  const [submittedSearch, setSubmittedSearch] = useState('');
  const [levelFilter, setLevelFilter] = useState<string>('');
  const [stageFilter, setStageFilter] = useState<string>('');
  const [appFilter, setAppFilter] = useState<string>('');
  const [datePreset, setDatePreset] = useState<DatePreset>('');

  const { isOpen: isTraceOpen, onOpen: onOpenTrace, onClose: onCloseTrace } = useDisclosure();
  const [selectedLog, setSelectedLog] = useState<ActivityLogItem | null>(null);
  const [traceLogs, setTraceLogs] = useState<ActivityLogItem[]>([]);
  const [traceLoading, setTraceLoading] = useState(false);

  useEffect(() => {
    if (!isSuperAdmin) return;
    tenantService
      .getTenants({ page: 1, limit: 50 })
      .then((res) => setTenants(res.items || []))
      .catch(() => {});
  }, [isSuperAdmin]);

  useEffect(() => {
    if (isSuperAdmin && !selectedTenantId) return;
    applicationService
      .getApplications({ page: 1, limit: 100 })
      .then((res) => setApplications(res.items || []))
      .catch(() => setApplications([]));
  }, [isSuperAdmin, selectedTenantId]);

  const dateRange = useMemo(() => {
    if (!datePreset) return {};
    const now = new Date();
    if (datePreset === 'TODAY') {
      const start = new Date(now);
      start.setHours(0, 0, 0, 0);
      return { startDate: start.toISOString(), endDate: now.toISOString() };
    }
    const start = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    return { startDate: start.toISOString(), endDate: now.toISOString() };
  }, [datePreset]);

  const fetchLogsAndStats = useCallback(
    async (silent = false) => {
      if (isSuperAdmin && !selectedTenantId) {
        setLogs([]);
        setLoading(false);
        return;
      }

      if (!silent) setLoading(true);
      try {
        const baseParams = {
          stage: stageFilter || undefined,
          applicationId: appFilter || undefined,
          search: submittedSearch || undefined,
          ...dateRange
        };

        const [logsRes, statsRes] = await Promise.all([
          activityLogService.getLogs({
            page,
            limit,
            level: levelFilter || undefined,
            ...baseParams
          }),
          activityLogService.getStats(baseParams)
        ]);

        setLogs(logsRes.items || []);
        setTotal(logsRes.total || 0);
        setTotalPages(logsRes.totalPages || 1);
        setStats(statsRes || { total: 0, info: 0, warn: 0, error: 0 });
      } catch (err) {
        if (!silent) {
          toast.error('Failed to load activity logs', { description: getErrorMessage(err) });
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [isSuperAdmin, selectedTenantId, page, levelFilter, stageFilter, appFilter, submittedSearch, dateRange]
  );

  useEffect(() => {
    fetchLogsAndStats(false);
  }, [fetchLogsAndStats]);

  useEffect(() => {
    if (!autoRefresh) return;
    const timer = setInterval(() => {
      void fetchLogsAndStats(true);
    }, 5000);
    return () => clearInterval(timer);
  }, [autoRefresh, fetchLogsAndStats]);

  const handleOpenTrace = async (log: ActivityLogItem) => {
    setSelectedLog(log);
    onOpenTrace();
    if (!log.requestId) {
      setTraceLogs([log]);
      return;
    }
    setTraceLoading(true);
    try {
      const items = await activityLogService.getTrace(log.requestId);
      setTraceLogs(items.length > 0 ? items : [log]);
    } catch {
      setTraceLogs([log]);
    } finally {
      setTraceLoading(false);
    }
  };

  const handleCopyConsole = () => {
    if (!logs.length) return;
    const text = logs.map(formatConsoleLine).join('\n');
    navigator.clipboard.writeText(text);
    toast.success(`Copied ${logs.length} log lines to clipboard`);
  };

  const handleResetFilters = () => {
    setSearchInput('');
    setSubmittedSearch('');
    setLevelFilter('');
    setStageFilter('');
    setAppFilter('');
    setDatePreset('');
    setPage(1);
  };

  return (
    <div className="page-container" style={{ maxWidth: '1440px' }}>
      <PageHeader
        title="System Activity Logs"
        description="Real-time runtime trace of API dispatches, Meta webhooks, Bot Studio matches, and application callbacks (auto-cleans after 10 days)."
        actions={
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            {isSuperAdmin && (
              <Dropdown
                value={selectedTenantId}
                onChange={(val) => {
                  localStorage.setItem('selectedTenantId', String(val));
                  setSelectedTenantId(String(val));
                  setPage(1);
                }}
                options={[
                  { label: 'Select Workspace...', value: '' },
                  ...tenants.map((t) => ({ label: t.name, value: t._id }))
                ]}
                placeholder="Select Workspace"
              />
            )}
            <Button
              variant={autoRefresh ? 'primary' : 'outline'}
              size="sm"
              onClick={() => setAutoRefresh((prev) => !prev)}
              icon={<RefreshCw size={14} className={autoRefresh ? 'animate-spin' : ''} />}
            >
              {autoRefresh ? 'Live (5s)' : 'Live Off'}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setViewMode((v) => (v === 'TABLE' ? 'CONSOLE' : 'TABLE'))}
              icon={viewMode === 'TABLE' ? <Terminal size={14} /> : <Table2 size={14} />}
            >
              {viewMode === 'TABLE' ? 'Log Console View' : 'Table View'}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => fetchLogsAndStats(false)}
              icon={<RefreshCw size={14} />}
            >
              Refresh
            </Button>
          </div>
        }
      />

      {isSuperAdmin && !selectedTenantId ? (
        <EmptyState
          icon={<Building2 size={28} />}
          title="Select a Tenant Workspace"
          description="Choose a workspace from the top selector to inspect its live application execution and webhook activity logs."
        />
      ) : (
        <>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))',
              gap: '12px',
              marginBottom: '14px'
            }}
          >
            <StatCard
              compact
              title="Total Events"
              value={stats.total.toLocaleString()}
              icon={<Activity size={18} style={{ color: 'var(--primary)' }} />}
            />
            <StatCard
              compact
              title="Info Events"
              value={stats.info.toLocaleString()}
              icon={<CheckCircle2 size={18} style={{ color: 'var(--info)' }} />}
            />
            <StatCard
              compact
              title="Warnings / Skips"
              value={stats.warn.toLocaleString()}
              icon={<AlertTriangle size={18} style={{ color: 'var(--warning)' }} />}
            />
            <StatCard
              compact
              title="Errors / Failures"
              value={stats.error.toLocaleString()}
              icon={<XCircle size={18} style={{ color: 'var(--danger)' }} />}
            />
          </div>

          {/* Filters */}
          <div
            className="card"
            style={{
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid var(--border)',
              borderRadius: '12px',
              padding: '12px 14px',
              marginBottom: '14px',
              display: 'flex',
              flexWrap: 'wrap',
              gap: '10px',
              alignItems: 'center'
            }}
          >
            <div style={{ flex: '2 1 230px', minWidth: '200px' }}>
              <Input
                placeholder="Search phone, requestId, template, code... (Enter)"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    setSubmittedSearch(searchInput.trim());
                    setPage(1);
                  }
                }}
                leftIcon={<Search size={15} />}
              />
            </div>

            <div style={{ flex: '1 1 130px', minWidth: '120px' }}>
              <Dropdown
                value={levelFilter}
                onChange={(val) => {
                  setLevelFilter(val ? String(val) : '');
                  setPage(1);
                }}
                placeholder="Level"
                options={[
                  { label: 'INFO', value: 'INFO' },
                  { label: 'WARN', value: 'WARN' },
                  { label: 'ERROR', value: 'ERROR' }
                ]}
              />
            </div>

            <div style={{ flex: '1 1 150px', minWidth: '140px' }}>
              <Dropdown
                value={stageFilter}
                onChange={(val) => {
                  setStageFilter(val ? String(val) : '');
                  setPage(1);
                }}
                placeholder="Stage"
                options={Object.entries(STAGE_LABELS).map(([value, label]) => ({ label, value }))}
              />
            </div>

            <div style={{ flex: '1 1 160px', minWidth: '145px' }}>
              <Dropdown
                value={appFilter}
                onChange={(val) => {
                  setAppFilter(val ? String(val) : '');
                  setPage(1);
                }}
                placeholder="Application"
                options={applications.map((a) => ({ label: a.name, value: a.appId }))}
              />
            </div>

            <div style={{ flex: '1 1 145px', minWidth: '130px' }}>
              <Dropdown
                value={datePreset}
                onChange={(val) => {
                  setDatePreset((val ? String(val) : '') as DatePreset);
                  setPage(1);
                }}
                placeholder="Period (10d)"
                options={[
                  { label: 'Today', value: 'TODAY' },
                  { label: 'Last 7 Days', value: 'LAST_7_DAYS' }
                ]}
              />
            </div>

            <Button variant="ghost" size="sm" onClick={handleResetFilters} icon={<FilterX size={14} />}>
              Reset
            </Button>
          </div>

          {/* Content */}
          {loading ? (
            <div className="card" style={{ padding: '20px', backgroundColor: 'var(--bg-surface)', borderRadius: '12px', border: '1px solid var(--border)' }}>
              <Skeleton height={44} style={{ marginBottom: '10px' }} />
              <Skeleton height={44} style={{ marginBottom: '10px' }} />
              <Skeleton height={44} />
            </div>
          ) : logs.length === 0 ? (
            <EmptyState
              icon={<Activity size={28} />}
              title="No Activity Logs Found"
              description="Trigger an API message, run a Bot Studio reply, or sync templates with Meta to see live execution logs here."
            />
          ) : viewMode === 'CONSOLE' ? (
            <div
              style={{
                backgroundColor: 'var(--bg-surface)',
                border: '1px solid var(--border)',
                borderRadius: '12px',
                overflow: 'hidden'
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '10px 16px',
                  borderBottom: '1px solid var(--border)',
                  backgroundColor: 'var(--table-header-bg)'
                }}
              >
                <span style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--text-primary)' }}>
                  Execution Log Stream ({logs.length} entries on this page)
                </span>
                <Button variant="outline" size="sm" onClick={handleCopyConsole} icon={<Copy size={13} />}>
                  Copy Visible Logs
                </Button>
              </div>
              <div
                style={{
                  padding: '14px 16px',
                  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
                  fontSize: '12px',
                  lineHeight: 1.7,
                  overflowX: 'auto',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px'
                }}
              >
                {logs.map((log) => (
                  <div
                    key={log._id}
                    onClick={() => handleOpenTrace(log)}
                    style={{
                      cursor: 'pointer',
                      padding: '4px 8px',
                      borderRadius: '6px',
                      backgroundColor: 'var(--table-header-bg)',
                      color:
                        log.level === 'ERROR'
                          ? 'var(--danger)'
                          : log.level === 'WARN'
                          ? 'var(--warning)'
                          : 'var(--text-primary)',
                      whiteSpace: 'nowrap'
                    }}
                    title="Click to inspect full request journey"
                  >
                    {formatConsoleLine(log)}
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div
              style={{
                backgroundColor: 'var(--bg-surface)',
                border: '1px solid var(--border)',
                borderRadius: '12px',
                overflow: 'hidden'
              }}
            >
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                  <thead>
                    <tr style={{ backgroundColor: 'var(--table-header-bg)', borderBottom: '1px solid var(--border)', textAlign: 'left' }}>
                      <th style={{ padding: '12px 14px', fontWeight: 600, color: 'var(--text-muted)' }}>Time (IST)</th>
                      <th style={{ padding: '12px 14px', fontWeight: 600, color: 'var(--text-muted)' }}>Level</th>
                      <th style={{ padding: '12px 14px', fontWeight: 600, color: 'var(--text-muted)' }}>Stage / App</th>
                      <th style={{ padding: '12px 14px', fontWeight: 600, color: 'var(--text-muted)' }}>Phone / Template</th>
                      <th style={{ padding: '12px 14px', fontWeight: 600, color: 'var(--text-muted)' }}>Activity & Details</th>
                      <th style={{ padding: '12px 14px', fontWeight: 600, color: 'var(--text-muted)', textAlign: 'right' }}>Trace</th>
                    </tr>
                  </thead>
                  <tbody>
                    {logs.map((log) => (
                      <tr
                        key={log._id}
                        style={{
                          borderBottom: '1px solid var(--border)',
                          verticalAlign: 'top'
                        }}
                      >
                        <td style={{ padding: '12px 14px', whiteSpace: 'nowrap', color: 'var(--text-muted)', fontSize: '12px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                            <Clock size={12} />
                            {formatIstTimestamp(log.createdAt)}
                          </div>
                        </td>
                        <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                          <Badge variant={getLevelBadgeVariant(log.level)}>{log.level}</Badge>
                        </td>
                        <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                          <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                            {STAGE_LABELS[log.stage] || log.stage}
                          </div>
                          {(log.applicationName || log.applicationId) && (
                            <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                              {log.applicationName || log.applicationId}
                            </div>
                          )}
                        </td>
                        <td style={{ padding: '12px 14px' }}>
                          {log.phone && (
                            <div style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '12.5px' }}>
                              +{log.phone.replace(/^\+/, '')}
                            </div>
                          )}
                          {log.templateName && (
                            <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                              {log.templateName}
                            </div>
                          )}
                          {!log.phone && !log.templateName && (
                            <span style={{ color: 'var(--text-muted)', fontSize: '12px' }}>—</span>
                          )}
                        </td>
                        <td style={{ padding: '12px 14px', maxWidth: '460px' }}>
                          <div style={{ fontWeight: 600, color: 'var(--text-primary)', marginBottom: '2px' }}>
                            {log.event}
                            {log.code && (
                              <span style={{ marginLeft: '8px', fontSize: '11px', color: 'var(--text-muted)', fontWeight: 500 }}>
                                [{log.code}]
                              </span>
                            )}
                            {typeof log.latencyMs === 'number' && (
                              <span style={{ marginLeft: '6px', fontSize: '11px', color: 'var(--text-muted)', fontWeight: 500 }}>
                                ({log.latencyMs}ms)
                              </span>
                            )}
                          </div>
                          <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)', wordBreak: 'break-word' }}>
                            {log.message}
                          </div>
                        </td>
                        <td style={{ padding: '12px 14px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleOpenTrace(log)}
                            icon={<GitBranch size={13} />}
                          >
                            Details
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {totalPages > 1 && (
                <div style={{ padding: '12px 16px', borderTop: '1px solid var(--border)' }}>
                  <Pagination
                    page={page}
                    totalPages={totalPages}
                    total={total}
                    limit={limit}
                    onPageChange={setPage}
                  />
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* Request Journey Trace Modal */}
      <Modal
        isOpen={isTraceOpen}
        onClose={onCloseTrace}
        title={selectedLog?.requestId ? `Request Journey (${selectedLog.requestId})` : 'Activity Log Details'}
        size="lg"
      >
        {traceLoading ? (
          <div style={{ padding: '16px' }}>
            <Skeleton height={48} style={{ marginBottom: '10px' }} />
            <Skeleton height={48} />
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {traceLogs.map((step, idx) => (
              <div
                key={step._id || idx}
                style={{
                  border: '1px solid var(--border)',
                  borderRadius: '10px',
                  padding: '12px 14px',
                  backgroundColor: 'var(--table-header-bg)'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px', gap: '8px', flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Badge variant={getLevelBadgeVariant(step.level)}>{step.level}</Badge>
                    <strong style={{ fontSize: '13px', color: 'var(--text-primary)' }}>
                      {STAGE_LABELS[step.stage] || step.stage} — {step.event}
                    </strong>
                  </div>
                  <span style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                    {formatIstTimestamp(step.createdAt)}
                    {typeof step.latencyMs === 'number' ? ` · ${step.latencyMs}ms` : ''}
                  </span>
                </div>
                <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)', marginBottom: step.metadata ? '8px' : 0 }}>
                  {step.message}
                </div>
                {step.metadata && (
                  <pre
                    style={{
                      margin: 0,
                      padding: '8px 10px',
                      borderRadius: '6px',
                      backgroundColor: 'var(--bg-surface)',
                      border: '1px solid var(--border)',
                      fontSize: '11.5px',
                      overflowX: 'auto',
                      color: 'var(--text-primary)'
                    }}
                  >
                    {JSON.stringify(step.metadata, null, 2)}
                  </pre>
                )}
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
};
