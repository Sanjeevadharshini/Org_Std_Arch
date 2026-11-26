import React from 'react';
import { Lock, ShieldCheck } from 'lucide-react';
import { authService } from '../../../services/auth.service';
import { ROLE_LABELS, type Role } from '../../../constants/roles';
import { PageHeader } from '../../../components/common';
import { Badge } from '../../../components/ui';

export const WorkspaceReadyPage: React.FC = () => {
  const user = authService.getCurrentUser();
  const roleLabel = user ? (ROLE_LABELS[user.role as Role] ?? user.role) : 'N/A';

  return (
    <div className="page-container" style={{ maxWidth: '960px' }}>
      <PageHeader
        title="Workspace Access Active"
        description="Your account is verified inside your tenant workspace. Upcoming feature screens will appear in your navigation bar as each module is enabled."
        badge={
          <Badge variant="success" size="sm">
            Active Session
          </Badge>
        }
      />

      <div
        className="card"
        style={{
          backgroundColor: 'var(--bg-surface)',
          border: '1px solid var(--border)',
          borderRadius: '12px',
          padding: '28px',
          boxShadow: 'var(--card-shadow)',
          display: 'flex',
          flexDirection: 'column',
          gap: '16px'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <ShieldCheck size={24} style={{ color: 'var(--primary)' }} />
          <div>
            <div style={{ fontSize: '16px', fontWeight: 700, color: 'var(--text-primary)' }}>
              Signed in as {user?.firstName} {user?.lastName} ({roleLabel})
            </div>
            <div style={{ fontSize: '13px', color: 'var(--text-muted)' }}>
              {user?.email ?? 'N/A'} • Workspace: <code>{user?.tenantSlug ?? 'N/A'}</code>
            </div>
          </div>
        </div>

        <div
          style={{
            padding: '12px 14px',
            backgroundColor: 'var(--table-header-bg)',
            border: '1px solid var(--border)',
            borderRadius: '8px',
            fontSize: '13px',
            color: 'var(--text-muted)',
            display: 'flex',
            alignItems: 'center',
            gap: '10px'
          }}
        >
          <Lock size={16} style={{ color: 'var(--primary)', flexShrink: 0 }} />
          <span>
            You can update your own account password anytime using the <strong>Lock icon</strong> in the top-right bar.
          </span>
        </div>
      </div>
    </div>
  );
};
