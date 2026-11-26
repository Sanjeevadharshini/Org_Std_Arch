import React, { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { useTheme } from '../../context/ThemeContext';
import { Sun, Moon, Menu, X, LogOut, KeyRound, Palette, Activity, MessageSquareCode, Send } from 'lucide-react';
import Swal from 'sweetalert2';
import { ROUTES } from '../../app/router/routePaths';
import type { AuthUser } from '../../types/auth.types';

interface NavbarProps {
  user: AuthUser | null;
  onLogout: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({ user, onLogout }) => {
  const { theme, toggleTheme } = useTheme();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const isSuperAdmin = user?.role === 'SUPER_ADMIN';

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
                <span className="navbar-tenant-pill">{user?.tenantId}</span>
              </div>
            </div>
          </div>

          {/* Desktop Navigation Links */}
          <nav className="navbar-nav desktop-actions">
            <NavLink
              to={ROUTES.DASHBOARD.APPLICATIONS}
              className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
            >
              <KeyRound size={16} />
              <span>Applications</span>
            </NavLink>
            {/* {canManageUsers && (
              <NavLink
                to={ROUTES.DASHBOARD.USERS}
                className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
              >
                <Users size={16} />
                <span>Users</span>
              </NavLink>
            )} */}
            <NavLink
              to={ROUTES.DASHBOARD.TEMPLATES}
              className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
            >
              <MessageSquareCode size={16} />
              <span>Templates</span>
            </NavLink>
            {/* <NavLink
              to={ROUTES.DASHBOARD.BOT_STUDIO}
              className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
            >
              <Bot size={16} />
              <span>Bot Studio</span>
            </NavLink> */}
            <NavLink
              to={ROUTES.DASHBOARD.BROADCASTING}
              className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
            >
              <Send size={16} />
              <span>Broadcasting</span>
            </NavLink>
            {isSuperAdmin && (
              <>
                <NavLink
                  to={ROUTES.DASHBOARD.META_HEALTH}
                  className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                >
                  <Activity size={16} />
                  <span>Account Health</span>
                </NavLink>
                {/* <NavLink
                  to={ROUTES.DASHBOARD.GALLERY}
                  className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                >
                  <Palette size={16} />
                  <span>UI Gallery</span>
                </NavLink> */}
              </>
            )}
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

          {/* User profile pill */}
          <div className="navbar-user">
            <div className="navbar-email">{user?.email}</div>
            <span className="navbar-role">{user?.role}</span>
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
                    <span className="navbar-role">{user?.role}</span>
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px' }}>
                    Tenant: <span className="navbar-tenant-pill">{user?.tenantId}</span>
                  </div>
                </div>
              </div>

              {/* Navigation links */}
              <nav className="side-drawer-nav">
                <div className="side-drawer-section-title">Navigation</div>
                <NavLink
                  to={ROUTES.DASHBOARD.APPLICATIONS}
                  className={({ isActive }) => `side-drawer-link ${isActive ? 'active' : ''}`}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  <KeyRound size={18} />
                  <span>Applications & Webhooks</span>
                </NavLink>
                {/* {canManageUsers && (
                  <NavLink
                    to={ROUTES.DASHBOARD.USERS}
                    className={({ isActive }) => `side-drawer-link ${isActive ? 'active' : ''}`}
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    <Users size={18} />
                    <span>Team & Users</span>
                  </NavLink>
                )} */}
                <NavLink
                  to={ROUTES.DASHBOARD.TEMPLATES}
                  className={({ isActive }) => `side-drawer-link ${isActive ? 'active' : ''}`}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  <MessageSquareCode size={18} />
                  <span>Templates & Live Testing</span>
                </NavLink>
                {/* <NavLink
                  to={ROUTES.DASHBOARD.BOT_STUDIO}
                  className={({ isActive }) => `side-drawer-link ${isActive ? 'active' : ''}`}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  <Bot size={18} />
                  <span>Bot Studio & Packs</span>
                </NavLink> */}
                <NavLink
                  to={ROUTES.DASHBOARD.BROADCASTING}
                  className={({ isActive }) => `side-drawer-link ${isActive ? 'active' : ''}`}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  <Send size={18} />
                  <span>Broadcasting & Bulk</span>
                </NavLink>
                {isSuperAdmin && (
                  <>
                    <NavLink
                      to={ROUTES.DASHBOARD.META_HEALTH}
                      className={({ isActive }) => `side-drawer-link ${isActive ? 'active' : ''}`}
                      onClick={() => setMobileMenuOpen(false)}
                    >
                      <Activity size={18} />
                      <span>Meta Account Health</span>
                    </NavLink>
                    <NavLink
                      to={ROUTES.DASHBOARD.GALLERY}
                      className={({ isActive }) => `side-drawer-link ${isActive ? 'active' : ''}`}
                      onClick={() => setMobileMenuOpen(false)}
                    >
                      <Palette size={18} />
                      <span>UI Gallery (Components)</span>
                    </NavLink>
                  </>
                )}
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
    </>
  );
};
