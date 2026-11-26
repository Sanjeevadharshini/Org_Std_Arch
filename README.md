# Triune Enterprise SaaS Starter (TES v1.0)

A commercial, production-ready MERN (React + Node.js + Express + TypeScript + MongoDB) architecture and reusable starter repository built for multi-tenant SaaS products.

---

## 🚀 Quick Start (In 3 Minutes)

### 1. Backend Server Setup
```bash
cd server
npm run seed    # Seeds demo tenant and default test users
npm run dev     # Starts Express server on http://localhost:5000
```

### 2. Frontend Client Setup
```bash
cd client
npm run dev     # Starts Vite client on http://localhost:3000
```

### 3. Demo Credentials
Open `http://localhost:3000` and sign in:
- **Email:** `admin@triunedemo.com`
- **Password:** `Admin@123`
- **Tenant Slug:** `triune-demo`

---

## 📚 Complete Developer Manuals

The full architecture documentation is organized into 7 modular guides:

- [**01. Initial Setup & Quickstart Guide**](docs/manual/01_INITIAL_SETUP.md) — Node version, environment variables (`.env`), database seeding, and running development servers.
- [**02. Architecture & Folder Structure Deep-Dive**](docs/manual/02_ARCHITECTURE_AND_FOLDER_STRUCTURE.md) — Decoupled Clean Architecture, project folder layout, backend 6-layer structure, and frontend organization.
- [**03. Standard Response Contract & Refresh Flow**](docs/manual/03_STANDARD_RESPONSE_AND_REFRESH_FLOW.md) — Standard success/error JSON response envelopes and 401 silent token refresh implementation for Web & Mobile (Flutter).
- [**04. Multi-Tenancy & Enterprise Security Architecture**](docs/manual/04_MULTI_TENANCY_AND_SECURITY.md) — Multi-tenant isolation (`AsyncLocalStorage`), Tenant Resolver, role-based authorization (RBAC), and security controls.
- [**05. Backend Feature Creation Guide**](docs/manual/05_BACKEND_FEATURE_GUIDE.md) — Step-by-step blueprint to build new backend features using the 6-layer architecture with a complete Course module example.
- [**06. Frontend Feature Guide & Enterprise UI System**](docs/manual/06_FRONTEND_FEATURE_AND_UI_SYSTEM.md) — Atomic UI components, dark mode design tokens, responsive layout rules, and complete Course frontend view walkthrough.
- [**07. API Testing with Bruno**](docs/manual/07_API_TESTING_WITH_BRUNO.md) — Git-tracked YAML OpenCollection, environment configurations, and automatic token capture workflows.

---

## 🛠 Tech Stack

- **Backend:** Node.js, Express, TypeScript (NodeNext), MongoDB (Mongoose), Zod, Bcrypt, JWT.
- **Frontend:** React 18, Vite, TypeScript, React Router DOM, SweetAlert2, Sonner, Lucide React, Pure CSS Variables Theme Engine.
- **API Client:** Bruno Git-Native OpenCollection (`docs/bruno/`).
- **Observability:** Dual-File Rotating Logger (`server/logs/`).

---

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

### 3. 🛡️ Backend 6-Layer Architecture (Strict DDD Isolation)
Every backend module in `server/src/modules/<feature>/` must strictly implement the 7-file Domain-Driven Design standard:
$$\text{types.ts} \longrightarrow \text{schema.ts} \longrightarrow \text{repository.ts} \longrightarrow \text{validator.ts} \longrightarrow \text{service.ts} \longrightarrow \text{controller.ts} \longrightarrow \text{routes.ts}$$

- **Repository Layer Rule:** Controllers and Services must NEVER query Mongoose models directly. All database access must extend and go through `BaseTenantRepository<T>`.
- **Zod Validation Rule:** All incoming request bodies, queries, and route params must be strictly validated via Zod schemas in `validate.middleware.ts` before executing controller logic.
- **Unified Response Envelope:** All successful HTTP responses must use `ApiResponse.success` or `ApiResponse.paginated`. All errors must throw custom typed errors (`ValidationError` [400], `UnauthorizedError` [401], `ForbiddenError` [403], `NotFoundError` [404], `ConflictError` [409], `TooManyRequestsError` [429]) caught by `error.middleware.ts`.

### 4. 🌐 Unified Web & Mobile API Policy
- A single API endpoint must serve both Web (React) and Mobile (Flutter) clients whenever the underlying business flow is identical.
- Never create duplicate endpoints (e.g., `/api/web/...` vs `/api/mobile/...`) unless a feature is strictly mobile-exclusive (e.g., device push tokens).

### 5. 🏢 Multi-Tenancy & Automatic Document Scoping
- Tenant context is managed automatically via `AsyncLocalStorage` and `BaseTenantRepository<T>`.
- Never manually leak or bypass `{ tenantId, isDeleted: false }` scoping in database queries. Cross-tenant queries are restricted exclusively to `SUPER_ADMIN`.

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

### 8. 🛡️ Role-Based Access Control (RBAC) & Multi-Tab Reactive Session Sync
- **3-Role Authority Boundaries:**
  - `SUPER_ADMIN` (Platform Owner): Full global access across all tenants, applications, webhooks, account health, UI gallery, and templates.
  - `TENANT_ADMIN` (Company / Projects Owner): Manages own tenant applications and application users (`USER`). Cannot register/edit applications or view Account Health/UI Gallery.
  - `USER` (Project Team Member): Assigned to specific applications. Strictly restricted to view-only application details, assigned templates, and live message dispatch playground.
- **Defensive In-Component Route Guards:**
  - Always guard restricted pages with an immediate check:
    ```tsx
    if (currentUser?.role === 'USER') {
      return <Navigate to="/applications" replace />;
    }
    ```
- **Action & Visibility Matrix:**
  - Add/Register buttons, Edit buttons, Delete buttons, Status toggles, and Regenerate Key buttons must be hidden for unauthorized roles.
  - Non-SuperAdmin roles access a read-only modal (Eye icon) to inspect application details and webhook URLs.
- **Multi-Tab Reactive Sync:**
  - When a user logs in, logs out, or switches accounts in any browser tab, an `auth:session-changed` custom event and `storage` event are broadcasted.
  - Background tabs automatically sync session state without requiring page reload; if a tab is on a route forbidden for the newly active role, it instantly redirects to `/applications`.

### 9. ⚡ Developer API Code Snippets (cURL & Node.js Only)
- In developer code modal dialogs and hubs:
  - Generate strictly **cURL Command** and **Node.js (Axios)** code snippets.
  - **Zero Python or legacy SDKs**: Kept lean, modern, and aligned with enterprise Node.js stacks.

### 10. 🚫 Zero Mock Data Policy (100% Production Grounded)
- All services, controllers, repositories, and UI views must strictly communicate with live MongoDB databases and official Meta Graph APIs.
- Dummy mock arrays, fake timeouts, or simulated API responses in feature pages are strictly prohibited.

---

## 🗺️ TTM Message Hub — Screen-by-Screen Build Roadmap & 5-Tier RBAC Plan

> **Architecture Direction:** Phase 1 covers internal multi-app operations (`Matrimony`, `EduSync`, `VCard` — external apps run their own cron jobs and call Hub APIs) with a single tenant DB. Phase 2 scales to a commercial multi-tenant SaaS with dedicated DB provisioning per tenant.  
> **Visual Screen Plan:** [`dev-files/whatsapp-api-roadmap/TTM_MESSAGE_HUB_SCREEN_PLAN.html`](dev-files/whatsapp-api-roadmap/TTM_MESSAGE_HUB_SCREEN_PLAN.html)

### 1. 5-Tier Role Hierarchy (Target RBAC Upgrade)

| Display Name | Code Role | Scope & Access |
| :--- | :--- | :--- |
| **Platform Super Admin** | `SUPER_ADMIN` | Cross-DB platform owner — SaaS tenant onboarding, DB provisioning, billing, global health |
| **Tenant Owner** | `TENANT_OWNER` | Dedicated DB owner — full tenant access, Meta WABA health, billing, user management |
| **Tenant Admin** | `TENANT_ADMIN` | Dedicated DB ops admin — apps, templates, bot studio, broadcasts, E2E messages, reports, marketing restrictions |
| **Tenant Developer** | `TENANT_TECH` | Dedicated DB technical — apps/API keys, webhooks, templates & playground, bot studio, E2E messages *(no bulk broadcasts or billing)* |
| **Tenant Marketing** | `TENANT_MARKETING` | Dedicated DB restricted — approved templates, bulk Excel broadcasts, dispatch tracker, customer chat view, filtered reports *(user-level app/tab/limit locks)* |

### 2. Phase 1 Screen-by-Screen Build Order

1. **Screen 1 — Login, 5-Role Hierarchy & Route Guards (`/login`)**: Update backend/frontend roles (`SUPER_ADMIN`, `TENANT_OWNER`, `TENANT_ADMIN`, `TENANT_TECH`, `TENANT_MARKETING`), role-based landing redirect, sidebar visibility, and route guards.
2. **Screen 2 — Usage, Cost & Health Dashboard (`/overview`)**: Merge/upgrade Meta health with App-wise & Category-wise (`Marketing`, `Utility`, `Authentication`, `Service`) message volume and cost analytics.
3. **Screen 3 — Applications & Webhook Hub (`/applications`)**: Multi-app registration (`Matrimony`, `EduSync`, `VCard`), API key management, webhook configuration, and role-scoped visibility.
4. **Screen 4 — Templates & Playground (`/templates`)**: Meta template sync, variable mapping, and live test dispatch playground for Developers and Admins.
5. **Screen 5 — 24-Hr Bot Flow Studio (`/bot-studio`)**: Interactive button/keyword reply flows, fallback template triggers, and 24-hour customer service window handling.
6. **Screen 6 — User Management & Restrictions (`/users`)**: Manage team members with granular per-user restrictions for `TENANT_MARKETING` (allowed apps, tabs, and daily send limits).
7. **Screen 7 & 8 — Broadcasting, Bulk Excel Hub & Dispatch Tracker (`/broadcasting`)**: Excel upload, variable validation, scheduled/queued dispatch, and live delivery/read/failed tracker *(Owner + Admin + Marketing only; blocked for Dev)*.
8. **Screen 9 — End-to-End Messages & Customer Chat View (`/messages`)**: Wire existing `messages` module to `/messages` with source filtering (`Playground`, `Broadcast`, `API`, `Inbound`), inbound reply classification, and phone-number-based recent/paginated chat history.
9. **Screen 10 — Reports & Cost Export (`/reports`)**: App-wise, category-wise, and campaign-wise delivery & Meta cost reports with CSV/Excel export.
10. Contacts by grouping- unique


