## 🤖 Global AI & Developer Instructions (Strict Architectural Enforcement)

> **MANDATORY FOR ALL DEVELOPERS & AI CODING ASSISTANTS:**  
> These rules must be strictly adhered to during all code generation, refactoring, and feature additions. Never bypass or violate these architectural standards.

### 1. 🎨 Zero Hardcoded Colors & Universal Theme Tokens
- **NEVER** use hardcoded hex values, RGB values, literal color names, or inline color styles (e.g., `#ffffff`, `#0f172a`, `rgb(...)`, `style={{ color: '#xxx' }}`).
- **ALWAYS** reference design tokens defined in `client/src/styles/variables.css` via native CSS variables (e.g., `var(--primary)`, `var(--bg-surface)`, `var(--text-muted)`).
- **Mandatory Dual-Theme Declaration:** When introducing a new CSS variable, it **MUST be declared in BOTH Light Mode (`:root`) AND Dark Mode (`[data-theme="dark"]`, `.dark`)**. Never add a token in light mode only.

### 2. 🧩 UI Component Reuse & Global Design System
- **NEVER** build one-off inline buttons, custom unstyled inputs, ad-hoc tables, or throwaway modals inside feature pages.
- **ALWAYS** reuse the global component catalog:
  - Form Controls: `@/components/ui/Button`, `@/components/ui/Input`, `@/components/ui/Dropdown`, `@/components/ui/MultiSelect`.
  - Feedback & Loaders: `@/components/ui/Modal`, `@/components/ui/Badge`, `@/components/ui/Skeleton`, SweetAlert (`Swal`), Sonner toasts.
  - Analytics & Data Display: `@/components/data-display/StatCard`, `@/components/ui/Pagination`.
- **Global-First Principle:** If a genuinely new UI widget or pattern is needed, build it **globally** in `@/components/ui/` or `@/components/common/` with modular styling so it adheres to the design system across all screens.
- **Strict Component Interface & Props Verification:**
  - When importing and consuming components (e.g., `Pagination`, `EmptyState`, `Button`, `PageHeader`), **ALWAYS inspect the component's exact TypeScript interface (`Props`) before usage**.
  - **NEVER guess or pass nonexistent props** (e.g., do NOT pass `currentPage` instead of `page`, `action` instead of `actionText`/`onAction`, `leftIcon` instead of `icon`, or `subtitle` instead of `description`).
  - Ensure all required and optional props strictly match the component definition to prevent compile-time TypeScript squiggles, runtime bugs, and breaking interface drift.

### 3. 🛡️ Backend 7-File Architecture (Strict DDD Isolation)
Every backend module in `server/src/modules/<feature>/` must strictly implement the 7-file Domain-Driven Design standard:
$$\text{types.ts} \longrightarrow \text{schema.ts} \longrightarrow \text{repository.ts} \longrightarrow \text{validator.ts} \longrightarrow \text{service.ts} \longrightarrow \text{controller.ts} \longrightarrow \text{routes.ts}$$

- **Repository Layer Rule:** Controllers and Services must NEVER query Mongoose models directly. All tenant-scoped database access must go through `BaseTenantRepository<T>` (`this.activeModel`) or `getScopedModel(..., dbName)`.
- **Tenant-Only Schema Rule:** Tenant-only schemas (`applications`, `metahealths`, `templates`, `botflows`, `broadcast_campaigns`, `message_logs`) must declare `autoCreate: false, autoIndex: false` so Master DB (`ttm_message_master_hub`) never creates empty `0 B` collections.
- **Zod Validation Rule:** All incoming request bodies, queries, and route params must be strictly validated via Zod schemas in `validate.middleware.ts` before executing controller logic.
- **Unified Response Envelope:** All successful HTTP responses must use `ResponseHelper.success` / `ResponseHelper.created` matching the unified `ApiResponse<T, M>` contract (single `ApiResponse` type; no separate `PaginatedResponse` or client-side `|| []` / `?? data.length` guessing). All errors must throw custom typed errors (`ValidationError` [400], `UnauthorizedError` [401], `ForbiddenError` [403], `NotFoundError` [404], `ConflictError` [409], `TooManyRequestsError` [429]) caught by `error.middleware.ts`.

### 4. 🌐 Unified Web & Mobile API Policy
- A single API endpoint must serve both Web (React) and Mobile (Flutter) clients whenever the underlying business flow is identical.
- Never create duplicate endpoints unless a feature is strictly mobile-exclusive (e.g., device push tokens).

### 5. 🏢 Dedicated-DB Multi-Tenancy & Scoping
- **Master DB (`ttm_message_master_hub`):** Stores `tenants`, `users` (`SUPER_ADMIN`), and `user_directory` (email-to-tenant routing).
- **Dedicated Tenant DBs (`ttm_message_<keyword>_hub`):** Stores all tenant-scoped data (`users`, `applications`, `metahealths`, `templates`, `botflows`, `broadcast_campaigns`, `message_logs`).
- Tenant context is managed automatically via `AsyncLocalStorage` (`tenantContext`), `BaseTenantRepository<T>`, and `x-tenant-id` header switching for `SUPER_ADMIN`.

### 6. 🔍 Search, Filter & Empty State Architecture (Zero Generic "No Data" Screen)
Every data list, table, and catalog screen must strictly implement the dual-state empty feedback architecture:
- **State A: Filter / Search Active with No Matches (`isFiltering === true`):**
  - **NEVER** display a generic `"No records registered yet"` or prompt the user to register/create data when data actually exists and is just filtered out.
  - **Dynamic Title:** Must say `"No Matching <Entity> Found"` (e.g. `"No Matching Applications Found"`, `"No Matching Team Members Found"`, `"No Matching Templates Found"`).
  - **Dynamic Contextual Description:** Must explicitly name the active criteria causing 0 matches (e.g. `status "Inactive"`, `role "Super Admin"`, `category "Marketing"`, or search keyword `"crm"`).
  - **Action Button:** Must provide a 1-click `"Clear Filters"` button with `actionVariant="outline"` that resets search, all dropdown filters to `null`, and resets pagination to page 1.
  - **Icon:** `<FilterX size={32} style={{ color: 'var(--text-muted)' }} />`.
- **State B: Genuinely Empty Database (`totalCount === 0 && !isFiltering`):**
  - **Title:** `"No <Entity> Registered Yet"` (e.g. `"No applications registered yet"`, `"No Templates Synchronized Yet"`).
  - **Description:** Helpful onboarding instruction to create the initial entity or sync with Meta.
  - **Action Button:** Primary action (e.g. `"Register Application"`, `"Add Team Member"`, `"Sync from Meta"`). Strictly hidden if the current user's role does not have creation permissions.
  - **Icon:** `<Sparkles size={32} style={{ color: 'var(--primary)' }} />` or entity icon.

### 7. 🔽 Dropdown Combobox Standards (Zero Redundant "All" Items & Floating Z-Index)
- **Zero Redundant "All" Options:**
  - Dropdown options arrays must **NEVER** contain an explicit item like `{ label: 'All Statuses', value: 'all' }` or `{ label: 'All Roles', value: 'ALL' }`.
  - Initial filter state must be `null` (e.g. `const [statusFilter, setStatusFilter] = useState<string | null>(null);`).
  - When `null`, the dropdown trigger cleanly displays its `placeholder` (e.g. `placeholder="Filter by status"`).
  - The dropdown has built-in `clearable={true}`: selecting an option reveals the `(X)` clear icon. Clicking `(X)` calls `onChange(null)` which resets the filter and queries all records.
- **Card Overflow & Stacking Context:**
  - All cards, forms, and filter bars hosting `<Dropdown>` or `<MultiSelect>` must have `overflow: visible;` and `position: relative`.
  - The dropdown menu `.select-dropdown` must have `z-index: 9999 !important` with an elevated drop-shadow (`box-shadow: 0 12px 32px rgba(0, 0, 0, 0.4), 0 4px 12px rgba(0, 0, 0, 0.2)`) so it floats seamlessly over cards, sibling inputs, phone mockups, and tables.
  - The dropdown wrapper `.searchable-select` dynamically applies `searchable-select-open` with `z-index: 1000` when open.
- **Strict Boolean Query Sanitization:**
  - Backend controllers and Zod schemas must use `booleanQuerySchema` from `common.schemas.ts` using `z.preprocess` to safely handle `'true'`, `true`, `'1'`, `1` -> `true` and `'false'`, `false`, `'0'`, `0` -> `false`. Never compare `isActive === 'true'` on a coerced boolean.

### 8. 🛡️ 5-Tier RBAC, Central Navigation & Multi-Tab Session Sync
- **5-Tier Role Hierarchy:**
  - `SUPER_ADMIN`: Platform owner (`system_root`), manages tenants (`Tenants` tab), platform Super Admins, and switches workspaces via `x-tenant-id`.
  - `TENANT_OWNER`: Dedicated tenant DB owner; manages Admins, Developers, Marketing users, Applications, Meta Health, Templates, Bot Studio, Broadcasting, and Messages.
  - `TENANT_ADMIN`: Operations & team admin; manages Developers/Marketing users and day-to-day operations.
  - `TENANT_TECH`: Technical/Developer role; manages Applications, Meta Health, Templates, Bot Studio, and Messages (blocked from Bulk Broadcasting & User Management).
  - `TENANT_MARKETING`: Restricted campaign operator; sees only `assignedApplications` and screens enabled in `restrictions.allowedTabs`, with optional `dailySendLimit`.
- **Single Source of Truth Navigation (`client/src/config/navigation.config.ts`):**
  - Navbar loops, route guards, home-route redirects, and Marketing tab restrictions are all driven centrally by `APP_SCREENS` and `canAccessScreen` / `canAccessScreenTab`.
- **Multi-Tab Reactive Sync & Clean Fallbacks:**
  - `auth:session-changed` and `storage` events keep tabs in sync without duplicate login/logout toasts.
  - **Zero Guessing / `'N/A'` Display Rule:** Never invent fallback values (`|| []`, `?? data.length`) when API fields or stats fail/are absent; display `'N/A'` in UI readouts.

### 9. ⚡ Developer API Code Snippets (cURL & Node.js Only)
- In developer code modal dialogs and hubs:
  - Generate strictly **cURL Command** and **Node.js (Axios)** code snippets.
  - **Zero Python or legacy SDKs**: Kept lean, modern, and aligned with enterprise Node.js stacks.

### 10. 🚫 Zero Mock Data Policy (100% Production Grounded)
- All services, controllers, repositories, and UI views must strictly communicate with live MongoDB databases and official Meta Graph APIs.
- Dummy mock arrays, fake timeouts, or simulated API responses in feature pages are strictly prohibited.

---
