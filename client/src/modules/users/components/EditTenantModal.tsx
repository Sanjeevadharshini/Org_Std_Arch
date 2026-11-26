import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';

import { tenantService } from '../../../services/tenant.service';
import { getApiFieldErrors, getErrorMessage } from '../../../services/api';
import type { Tenant, TenantMetaConfig, TenantStatus } from '../../../types/tenant.types';
import { Button, Dropdown, Input, Modal } from '../../../components/ui';
import { MetaCredentialsFields } from './MetaCredentialsFields';

interface EditTenantModalProps {
  tenant: Tenant | null;
  onClose: () => void;
  onUpdated: () => void;
}

const STATUS_OPTIONS = [
  { label: 'Active', value: 'active' },
  { label: 'Inactive', value: 'inactive' }
];

export const EditTenantModal: React.FC<EditTenantModalProps> = ({ tenant, onClose, onUpdated }) => {
  const [name, setName] = useState('');
  const [status, setStatus] = useState<string | null>('active');
  const [metaConfig, setMetaConfig] = useState<TenantMetaConfig>({});
  const [saving, setSaving] = useState(false);
  const [nameError, setNameError] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (!tenant) return;
    setName(tenant.name);
    setStatus(tenant.status);
    setMetaConfig(tenant.metaConfig || {});
    setNameError(undefined);
  }, [tenant]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant) return;

    if (!name.trim() || name.trim().length < 2) {
      setNameError('Company name must be at least 2 characters.');
      return;
    }

    try {
      setSaving(true);
      setNameError(undefined);
      await tenantService.updateTenant(tenant._id, {
        name: name.trim(),
        status: (status as TenantStatus) || tenant.status,
        metaConfig
      });
      toast.success(`Tenant "${name.trim()}" updated successfully!`);
      onUpdated();
      onClose();
    } catch (err: unknown) {
      const apiErrs = getApiFieldErrors(err);
      if (apiErrs.name) setNameError(apiErrs.name);
      toast.error('Failed to update tenant', { description: getErrorMessage(err) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal isOpen={Boolean(tenant)} onClose={onClose} title="Edit Tenant & Meta Configuration" size="lg">
      {tenant && (
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
            <Input
              label="Company / Organization Name"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (nameError) setNameError(undefined);
              }}
              error={nameError}
              required
            />
            <Input label="Tenant Keyword" value={tenant.keyword} disabled />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
            <Input label="Owner Email" value={tenant.ownerEmail ?? '—'} disabled />
            <Dropdown
              label="Workspace Status"
              options={STATUS_OPTIONS}
              value={status}
              onChange={setStatus}
              clearable={false}
              placeholder="Select status"
            />
          </div>

          <MetaCredentialsFields values={metaConfig} onChange={setMetaConfig} />

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '4px' }}>
            <Button variant="outline" type="button" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" loading={saving}>
              Save Tenant Details
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
};
