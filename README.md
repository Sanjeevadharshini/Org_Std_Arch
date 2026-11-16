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

