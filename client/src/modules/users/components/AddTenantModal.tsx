import React, { useEffect, useState } from 'react';
import { Building2, CheckCircle2, Eye, EyeOff, Loader2, XCircle } from 'lucide-react';
import { toast } from 'sonner';

import { tenantService } from '../../../services/tenant.service';
import { getApiFieldErrors, getErrorMessage } from '../../../services/api';
import { isValidEmail } from '../../../utils';
import type { KeywordCheckResult, Tenant, TenantMetaConfig } from '../../../types/tenant.types';
import { Badge, Button, Input, Modal } from '../../../components/ui';
import { MetaCredentialsFields } from './MetaCredentialsFields';

interface AddTenantModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated: (tenant: Tenant) => void;
}

function toShortKeyword(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_')
    .replace(/[^a-z0-9_]/g, '')
    .replace(/^_+/, '')
    .slice(0, 5);
}

function cleanMetaConfig(raw: TenantMetaConfig): TenantMetaConfig | undefined {
  const entries = Object.entries(raw).filter(([, v]) => Boolean(v && v.trim()));
  if (entries.length === 0) return undefined;
  return Object.fromEntries(entries.map(([k, v]) => [k, (v as string).trim()]));
}

export const AddTenantModal: React.FC<AddTenantModalProps> = ({ isOpen, onClose, onCreated }) => {
  const [companyName, setCompanyName] = useState('');
  const [keyword, setKeyword] = useState('');
  const [keywordManuallyEdited, setKeywordManuallyEdited] = useState(false);

  const [ownerFirstName, setOwnerFirstName] = useState('');
  const [ownerLastName, setOwnerLastName] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [ownerPassword, setOwnerPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [metaConfig, setMetaConfig] = useState<TenantMetaConfig>({});

  const [checkingKeyword, setCheckingKeyword] = useState(false);
  const [keywordStatus, setKeywordStatus] = useState<KeywordCheckResult | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!isOpen) return;
    setCompanyName('');
    setKeyword('');
    setKeywordManuallyEdited(false);
    setOwnerFirstName('');
    setOwnerLastName('');
    setOwnerEmail('');
    setOwnerPassword('');
    setShowPassword(false);
    setMetaConfig({});
    setKeywordStatus(null);
    setErrors({});
  }, [isOpen]);

  // Debounced live keyword uniqueness verification
  useEffect(() => {
    if (!isOpen) return;
    const trimmed = toShortKeyword(keyword);
    if (trimmed.length < 2) {
      setKeywordStatus(null);
      return;
    }

    const timer = setTimeout(async () => {
      try {
        setCheckingKeyword(true);
        const res = await tenantService.checkKeyword(trimmed);
        setKeywordStatus(res);
      } catch {
        setKeywordStatus(null);
      } finally {
        setCheckingKeyword(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [keyword, isOpen]);

  const handleCompanyChange = (val: string) => {
    setCompanyName(val);
    if (!keywordManuallyEdited) {
      setKeyword(toShortKeyword(val));
    }
    if (errors.name) setErrors((p) => ({ ...p, name: '' }));
  };

  const handleKeywordChange = (val: string) => {
    setKeywordManuallyEdited(true);
    setKeyword(toShortKeyword(val));
    if (errors.keyword) setErrors((p) => ({ ...p, keyword: '' }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};

    if (!companyName.trim() || companyName.trim().length < 2) {
      errs.name = 'Company name must be at least 2 characters.';
    }
    if (!keyword || !/^[a-z][a-z0-9_]{1,4}$/.test(keyword)) {
      errs.keyword = 'Keyword must start with a letter and be 2 to 5 characters.';
    } else if (keywordStatus && !keywordStatus.available) {
      errs.keyword = keywordStatus.reason || 'Keyword is not available.';
    }
    if (!ownerFirstName.trim() || ownerFirstName.trim().length < 2) {
      errs.ownerFirstName = 'Owner first name is required (min 2 chars).';
    }
    if (!ownerLastName.trim()) {
      errs.ownerLastName = 'Owner last name is required.';
    }
    if (!ownerEmail.trim() || !isValidEmail(ownerEmail)) {
      errs.ownerEmail = 'Valid owner email address is required.';
    }
    if (!ownerPassword || ownerPassword.length < 8) {
      errs.ownerPassword = 'Initial password must be at least 8 characters.';
    }

    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      return;
    }

    try {
      setSubmitting(true);
      setErrors({});
      const res = await tenantService.createTenant({
        name: companyName.trim(),
        keyword,
        plan: 'free',
        ownerFirstName: ownerFirstName.trim(),
        ownerLastName: ownerLastName.trim(),
        ownerEmail: ownerEmail.trim().toLowerCase(),
        ownerPassword,
        metaConfig: cleanMetaConfig(metaConfig)
      });

      toast.success(`Tenant "${res.tenant.name}" registered!`, {
        description: `Keyword "${res.tenant.keyword}" is active and ready.`
      });
      onCreated(res.tenant);
      onClose();
    } catch (err: unknown) {
      const apiErrs = getApiFieldErrors(err);
      if (Object.keys(apiErrs).length > 0) {
        setErrors(apiErrs);
      }
      toast.error('Failed to register tenant', { description: getErrorMessage(err) });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Register New Tenant" size="lg">
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <div
          style={{
            padding: '12px 14px',
            backgroundColor: 'var(--table-header-bg)',
            border: '1px solid var(--border)',
            borderRadius: '8px',
            fontSize: '12px',
            color: 'var(--text-muted)',
            display: 'flex',
            alignItems: 'center',
            gap: '10px'
          }}
        >
          <Building2 size={18} style={{ color: 'var(--primary)', flexShrink: 0 }} />
          <span>
            Creates an isolated workspace with its own <strong>Tenant Owner</strong> login and optional Meta Cloud API configuration.
          </span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
          <Input
            label="Company / Organization Name"
            value={companyName}
            onChange={(e) => handleCompanyChange(e.target.value)}
            error={errors.name}
            placeholder="e.g. TTM Matrimony"
            required
          />
          <div>
            <Input
              label="Unique Tenant Keyword (2-5 chars)"
              value={keyword}
              maxLength={5}
              onChange={(e) => handleKeywordChange(e.target.value)}
              error={errors.keyword}
              placeholder="e.g. ttm"
              required
              helperText="Short unique workspace identifier (max 5 chars)."
              rightElement={
                checkingKeyword ? (
                  <Loader2 size={15} className="animate-spin" style={{ color: 'var(--text-muted)' }} />
                ) : keywordStatus ? (
                  keywordStatus.available ? (
                    <CheckCircle2 size={16} style={{ color: 'var(--success)' }} />
                  ) : (
                    <XCircle size={16} style={{ color: 'var(--danger)' }} />
                  )
                ) : undefined
              }
            />
            {keywordStatus && (
              <div style={{ marginTop: '6px' }}>
                <Badge variant={keywordStatus.available ? 'success' : 'danger'} size="sm">
                  {keywordStatus.available ? `"${keywordStatus.keyword}" available` : keywordStatus.reason || 'Unavailable'}
                </Badge>
              </div>
            )}
          </div>
        </div>

        <div
          style={{
            padding: '14px 16px',
            backgroundColor: 'var(--table-header-bg)',
            border: '1px solid var(--border)',
            borderRadius: '8px',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px'
          }}
        >
          <div>
            <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>
              Initial Tenant Owner Credentials
            </div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
              Owner can create Tenant Admins / team users and change their own password anytime.
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <Input
              label="Owner First Name"
              value={ownerFirstName}
              onChange={(e) => {
                setOwnerFirstName(e.target.value);
                if (errors.ownerFirstName) setErrors((p) => ({ ...p, ownerFirstName: '' }));
              }}
              error={errors.ownerFirstName}
              placeholder="e.g. Josha"
              required
            />
            <Input
              label="Owner Last Name"
              value={ownerLastName}
              onChange={(e) => {
                setOwnerLastName(e.target.value);
                if (errors.ownerLastName) setErrors((p) => ({ ...p, ownerLastName: '' }));
              }}
              error={errors.ownerLastName}
              placeholder="e.g. D"
              required
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <Input
              label="Owner Email (Login ID)"
              type="email"
              value={ownerEmail}
              onChange={(e) => {
                setOwnerEmail(e.target.value);
                if (errors.ownerEmail) setErrors((p) => ({ ...p, ownerEmail: '' }));
              }}
              error={errors.ownerEmail}
              placeholder="e.g. owner@company.com"
              required
            />
            <Input
              label="Initial Password"
              type={showPassword ? 'text' : 'password'}
              value={ownerPassword}
              onChange={(e) => {
                setOwnerPassword(e.target.value);
                if (errors.ownerPassword) setErrors((p) => ({ ...p, ownerPassword: '' }));
              }}
              error={errors.ownerPassword}
              placeholder="Minimum 8 characters"
              required
              rightElement={
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => setShowPassword((p) => !p)}
                  className="input-eye-btn"
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              }
            />
          </div>
        </div>

        <MetaCredentialsFields values={metaConfig} onChange={setMetaConfig} />

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '4px' }}>
          <Button variant="outline" type="button" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" loading={submitting} disabled={checkingKeyword}>
            Register Tenant
          </Button>
        </div>
      </form>
    </Modal>
  );
};
