/**
 * API Standard Response Contracts
 * Mirrors backend ResponseHelper & server/src/core/types/api.types.ts
 */

export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  [key: string]: unknown;
}

export interface ApiErrorDetail {
  field?: string;
  message: string;
}

export interface ApiError {
  code: string;
  message: string;
  details?: ApiErrorDetail[];
}

export interface ApiResponse<T = unknown, M = PaginationMeta | undefined> {
  success: true;
  data: T;
  meta: M;
}

export interface ApiErrorResponse {
  success: false;
  error: ApiError;
  requestId?: string;
  timestamp?: string;
}
