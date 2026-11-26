import React, { useEffect, useState, useCallback } from 'react';
import {
  RefreshCw,
  ShieldCheck,
  Layers,
  MessageSquare,
  CheckCircle2,
  Activity,
  Copy,
  Check,
  Pencil,
  AlertCircle,
  Building2,
  XCircle
} from 'lucide-react';
import { toast } from 'sonner';

import { metaHealthService } from '../../../services/meta-health.service';
import { authService } from '../../../services/auth.service';
import { tenantService } from '../../../services/tenant.service';
import { getErrorMessage } from '../../../services/api';
import type { MetaHealth, UpdateMetaConfigPayload } from '../../../types/meta-health.types';
import type { Tenant } from '../../../types/tenant.types';
import { useDisclosure } from '../../../hooks';
import { Button, Input, Badge, Skeleton, Modal, Dropdown } from '../../../components/ui';
import { StatCard } from '../../../components/data-display';
import { PageHeader, EmptyState } from '../../../components/common';

export const MetaHealthPage: React.FC = () => {
  const currentUser = authService.getCurrentUser();
  const isSuperAdmin = currentUser?.role === 'SUPER_ADMIN';

  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [selectedTenantId, setSelectedTenantId] = useState<string | null>(() =>
    isSuperAdmin ? localStorage.getItem('triune_active_tenant_id') : null
  );
  const activeTenant = selectedTenantId ? tenants.find((t) => t._id === selectedTenantId) || null : null;

  const [health, setHealth] = useState<MetaHealth | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Edit Config Modal state
  const { isOpen: isEditOpen, onOpen: onOpenEdit, onClose: onCloseEdit } = useDisclosure();
  const [editWabaId, setEditWabaId] = useState('');
  const [editBmId, setEditBmId] = useState('');
  const [editBusinessName, setEditBusinessName] = useState('');
  const [editPhoneId, setEditPhoneId] = useState('');
  const [editDisplayPhone, setEditDisplayPhone] = useState('');
  const [editVerifiedName, setEditVerifiedName] = useState('');
  const [savingConfig, setSavingConfig] = useState(false);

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
  };

  // Fetch Meta Account Health
  const fetchHealth = useCallback(async () => {
    if (isSuperAdmin && !selectedTenantId) {
      setHealth(null);
      setError(null);
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);
      const data = await metaHealthService.getHealth();
      setHealth(data);
    } catch (err: unknown) {
      if ((err as any)?.response?.status === 403) {
        window.dispatchEvent(new CustomEvent('auth:session-changed'));
        return;
      }
      const msg = getErrorMessage(err);
      setError(msg);
      toast.error('Failed to load Meta Account Health', { description: msg });
    } finally {
      setLoading(false);
    }
  }, [isSuperAdmin, selectedTenantId]);

  useEffect(() => {
    fetchHealth();
  }, [fetchHealth]);

  // Sync with Meta Graph API
  const handleSync = async () => {
    try {
      setSyncing(true);
      const result = await metaHealthService.syncWithMeta();
      setHealth(result.health);
      if (result.success) {
        toast.success(result.message);
      } else {
        toast.error('Meta Sync Failed', { description: result.message });
      }
    } catch (err: unknown) {
      const msg = getErrorMessage(err);
      toast.error('Meta Sync Failed', { description: msg });
    } finally {
      setSyncing(false);
    }
  };

  // Copy helper
  const handleCopy = (text: string, id: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    toast.success(`${label} copied!`);
    setTimeout(() => setCopiedId(null), 2000);
  };

  // Open Edit Config Modal
  const handleOpenConfigModal = () => {
    setEditWabaId(health?.wabaId ?? '');
    setEditBmId(health?.businessManagerId ?? '');
    setEditBusinessName(health?.businessName && health.businessName !== 'N/A' ? health.businessName : '');
    setEditPhoneId(health?.phoneNumberId ?? '');
    setEditDisplayPhone(health?.displayPhoneNumber && health.displayPhoneNumber !== 'N/A' ? health.displayPhoneNumber : '');
    setEditVerifiedName(health?.verifiedName && health.verifiedName !== 'N/A' ? health.verifiedName : '');
    onOpenEdit();
  };

  // Save Config Changes
  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSavingConfig(true);
      const payload: UpdateMetaConfigPayload = {
        wabaId: editWabaId.trim() || undefined,
        businessManagerId: editBmId.trim() || undefined,
        businessName: editBusinessName.trim() || undefined,
        phoneNumberId: editPhoneId.trim() || undefined,
        displayPhoneNumber: editDisplayPhone.trim() || undefined,
        verifiedName: editVerifiedName.trim() || undefined
      };

      const updated = await metaHealthService.updateConfig(payload);
      setHealth(updated);
      toast.success('Meta Account credentials updated successfully!');
      onCloseEdit();
    } catch (err: unknown) {
      const msg = getErrorMessage(err);
      toast.error('Failed to update Meta configuration', { description: msg });
    } finally {
      setSavingConfig(false);
    }
  };

  // Format Tier display label
  const getTierLabel = (tier?: string) => {
    switch (tier) {
      case 'TIER_50':
        return 'Tier 50 (50 msgs/24h)';
      case 'TIER_250':
        return 'Tier 250 (250 msgs/24h)';
      case 'TIER_1K':
        return 'Tier 1K (1,000 msgs/24h)';
      case 'TIER_10K':
        return 'Tier 10K (10,000 msgs/24h)';
      case 'TIER_100K':
        return 'Tier 100K (100,000 msgs/24h)';
      case 'TIER_UNLIMITED':
        return 'Unlimited Tier';
      default:
        return tier ? tier.replace('TIER_', 'Tier ') : 'N/A';
    }
  };

  const usagePercent =
    health && health.tierLimit > 0
      ? Math.min(100, Math.round((health.current24HrUsage / health.tierLimit) * 100))
      : 0;

  return (
    <div className="page-container" style={{ maxWidth: '1440px' }}>
      {/* High-UI Header */}
      <PageHeader
        title="Meta Live Account Health"
        description={
          isSuperAdmin && activeTenant
            ? `Real-time WhatsApp Business Account (WABA) health for "${activeTenant.name}" (${activeTenant.keyword}).`
            : 'Real-time WhatsApp Business Account (WABA) messaging tier, quality rating, and Meta Graph API synchronization.'
        }
        actions={
          !isSuperAdmin || Boolean(selectedTenantId) ? (
            <div style={{ display: 'flex', gap: '10px' }}>
              <Button
                variant="outline"
                onClick={handleOpenConfigModal}
                disabled={loading}
                icon={<Pencil size={15} />}
              >
                Configure Meta IDs
              </Button>
              <Button
                variant="primary"
                onClick={handleSync}
                loading={syncing}
                disabled={loading || !health}
                icon={<RefreshCw size={15} className={syncing ? 'animate-spin' : ''} />}
              >
                {syncing ? 'Syncing...' : 'Sync with Meta'}
              </Button>
            </div>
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
              Meta Cloud API credentials are scoped per tenant workspace. Select one above.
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
            description="Choose a tenant from the workspace selector above to inspect or sync its Meta WhatsApp Business Account health."
            icon={<Building2 size={32} style={{ color: 'var(--primary)' }} />}
          />
        </div>
      ) : loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <Skeleton count={1} height={60} />
          <Skeleton count={3} height={200} />
        </div>
      ) : error ? (
        <div className="card" style={{ padding: '48px', textAlign: 'center', backgroundColor: 'var(--bg-surface)' }}>
          <AlertCircle size={36} style={{ color: 'var(--danger)', margin: '0 auto 16px' }} />
          <p style={{ color: 'var(--danger)', fontWeight: 600, marginBottom: '16px' }}>{error}</p>
          <Button variant="outline" onClick={fetchHealth}>
            Try Again
          </Button>
        </div>
      ) : health ? (
        <>
          {/* Top Compact StatCards Bar */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: '12px',
              marginBottom: '20px'
            }}
          >
            <StatCard
              compact
              title="Meta Quality Rating"
              value={health.qualityRating === 'GREEN' ? 'High (Green)' : health.qualityRating}
              icon={<Activity size={18} style={{ color: 'var(--success)' }} />}
            />
            <StatCard
              compact
              title="Messaging Limit Tier"
              value={`${getTierLabel(health.messagingTier).split(' (')[0]} (${health.tierLimit.toLocaleString()}/day)`}
              icon={<Layers size={18} />}
            />
            <StatCard
              compact
              title="24-Hr Conversation Usage"
              value={`${health.current24HrUsage.toLocaleString()} / ${health.tierLimit.toLocaleString()}`}
              icon={<MessageSquare size={18} />}
            />
            <StatCard
              compact
              title="Phone Verified Status"
              value={
                health.codeVerificationStatus === 'VERIFIED'
                  ? 'Verified'
                  : health.codeVerificationStatus === 'EXPIRED'
                  ? 'Active (Test Number)'
                  : 'Unverified'
              }
              icon={
                <ShieldCheck
                  size={18}
                  style={{
                    color:
                      health.codeVerificationStatus === 'VERIFIED' || health.codeVerificationStatus === 'EXPIRED'
                        ? 'var(--success)'
                        : 'var(--warning)'
                  }}
                />
              }
            />
          </div>

          {/* Main 2-Column Responsive Dashboard Layout */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 360px), 1fr))',
              gap: '20px',
              alignItems: 'stretch'
            }}
          >
            {/* Column 1: Active Messaging Tier & 24-Hour Rolling Quota */}
            <div
              className="card"
              style={{
                backgroundColor: 'var(--bg-surface)',
                border: '1px solid var(--border)',
                borderRadius: '12px',
                padding: '24px',
                boxShadow: 'var(--card-shadow)',
                display: 'flex',
                flexDirection: 'column',
                gap: '20px'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <h3 style={{ fontSize: '16px', fontWeight: 700, color: 'var(--text-primary)' }}>
                    Messaging Limit & Rolling Quota
                  </h3>
                  <p style={{ fontSize: '12.5px', color: 'var(--text-muted)', marginTop: '2px' }}>
                    Active 24-hour business-initiated conversation allowance from Meta
                  </p>
                </div>
                <Badge variant={health.qualityRating === 'GREEN' ? 'success' : 'warning'}>
                  <CheckCircle2 size={13} style={{ marginRight: '4px' }} />
                  {health.qualityRating === 'GREEN' ? 'Healthy Rating' : health.qualityRating}
                </Badge>
              </div>

              {/* Active Tier Highlight Box */}
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '16px 20px',
                  backgroundColor: 'var(--table-header-bg)',
                  borderRadius: '10px',
                  border: '1px solid var(--border)'
                }}
              >
                <div>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                    Assigned Account Tier
                  </div>
                  <div style={{ fontSize: '20px', fontWeight: 800, color: 'var(--text-primary)', marginTop: '4px' }}>
                    {getTierLabel(health.messagingTier).split(' (')[0]}
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
                    Up to <strong>{health.tierLimit.toLocaleString()}</strong> unique recipient phone numbers / 24 hrs
                  </div>
                </div>
                <Badge variant="primary" style={{ padding: '6px 12px', fontSize: '12px', fontWeight: 600 }}>
                  Active Live Tier
                </Badge>
              </div>

              {/* Visual Usage Progress Bar */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px', fontSize: '13px' }}>
                  <span style={{ color: 'var(--text-muted)' }}>
                    Rolling 24-hr Usage: <strong style={{ color: 'var(--text-primary)' }}>{health.current24HrUsage.toLocaleString()}</strong> of {health.tierLimit.toLocaleString()} conversations
                  </span>
                  <span style={{ fontWeight: 600, color: 'var(--primary)' }}>
                    {(health.tierLimit - health.current24HrUsage).toLocaleString()} remaining
                  </span>
                </div>
                <div
                  style={{
                    height: '10px',
                    backgroundColor: 'var(--table-header-bg)',
                    borderRadius: '999px',
                    overflow: 'hidden',
                    border: '1px solid var(--border)'
                  }}
                >
                  <div
                    style={{
                      height: '100%',
                      width: `${usagePercent}%`,
                      backgroundColor: usagePercent > 80 ? 'var(--danger)' : 'var(--primary)',
                      borderRadius: '999px',
                      transition: 'width 0.4s ease'
                    }}
                  />
                </div>
              </div>

              {/* Genuine Meta API Quality & Policy Checklist */}
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px',
                  padding: '16px',
                  backgroundColor: 'var(--table-header-bg)',
                  borderRadius: '8px',
                  border: '1px solid var(--border)'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '13px' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Meta Quality Status:</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: 'var(--success)' }} />
                    <span style={{ fontWeight: 600, color: 'var(--success)' }}>
                      {health.qualityRating === 'GREEN' ? 'High Quality (Green)' : health.qualityRating}
                    </span>
                  </div>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '13px' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Free Service Conversations:</span>
                  <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>1,000 Free / Month (WABA allowance)</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '13px' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Rolling Window Scope:</span>
                  <span style={{ fontWeight: 500, color: 'var(--text-secondary)' }}>24-hour session per unique recipient</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '13px' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Last Meta API Sync:</span>
                  <Badge variant={health.lastSyncStatus === 'success' ? 'success' : 'danger'}>
                    {health.lastSyncStatus === 'success' ? 'Synced' : 'Sync Failed'} ({health.graphApiVersion ?? 'N/A'})
                  </Badge>
                </div>
              </div>
            </div>

            {/* Column 2: Meta WABA Credentials & Phone Number Details */}
            <div
              className="card"
              style={{
                backgroundColor: 'var(--bg-surface)',
                border: '1px solid var(--border)',
                borderRadius: '12px',
                padding: '24px',
                boxShadow: 'var(--card-shadow)',
                display: 'flex',
                flexDirection: 'column',
                gap: '18px'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <h3 style={{ fontSize: '16px', fontWeight: 700, color: 'var(--text-primary)' }}>
                    WhatsApp Business Account (WABA)
                  </h3>
                  <p style={{ fontSize: '12.5px', color: 'var(--text-muted)', marginTop: '2px' }}>
                    Linked Meta Business Portfolio & Cloud API Endpoint
                  </p>
                </div>
                <Badge variant="neutral">Meta Graph {health.graphApiVersion}</Badge>
              </div>

              {/* Key Credentials Table */}
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px',
                  backgroundColor: 'var(--table-header-bg)',
                  padding: '16px',
                  borderRadius: '8px',
                  border: '1px solid var(--border)'
                }}
              >
                {/* Verified Display Name */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '12px', color: 'var(--text-muted)', fontWeight: 500 }}>
                    Verified Display Name
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <strong style={{ fontSize: '13.5px', color: 'var(--text-primary)' }}>{health.verifiedName}</strong>
                    <Badge variant={health.nameStatus === 'REJECTED' ? 'danger' : 'success'}>
                      {health.nameStatus === 'AVAILABLE_WITHOUT_REVIEW' ? 'Available' : health.nameStatus}
                    </Badge>
                  </div>
                </div>

                {/* Display Phone Number */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '12px', color: 'var(--text-muted)', fontWeight: 500 }}>
                    Sender Phone Number
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <code style={{ fontSize: '13px', color: 'var(--text-primary)' }}>{health.displayPhoneNumber}</code>
                    <button
                      className="btn-icon"
                      style={{ padding: '2px', width: '22px', height: '22px' }}
                      onClick={() => handleCopy(health.displayPhoneNumber, 'phone', 'Phone Number')}
                      title="Copy Phone Number"
                    >
                      {copiedId === 'phone' ? <Check size={13} style={{ color: 'var(--success)' }} /> : <Copy size={13} />}
                    </button>
                  </div>
                </div>

                {/* WABA ID */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '12px', color: 'var(--text-muted)', fontWeight: 500 }}>
                    WABA ID
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <code style={{ fontSize: '12px', color: 'var(--text-primary)' }}>{health.wabaId}</code>
                    <button
                      className="btn-icon"
                      style={{ padding: '2px', width: '22px', height: '22px' }}
                      onClick={() => handleCopy(health.wabaId, 'waba', 'WABA ID')}
                      title="Copy WABA ID"
                    >
                      {copiedId === 'waba' ? <Check size={13} style={{ color: 'var(--success)' }} /> : <Copy size={13} />}
                    </button>
                  </div>
                </div>

                {/* Business Manager ID */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '12px', color: 'var(--text-muted)', fontWeight: 500 }}>
                    Business Manager ID
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <code style={{ fontSize: '12px', color: 'var(--text-primary)' }}>{health.businessManagerId}</code>
                    <button
                      className="btn-icon"
                      style={{ padding: '2px', width: '22px', height: '22px' }}
                      onClick={() => handleCopy(health.businessManagerId, 'bm', 'Business Manager ID')}
                      title="Copy Business Manager ID"
                    >
                      {copiedId === 'bm' ? <Check size={13} style={{ color: 'var(--success)' }} /> : <Copy size={13} />}
                    </button>
                  </div>
                </div>

                {/* Phone Number ID */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '12px', color: 'var(--text-muted)', fontWeight: 500 }}>
                    Phone Number ID
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <code style={{ fontSize: '12px', color: 'var(--text-primary)' }}>{health.phoneNumberId}</code>
                    <button
                      className="btn-icon"
                      style={{ padding: '2px', width: '22px', height: '22px' }}
                      onClick={() => handleCopy(health.phoneNumberId, 'phoneId', 'Phone Number ID')}
                      title="Copy Phone ID"
                    >
                      {copiedId === 'phoneId' ? <Check size={13} style={{ color: 'var(--success)' }} /> : <Copy size={13} />}
                    </button>
                  </div>
                </div>
              </div>

              {/* Sync Info Footer */}
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  fontSize: '12px',
                  color: 'var(--text-muted)',
                  marginTop: 'auto'
                }}
              >
                <span>
                  Last Synced:{' '}
                  <strong style={{ color: 'var(--text-primary)' }}>
                    {health.lastSyncedAt ? new Date(health.lastSyncedAt).toLocaleString() : 'N/A'}
                  </strong>
                </span>
                <span
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                    color: health.lastSyncStatus === 'success' ? 'var(--success)' : 'var(--danger)',
                    fontWeight: 600
                  }}
                >
                  {health.lastSyncStatus === 'success' ? (
                    <>
                      <CheckCircle2 size={13} /> Meta Sync: Healthy
                    </>
                  ) : (
                    <>
                      <XCircle size={13} /> Meta Sync: Attention Needed
                    </>
                  )}
                </span>
              </div>
            </div>
          </div>
        </>
      ) : (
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
            title="Meta Cloud API Not Configured"
            description="Add your WhatsApp Business Account (WABA) ID and Phone Number ID to start tracking live Meta health, tier limits, and quality rating."
            actionText="Configure Meta IDs"
            onAction={handleOpenConfigModal}
            icon={<ShieldCheck size={32} style={{ color: 'var(--primary)' }} />}
          />
        </div>
      )}

      {/* Edit Meta Configuration Modal */}
      <Modal
        isOpen={isEditOpen}
        onClose={onCloseEdit}
        title="Configure Meta Cloud API Credentials"
      >
        <form onSubmit={handleSaveConfig} noValidate>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <Input
              label="Business Organization Name"
              value={editBusinessName}
              onChange={(e) => setEditBusinessName(e.target.value)}
              placeholder="e.g. Triune Techmentors LLP"
              required
            />

            <Input
              label="Verified Sender Display Name"
              value={editVerifiedName}
              onChange={(e) => setEditVerifiedName(e.target.value)}
              placeholder="e.g. TTM WhatsApp Official"
              required
            />

            <Input
              label="Display Phone Number"
              value={editDisplayPhone}
              onChange={(e) => setEditDisplayPhone(e.target.value)}
              placeholder="+91 98765 43210"
              required
            />

            <Input
              label="WhatsApp Business Account (WABA) ID"
              value={editWabaId}
              onChange={(e) => setEditWabaId(e.target.value)}
              placeholder="e.g. waba_99182348123019"
              required
            />

            <Input
              label="Meta Business Manager ID"
              value={editBmId}
              onChange={(e) => setEditBmId(e.target.value)}
              placeholder="e.g. bm_44019283719283"
              required
            />

            <Input
              label="Phone Number ID (Meta Graph Resource ID)"
              value={editPhoneId}
              onChange={(e) => setEditPhoneId(e.target.value)}
              placeholder="e.g. phone_109283746152431"
              required
            />

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '10px' }}>
              <Button variant="secondary" onClick={onCloseEdit} type="button">
                Cancel
              </Button>
              <Button variant="primary" type="submit" loading={savingConfig}>
                Save Meta Config
              </Button>
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
};
