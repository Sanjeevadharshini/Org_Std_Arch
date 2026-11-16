import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  Plus,
  Trash2,
  Search,
  Key,
  Copy,
  Check,
  Activity,
  RefreshCw,
  Eye,
  EyeOff,
  Radio,
  Send,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Clock,
  Sparkles
} from 'lucide-react';
import { toast } from 'sonner';
import Swal from 'sweetalert2';

import { applicationService } from '../../../services/application.service';
import { getErrorMessage } from '../../../services/api';
import type { Application, CreateApplicationPayload } from '../../../types/application.types';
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
import { EmptyState, PageHeader } from '../../../components/common';

export const ApplicationListPage: React.FC = () => {
  const [applications, setApplications] = useState<Application[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters & Pagination state
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string | null>('');
  const [page, setPage] = useState(1);
  const [limit] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  // Key visibility toggles
  const [visibleKeys, setVisibleKeys] = useState<Record<string, boolean>>({});
  const [copiedKeyId, setCopiedKeyId] = useState<string | null>(null);
  const [pingingId, setPingingId] = useState<string | null>(null);

  // Debounce search input
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [search]);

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
  const [rateLimit, setRateLimit] = useState('120');
  const [submitting, setSubmitting] = useState(false);

  // Fetch applications list
  const fetchApplications = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const query: Record<string, unknown> = {
        page,
        limit,
        search: debouncedSearch || undefined
      };

      if (statusFilter === 'active') query.isActive = true;
      if (statusFilter === 'inactive') query.isActive = false;

      const data = await applicationService.getApplications(query);
      setApplications(data.applications);
      setTotalPages(data.totalPages);
      setTotalCount(data.total);
    } catch (err: unknown) {
      const msg = getErrorMessage(err);
      setError(msg);
      toast.error('Failed to load registered applications', { description: msg });
    } finally {
      setLoading(false);
    }
  }, [page, limit, debouncedSearch, statusFilter]);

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

  // Handle Create Application
  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.warning('Please enter an application name.');
      return;
    }

    try {
      setSubmitting(true);
      const payload: CreateApplicationPayload = {
        name: name.trim(),
        callbackUrl: callbackUrl.trim() || undefined,
        description: description.trim() || undefined,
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
      setName('');
      setCallbackUrl('');
      setDescription('');
      setRateLimit('120');
      onCloseAdd();
      onOpenKeyModal();

      fetchApplications();
    } catch (err: unknown) {
      const msg = getErrorMessage(err);
      toast.error('Failed to create application', { description: msg });
    } finally {
      setSubmitting(false);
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

  // Status Filter Options
  const statusOptions = useMemo(
    () => [
      { label: 'All Statuses', value: '' },
      { label: 'Active Only', value: 'active' },
      { label: 'Inactive Only', value: 'inactive' }
    ],
    []
  );

  // Compute summary stats
  const activeCount = useMemo(() => applications.filter((a) => a.isActive).length, [applications]);
  const verifiedCount = useMemo(
    () => applications.filter((a) => a.lastPingStatus === 'success').length,
    [applications]
  );

  return (
    <div className="page-container" style={{ padding: '28px 36px', maxWidth: '1440px', margin: '0 auto' }}>
      {/* High-UI Header with Outline Button */}
      <PageHeader
        title="Applications & Webhook Hub"
        description="Provision live developer API keys, register external services, and verify real-time webhook endpoints."
        actions={
          <Button
            variant="outline"
            onClick={onOpenAdd}
            icon={<Plus size={16} />}
          >
            Register Application
          </Button>
        }
      />

      {/* Analytics Stat Cards with Glass Aesthetics */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
          gap: '18px',
          marginBottom: '28px'
        }}
      >
        <StatCard
          title="Total Registered Apps"
          value={totalCount}
          icon={<Key size={20} />}
          description="Registered external products"
        />
        <StatCard
          title="Active Integrations"
          value={activeCount}
          icon={<Radio size={20} />}
          description="Authorized for API dispatch"
        />
        <StatCard
          title="Webhooks Verified"
          value={verifiedCount}
          icon={<ShieldCheck size={20} />}
          description="Responded HTTP 200 to ping"
        />
        <StatCard
          title="Default Rate Limit"
          value="120 req/m"
          icon={<Activity size={20} />}
          description="Per-app burst protection"
        />
      </div>

      {/* Filter and Search Bar with Clean Translucent Glass */}
      <div
        className="card"
        style={{
          padding: '18px 20px',
          marginBottom: '24px',
          display: 'flex',
          gap: '14px',
          flexWrap: 'wrap',
          alignItems: 'center',
          backgroundColor: 'var(--bg-surface)',
          border: '1px solid var(--border)',
          borderRadius: '10px',
          boxShadow: 'var(--card-shadow)',
          backdropFilter: 'blur(10px)'
        }}
      >
        <div style={{ flex: '1 1 280px' }}>
          <Input
            placeholder="Search by application name, ID, or callback URL..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            leftIcon={<Search size={16} />}
          />
        </div>
        <div style={{ width: '220px' }}>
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
            title="No applications registered yet"
            description="Generate your first API key to connect Lead Engine CRM, ERP, or custom webhooks."
            actionText="Register Application"
            onAction={onOpenAdd}
            icon={<Sparkles size={32} style={{ color: 'var(--primary)' }} />}
          />
        ) : (
          <div style={{ overflowX: 'auto' }}>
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
                              color: 'var(--text-muted)',
                              maxWidth: '260px',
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
                        {app.isActive ? (
                          <Badge variant="success">Active</Badge>
                        ) : (
                          <Badge variant="neutral">Disabled</Badge>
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
                            onClick={() => handleRegenerateKey(app)}
                            title="Regenerate API Key"
                          >
                            <RefreshCw size={15} />
                          </button>

                          <button
                            className="btn-icon"
                            onClick={() => handleDelete(app)}
                            title="Delete Application"
                            style={{ color: 'var(--danger)' }}
                          >
                            <Trash2 size={15} />
                          </button>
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
        {totalPages > 1 && (
          <div style={{ padding: '16px', borderTop: '1px solid var(--border)' }}>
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
        onClose={onCloseAdd}
        title="Register New External Application"
      >
        <form onSubmit={handleCreate}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
            <Input
              label="Application / Service Name"
              placeholder="e.g. TTM Matrimony Service or ERP Admissions"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />

            <Input
              label="Callback Webhook URL (Optional)"
              placeholder="https://crm.yourcompany.com/api/whatsapp-webhook"
              value={callbackUrl}
              onChange={(e) => setCallbackUrl(e.target.value)}
              helperText="Target URL where delivery receipts and incoming replies will be dispatched."
            />

            <Input
              label="Description (Optional)"
              placeholder="Brief note about what system connects here"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />

            <Input
              label="Rate Limit (Requests / Minute)"
              type="number"
              value={rateLimit}
              onChange={(e) => setRateLimit(e.target.value)}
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
              <Button variant="secondary" onClick={onCloseAdd} type="button">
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
    </div>
  );
};
