import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Send, BarChart2, Building2 } from 'lucide-react';
import { PageHeader, EmptyState } from '../../../components/common';
import { Badge, Dropdown, Tabs, type TabItem } from '../../../components/ui';
import { NewBroadcastView } from '../components/NewBroadcastView';
import { BroadcastTrackerView } from '../components/BroadcastTrackerView';
import { applicationService } from '../../../services/application.service';
import { authService } from '../../../services/auth.service';
import { tenantService } from '../../../services/tenant.service';
import type { Application } from '../../../types/application.types';
import type { Tenant } from '../../../types/tenant.types';

export const BroadcastingPage: React.FC = () => {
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

  const [activeTab, setActiveTab] = useState<'NEW_BROADCAST' | 'TRACKER'>('NEW_BROADCAST');
  const [applications, setApplications] = useState<Application[]>([]);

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

  // Fetch applications
  const fetchApplications = useCallback(async () => {
    if (isSuperAdmin && !selectedTenantId) {
      setApplications([]);
      return;
    }
    try {
      const res = await applicationService.getApplications({ limit: 100 });
      setApplications(res.items);
    } catch (err: unknown) {
      console.warn('Could not load applications for broadcasting:', err);
    }
  }, [isSuperAdmin, selectedTenantId]);

  useEffect(() => {
    fetchApplications();
  }, [fetchApplications]);

  const tabItems: TabItem<'NEW_BROADCAST' | 'TRACKER'>[] = useMemo(
    () => [
      {
        key: 'NEW_BROADCAST',
        label: 'Send Message & New Broadcast',
        icon: Send
      },
      {
        key: 'TRACKER',
        label: 'Dispatch Tracker & Status Logs',
        icon: BarChart2
      }
    ],
    []
  );

  return (
    <div className="page-container" style={{ maxWidth: '1440px' }}>
      {/* Page Header */}
      <PageHeader
        title="WhatsApp Broadcast & Campaign Hub"
        description={
          isSuperAdmin && activeTenant
            ? `Dispatch bulk template campaigns and monitor delivery logs for "${activeTenant.name}" (${activeTenant.keyword}).`
            : 'Dispatch single or bulk WhatsApp template messages with custom headers and dynamic variables, upload Excel recipient lists, and monitor live delivery statuses.'
        }
        badge={
          <Badge variant="primary" size="sm">
            Meta Cloud API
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
              Broadcast campaigns & logs are scoped per tenant workspace. Select one above.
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
            description="Choose a tenant from the workspace selector above to launch broadcasts or inspect campaign delivery logs."
            icon={<Building2 size={32} style={{ color: 'var(--primary)' }} />}
          />
        </div>
      ) : (
        <>
          {/* Global Sub-Tab Switcher */}
          <Tabs items={tabItems} activeKey={activeTab} onChange={setActiveTab} />

          {/* Tab Content */}
          {activeTab === 'NEW_BROADCAST' ? (
            <NewBroadcastView
              key={`new-${selectedTenantId ?? 'tenant'}`}
              applications={applications}
              onBroadcastSuccess={() => setActiveTab('TRACKER')}
            />
          ) : (
            <BroadcastTrackerView
              key={`tracker-${selectedTenantId ?? 'tenant'}`}
              applications={applications}
            />
          )}
        </>
      )}
    </div>
  );
};
