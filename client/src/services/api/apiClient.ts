import axios from 'axios';
import { env } from '../../config/env';
import { setupInterceptors } from './interceptors';

export const apiClient = axios.create({
  baseURL: env.API_BASE_URL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json'
  }
});

// Register request and response interceptors (Silent automatic token refresh)
setupInterceptors(apiClient);

// Re-export as 'api' for convenient shorthand
export const api = apiClient;
