import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { Navigate } from 'react-router-dom';
import {
  Users,
  UserCheck,
  ShieldCheck,
  Briefcase,
  Search,
  X,
  Plus,
  Pencil,
  Power,
  Trash2,
  Check,
  Eye,
  EyeOff,
  AlertCircle,
  Ban,
  FilterX
} from 'lucide-react';
import { toast } from 'sonner';
import Swal from 'sweetalert2';

import { userService } from '../../../services/user.service';
import { applicationService } from '../../../services/application.service';
import { authService } from '../../../services/auth.service';
import { getErrorMessage, getApiFieldErrors } from '../../../services/api';
import type { User, UserRole, CreateUserPayload, UpdateUserPayload } from '../../../types/user.types';
import type { Application } from '../../../types/application.types';
import { useDisclosure } from '../../../hooks';
import { Button, Input, Dropdown, Badge, Skeleton, Modal, Pagination } from '../../../components/ui';
import { StatCard } from '../../../components/data-display';
import { PageHeader, EmptyState } from '../../../components/common';

export const UserListPage: React.FC = () => {
  const currentUser = authService.getCurrentUser();
  const isSuperAdmin = currentUser?.role === 'SUPER_ADMIN';

  // Strict User Role Guard: Users cannot access User Management
  if (currentUser?.role === 'USER') {
    return <Navigate to="/applications" replace />;
  }

  const [users, setUsers] = useState<User[]>([]);
  const [applications, setApplications] = useState<Application[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Pagination & Filters
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(5);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  // Search state (Enter trigger / right button trigger)
  const [search, setSearch] = useState('');
  const [submittedSearch, setSubmittedSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<string | null>(null);

  // Add User Modal state
  const { isOpen: isAddOpen, onOpen: onOpenAdd, onClose: onCloseAdd } = useDisclosure();
  const [addFirstName, setAddFirstName] = useState('');
  const [addLastName, setAddLastName] = useState('');
  const [addEmail, setAddEmail] = useState('');
  const [addPassword, setAddPassword] = useState('');
  const [showAddPassword, setShowAddPassword] = useState(false);
  const [addRole, setAddRole] = useState<UserRole>('USER');
  const [addAssignedApps, setAddAssignedApps] = useState<string[]>([]);
  const [savingUser, setSavingUser] = useState(false);
  const [addErrors, setAddErrors] = useState<Record<string, string>>({});

  // Edit User Modal state
  const { isOpen: isEditOpen, onOpen: onOpenEdit, onClose: onCloseEdit } = useDisclosure();
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [editFirstName, setEditFirstName] = useState('');
  const [editLastName, setEditLastName] = useState('');
  const [editRole, setEditRole] = useState<UserRole>('USER');
  const [editAssignedApps, setEditAssignedApps] = useState<string[]>([]);
  const [editIsActive, setEditIsActive] = useState(true);
  const [updatingUser, setUpdatingUser] = useState(false);
  const [editErrors, setEditErrors] = useState<Record<string, string>>({});



  // Load Registered Applications for Multi-Select Assignment
  const fetchApplicationsList = useCallback(async () => {
    try {
      const data = await applicationService.getApplications({ limit: 100 });
      setApplications(data.applications);
    } catch {
      // Non-blocking
    }
  }, []);

  useEffect(() => {
    fetchApplicationsList();
  }, [fetchApplicationsList]);

  // Active applications subset
  const activeApplications = applications.filter((a) => a.isActive);

  // Fetch Users
  const fetchUsers = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const params: Record<string, unknown> = {
        page,
        limit,
        search: submittedSearch || undefined
      };

      if (roleFilter) params.role = roleFilter;
      if (statusFilter === 'active') params.isActive = true;
      if (statusFilter === 'inactive') params.isActive = false;

      const res = await userService.getUsers(params);
      setUsers(res.items);
      setTotalPages(res.totalPages);
      setTotalCount(res.total);
    } catch (err: unknown) {
      if ((err as any)?.response?.status === 403) {
        window.dispatchEvent(new CustomEvent('auth:session-changed'));
        return;
      }
      const msg = getErrorMessage(err);
      setError(msg);
      toast.error('Failed to load team members', { description: msg });
    } finally {
      setLoading(false);
    }
  }, [page, limit, submittedSearch, roleFilter, statusFilter]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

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

  // Open Add Modal
  const handleOpenAddModal = () => {
    setAddFirstName('');
    setAddLastName('');
    setAddEmail('');
    setAddPassword('');
    setShowAddPassword(false);
    setAddRole('USER');
    // Default: assign the first available active app if one exists
    setAddAssignedApps(activeApplications.length > 0 ? [activeApplications[0].appId] : []);
    setAddErrors({});
    onOpenAdd();
  };

  // Submit Add User
  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddErrors({});

    const errors: Record<string, string> = {};
    if (!addFirstName.trim()) errors.firstName = 'First name is required.';
    if (!addLastName.trim()) errors.lastName = 'Last name is required.';
    if (!addEmail.trim()) errors.email = 'Email address is required.';
    if (!addPassword) errors.password = 'Password is required.';
    else if (addPassword.length < 6) errors.password = 'Password must be at least 6 characters.';

    if (Object.keys(errors).length > 0) {
      setAddErrors(errors);
      return;
    }

    // Filter out any accidentally assigned inactive apps
    const verifiedActiveApps = addAssignedApps.filter((id) =>
      activeApplications.some((a) => a.appId === id)
    );

    try {
      setSavingUser(true);
      const payload: CreateUserPayload = {
        firstName: addFirstName.trim(),
        lastName: addLastName.trim(),
        email: addEmail.trim().toLowerCase(),
        password: addPassword,
        role: addRole,
        // Super Admins get all apps automatically; Tenant Admins & Users get selected active apps
        assignedApplications: addRole === 'SUPER_ADMIN' ? [] : verifiedActiveApps
      };

      await userService.createUser(payload);
      toast.success(`User ${payload.firstName} ${payload.lastName} created successfully!`);
      onCloseAdd();
      fetchUsers();
    } catch (err: unknown) {
      const fieldErrors = getApiFieldErrors(err);
      if (Object.keys(fieldErrors).length > 0) {
        setAddErrors(fieldErrors);
      }
      const msg = getErrorMessage(err);
      toast.error('Failed to create user', { description: msg });
    } finally {
      setSavingUser(false);
    }
  };

  // Open Edit Modal
  const handleOpenEditModal = (user: User) => {
    setEditingUser(user);
    setEditFirstName(user.firstName);
    setEditLastName(user.lastName);
    setEditRole(user.role);
    setEditAssignedApps(user.assignedApplications || []);
    setEditIsActive(user.isActive);
    setEditErrors({});
    onOpenEdit();
  };

  // Submit Edit User
  const handleUpdateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setEditErrors({});

    const errors: Record<string, string> = {};
    if (!editFirstName.trim()) errors.firstName = 'First name is required.';
    if (!editLastName.trim()) errors.lastName = 'Last name is required.';

    if (Object.keys(errors).length > 0) {
      setEditErrors(errors);
      return;
    }

    // Filter out any assigned inactive apps
    const verifiedActiveApps = editAssignedApps.filter((id) =>
      activeApplications.some((a) => a.appId === id)
    );

    try {
      setUpdatingUser(true);
      const payload: UpdateUserPayload = {
        firstName: editFirstName.trim(),
        lastName: editLastName.trim(),
        role: editRole,
        isActive: editIsActive,
        assignedApplications: editRole === 'SUPER_ADMIN' ? [] : verifiedActiveApps
      };

      await userService.updateUser(editingUser._id, payload);
      toast.success('User updated successfully!');
      onCloseEdit();
      fetchUsers();
    } catch (err: unknown) {
      const fieldErrors = getApiFieldErrors(err);
      if (Object.keys(fieldErrors).length > 0) {
        setEditErrors(fieldErrors);
      }
      const msg = getErrorMessage(err);
      toast.error('Failed to update user', { description: msg });
    } finally {
      setUpdatingUser(false);
    }
  };

  // 1-Click Toggle Active / Inactive Status with SweetAlert2 Confirmation
  const handleToggleStatus = async (user: User) => {
    const isActivating = !user.isActive;

    const result = await Swal.fire({
      title: isActivating ? 'Activate User Account?' : 'Deactivate User Account?',
      text: isActivating
        ? `Are you sure you want to activate "${user.firstName} ${user.lastName}"? Account access and login privileges will be restored.`
        : `Are you sure you want to deactivate "${user.firstName} ${user.lastName}"? Their session will be suspended and login will be blocked.`,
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
        await userService.updateUser(user._id, { isActive: isActivating });
        toast.success(`User "${user.firstName} ${user.lastName}" is now ${isActivating ? 'Active' : 'Inactive'}.`);
        fetchUsers();
      } catch (err: unknown) {
        const msg = getErrorMessage(err);
        toast.error('Failed to update user status', { description: msg });
      }
    }
  };

  // 1-Click Delete User with SweetAlert2 Confirmation
  const handleDeleteUser = async (user: User) => {
    const result = await Swal.fire({
      title: 'Delete Team Member?',
      text: `Are you sure you want to remove "${user.firstName} ${user.lastName}" (${user.email})? Access to all applications will be permanently revoked.`,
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
        await userService.deleteUser(user._id);
        toast.success(`User "${user.firstName} ${user.lastName}" removed.`);
        fetchUsers();
      } catch (err: unknown) {
        const msg = getErrorMessage(err);
        toast.error('Failed to delete user', { description: msg });
      }
    }
  };

  // Toggle app selection in checkboxes (Guards against selecting inactive apps)
  const handleToggleAppSelection = (app: Application, currentList: string[], setter: (val: string[]) => void) => {
    if (!app.isActive) {
      toast.warning(`"${app.name}" is disabled. Inactive applications cannot be assigned to users.`);
      return;
    }
    if (currentList.includes(app.appId)) {
      setter(currentList.filter((id) => id !== app.appId));
    } else {
      setter([...currentList, app.appId]);
    }
  };

  // Helper to find application name from ID
  const getAppName = (appId: string) => {
    const found = applications.find((a) => a.appId === appId || a._id === appId);
    return found ? found.name : appId;
  };

  // StatCard counts
  const superAdminCount = users.filter((u) => u.role === 'SUPER_ADMIN').length;
  const tenantAdminCount = users.filter((u) => u.role === 'TENANT_ADMIN').length;
  const userCount = users.filter((u) => u.role === 'USER').length;
  const activeCount = users.filter((u) => u.isActive).length;

  // Filter Dropdown Options (Scoped by Role, without redundant "All" items)
  const roleOptions = useMemo(
    () =>
      isSuperAdmin
        ? [
            { label: 'Super Admin', value: 'SUPER_ADMIN' },
            { label: 'Tenant Admin', value: 'TENANT_ADMIN' },
            { label: 'User', value: 'USER' }
          ]
        : [
            { label: 'User', value: 'USER' }
          ],
    [isSuperAdmin]
  );

  const statusOptions = useMemo(
    () => [
      { label: 'Active', value: 'active' },
      { label: 'Inactive', value: 'inactive' }
    ],
    []
  );

  // Check if any filter or search is actively applied
  const isFiltering = Boolean(submittedSearch || roleFilter || statusFilter);

  const getEmptyStateDescription = () => {
    const parts: string[] = [];
    if (roleFilter) {
      const roleName =
        roleFilter === 'SUPER_ADMIN'
          ? 'Super Admin'
          : roleFilter === 'TENANT_ADMIN'
          ? 'Tenant Admin'
          : 'User';
      parts.push(`role "${roleName}"`);
    }
    if (statusFilter) {
      const statusLabel = statusFilter === 'active' ? 'Active' : 'Inactive';
      parts.push(`status "${statusLabel}"`);
    }
    if (submittedSearch) {
      parts.push(`search "${submittedSearch}"`);
    }

    if (parts.length > 0) {
      return `No team members found matching ${parts.join(' and ')}. Try adjusting or clearing your filters.`;
    }
    return 'Get started by inviting your first team member and granting application permissions.';
  };

  const handleResetFilters = () => {
    setSearch('');
    setSubmittedSearch('');
    setRoleFilter(null);
    setStatusFilter(null);
    setPage(1);
  };

  return (
    <div className="page-container" style={{ maxWidth: '1440px' }}>
      {/* Header */}
      <PageHeader
        title={isSuperAdmin ? 'Global Team & User Management' : 'Team Member Management'}
        description={
          isSuperAdmin
            ? 'Provision team members across all 3 roles (Super Admin, Tenant Admin, User) and manage global application permissions.'
            : 'Provision application users for your company and assign active application access.'
        }
        actions={
          <Button variant="primary" onClick={handleOpenAddModal} icon={<Plus size={16} />}>
            Add Team Member
          </Button>
        }
      />

      {/* Slim Compact StatCards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: `repeat(auto-fit, minmax(${isSuperAdmin ? '180px' : '220px'}, 1fr))`,
          gap: '12px',
          marginBottom: '20px'
        }}
      >
        <StatCard compact title="Total Members" value={totalCount} icon={<Users size={18} />} />
        <StatCard
          compact
          title="Active Accounts"
          value={activeCount}
          icon={<UserCheck size={18} style={{ color: 'var(--success)' }} />}
        />
        {isSuperAdmin && (
          <StatCard
            compact
            title="Super Admins (Owner)"
            value={superAdminCount}
            icon={<ShieldCheck size={18} style={{ color: 'var(--primary)' }} />}
          />
        )}
        <StatCard
          compact
          title={isSuperAdmin ? 'Tenant Admins (Owners)' : 'Tenant Admins'}
          value={tenantAdminCount}
          icon={<Briefcase size={18} style={{ color: 'var(--warning)' }} />}
        />
        <StatCard
          compact
          title="Users (Project Users)"
          value={userCount}
          icon={<Users size={18} style={{ color: 'var(--info)' }} />}
        />
      </div>

      {/* Search & Filters Bar */}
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
            placeholder="Search by member name or email... (Press Enter)"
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
            options={roleOptions}
            value={roleFilter}
            onChange={(val) => {
              setRoleFilter(val);
              setPage(1);
            }}
            placeholder="Filter by role"
          />
        </div>

        <div style={{ flex: '1 1 170px', minWidth: '150px' }}>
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

      {/* Main Table Card */}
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
            <Button variant="outline" onClick={fetchUsers}>
              Try Again
            </Button>
          </div>
        ) : users.length === 0 ? (
          <div style={{ padding: '48px 20px' }}>
            <EmptyState
              title={isFiltering ? 'No Matching Team Members Found' : 'No Team Members Found'}
              description={getEmptyStateDescription()}
              actionText={isFiltering ? 'Clear Filters' : 'Add Team Member'}
              onAction={isFiltering ? handleResetFilters : handleOpenAddModal}
              actionVariant={isFiltering ? 'outline' : 'primary'}
              icon={
                isFiltering ? (
                  <FilterX size={32} style={{ color: 'var(--text-muted)' }} />
                ) : (
                  <Users size={32} style={{ color: 'var(--primary)' }} />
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
                    MEMBER
                  </th>
                  <th style={{ padding: '14px 18px', fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)' }}>
                    ROLE
                  </th>
                  <th style={{ padding: '14px 18px', fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)' }}>
                    ASSIGNED APPLICATIONS
                  </th>
                  <th style={{ padding: '14px 18px', fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)' }}>
                    STATUS
                  </th>
                  <th style={{ padding: '14px 18px', fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)' }}>
                    JOINED
                  </th>
                  <th
                    style={{
                      padding: '14px 18px',
                      fontSize: '12px',
                      fontWeight: 600,
                      color: 'var(--text-muted)',
                      textAlign: 'right'
                    }}
                  >
                    ACTIONS
                  </th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => {
                  const initials = `${u.firstName?.[0] || ''}${u.lastName?.[0] || ''}`.toUpperCase() || 'U';
                  const isAdmin = u.role === 'SUPER_ADMIN' || u.role === 'TENANT_ADMIN';

                  return (
                    <tr
                      key={u._id}
                      style={{
                        borderBottom: '1px solid var(--border)',
                        transition: 'background-color 0.15s ease'
                      }}
                    >
                      {/* Member Info */}
                      <td style={{ padding: '14px 18px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                          <div
                            style={{
                              width: '36px',
                              height: '36px',
                              borderRadius: '50%',
                              backgroundColor: isAdmin ? 'var(--primary-light)' : 'var(--table-header-bg)',
                              color: isAdmin ? 'var(--primary)' : 'var(--text-primary)',
                              border: `1px solid ${isAdmin ? 'var(--primary-border)' : 'var(--border)'}`,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontSize: '13px',
                              fontWeight: 700,
                              flexShrink: 0
                            }}
                          >
                            {initials}
                          </div>
                          <div>
                            <div style={{ fontWeight: 600, fontSize: '14px', color: 'var(--text-primary)' }}>
                              {u.firstName} {u.lastName}
                            </div>
                            <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{u.email}</div>
                          </div>
                        </div>
                      </td>

                      {/* Role Badge - Strictly 3 Roles */}
                      <td style={{ padding: '14px 18px' }}>
                        {u.role === 'SUPER_ADMIN' ? (
                          <Badge variant="primary">
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                              🛡️ Super Admin (Project Owner)
                            </span>
                          </Badge>
                        ) : u.role === 'TENANT_ADMIN' ? (
                          <Badge variant="warning">
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                              🏢 Tenant Admin (Projects Owner)
                            </span>
                          </Badge>
                        ) : (
                          <Badge variant="info">
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                              👤 User (Project User)
                            </span>
                          </Badge>
                        )}
                      </td>

                      {/* Assigned Applications */}
                      <td style={{ padding: '14px 18px' }}>
                        {u.role === 'SUPER_ADMIN' ? (
                          <Badge variant="success">All Applications (Global Access)</Badge>
                        ) : u.assignedApplications && u.assignedApplications.length > 0 ? (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', maxWidth: '320px' }}>
                            {u.assignedApplications.slice(0, 2).map((appId) => (
                              <Badge key={appId} variant="neutral">
                                {getAppName(appId)}
                              </Badge>
                            ))}
                            {u.assignedApplications.length > 2 && (
                              <Badge variant="neutral">+{u.assignedApplications.length - 2} more</Badge>
                            )}
                          </div>
                        ) : (
                          <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>No apps assigned</span>
                        )}
                      </td>

                      {/* Status */}
                      <td style={{ padding: '14px 18px' }}>
                        {(isSuperAdmin || u.role === 'USER') ? (
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(u)}
                            title={`Click to ${u.isActive ? 'Deactivate' : 'Activate'}`}
                            style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer' }}
                          >
                            <Badge variant={u.isActive ? 'success' : 'neutral'}>
                              {u.isActive ? 'Active' : 'Inactive'}
                            </Badge>
                          </button>
                        ) : (
                          <Badge variant={u.isActive ? 'success' : 'neutral'}>
                            {u.isActive ? 'Active' : 'Inactive'}
                          </Badge>
                        )}
                      </td>

                      {/* Joined Date */}
                      <td style={{ padding: '14px 18px', fontSize: '12.5px', color: 'var(--text-muted)' }}>
                        {new Date(u.createdAt).toLocaleDateString(undefined, {
                          year: 'numeric',
                          month: 'short',
                          day: 'numeric'
                        })}
                      </td>

                      {/* Actions */}
                      <td style={{ padding: '14px 18px', textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                          {(isSuperAdmin || u.role === 'USER') ? (
                            <>
                              <button
                                type="button"
                                className="btn-icon"
                                onClick={() => handleOpenEditModal(u)}
                                title="Edit User & Permissions"
                                style={{
                                  padding: '6px',
                                  borderRadius: '6px',
                                  color: 'var(--text-secondary)'
                                }}
                              >
                                <Pencil size={15} />
                              </button>
                              <button
                                type="button"
                                className="btn-icon"
                                onClick={() => handleToggleStatus(u)}
                                title={u.isActive ? 'Deactivate User' : 'Activate User'}
                                style={{
                                  padding: '6px',
                                  borderRadius: '6px',
                                  color: u.isActive ? 'var(--warning)' : 'var(--success)'
                                }}
                              >
                                <Power size={15} />
                              </button>
                              {u.role !== 'SUPER_ADMIN' && (
                                <button
                                  type="button"
                                  className="btn-icon"
                                  onClick={() => handleDeleteUser(u)}
                                  title="Delete User"
                                  style={{
                                    padding: '6px',
                                    borderRadius: '6px',
                                    color: 'var(--danger)'
                                  }}
                                >
                                  <Trash2 size={15} />
                                </button>
                              )}
                            </>
                          ) : (
                            <span style={{ fontSize: '11px', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                              Protected
                            </span>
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

        {/* Pagination Bar */}
        {!loading && users.length > 0 && (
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

      {/* Modal 1: Add New Team Member */}
      <Modal isOpen={isAddOpen} onClose={onCloseAdd} title="Add New Team Member & Assign Access" size="lg">
        <form onSubmit={handleCreateUser} style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          {/* First & Last Name */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
            <Input
              label="First Name"
              value={addFirstName}
              required
              onChange={(e) => setAddFirstName(e.target.value)}
              error={addErrors.firstName}
              placeholder="e.g. Kowshik"
            />
            <Input
              label="Last Name"
              value={addLastName}
              required
              onChange={(e) => setAddLastName(e.target.value)}
              error={addErrors.lastName}
              placeholder="e.g. R"
            />
          </div>

          {/* Email */}
          <Input
            label="Email Address (Unique Login ID)"
            type="email"
            value={addEmail}
            required
            onChange={(e) => setAddEmail(e.target.value)}
            error={addErrors.email}
            placeholder="e.g. kowshik@triunetech.com"
          />

          {/* Password */}
          <Input
            label="Initial Password"
            type={showAddPassword ? 'text' : 'password'}
            value={addPassword}
            required
            onChange={(e) => setAddPassword(e.target.value)}
            error={addErrors.password}
            placeholder="Minimum 8 characters"
            rightElement={
              <button
                type="button"
                tabIndex={-1}
                onClick={() => setShowAddPassword((prev) => !prev)}
                className="input-eye-btn"
              >
                {showAddPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            }
          />

          {/* Role Selection */}
          <div>
            <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '8px', color: 'var(--text-primary)' }}>
              User Role & Authority
            </label>
            {isSuperAdmin ? (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px' }}>
                <div
                  onClick={() => setAddRole('SUPER_ADMIN')}
                  style={{
                    padding: '10px 14px',
                    borderRadius: '8px',
                    border: `2px solid ${addRole === 'SUPER_ADMIN' ? 'var(--primary)' : 'var(--border)'}`,
                    backgroundColor: addRole === 'SUPER_ADMIN' ? 'var(--primary-light)' : 'var(--bg-surface)',
                    cursor: 'pointer'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ fontWeight: 600, fontSize: '13px', color: 'var(--text-primary)' }}>🛡️ Super Admin</div>
                    {addRole === 'SUPER_ADMIN' && <Check size={15} style={{ color: 'var(--primary)' }} />}
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>Platform Owner</div>
                </div>

                <div
                  onClick={() => setAddRole('TENANT_ADMIN')}
                  style={{
                    padding: '10px 14px',
                    borderRadius: '8px',
                    border: `2px solid ${addRole === 'TENANT_ADMIN' ? 'var(--primary)' : 'var(--border)'}`,
                    backgroundColor: addRole === 'TENANT_ADMIN' ? 'var(--primary-light)' : 'var(--bg-surface)',
                    cursor: 'pointer'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ fontWeight: 600, fontSize: '13px', color: 'var(--text-primary)' }}>🏢 Tenant Admin</div>
                    {addRole === 'TENANT_ADMIN' && <Check size={15} style={{ color: 'var(--primary)' }} />}
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>Projects Owner</div>
                </div>

                <div
                  onClick={() => setAddRole('USER')}
                  style={{
                    padding: '10px 14px',
                    borderRadius: '8px',
                    border: `2px solid ${addRole === 'USER' ? 'var(--primary)' : 'var(--border)'}`,
                    backgroundColor: addRole === 'USER' ? 'var(--primary-light)' : 'var(--bg-surface)',
                    cursor: 'pointer'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ fontWeight: 600, fontSize: '13px', color: 'var(--text-primary)' }}>👤 User</div>
                    {addRole === 'USER' && <Check size={15} style={{ color: 'var(--primary)' }} />}
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>Project User</div>
                </div>
              </div>
            ) : (
              <div
                style={{
                  padding: '10px 14px',
                  borderRadius: '8px',
                  border: '2px solid var(--primary)',
                  backgroundColor: 'var(--primary-light)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between'
                }}
              >
                <div>
                  <div style={{ fontWeight: 600, fontSize: '13px', color: 'var(--text-primary)' }}>
                    👤 Application User
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
                    Project user with access restricted to assigned applications
                  </div>
                </div>
                <Check size={16} style={{ color: 'var(--primary)', flexShrink: 0 }} />
              </div>
            )}
          </div>

          {/* Application Assignment Section */}
          <div
            style={{
              padding: '14px 16px',
              backgroundColor: 'var(--table-header-bg)',
              borderRadius: '8px',
              border: '1px solid var(--border)'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <div>
                <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>
                  Assign Applications
                </span>
                <p style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
                  {addRole === 'SUPER_ADMIN'
                    ? 'Super Admins automatically have access to all applications.'
                    : addRole === 'TENANT_ADMIN'
                    ? 'Select applications this Tenant Admin will manage:'
                    : 'Choose which active applications this user is permitted to operate:'}
                </p>
              </div>

              {addRole !== 'SUPER_ADMIN' && activeApplications.length > 0 && (
                <button
                  type="button"
                  style={{
                    fontSize: '11.5px',
                    color: 'var(--primary)',
                    background: 'none',
                    border: 'none',
                    fontWeight: 600,
                    cursor: 'pointer'
                  }}
                  onClick={() => {
                    const activeAppIds = activeApplications.map((a) => a.appId);
                    const allActiveSelected = activeAppIds.every((id) => addAssignedApps.includes(id));
                    if (allActiveSelected) {
                      setAddAssignedApps([]);
                    } else {
                      setAddAssignedApps(activeAppIds);
                    }
                  }}
                >
                  {activeApplications.length > 0 &&
                  activeApplications.every((a) => addAssignedApps.includes(a.appId))
                    ? 'Deselect All'
                    : 'Select All Active'}
                </button>
              )}
            </div>

            {addRole === 'SUPER_ADMIN' ? (
              <div
                style={{
                  padding: '10px 12px',
                  backgroundColor: 'var(--bg-surface)',
                  borderRadius: '6px',
                  border: '1px dashed var(--border)',
                  fontSize: '12px',
                  color: 'var(--text-muted)'
                }}
              >
                🛡️ All platform applications are automatically unlocked for Super Admin.
              </div>
            ) : applications.length === 0 ? (
              <div style={{ fontSize: '12px', color: 'var(--text-muted)', padding: '6px 0' }}>
                No applications registered yet.
              </div>
            ) : activeApplications.length === 0 ? (
              <div
                style={{
                  padding: '10px 12px',
                  backgroundColor: 'var(--bg-surface)',
                  borderRadius: '6px',
                  border: '1px dashed var(--border)',
                  fontSize: '12px',
                  color: 'var(--warning)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px'
                }}
              >
                <AlertCircle size={15} style={{ flexShrink: 0 }} />
                <span>All registered applications are currently disabled. Please activate an application in Applications page first.</span>
              </div>
            ) : (
              <div className="custom-scrollbar" style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '200px', overflowY: 'auto' }}>
                {applications.map((app) => {
                  const isChecked = addAssignedApps.includes(app.appId);
                  const isAppActive = app.isActive;

                  return (
                    <div
                      key={app.appId}
                      onClick={() => handleToggleAppSelection(app, addAssignedApps, setAddAssignedApps)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '10px 12px',
                        backgroundColor: isAppActive ? 'var(--bg-surface)' : 'var(--table-header-bg)',
                        border: `1px solid ${isChecked && isAppActive ? 'var(--primary)' : 'var(--border)'}`,
                        borderRadius: '6px',
                        cursor: isAppActive ? 'pointer' : 'not-allowed',
                        opacity: isAppActive ? 1 : 0.55,
                        transition: 'all 0.15s ease'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <div
                          style={{
                            width: '18px',
                            height: '18px',
                            borderRadius: '4px',
                            border: `2px solid ${
                              !isAppActive
                                ? 'var(--border)'
                                : isChecked
                                ? 'var(--primary)'
                                : 'var(--border)'
                            }`,
                            backgroundColor: !isAppActive
                              ? 'var(--border)'
                              : isChecked
                              ? 'var(--primary)'
                              : 'transparent',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            color: '#fff',
                            flexShrink: 0
                          }}
                        >
                          {!isAppActive ? (
                            <Ban size={11} style={{ color: 'var(--text-muted)' }} />
                          ) : (
                            isChecked && <Check size={12} strokeWidth={3} />
                          )}
                        </div>
                        <div>
                          <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>
                            {app.name}
                          </div>
                          <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontFamily: 'monospace' }}>
                            {app.appId}
                          </div>
                        </div>
                      </div>
                      <Badge variant={isAppActive ? 'success' : 'neutral'}>
                        {isAppActive ? 'Active' : 'Disabled'}
                      </Badge>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Modal Actions */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '10px' }}>
            <Button variant="outline" type="button" onClick={onCloseAdd} disabled={savingUser}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" loading={savingUser}>
              Create & Grant Access
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal 2: Edit User & Application Permissions */}
      <Modal isOpen={isEditOpen} onClose={onCloseEdit} title="Edit Team Member Permissions" size="lg">
        {editingUser && (
          <form onSubmit={handleUpdateUser} style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
              <Input
                label="First Name"
                value={editFirstName}
                required
                onChange={(e) => setEditFirstName(e.target.value)}
                error={editErrors.firstName}
              />
              <Input
                label="Last Name"
                value={editLastName}
                required
                onChange={(e) => setEditLastName(e.target.value)}
                error={editErrors.lastName}
              />
            </div>

            {/* Readonly Email */}
            <Input label="Email Address (Login ID)" value={editingUser.email} disabled />

            {/* Role Selection */}
            <div>
              <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '8px', color: 'var(--text-primary)' }}>
                User Role & Authority
              </label>
              {isSuperAdmin ? (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px' }}>
                  <div
                    onClick={() => setEditRole('SUPER_ADMIN')}
                    style={{
                      padding: '10px 14px',
                      borderRadius: '8px',
                      border: `2px solid ${editRole === 'SUPER_ADMIN' ? 'var(--primary)' : 'var(--border)'}`,
                      backgroundColor: editRole === 'SUPER_ADMIN' ? 'var(--primary-light)' : 'var(--bg-surface)',
                      cursor: 'pointer'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <div style={{ fontWeight: 600, fontSize: '13px', color: 'var(--text-primary)' }}>🛡️ Super Admin</div>
                      {editRole === 'SUPER_ADMIN' && <Check size={15} style={{ color: 'var(--primary)' }} />}
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>Platform Owner</div>
                  </div>

                  <div
                    onClick={() => setEditRole('TENANT_ADMIN')}
                    style={{
                      padding: '10px 14px',
                      borderRadius: '8px',
                      border: `2px solid ${editRole === 'TENANT_ADMIN' ? 'var(--primary)' : 'var(--border)'}`,
                      backgroundColor: editRole === 'TENANT_ADMIN' ? 'var(--primary-light)' : 'var(--bg-surface)',
                      cursor: 'pointer'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <div style={{ fontWeight: 600, fontSize: '13px', color: 'var(--text-primary)' }}>🏢 Tenant Admin</div>
                      {editRole === 'TENANT_ADMIN' && <Check size={15} style={{ color: 'var(--primary)' }} />}
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>Projects Owner</div>
                  </div>

                  <div
                    onClick={() => setEditRole('USER')}
                    style={{
                      padding: '10px 14px',
                      borderRadius: '8px',
                      border: `2px solid ${editRole === 'USER' ? 'var(--primary)' : 'var(--border)'}`,
                      backgroundColor: editRole === 'USER' ? 'var(--primary-light)' : 'var(--bg-surface)',
                      cursor: 'pointer'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <div style={{ fontWeight: 600, fontSize: '13px', color: 'var(--text-primary)' }}>👤 User</div>
                      {editRole === 'USER' && <Check size={15} style={{ color: 'var(--primary)' }} />}
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>Project User</div>
                  </div>
                </div>
              ) : (
                <div
                  style={{
                    padding: '10px 14px',
                    borderRadius: '8px',
                    border: '2px solid var(--primary)',
                    backgroundColor: 'var(--primary-light)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between'
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '13px', color: 'var(--text-primary)' }}>
                      👤 Application User
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
                      Project user with access restricted to assigned applications
                    </div>
                  </div>
                  <Check size={16} style={{ color: 'var(--primary)', flexShrink: 0 }} />
                </div>
              )}
            </div>

            {/* Application Assignment */}
            <div
              style={{
                padding: '14px 16px',
                backgroundColor: 'var(--table-header-bg)',
                borderRadius: '8px',
                border: '1px solid var(--border)'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                <div>
                  <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>
                    Assigned Applications
                  </span>
                  <p style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
                    {editRole === 'SUPER_ADMIN'
                      ? 'Super Admins automatically have access to all applications.'
                      : editRole === 'TENANT_ADMIN'
                      ? 'Select applications this Tenant Admin will manage:'
                      : 'Toggle permissions for active applications:'}
                  </p>
                </div>

                {editRole !== 'SUPER_ADMIN' && activeApplications.length > 0 && (
                  <button
                    type="button"
                    style={{
                      fontSize: '11.5px',
                      color: 'var(--primary)',
                      background: 'none',
                      border: 'none',
                      fontWeight: 600,
                      cursor: 'pointer'
                    }}
                    onClick={() => {
                      const activeAppIds = activeApplications.map((a) => a.appId);
                      const allActiveSelected = activeAppIds.every((id) => editAssignedApps.includes(id));
                      if (allActiveSelected) {
                        setEditAssignedApps([]);
                      } else {
                        setEditAssignedApps(activeAppIds);
                      }
                    }}
                  >
                    {activeApplications.length > 0 &&
                    activeApplications.every((a) => editAssignedApps.includes(a.appId))
                      ? 'Deselect All'
                      : 'Select All Active'}
                  </button>
                )}
              </div>

              {editRole === 'SUPER_ADMIN' ? (
                <div
                  style={{
                    padding: '10px 12px',
                    backgroundColor: 'var(--bg-surface)',
                    borderRadius: '6px',
                    border: '1px dashed var(--border)',
                    fontSize: '12px',
                    color: 'var(--text-muted)'
                  }}
                >
                  🛡️ All platform applications are automatically unlocked for Super Admin.
                </div>
              ) : applications.length === 0 ? (
                <div style={{ fontSize: '12px', color: 'var(--text-muted)', padding: '6px 0' }}>
                  No applications registered yet.
                </div>
              ) : activeApplications.length === 0 ? (
                <div
                  style={{
                    padding: '10px 12px',
                    backgroundColor: 'var(--bg-surface)',
                    borderRadius: '6px',
                    border: '1px dashed var(--border)',
                    fontSize: '12px',
                    color: 'var(--warning)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px'
                  }}
                >
                  <AlertCircle size={15} style={{ flexShrink: 0 }} />
                  <span>All registered applications are currently disabled.</span>
                </div>
              ) : (
                <div className="custom-scrollbar" style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '200px', overflowY: 'auto' }}>
                  {applications.map((app) => {
                    const isChecked = editAssignedApps.includes(app.appId);
                    const isAppActive = app.isActive;

                    return (
                      <div
                        key={app.appId}
                        onClick={() => handleToggleAppSelection(app, editAssignedApps, setEditAssignedApps)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '10px 12px',
                          backgroundColor: isAppActive ? 'var(--bg-surface)' : 'var(--table-header-bg)',
                          border: `1px solid ${isChecked && isAppActive ? 'var(--primary)' : 'var(--border)'}`,
                          borderRadius: '6px',
                          cursor: isAppActive ? 'pointer' : 'not-allowed',
                          opacity: isAppActive ? 1 : 0.55
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <div
                            style={{
                              width: '18px',
                              height: '18px',
                              borderRadius: '4px',
                              border: `2px solid ${
                                !isAppActive
                                  ? 'var(--border)'
                                  : isChecked
                                  ? 'var(--primary)'
                                  : 'var(--border)'
                              }`,
                              backgroundColor: !isAppActive
                                ? 'var(--border)'
                                : isChecked
                                ? 'var(--primary)'
                                : 'transparent',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              color: '#fff',
                              flexShrink: 0
                            }}
                          >
                            {!isAppActive ? (
                              <Ban size={11} style={{ color: 'var(--text-muted)' }} />
                            ) : (
                              isChecked && <Check size={12} strokeWidth={3} />
                            )}
                          </div>
                          <div>
                            <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>
                              {app.name}
                            </div>
                            <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontFamily: 'monospace' }}>
                              {app.appId}
                            </div>
                          </div>
                        </div>
                        <Badge variant={isAppActive ? 'success' : 'neutral'}>
                          {isAppActive ? 'Active' : 'Disabled'}
                        </Badge>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Active Status Toggle */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div>
                <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>Account Active</span>
                <p style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>Inactive accounts cannot sign in</p>
              </div>
              <input
                type="checkbox"
                checked={editIsActive}
                onChange={(e) => setEditIsActive(e.target.checked)}
                style={{ width: '18px', height: '18px', cursor: 'pointer', accentColor: 'var(--primary)' }}
              />
            </div>

            {/* Modal Actions */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '10px' }}>
              <Button variant="outline" type="button" onClick={onCloseEdit} disabled={updatingUser}>
                Cancel
              </Button>
              <Button variant="primary" type="submit" loading={updatingUser}>
                Save Changes
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};
