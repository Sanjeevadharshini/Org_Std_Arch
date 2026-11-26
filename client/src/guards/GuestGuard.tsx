import React from 'react';
import { Navigate } from 'react-router-dom';
import { authService } from '../services/auth.service';
import { getDefaultHomeRouteForUser } from '../config/navigation.config';

interface GuestGuardProps {
  children: React.ReactNode;
}

export const GuestGuard: React.FC<GuestGuardProps> = ({ children }) => {
  if (authService.isAuthenticated()) {
    const user = authService.getCurrentUser();
    return <Navigate to={getDefaultHomeRouteForUser(user)} replace />;
  }

  return <>{children}</>;
};
