import { api } from './api';
import Cookies from 'js-cookie';
import type { LoginPayload, LoginResponse, AuthUser, ChangePasswordPayload } from '../types/auth.types';

export const authService = {
  async login(payload: LoginPayload): Promise<LoginResponse> {
    localStorage.removeItem('triune_active_tenant_id');
    const res = await api.post('/v1/auth/login', payload);
    const data: LoginResponse = res.data.data;

    // Set cookies for request transmission
    Cookies.set('accessToken', data.tokens.accessToken, { expires: 15 / 1440, sameSite: 'lax', path: '/' });
    Cookies.set('refreshToken', data.tokens.refreshToken, { expires: 7, sameSite: 'lax', path: '/' });

    // Store user session in localStorage
    localStorage.setItem('triune_access_token', data.tokens.accessToken);
    localStorage.setItem('triune_refresh_token', data.tokens.refreshToken);
    localStorage.setItem('triune_user', JSON.stringify(data.user));

    // Notify all active listeners of session update
    window.dispatchEvent(new CustomEvent('auth:session-changed'));

    return data;
  },

  async changePassword(payload: ChangePasswordPayload): Promise<void> {
    await api.post('/v1/auth/change-password', payload);
  },

  async logout(): Promise<void> {
    try {
      await api.post('/v1/auth/logout');
    } catch {
      // Continue client cleanup even if network fails
    } finally {
      Cookies.remove('accessToken', { path: '/' });
      Cookies.remove('refreshToken', { path: '/' });
      localStorage.removeItem('triune_access_token');
      localStorage.removeItem('triune_refresh_token');
      localStorage.removeItem('triune_user');
      localStorage.removeItem('triune_active_tenant_id');
      window.dispatchEvent(new CustomEvent('auth:session-changed'));
    }
  },

  getCurrentUser(): AuthUser | null {
    try {
      const raw = localStorage.getItem('triune_user');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },

  isAuthenticated(): boolean {
    const token = Cookies.get('accessToken') || localStorage.getItem('triune_access_token');
    return Boolean(token && this.getCurrentUser());
  }
};
