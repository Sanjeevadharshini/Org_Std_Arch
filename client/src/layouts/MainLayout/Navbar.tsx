import React, { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { useTheme } from '../../context/ThemeContext';
import { Sun, Moon, Menu, X, LogOut, Lock, Eye, EyeOff } from 'lucide-react';
import Swal from 'sweetalert2';
import { toast } from 'sonner';
import { ROLE_LABELS, type Role } from '../../constants/roles';
import { getVisibleNavScreens } from '../../config/navigation.config';
import { authService } from '../../services/auth.service';
import { getErrorMessage, getApiFieldErrors } from '../../services/api';
import { Button, Input, Modal } from '../../components/ui';
import type { AuthUser } from '../../types/auth.types';

interface NavbarProps {
  user: AuthUser | null;
  onLogout: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({ user, onLogout }) => {
  const { theme, toggleTheme } = useTheme();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Self-service Change Password Modal state
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPass, setShowCurrentPass] = useState(false);
  const [showNewPass, setShowNewPass] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordErrors, setPasswordErrors] = useState<Record<string, string>>({});

  const desktopScreens = getVisibleNavScreens(user, 'desktop');
  const mobileScreens = getVisibleNavScreens(user, 'mobile');
  const roleLabel = user ? (ROLE_LABELS[user.role as Role] ?? user.role) : 'N/A';
  const tenantDisplay = user?.tenantSlug ?? 'N/A';

  const openChangePasswordModal = () => {
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setShowCurrentPass(false);
    setShowNewPass(false);
    setPasswordErrors({});
    setIsPasswordModalOpen(true);
  };

  const handleChangeOwnPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!currentPassword) errs.currentPassword = 'Current password is required.';
    if (!newPassword) errs.newPassword = 'New password is required.';
    else if (newPassword.length < 8) errs.newPassword = 'Password must be at least 8 characters.';
    if (confirmPassword !== newPassword) errs.confirmPassword = 'Passwords do not match.';

    if (Object.keys(errs).length > 0) {
      setPasswordErrors(errs);
      return;
    }

    try {
      setSavingPassword(true);
      setPasswordErrors({});
      await authService.changePassword({ currentPassword, newPassword });
      toast.success('Your password has been changed successfully.');
      setIsPasswordModalOpen(false);
    } catch (err: unknown) {
      const apiErrs = getApiFieldErrors(err);
      if (Object.keys(apiErrs).length > 0) {
        setPasswordErrors(apiErrs);
      }
      toast.error('Failed to change password', { description: getErrorMessage(err) });
    } finally {
      setSavingPassword(false);
    }
  };

  const handleSignOutClick = async () => {
    const result = await Swal.fire({
      title: 'Sign Out?',
      text: 'Are you sure you want to end your active session?',
      icon: 'question',
      showCancelButton: true,
      confirmButtonColor: 'var(--primary)',
      cancelButtonColor: 'var(--neutral)',
      confirmButtonText: 'Yes, Sign Out',
      cancelButtonText: 'Stay logged in',
      background: 'var(--bg-surface)',
      color: 'var(--text-primary)'
    });

    if (result.isConfirmed) {
      onLogout();
    }
  };

  return (
    <>
      <header className="navbar">
        {/* Left: Brand & Tenant */}
        <div style={{ display: 'flex', alignItems: 'center' }}>
          <div className="navbar-brand">
            <div className="navbar-logo">M</div>
            <div>
              <div className="navbar-title">TTM Message Hub</div>
              <div className="navbar-tenant">
                <span>Tenant:</span>
                <span className="navbar-tenant-pill">{tenantDisplay}</span>
              </div>
            </div>
          </div>

          {/* Desktop Navigation Links */}
          <nav className="navbar-nav desktop-actions">
            {desktopScreens.map((screen) => {
              const Icon = screen.icon;
              return (
                <NavLink
                  key={screen.key}
                  to={screen.path}
                  className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                >
                  <Icon size={16} />
                  <span>{screen.label}</span>
                </NavLink>
              );
            })}
          </nav>
        </div>

        {/* Desktop Actions */}
        <div className="navbar-right desktop-actions">
          {/* Theme toggle button */}
          <button
            onClick={toggleTheme}
            title={`Switch to ${theme === 'light' ? 'Dark' : 'Light'} theme`}
            className="btn-icon"
          >
            {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
          </button>

          {/* Change own password */}
          <button
            type="button"
            onClick={openChangePasswordModal}
            title="Change My Password"
            className="btn-icon"
          >
            <Lock size={17} />
          </button>

          {/* User profile pill */}
          <div className="navbar-user">
            <div className="navbar-email">{user?.email}</div>
            <span className="navbar-role">{roleLabel}</span>
          </div>

          {/* Sign Out */}
          <button onClick={handleSignOutClick} className="btn btn-outline">
            Sign Out
          </button>
        </div>

        {/* Mobile Hamburger Button */}
        <button
          onClick={() => setMobileMenuOpen(true)}
          className="mobile-menu-btn"
          aria-label="Open mobile menu"
        >
          <Menu size={20} />
        </button>
      </header>

      {/* Mobile Side Drawer (Off-Canvas) & Backdrop */}
      {mobileMenuOpen && (
        <>
          {/* Backdrop overlay */}
          <div
            className="side-drawer-backdrop"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />

          {/* Side Drawer Panel */}
          <aside className="side-drawer" role="dialog" aria-modal="true">
            {/* Drawer Header */}
            <div className="side-drawer-header">
              <div className="navbar-brand">
                <div className="navbar-logo">M</div>
                <div className="navbar-title">TTM Message Hub</div>
              </div>
              <button
                onClick={() => setMobileMenuOpen(false)}
                className="btn-icon"
                aria-label="Close menu"
              >
                <X size={20} />
              </button>
            </div>

            {/* Drawer Body - Scrollable content area */}
            <div className="side-drawer-body">
              {/* Tenant & User Info Card */}
              <div className="side-drawer-user-card">
                <div className="side-drawer-avatar">
                  {user?.email?.charAt(0).toUpperCase() || 'U'}
                </div>
                <div style={{ overflow: 'hidden', minWidth: 0 }}>
                  <div className="side-drawer-email" title={user?.email}>
                    {user?.email}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '4px' }}>
                    <span className="navbar-role">{roleLabel}</span>
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px' }}>
                    Tenant: <span className="navbar-tenant-pill">{tenantDisplay}</span>
                  </div>
                </div>
              </div>

              {/* Navigation links */}
              <nav className="side-drawer-nav">
                <div className="side-drawer-section-title">Navigation</div>
                {mobileScreens.map((screen) => {
                  const Icon = screen.icon;
                  return (
                    <NavLink
                      key={screen.key}
                      to={screen.path}
                      className={({ isActive }) => `side-drawer-link ${isActive ? 'active' : ''}`}
                      onClick={() => setMobileMenuOpen(false)}
                    >
                      <Icon size={18} />
                      <span>{screen.mobileLabel}</span>
                    </NavLink>
                  );
                })}
              </nav>
            </div>

            {/* Drawer Footer Actions */}
            <div className="side-drawer-footer">
              <button
                onClick={toggleTheme}
                className="side-drawer-link"
                style={{ marginBottom: '10px' }}
              >
                {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
                <span>Toggle {theme === 'light' ? 'Dark' : 'Light'} Mode</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  openChangePasswordModal();
                }}
                className="side-drawer-link"
                style={{ marginBottom: '6px' }}
              >
                <Lock size={18} />
                <span>Change Password</span>
              </button>

              <button
                onClick={() => {
                  setMobileMenuOpen(false);
                  handleSignOutClick();
                }}
                className="side-drawer-link"
                style={{ color: 'var(--danger)' }}
              >
                <LogOut size={18} />
                <span>Sign Out</span>
              </button>
            </div>
          </aside>
        </>
      )}

      {/* Self-Service Change Password Modal */}
      <Modal
        isOpen={isPasswordModalOpen}
        onClose={() => setIsPasswordModalOpen(false)}
        title="Change My Password"
        size="sm"
      >
        <form onSubmit={handleChangeOwnPassword} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <Input
            label="Current Password"
            type={showCurrentPass ? 'text' : 'password'}
            value={currentPassword}
            onChange={(e) => {
              setCurrentPassword(e.target.value);
              if (passwordErrors.currentPassword) setPasswordErrors((p) => ({ ...p, currentPassword: '' }));
            }}
            error={passwordErrors.currentPassword || undefined}
            placeholder="Enter current password"
            required
            rightElement={
              <button
                type="button"
                tabIndex={-1}
                onClick={() => setShowCurrentPass((p) => !p)}
                className="input-eye-btn"
              >
                {showCurrentPass ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            }
          />

          <Input
            label="New Password"
            type={showNewPass ? 'text' : 'password'}
            value={newPassword}
            onChange={(e) => {
              setNewPassword(e.target.value);
              if (passwordErrors.newPassword) setPasswordErrors((p) => ({ ...p, newPassword: '' }));
            }}
            error={passwordErrors.newPassword || undefined}
            placeholder="Minimum 8 characters"
            required
            rightElement={
              <button
                type="button"
                tabIndex={-1}
                onClick={() => setShowNewPass((p) => !p)}
                className="input-eye-btn"
              >
                {showNewPass ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            }
          />

          <Input
            label="Confirm New Password"
            type={showNewPass ? 'text' : 'password'}
            value={confirmPassword}
            onChange={(e) => {
              setConfirmPassword(e.target.value);
              if (passwordErrors.confirmPassword) setPasswordErrors((p) => ({ ...p, confirmPassword: '' }));
            }}
            error={passwordErrors.confirmPassword || undefined}
            placeholder="Re-enter new password"
            required
          />

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px' }}>
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsPasswordModalOpen(false)}
              disabled={savingPassword}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={savingPassword}>
              Update Password
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
};
