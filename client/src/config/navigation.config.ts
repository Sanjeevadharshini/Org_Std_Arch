import type { LucideIcon } from 'lucide-react';
import {
  Activity,
  BarChart3,
  Bot,
  Building2,
  KeyRound,
  LayoutDashboard,
  MessageSquareCode,
  MessageSquareText,
  Palette,
  ScrollText,
  Send,
  ShieldCheck,
  Users
} from 'lucide-react';
import { ROUTES } from '../app/router/routePaths';
import { ROLES, type Role } from '../constants/roles';
import type { AuthUser } from '../types/auth.types';

export interface SubTabConfig {
  key: string;
  label: string;
  icon: LucideIcon;
  enabled: boolean;
  allowedRoles: Role[];
}

export interface AppScreenConfig {
  key: string;
  path: string;
  label: string;
  mobileLabel: string;
  icon: LucideIcon;
  enabled: boolean;
  allowedRoles: Role[];
  restrictableForMarketing?: boolean;
  description?: string;
  desktopNav?: boolean;
  mobileNav?: boolean;
  tabs?: SubTabConfig[];
}

const ALL_FIVE_ROLES: Role[] = [
  ROLES.SUPER_ADMIN,
  ROLES.TENANT_OWNER,
  ROLES.TENANT_ADMIN,
  ROLES.TENANT_TECH,
  ROLES.TENANT_MARKETING
];

/**
 * Single Source of Truth for all Application Screens, Navbar Loops,
 * Route Guards, Module Release Toggles, and Marketing Tab Restrictions.
 *
 * Flip `enabled: true` as each screen is completed.
 */
export const APP_SCREENS: AppScreenConfig[] = [
  {
    key: 'overview',
    path: ROUTES.DASHBOARD.OVERVIEW,
    label: 'Overview',
    mobileLabel: 'Usage, Cost & Health',
    icon: LayoutDashboard,
    enabled: false,
    allowedRoles: [ROLES.SUPER_ADMIN, ROLES.TENANT_OWNER, ROLES.TENANT_ADMIN, ROLES.TENANT_TECH],
    desktopNav: true,
    mobileNav: true
  },
  {
    key: 'applications',
    path: ROUTES.DASHBOARD.APPLICATIONS,
    label: 'Applications',
    mobileLabel: 'Applications & Webhooks',
    icon: KeyRound,
    enabled: true,
    allowedRoles: ALL_FIVE_ROLES,
    desktopNav: true,
    mobileNav: true
  },
  {
    key: 'users',
    path: ROUTES.DASHBOARD.USERS,
    label: 'Users',
    mobileLabel: 'Tenants & Team',
    icon: Users,
    enabled: false,
    allowedRoles: [ROLES.SUPER_ADMIN, ROLES.TENANT_OWNER, ROLES.TENANT_ADMIN],
    desktopNav: true,
    mobileNav: true,
    tabs: [
      {
        key: 'TENANTS',
        label: 'Tenants',
        icon: Building2,
        enabled: true,
        allowedRoles: [ROLES.SUPER_ADMIN]
      },
      {
        key: 'USERS',
        label: 'Team & Users',
        icon: Users,
        enabled: true,
        allowedRoles: [ROLES.SUPER_ADMIN, ROLES.TENANT_OWNER, ROLES.TENANT_ADMIN]
      }
    ]
  },
  {
    key: 'templates',
    path: ROUTES.DASHBOARD.TEMPLATES,
    label: 'Templates',
    mobileLabel: 'Templates & Live Testing',
    icon: MessageSquareCode,
    enabled: true,
    allowedRoles: ALL_FIVE_ROLES,
    restrictableForMarketing: true,
    description: 'View approved Meta templates',
    desktopNav: true,
    mobileNav: true
  },
  {
    key: 'bot-studio',
    path: ROUTES.DASHBOARD.BOT_STUDIO,
    label: 'Bot Studio',
    mobileLabel: 'Bot Studio & Flows',
    icon: Bot,
    enabled: true,
    allowedRoles: [ROLES.SUPER_ADMIN, ROLES.TENANT_OWNER, ROLES.TENANT_ADMIN, ROLES.TENANT_TECH],
    desktopNav: true,
    mobileNav: true
  },
  {
    key: 'broadcasting',
    path: ROUTES.DASHBOARD.BROADCASTING,
    label: 'Broadcasting',
    mobileLabel: 'Broadcasting & Bulk',
    icon: Send,
    enabled: false,
    allowedRoles: [ROLES.SUPER_ADMIN, ROLES.TENANT_OWNER, ROLES.TENANT_ADMIN, ROLES.TENANT_MARKETING],
    restrictableForMarketing: true,
    description: 'Upload Excel & run campaigns',
    desktopNav: true,
    mobileNav: true
  },
  {
    key: 'messages',
    path: ROUTES.DASHBOARD.MESSAGES,
    label: 'Messages',
    mobileLabel: 'Customer Chat & Logs',
    icon: MessageSquareText,
    enabled: true,
    allowedRoles: ALL_FIVE_ROLES,
    restrictableForMarketing: true,
    description: 'E2E messages & reply window',
    desktopNav: true,
    mobileNav: true
  },
  {
    key: 'activity-logs',
    path: ROUTES.DASHBOARD.ACTIVITY_LOGS,
    label: 'Activity Logs',
    mobileLabel: 'System Activity Logs',
    icon: ScrollText,
    enabled: true,
    allowedRoles: [ROLES.SUPER_ADMIN, ROLES.TENANT_OWNER, ROLES.TENANT_ADMIN, ROLES.TENANT_TECH],
    description: 'Runtime trace of APIs, webhooks & callbacks',
    desktopNav: true,
    mobileNav: true
  },
  {
    key: 'reports',
    path: ROUTES.DASHBOARD.REPORTS,
    label: 'Reports',
    mobileLabel: 'Campaign Reports',
    icon: BarChart3,
    enabled: false,
    allowedRoles: [ROLES.SUPER_ADMIN, ROLES.TENANT_OWNER, ROLES.TENANT_ADMIN, ROLES.TENANT_MARKETING],
    restrictableForMarketing: true,
    description: 'Filtered delivery & cost analytics',
    desktopNav: true,
    mobileNav: true
  },
  {
    key: 'meta-health',
    path: ROUTES.DASHBOARD.META_HEALTH,
    label: 'Account Health',
    mobileLabel: 'Meta Account Health',
    icon: Activity,
    enabled: true,
    allowedRoles: [ROLES.SUPER_ADMIN, ROLES.TENANT_OWNER, ROLES.TENANT_ADMIN, ROLES.TENANT_TECH],
    desktopNav: true,
    mobileNav: true
  },
  {
    key: 'ui-gallery',
    path: ROUTES.DASHBOARD.GALLERY,
    label: 'UI Gallery',
    mobileLabel: 'UI Gallery (Components)',
    icon: Palette,
    enabled: false,
    allowedRoles: [ROLES.SUPER_ADMIN],
    desktopNav: false,
    mobileNav: true
  },
  {
    key: 'workspace',
    path: ROUTES.DASHBOARD.WORKSPACE,
    label: 'Workspace',
    mobileLabel: 'Workspace Ready',
    icon: ShieldCheck,
    enabled: true,
    allowedRoles: ALL_FIVE_ROLES,
    desktopNav: false,
    mobileNav: false
  }
];

export function isScreenEnabled(key: string): boolean {
  return APP_SCREENS.some((s) => s.key === key && s.enabled);
}

/**
 * 3-Layer Screen Access Check:
 * 1. Screen must be enabled (`enabled: true`)
 * 2. User role must exist in `screen.allowedRoles`
 * 3. If user has `restrictions.allowedTabs` (Marketing tab locks), enforce it
 */
export function canAccessScreen(screen: AppScreenConfig, user?: AuthUser | null): boolean {
  if (!screen.enabled || !user?.role) return false;
  if (!screen.allowedRoles.includes(user.role as Role)) return false;

  if (user.role === ROLES.TENANT_MARKETING && screen.restrictableForMarketing) {
    const allowedTabs = user.restrictions?.allowedTabs;
    if (Array.isArray(allowedTabs)) {
      return allowedTabs.includes(screen.key);
    }
  }

  return true;
}

export function getVisibleNavScreens(
  user: AuthUser | null | undefined,
  surface: 'desktop' | 'mobile' = 'desktop'
): AppScreenConfig[] {
  return APP_SCREENS.filter((screen) => {
    const showOnSurface = surface === 'desktop' ? screen.desktopNav !== false : screen.mobileNav !== false;
    return showOnSurface && canAccessScreen(screen, user);
  });
}

export function getMarketingRestrictableScreens(): AppScreenConfig[] {
  return APP_SCREENS.filter((screen) => Boolean(screen.restrictableForMarketing));
}

export function isPathPermittedForUser(pathname: string, user?: AuthUser | null): boolean {
  if (!user?.role) return false;
  const matchedScreen = APP_SCREENS.find((s) => pathname.startsWith(s.path));
  if (!matchedScreen) return false;
  return canAccessScreen(matchedScreen, user);
}

export function getVisibleScreenTabs(
  screenKey: string,
  user?: AuthUser | null
): SubTabConfig[] {
  if (!user?.role) return [];
  const screen = APP_SCREENS.find((s) => s.key === screenKey);
  if (!screen || !canAccessScreen(screen, user) || !screen.tabs) {
    return [];
  }
  return screen.tabs.filter(
    (tab) => tab.enabled && tab.allowedRoles.includes(user.role as Role)
  );
}

export function canAccessScreenTab(
  screenKey: string,
  tabKey: string,
  user?: AuthUser | null
): boolean {
  return getVisibleScreenTabs(screenKey, user).some((tab) => tab.key === tabKey);
}

export function getDefaultHomeRouteForUser(user?: AuthUser | null): string {
  const firstNav = getVisibleNavScreens(user, 'desktop')[0];
  if (firstNav) return firstNav.path;
  return ROUTES.DASHBOARD.WORKSPACE;
}
