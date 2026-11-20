import React from 'react';
import { Navigate } from 'react-router-dom';
import { authService } from '../services/auth.service';
import { ROUTES } from '../app/router/routePaths';

interface GuestGuardProps {
  children: React.ReactNode;
}

export const GuestGuard: React.FC<GuestGuardProps> = ({ children }) => {
  if (authService.isAuthenticated()) {
    return <Navigate to={ROUTES.DASHBOARD.APPLICATIONS} replace />;
  }

  return <>{children}</>;
};
