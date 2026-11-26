import axios, { type AxiosInstance } from 'axios';
import Cookies from 'js-cookie';
import { env } from '../../config/env';
import { ROUTES } from '../../app/router/routePaths';

export function setupInterceptors(api: AxiosInstance): void {
  // 1. Request Interceptor: Inject Bearer access token & optional Super Admin active tenant header
  api.interceptors.request.use((config) => {
    const token = Cookies.get('accessToken') || localStorage.getItem('triune_access_token');
    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    const activeTenantId = localStorage.getItem('triune_active_tenant_id');
    if (activeTenantId && config.headers) {
      config.headers['x-tenant-id'] = activeTenantId;
    }

    return config;
  });

  // 2. Response Interceptor: Automatic Silent Token Refresh and Request Retry
  let isRefreshing = false;
  let failedQueue: Array<{
    resolve: (token: string) => void;
    reject: (err: unknown) => void;
  }> = [];

  const processQueue = (error: unknown, token: string | null = null) => {
    failedQueue.forEach((prom) => {
      if (error) {
        prom.reject(error);
      } else if (token) {
        prom.resolve(token);
      }
    });
    failedQueue = [];
  };

  api.interceptors.response.use(
    (response) => response,
    async (error) => {
      const originalRequest = error.config;

      // Handle 401 Unauthorized (Avoid infinite loops on login/refresh endpoints)
      if (
        error.response?.status === 401 &&
        !originalRequest._retry &&
        !originalRequest.url?.includes('/auth/login') &&
        !originalRequest.url?.includes('/auth/refresh')
      ) {
        if (isRefreshing) {
          return new Promise<string>((resolve, reject) => {
            failedQueue.push({ resolve, reject });
          })
            .then((newToken) => {
              originalRequest.headers.Authorization = `Bearer ${newToken}`;
              return api(originalRequest);
            })
            .catch((err) => Promise.reject(err));
        }

        originalRequest._retry = true;
        isRefreshing = true;

        try {
          const storedRefreshToken = Cookies.get('refreshToken') || localStorage.getItem('triune_refresh_token');

          const res = await axios.post(
            `${env.API_BASE_URL}/v1/auth/refresh`,
            { refreshToken: storedRefreshToken },
            { withCredentials: true }
          );

          const newAccessToken = res.data?.data?.accessToken;
          if (newAccessToken) {
            Cookies.set('accessToken', newAccessToken, { expires: 15 / 1440, sameSite: 'lax', path: '/' });
            localStorage.setItem('triune_access_token', newAccessToken);
          }

          processQueue(null, newAccessToken);
          originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;

          return api(originalRequest);
        } catch (refreshError) {
          processQueue(refreshError, null);
          Cookies.remove('accessToken', { path: '/' });
          Cookies.remove('refreshToken', { path: '/' });
          localStorage.removeItem('triune_access_token');
          localStorage.removeItem('triune_refresh_token');
          localStorage.removeItem('triune_user');
          localStorage.removeItem('triune_active_tenant_id');

          // If session expired completely (refresh token expired), flag timeout and navigate to login
          sessionStorage.setItem('triune_session_expired', '1');
          if (window.location.pathname !== ROUTES.AUTH.LOGIN) {
            window.location.href = ROUTES.AUTH.LOGIN;
          }
          return Promise.reject(refreshError);
        } finally {
          isRefreshing = false;
        }
      }

      // If 403 Forbidden is received (e.g. role restricted because user switched in another tab)
      if (error.response?.status === 403) {
        window.dispatchEvent(new CustomEvent('auth:session-changed'));
      }

      return Promise.reject(error);
    }
  );
}
