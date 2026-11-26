import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, KeyRound } from 'lucide-react';
import { toast } from 'sonner';

import { userService } from '../../../services/user.service';
import { getApiFieldErrors, getErrorMessage } from '../../../services/api';
import type { User } from '../../../types/user.types';
import { Button, Input, Modal } from '../../../components/ui';

interface ResetPasswordModalProps {
  user: User | null;
  onClose: () => void;
}

export const ResetPasswordModal: React.FC<ResetPasswordModalProps> = ({ user, onClose }) => {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!user) return;
    setNewPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setErrors({});
  }, [user]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    const errs: Record<string, string> = {};
    if (!newPassword || newPassword.length < 8) {
      errs.newPassword = 'New password must be at least 8 characters.';
    }
    if (confirmPassword !== newPassword) {
      errs.confirmPassword = 'Passwords do not match.';
    }

    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      return;
    }

    try {
      setSaving(true);
      setErrors({});
      await userService.resetUserPassword(user._id, newPassword);
      toast.success(`Password updated for ${user.firstName} ${user.lastName}`, {
        description: 'Active sessions were cleared so the user signs in with the new password.'
      });
      onClose();
    } catch (err: unknown) {
      const apiErrs = getApiFieldErrors(err);
      if (Object.keys(apiErrs).length > 0) {
        setErrors(apiErrs);
      }
      toast.error('Failed to reset password', { description: getErrorMessage(err) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal isOpen={Boolean(user)} onClose={onClose} title="Reset Member Password" size="sm">
      {user && (
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div
            style={{
              padding: '10px 12px',
              backgroundColor: 'var(--table-header-bg)',
              borderRadius: '8px',
              border: '1px solid var(--border)',
              display: 'flex',
              alignItems: 'center',
              gap: '10px'
            }}
          >
            <KeyRound size={16} style={{ color: 'var(--primary)', flexShrink: 0 }} />
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>
                {user.firstName} {user.lastName}
              </div>
              <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>{user.email}</div>
            </div>
          </div>

          <Input
            label="New Password"
            type={showPassword ? 'text' : 'password'}
            value={newPassword}
            onChange={(e) => {
              setNewPassword(e.target.value);
              if (errors.newPassword) setErrors((p) => ({ ...p, newPassword: '' }));
            }}
            error={errors.newPassword}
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

          <Input
            label="Confirm New Password"
            type={showPassword ? 'text' : 'password'}
            value={confirmPassword}
            onChange={(e) => {
              setConfirmPassword(e.target.value);
              if (errors.confirmPassword) setErrors((p) => ({ ...p, confirmPassword: '' }));
            }}
            error={errors.confirmPassword}
            placeholder="Re-enter password"
            required
          />

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '4px' }}>
            <Button variant="outline" type="button" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" loading={saving}>
              Reset Password
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
};
