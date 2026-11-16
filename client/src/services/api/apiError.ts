import axios from 'axios';

/**
 * Standardized API Error Parser for Axios responses
 * Extracts human-readable message from the backend standard error envelope.
 */
export function getErrorMessage(error: unknown, defaultMessage = 'An unexpected error occurred'): string {
  if (axios.isAxiosError(error)) {
    // 1. Check backend standardized envelope: { error: { message, code, details } }
    const backendError = error.response?.data?.error;
    if (backendError?.message) {
      return backendError.message;
    }

    // 2. Check if details array has validation messages
    if (Array.isArray(backendError?.details) && backendError.details.length > 0) {
      return backendError.details.map((d: { field?: string; message: string }) => d.message).join(', ');
    }

    // 3. Fallback to standard Axios message or HTTP status
    if (error.response?.status === 401) {
      return 'Session expired. Please sign in again.';
    }
    if (error.response?.status === 403) {
      return 'You do not have permission to perform this action.';
    }
    if (error.response?.status === 404) {
      return 'The requested resource was not found.';
    }
    if (error.response?.status === 429) {
      return 'Too many requests. Please slow down and try again.';
    }
    if (error.response?.status && error.response.status >= 500) {
      return 'Server error. Please try again later.';
    }

    if (error.message === 'Network Error') {
      return 'Network connection failed. Please check your internet.';
    }

    return error.message || defaultMessage;
  }

  if (error instanceof Error) {
    return error.message;
  }

  return defaultMessage;
}
