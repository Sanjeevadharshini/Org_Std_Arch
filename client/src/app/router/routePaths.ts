/**
 * Centralized Route Paths Catalog for TTM Message Hub
 * Prevents URL typos across components and services
 */
export const ROUTES = {
  AUTH: {
    LOGIN: '/login'
  },
  DASHBOARD: {
    OVERVIEW: '/overview',
    APPLICATIONS: '/applications',
    USERS: '/users',
    META_HEALTH: '/meta-health',
    TEMPLATES: '/templates',
    BOT_STUDIO: '/bot-studio',
    BROADCASTING: '/broadcasting',
    // Kept temporarily for reference until WhatsApp modules are verified
    STUDENTS: '/students',
    GALLERY: '/ui-gallery'
  }
} as const;
