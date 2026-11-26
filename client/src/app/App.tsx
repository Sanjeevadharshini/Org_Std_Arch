import React, { useState, useEffect, useCallback, Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom';
import { AppProviders } from './providers/AppProviders';
import { MainLayout } from '../layouts/MainLayout';
import { AuthLayout } from '../layouts/AuthLayout';
import { ProtectedRoute, GuestGuard } from '../guards';
import { LoginPage } from '../modules/auth';
import { ApplicationListPage } from '../modules/applications';
import { MetaHealthPage } from '../modules/meta-health';
import { UserListPage } from '../modules/users';
import { TemplateHubPage } from '../modules/templates';
import { BotStudioPage } from '../modules/bot-studio';
import { BroadcastingPage } from '../modules/broadcasting';
// Lazy load large Component Gallery to keep initial production bundle minimal
const ComponentGalleryPage = lazy(() =>
  import('../modules/gallery').then((module) => ({ default: module.ComponentGalleryPage }))
);

const GalleryLoadingFallback: React.FC = () => (
  <div
    style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: '60vh',
      color: 'var(--text-muted)',
      fontSize: '14px',
      gap: '8px'
    }}
  >
    <span className="spinner-icon animate-spin" /> Loading UI Gallery...
  </div>
);
import { NotFoundPage } from '../components/common';
import { authService } from '../services/auth.service';
import type { AuthUser } from '../types/auth.types';
import { ROUTES } from './router/routePaths';
import { toast } from 'sonner';
import '../index.css';

// Helper to check if a route is permitted for the active role
const isPathPermittedForRole = (pathname: string, role?: string): boolean => {
  if (!role) return false;
  if (role === 'SUPER_ADMIN') return true;

  if (pathname.startsWith(ROUTES.DASHBOARD.META_HEALTH)) return false;
  if (pathname.startsWith(ROUTES.DASHBOARD.GALLERY)) return false;

  if (pathname.startsWith(ROUTES.DASHBOARD.USERS)) {
    return role === 'TENANT_ADMIN';
  }

  return true;
};

export const AppContent: React.FC = () => {
  const [user, setUser] = useState<AuthUser | null>(() => authService.getCurrentUser());
  const navigate = useNavigate();
  const location = useLocation();

  // Multi-tab and in-app session synchronization
  const syncSession = useCallback(() => {
    const isAuthed = authService.isAuthenticated();
    const currentStoredUser = authService.getCurrentUser();

    if (!isAuthed || !currentStoredUser) {
      if (user) {
        setUser(null);
        toast.info('Session ended. Please sign in.');
        navigate(ROUTES.AUTH.LOGIN, { replace: true });
      }
      return;
    }

    // Check if session changed in another tab or in storage
    const sessionChanged = user?.email !== currentStoredUser.email || user?.role !== currentStoredUser.role;
    if (sessionChanged) {
      setUser(currentStoredUser);
    }

    // Unconditionally ensure user is permitted on current path
    if (!isPathPermittedForRole(location.pathname, currentStoredUser.role)) {
      if (sessionChanged) {
        toast.info(`Session switched to ${currentStoredUser.email} (${currentStoredUser.role}). Redirecting to permitted screen.`);
      }
      navigate(ROUTES.DASHBOARD.APPLICATIONS, { replace: true });
    } else if (sessionChanged) {
      toast.info(`Active session updated to ${currentStoredUser.email}.`);
    }
  }, [user, location.pathname, navigate]);

  // 1. Cross-tab storage event, Window focus, and Custom auth event
  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'triune_user' || e.key === 'triune_access_token' || e.key === null) {
        syncSession();
      }
    };

    const handleFocus = () => {
      syncSession();
    };

    const handleSessionChanged = () => {
      syncSession();
    };

    window.addEventListener('storage', handleStorage);
    window.addEventListener('focus', handleFocus);
    window.addEventListener('auth:session-changed', handleSessionChanged);

    return () => {
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('auth:session-changed', handleSessionChanged);
    };
  }, [syncSession]);

  // 2. In-App Navigation sync: Re-verifies whenever user clicks any tab/link
  useEffect(() => {
    syncSession();
  }, [location.pathname, syncSession]);

  const handleLogout = async () => {
    await authService.logout();
    setUser(null);
    toast.info('Signed out successfully.');
    navigate(ROUTES.AUTH.LOGIN);
  };

  const handleLoginSuccess = (loggedInUser: AuthUser) => {
    setUser(loggedInUser);
    toast.success('Welcome back!');
    navigate(ROUTES.DASHBOARD.APPLICATIONS);
  };

  return (
    <Routes>
      {/* Public Guest Auth Routes */}
      <Route
        path={ROUTES.AUTH.LOGIN}
        element={
          <GuestGuard>
            <AuthLayout>
              <LoginPage onLoginSuccess={handleLoginSuccess} />
            </AuthLayout>
          </GuestGuard>
        }
      />

      {/* Authenticated Dashboard Routes */}
      <Route
        path={ROUTES.DASHBOARD.APPLICATIONS}
        element={
          <ProtectedRoute>
            <MainLayout user={user} onLogout={handleLogout}>
              <ApplicationListPage />
            </MainLayout>
          </ProtectedRoute>
        }
      />

      <Route
        path={ROUTES.DASHBOARD.USERS}
        element={
          <ProtectedRoute>
            {user?.role === 'USER' ? (
              <Navigate to={ROUTES.DASHBOARD.APPLICATIONS} replace />
            ) : (
              <MainLayout user={user} onLogout={handleLogout}>
                <UserListPage />
              </MainLayout>
            )}
          </ProtectedRoute>
        }
      />

      <Route
        path={ROUTES.DASHBOARD.TEMPLATES}
        element={
          <ProtectedRoute>
            <MainLayout user={user} onLogout={handleLogout}>
              <TemplateHubPage />
            </MainLayout>
          </ProtectedRoute>
        }
      />

      <Route
        path={ROUTES.DASHBOARD.BOT_STUDIO}
        element={
          <ProtectedRoute>
            <MainLayout user={user} onLogout={handleLogout}>
              <BotStudioPage />
            </MainLayout>
          </ProtectedRoute>
        }
      />

      <Route
        path={ROUTES.DASHBOARD.BROADCASTING}
        element={
          <ProtectedRoute>
            <MainLayout user={user} onLogout={handleLogout}>
              <BroadcastingPage />
            </MainLayout>
          </ProtectedRoute>
        }
      />

      <Route
        path={ROUTES.DASHBOARD.META_HEALTH}
        element={
          <ProtectedRoute>
            {user?.role === 'SUPER_ADMIN' ? (
              <MainLayout user={user} onLogout={handleLogout}>
                <MetaHealthPage />
              </MainLayout>
            ) : (
              <Navigate to={ROUTES.DASHBOARD.APPLICATIONS} replace />
            )}
          </ProtectedRoute>
        }
      />

      <Route
        path={ROUTES.DASHBOARD.GALLERY}
        element={
          <ProtectedRoute>
            {user?.role === 'SUPER_ADMIN' ? (
              <MainLayout user={user} onLogout={handleLogout}>
                <Suspense fallback={<GalleryLoadingFallback />}>
                  <ComponentGalleryPage />
                </Suspense>
              </MainLayout>
            ) : (
              <Navigate to={ROUTES.DASHBOARD.APPLICATIONS} replace />
            )}
          </ProtectedRoute>
        }
      />

      {/* Fallback & Redirects */}
      <Route path="/" element={<Navigate to={ROUTES.DASHBOARD.APPLICATIONS} replace />} />
      <Route
        path="*"
        element={<NotFoundPage onReturn={() => navigate(ROUTES.DASHBOARD.APPLICATIONS)} />}
      />
    </Routes>
  );
};

export const App: React.FC = () => {
  return (
    <AppProviders>
      <BrowserRouter>
        <AppContent />
      </BrowserRouter>
    </AppProviders>
  );
};
