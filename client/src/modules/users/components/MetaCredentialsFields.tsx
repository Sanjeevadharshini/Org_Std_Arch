import React, { useState } from 'react';
import { HelpCircle, Info } from 'lucide-react';
import type { TenantMetaConfig } from '../../../types/tenant.types';
import { Input } from '../../../components/ui';

interface MetaCredentialsFieldsProps {
  values: TenantMetaConfig;
  onChange: (next: TenantMetaConfig) => void;
}

const META_FIELD_GUIDES: { title: string; where: string; note: string }[] = [
  {
    title: 'Phone Number ID & WABA (Messaging Account ID)',
    where: 'developers.facebook.com → Use cases → Basic setup → Step 1. Try it out (or API Setup)',
    note: 'Below the Test/From number, copy "Phone Number ID" and "Messaging account ID" (this is your WABA ID, shown as asset_id= in Business Suite URL).'
  },
  {
    title: 'Verified Sender Display Name & Phone Number',
    where: 'business.facebook.com → WhatsApp Manager → Phone numbers',
    note: 'The Display Name shown below the phone number (e.g. Test Number / TTM Support) and the +1 / +91 phone number.'
  },
  {
    title: 'Meta Business Manager ID (Different from WABA ID)',
    where: 'business.facebook.com → Settings (⚙️) next to Business portfolio (or URL business_id=...)',
    note: 'Top-level Business Portfolio ID owning your WhatsApp accounts (clearly distinct from Messaging account / WABA ID).'
  }
];

export const MetaCredentialsFields: React.FC<MetaCredentialsFieldsProps> = ({ values, onChange }) => {
  const [showGuide, setShowGuide] = useState(false);

  const updateField = (key: keyof TenantMetaConfig, val: string) => {
    onChange({ ...values, [key]: val });
  };

  return (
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
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '10px' }}>
        <div>
          <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>
            Meta Cloud API Credentials (Optional)
          </div>
          <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
            Uses your Company Name automatically. Enter WhatsApp sender &amp; WABA identifiers below if available.
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowGuide((prev) => !prev)}
          title="Where to find Meta IDs"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '5px',
            padding: '5px 10px',
            borderRadius: '6px',
            fontSize: '11.5px',
            fontWeight: 600,
            cursor: 'pointer',
            flexShrink: 0,
            border: `1px solid ${showGuide ? 'var(--primary)' : 'var(--border)'}`,
            backgroundColor: showGuide ? 'var(--primary-light)' : 'var(--bg-surface)',
            color: showGuide ? 'var(--primary)' : 'var(--text-primary)'
          }}
        >
          <Info size={14} />
          <span>{showGuide ? 'Hide Guide' : 'Where to find?'}</span>
        </button>
      </div>

      {showGuide && (
        <div
          style={{
            padding: '12px 14px',
            backgroundColor: 'var(--bg-surface)',
            border: '1px solid var(--primary-border)',
            borderRadius: '8px',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
            fontSize: '12px'
          }}
        >
          <div style={{ fontWeight: 600, color: 'var(--primary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <HelpCircle size={14} /> How to copy Meta Cloud API IDs (WABA ID != Business Manager ID)
          </div>
          {META_FIELD_GUIDES.map((g) => (
            <div key={g.title} style={{ lineHeight: 1.45 }}>
              <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{g.title}</div>
              <div style={{ fontSize: '11px', color: 'var(--primary)', fontFamily: 'monospace' }}>{g.where}</div>
              <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>{g.note}</div>
            </div>
          ))}
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
        <Input
          label="Verified Sender Display Name"
          value={values.verifiedName || ''}
          onChange={(e) => updateField('verifiedName', e.target.value)}
          placeholder="e.g. TTM Support"
          helperText="WhatsApp Manager → Phone numbers → Display Name"
        />
        <Input
          label="Display Phone Number"
          value={values.displayPhoneNumber || ''}
          onChange={(e) => updateField('displayPhoneNumber', e.target.value)}
          placeholder="e.g. +91 98765 43210"
          helperText="WhatsApp sender number with country code"
        />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
        <Input
          label="Phone Number ID (Meta Graph Resource)"
          value={values.phoneNumberId || ''}
          onChange={(e) => updateField('phoneNumberId', e.target.value)}
          placeholder="e.g. 1319986831209104"
          helperText="App Dashboard → WhatsApp → API Setup → Phone number ID"
        />
        <Input
          label="WhatsApp Business Account (WABA) ID"
          value={values.wabaId || ''}
          onChange={(e) => updateField('wabaId', e.target.value)}
          placeholder="e.g. 2119684115586236"
          helperText="Unique ID for this WhatsApp account (different from BM ID)"
        />
      </div>

      <Input
        label="Meta Business Manager ID (Optional)"
        value={values.businessManagerId || ''}
        onChange={(e) => updateField('businessManagerId', e.target.value)}
        placeholder="e.g. 987654321012345"
        helperText="Meta Business Settings → Business Info → Business portfolio ID"
      />
    </div>
  );
};
