import React, { useState, useEffect, useCallback, useRef, Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom';
import { AppProviders } from './providers/AppProviders';
import { MainLayout } from '../layouts/MainLayout';
import { AuthLayout } from '../layouts/AuthLayout';
import { GuestGuard, ProtectedRoute } from '../guards';
import { LoginPage, WorkspaceReadyPage } from '../modules/auth';
import { ApplicationListPage } from '../modules/applications';
import { MetaHealthPage } from '../modules/meta-health';
import { UserListPage } from '../modules/users';
import { TemplateHubPage } from '../modules/templates';
import { BotStudioPage } from '../modules/bot-studio';
import { BroadcastingPage } from '../modules/broadcasting';
import { MessagesPage } from '../modules/messages';
import { ActivityLogsPage } from '../modules/activity-logs';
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
import { getDefaultHomeRouteForUser, isPathPermittedForUser } from '../config/navigation.config';
import { ROLE_LABELS, type Role } from '../constants/roles';
import { toast } from 'sonner';
import '../index.css';

export const AppContent: React.FC = () => {
  const [user, setUser] = useState<AuthUser | null>(() => authService.getCurrentUser());
  const isManualLogoutRef = useRef(false);
  const lastActiveSessionRef = useRef<AuthUser | null>(authService.getCurrentUser());
  const navigate = useNavigate();
  const location = useLocation();

  // Multi-tab and in-app session synchronization
  const syncSession = useCallback(() => {
    const isAuthed = authService.isAuthenticated();
    const currentStoredUser = authService.getCurrentUser();

    if (!isAuthed || !currentStoredUser) {
      if (user) {
        setUser(null);
        if (!isManualLogoutRef.current) {
          toast.info('Session ended. Please sign in.', { id: 'session-sync-toast' });
          navigate(ROUTES.AUTH.LOGIN, { replace: true });
        }
      }
      return;
    }

    // Check if session changed in another tab or in storage
    const previousUser = user;
    const sessionChanged = previousUser?.email !== currentStoredUser.email || previousUser?.role !== currentStoredUser.role;
    if (sessionChanged) {
      setUser(currentStoredUser);
    }

    // Detect if this tab previously held a different active session (even if another tab briefly logged out first)
    const lastActive = lastActiveSessionRef.current;
    const switchedFromDifferentSession =
      lastActive !== null &&
      (lastActive.email !== currentStoredUser.email || lastActive.role !== currentStoredUser.role);

    lastActiveSessionRef.current = currentStoredUser;

    const formattedRole = ROLE_LABELS[currentStoredUser.role as Role] ?? currentStoredUser.role;

    // Unconditionally ensure user is permitted on current path
    if (!isPathPermittedForUser(location.pathname, currentStoredUser)) {
      if (sessionChanged && switchedFromDifferentSession) {
        toast.info(`Session switched to ${currentStoredUser.email} (${formattedRole}). Redirecting to permitted screen.`, {
          id: 'session-sync-toast'
        });
      } else if (sessionChanged) {
        toast.dismiss('session-sync-toast');
      }
      navigate(getDefaultHomeRouteForUser(currentStoredUser), { replace: true });
    } else if (sessionChanged && switchedFromDifferentSession) {
      toast.info(`Session switched to ${currentStoredUser.email} (${formattedRole}).`, {
        id: 'session-sync-toast'
      });
    } else if (sessionChanged) {
      toast.dismiss('session-sync-toast');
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
    isManualLogoutRef.current = true;
    lastActiveSessionRef.current = null;
    try {
      await authService.logout();
      setUser(null);
      toast.info('Signed out successfully.');
      navigate(ROUTES.AUTH.LOGIN);
    } finally {
      isManualLogoutRef.current = false;
    }
  };

  const handleLoginSuccess = (loggedInUser: AuthUser) => {
    lastActiveSessionRef.current = loggedInUser;
    setUser(loggedInUser);
    toast.success('Welcome back!');
    navigate(getDefaultHomeRouteForUser(loggedInUser));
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
        path={ROUTES.DASHBOARD.WORKSPACE}
        element={
          <ProtectedRoute>
            <MainLayout user={user} onLogout={handleLogout}>
              <WorkspaceReadyPage />
            </MainLayout>
          </ProtectedRoute>
        }
      />

      <Route
        path={ROUTES.DASHBOARD.APPLICATIONS}
        element={
          <ProtectedRoute>
            {isPathPermittedForUser(ROUTES.DASHBOARD.APPLICATIONS, user) ? (
              <MainLayout user={user} onLogout={handleLogout}>
                <ApplicationListPage />
              </MainLayout>
            ) : (
              <Navigate to={getDefaultHomeRouteForUser(user)} replace />
            )}
          </ProtectedRoute>
        }
      />

      <Route
        path={ROUTES.DASHBOARD.USERS}
        element={
          <ProtectedRoute>
            {isPathPermittedForUser(ROUTES.DASHBOARD.USERS, user) ? (
              <MainLayout user={user} onLogout={handleLogout}>
                <UserListPage />
              </MainLayout>
            ) : (
              <Navigate to={getDefaultHomeRouteForUser(user)} replace />
            )}
          </ProtectedRoute>
        }
      />

      <Route
        path={ROUTES.DASHBOARD.TEMPLATES}
        element={
          <ProtectedRoute>
            {isPathPermittedForUser(ROUTES.DASHBOARD.TEMPLATES, user) ? (
              <MainLayout user={user} onLogout={handleLogout}>
                <TemplateHubPage />
              </MainLayout>
            ) : (
              <Navigate to={getDefaultHomeRouteForUser(user)} replace />
            )}
          </ProtectedRoute>
        }
      />

      <Route
        path={ROUTES.DASHBOARD.BOT_STUDIO}
        element={
          <ProtectedRoute>
            {isPathPermittedForUser(ROUTES.DASHBOARD.BOT_STUDIO, user) ? (
              <MainLayout user={user} onLogout={handleLogout}>
                <BotStudioPage />
              </MainLayout>
            ) : (
              <Navigate to={getDefaultHomeRouteForUser(user)} replace />
            )}
          </ProtectedRoute>
        }
      />

      <Route
        path={ROUTES.DASHBOARD.BROADCASTING}
        element={
          <ProtectedRoute>
            {isPathPermittedForUser(ROUTES.DASHBOARD.BROADCASTING, user) ? (
              <MainLayout user={user} onLogout={handleLogout}>
                <BroadcastingPage />
              </MainLayout>
            ) : (
              <Navigate to={getDefaultHomeRouteForUser(user)} replace />
            )}
          </ProtectedRoute>
        }
      />

      <Route
        path={ROUTES.DASHBOARD.MESSAGES}
        element={
          <ProtectedRoute>
            {isPathPermittedForUser(ROUTES.DASHBOARD.MESSAGES, user) ? (
              <MainLayout user={user} onLogout={handleLogout}>
                <MessagesPage />
              </MainLayout>
            ) : (
              <Navigate to={getDefaultHomeRouteForUser(user)} replace />
            )}
          </ProtectedRoute>
        }
      />

      <Route
        path={ROUTES.DASHBOARD.ACTIVITY_LOGS}
        element={
          <ProtectedRoute>
            {isPathPermittedForUser(ROUTES.DASHBOARD.ACTIVITY_LOGS, user) ? (
              <MainLayout user={user} onLogout={handleLogout}>
                <ActivityLogsPage />
              </MainLayout>
            ) : (
              <Navigate to={getDefaultHomeRouteForUser(user)} replace />
            )}
          </ProtectedRoute>
        }
      />

      <Route
        path={ROUTES.DASHBOARD.META_HEALTH}
        element={
          <ProtectedRoute>
            {isPathPermittedForUser(ROUTES.DASHBOARD.META_HEALTH, user) ? (
              <MainLayout user={user} onLogout={handleLogout}>
                <MetaHealthPage />
              </MainLayout>
            ) : (
              <Navigate to={getDefaultHomeRouteForUser(user)} replace />
            )}
          </ProtectedRoute>
        }
      />

      <Route
        path={ROUTES.DASHBOARD.GALLERY}
        element={
          <ProtectedRoute>
            {isPathPermittedForUser(ROUTES.DASHBOARD.GALLERY, user) ? (
              <MainLayout user={user} onLogout={handleLogout}>
                <Suspense fallback={<GalleryLoadingFallback />}>
                  <ComponentGalleryPage />
                </Suspense>
              </MainLayout>
            ) : (
              <Navigate to={getDefaultHomeRouteForUser(user)} replace />
            )}
          </ProtectedRoute>
        }
      />

      {/* Fallback & Redirects */}
      <Route path="/" element={<Navigate to={getDefaultHomeRouteForUser(user)} replace />} />
      <Route
        path="*"
        element={<NotFoundPage onReturn={() => navigate(getDefaultHomeRouteForUser(user))} />}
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
