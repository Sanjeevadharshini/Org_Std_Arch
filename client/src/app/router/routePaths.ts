/**
 * Centralized Route Paths Catalog
 * Prevents URL typos across components and services
 */
export const ROUTES = {
  AUTH: {
    LOGIN: '/login'
  },
  DASHBOARD: {
    STUDENTS: '/students',
    GALLERY: '/ui-gallery'
  }
} as const;
