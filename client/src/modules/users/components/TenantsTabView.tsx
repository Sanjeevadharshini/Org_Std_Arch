import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  FilterX,
  Pencil,
  Phone,
  Plus,
  Power,
  Search,
  Trash2,
  Users,
  X
} from 'lucide-react';
import Swal from 'sweetalert2';
import { toast } from 'sonner';

import { tenantService } from '../../../services/tenant.service';
import { getErrorMessage } from '../../../services/api';
import type { Tenant } from '../../../types/tenant.types';
import { useDisclosure } from '../../../hooks';
import { Badge, Button, Dropdown, Input, Pagination, Skeleton } from '../../../components/ui';
import { StatCard } from '../../../components/data-display';
import { EmptyState } from '../../../components/common';
import { AddTenantModal } from './AddTenantModal';
import { EditTenantModal } from './EditTenantModal';

interface TenantsTabViewProps {
  onOpenUsersForTenant: (tenant: Tenant) => void;
  onTenantsChanged: () => void;
}

export const TenantsTabView: React.FC<TenantsTabViewProps> = ({
  onOpenUsersForTenant,
  onTenantsChanged
}) => {
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [tenantStats, setTenantStats] = useState({
    total: 0,
    active: 0,
    inactive: 0,
    metaConfigured: 0
  });
  const [statsLoaded, setStatsLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(5);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  const [search, setSearch] = useState('');
  const [submittedSearch, setSubmittedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string | null>(null);

  const { isOpen: isAddOpen, onOpen: onOpenAdd, onClose: onCloseAdd } = useDisclosure();
  const [editingTenant, setEditingTenant] = useState<Tenant | null>(null);

  const fetchTenants = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [res, stats] = await Promise.all([
        tenantService.getTenants({
          page,
          limit,
          search: submittedSearch || undefined,
          status: statusFilter || undefined
        }),
        tenantService.getTenantStats().catch(() => null)
      ]);
      setTenants(res.items);
      setTotalPages(res.totalPages);
      setTotalCount(res.total);
      if (stats) {
        setTenantStats(stats);
        setStatsLoaded(true);
      } else {
        setStatsLoaded(false);
      }
    } catch (err: unknown) {
      const msg = getErrorMessage(err);
      setError(msg);
      toast.error('Failed to load tenants', { description: msg });
    } finally {
      setLoading(false);
    }
  }, [page, limit, submittedSearch, statusFilter]);

  useEffect(() => {
    fetchTenants();
  }, [fetchTenants]);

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
    setPage(1);
  };

  const handleToggleStatus = async (tenant: Tenant) => {
    const nextStatus = tenant.status === 'active' ? 'inactive' : 'active';
    const result = await Swal.fire({
      title: nextStatus === 'active' ? 'Activate Tenant?' : 'Deactivate Tenant?',
      text:
        nextStatus === 'active'
          ? `Restore workspace access for "${tenant.name}"?`
          : `Deactivating "${tenant.name}" blocks all users under this tenant from signing in.`,
      icon: nextStatus === 'active' ? 'question' : 'warning',
      showCancelButton: true,
      confirmButtonColor: nextStatus === 'active' ? 'var(--success)' : 'var(--danger)',
      cancelButtonColor: 'var(--neutral)',
      confirmButtonText: nextStatus === 'active' ? 'Yes, Activate' : 'Yes, Deactivate',
      background: 'var(--bg-surface)',
      color: 'var(--text-primary)'
    });

    if (result.isConfirmed) {
      try {
        await tenantService.updateTenantStatus(tenant._id, nextStatus);
        toast.success(`Tenant "${tenant.name}" is now ${nextStatus === 'active' ? 'Active' : 'Inactive'}.`);
        fetchTenants();
        onTenantsChanged();
      } catch (err: unknown) {
        toast.error('Failed to update tenant status', { description: getErrorMessage(err) });
      }
    }
  };

  const handleDeleteTenant = async (tenant: Tenant) => {
    const result = await Swal.fire({
      title: 'Delete Tenant?',
      text: `Are you sure you want to remove "${tenant.name}" (${tenant.keyword})? All users in this tenant will lose access.`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: 'var(--danger)',
      cancelButtonColor: 'var(--neutral)',
      confirmButtonText: 'Yes, Remove',
      background: 'var(--bg-surface)',
      color: 'var(--text-primary)'
    });

    if (result.isConfirmed) {
      try {
        await tenantService.deleteTenant(tenant._id);
        toast.success(`Tenant "${tenant.name}" removed.`);
        fetchTenants();
        onTenantsChanged();
      } catch (err: unknown) {
        toast.error('Failed to delete tenant', { description: getErrorMessage(err) });
      }
    }
  };

  const statusOptions = useMemo(
    () => [
      { label: 'Active', value: 'active' },
      { label: 'Inactive', value: 'inactive' }
    ],
    []
  );

  const isFiltering = Boolean(submittedSearch || statusFilter);
  const totalStat = statsLoaded ? tenantStats.total : 'N/A';
  const activeCount = statsLoaded ? tenantStats.active : 'N/A';
  const inactiveCount = statsLoaded ? tenantStats.inactive : 'N/A';
  const metaConfiguredCount = statsLoaded ? tenantStats.metaConfigured : 'N/A';

  return (
    <div>
      {/* Compact StatCards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
          gap: '12px',
          marginBottom: '16px'
        }}
      >
        <StatCard compact title="Total Tenants" value={totalStat} icon={<Building2 size={18} />} />
        <StatCard
          compact
          title="Active Workspaces"
          value={activeCount}
          icon={<CheckCircle2 size={18} style={{ color: 'var(--success)' }} />}
        />
        <StatCard
          compact
          title="Meta Configured"
          value={metaConfiguredCount}
          icon={<Phone size={18} style={{ color: 'var(--primary)' }} />}
        />
        <StatCard
          compact
          title="Inactive"
          value={inactiveCount}
          icon={<Power size={18} style={{ color: 'var(--danger)' }} />}
        />
      </div>

      {/* Filter & Actions Bar */}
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
        <div style={{ flex: '1 1 260px' }}>
          <Input
            placeholder="Search by company name, keyword, or owner email... (Enter)"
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

        <div style={{ flex: '1 1 180px', maxWidth: '220px' }}>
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

        <Button variant="primary" onClick={onOpenAdd} icon={<Plus size={16} />}>
          Add Tenant
        </Button>
      </div>

      {/* Table Card */}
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
            <Skeleton count={5} height={52} />
          </div>
        ) : error ? (
          <div style={{ padding: '48px', textAlign: 'center' }}>
            <AlertCircle size={36} style={{ color: 'var(--danger)', margin: '0 auto 16px' }} />
            <p style={{ color: 'var(--danger)', fontWeight: 600, marginBottom: '16px' }}>{error}</p>
            <Button variant="outline" onClick={fetchTenants}>
              Try Again
            </Button>
          </div>
        ) : tenants.length === 0 ? (
          <div style={{ padding: '48px 20px' }}>
            <EmptyState
              title={isFiltering ? 'No Matching Tenants Found' : 'No Tenants Registered Yet'}
              description={
                isFiltering
                  ? `No tenants match ${statusFilter ? `status "${statusFilter}"` : ''}${
                      statusFilter && submittedSearch ? ' and ' : ''
                    }${submittedSearch ? `search "${submittedSearch}"` : ''}.`
                  : 'Register your first company tenant with a unique short keyword, owner credentials, and Meta API setup.'
              }
              actionText={isFiltering ? 'Clear Filters' : 'Add Tenant'}
              onAction={isFiltering ? handleResetFilters : onOpenAdd}
              actionVariant={isFiltering ? 'outline' : 'primary'}
              icon={
                isFiltering ? (
                  <FilterX size={32} style={{ color: 'var(--text-muted)' }} />
                ) : (
                  <Building2 size={32} style={{ color: 'var(--primary)' }} />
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
                    COMPANY & KEYWORD
                  </th>
                  <th style={{ padding: '14px 18px', fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)' }}>
                    OWNER ACCOUNT
                  </th>
                  <th style={{ padding: '14px 18px', fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)' }}>
                    META CONFIG
                  </th>
                  <th style={{ padding: '14px 18px', fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)' }}>
                    STATUS
                  </th>
                  <th style={{ padding: '14px 18px', fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', textAlign: 'right' }}>
                    ACTIONS
                  </th>
                </tr>
              </thead>
              <tbody>
                {tenants.map((t) => (
                  <tr key={t._id} style={{ borderBottom: '1px solid var(--border)' }}>
                    <td style={{ padding: '14px 18px' }}>
                      <div style={{ fontWeight: 600, fontSize: '14px', color: 'var(--text-primary)' }}>{t.name}</div>
                      <div style={{ marginTop: '4px', display: 'flex', gap: '6px', alignItems: 'center' }}>
                        <Badge variant="primary" size="sm">
                          {t.keyword}
                        </Badge>
                      </div>
                    </td>

                    <td style={{ padding: '14px 18px' }}>
                      <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>
                        {t.ownerName ?? 'N/A'}
                      </div>
                      <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{t.ownerEmail ?? 'N/A'}</div>
                    </td>

                    <td style={{ padding: '14px 18px' }}>
                      {t.metaConfig?.wabaId || t.metaConfig?.phoneNumberId || t.metaConfig?.verifiedName ? (
                        <div>
                          <div style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--text-primary)' }}>
                            {t.metaConfig.verifiedName ?? t.metaConfig.businessName ?? 'N/A'}
                          </div>
                          <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                            {t.metaConfig.displayPhoneNumber ?? t.metaConfig.phoneNumberId ?? 'N/A'}
                          </div>
                        </div>
                      ) : (
                        <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Not configured</span>
                      )}
                    </td>

                    <td style={{ padding: '14px 18px' }}>
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(t)}
                        title="Click to toggle status"
                        style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer' }}
                      >
                        <Badge variant={t.status === 'active' ? 'success' : 'neutral'}>
                          {t.status === 'active' ? 'Active' : 'Inactive'}
                        </Badge>
                      </button>
                    </td>

                    <td style={{ padding: '14px 18px', textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => onOpenUsersForTenant(t)}
                          icon={<Users size={13} />}
                        >
                          Manage Users
                        </Button>
                        <button
                          type="button"
                          className="btn-icon"
                          onClick={() => setEditingTenant(t)}
                          title="Edit Tenant & Meta Config"
                          style={{ padding: '6px', borderRadius: '6px', color: 'var(--text-secondary)' }}
                        >
                          <Pencil size={15} />
                        </button>
                        <button
                          type="button"
                          className="btn-icon"
                          onClick={() => handleToggleStatus(t)}
                          title={t.status === 'active' ? 'Deactivate Tenant' : 'Activate Tenant'}
                          style={{
                            padding: '6px',
                            borderRadius: '6px',
                            color: t.status === 'active' ? 'var(--warning)' : 'var(--success)'
                          }}
                        >
                          <Power size={15} />
                        </button>
                        <button
                          type="button"
                          className="btn-icon"
                          onClick={() => handleDeleteTenant(t)}
                          title="Delete Tenant"
                          style={{ padding: '6px', borderRadius: '6px', color: 'var(--danger)' }}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {!loading && tenants.length > 0 && (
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

      <AddTenantModal
        isOpen={isAddOpen}
        onClose={onCloseAdd}
        onCreated={() => {
          fetchTenants();
          onTenantsChanged();
        }}
      />

      <EditTenantModal
        tenant={editingTenant}
        onClose={() => setEditingTenant(null)}
        onUpdated={() => {
          fetchTenants();
          onTenantsChanged();
        }}
      />
    </div>
  );
};
