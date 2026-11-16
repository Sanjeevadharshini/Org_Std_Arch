# 02. Architecture & Folder Structure Deep-Dive

Triune Enterprise SaaS Starter (TES v1.0) is built on a modular, decoupled architecture adhering to Clean Architecture principles, Domain-Driven Design (DDD) module boundaries, and strict multi-tenant isolation.

---

## 1. High-Level Architecture Overview

```
[ Web / Mobile Client ] (React 18 / Vite / Flutter)
          │
          ▼ HTTPS REST Requests
   [ Express API Gateway ]
          │
          ├── 1. Global Helmet & CORS Middleware
          ├── 2. Global Rate Limiter (100 req/15m)
          ├── 3. Tenant Context Resolver (`x-tenant-id` / JWT)
          ├── 4. Authentication Middleware (`jwt.verify`)
          ├── 5. Role-Based Access Control (`requireRole`)
          ├── 6. Zod Schema Validation (`validate(schema)`)
          │
          ▼
   [ Controller Layer ] (HTTP In/Out parsing)
          │
          ▼
   [ Service Layer ] (Pure Business Logic & Multi-Tenant Rules)
          │
          ▼
   [ Repository Layer ] (`BaseTenantRepository<T>`)
          │  Automatic injection of: { tenantId, isDeleted: false }
          ▼
   [ MongoDB Multi-Tenant Database ]
```

---

## 2. Server Folder Structure (`server/src/`)

```
server/src/
├── app.ts                   # Express application factory & route mounts
├── server.ts                # Application entrypoint & HTTP server bootstrap
├── config/                  # Environment variables & runtime constants
│   └── env.ts               # Validated environment configuration via Zod
├── core/                    # Reusable cross-cutting infrastructure
│   ├── database/            # Base repositories, connection manager & tenant context
│   │   ├── base-system.repository.ts  # System-wide repository (Tenants)
│   │   ├── base-tenant.repository.ts  # Tenant-scoped repository (Students, Users)
│   │   ├── connection.ts              # MongoDB Mongoose lifecycle connector
│   │   ├── tenant-context.ts          # AsyncLocalStorage multi-tenant context manager
│   │   └── transaction.ts             # ACID transaction helper
│   ├── jobs/                # Background cron blueprint guide (No DB schema)
│   │   ├── cron.service.ts
│   │   └── index.ts
│   ├── logger/              # Production dual-file rotating logger
│   ├── notifications/       # Email & Mobile push blueprint guides
│   ├── security/            # Password hashing, JWT signing & crypto utilities
│   ├── types/               # Core shared TypeScript interfaces & contracts
│   └── validation/          # Common reusable Zod schemas
├── middlewares/             # Express HTTP middlewares
│   ├── auth.middleware.ts   # JWT verification & req.user injection
│   ├── error.middleware.ts  # Global error interceptor & RFC 7807 formatting
│   ├── rate-limiter.middleware.ts # Dual DDoS & brute-force rate limiters
│   ├── request-context.middleware.ts # Request correlation ID & tenant context scoping
│   ├── role.middleware.ts   # Role-Based Access Control (`requireRole`)
│   └── validate.middleware.ts # Zod request body/query interceptor
├── modules/                 # Self-contained business domain modules
│   ├── auth/                # Login, Register, Refresh Token, Logout
│   ├── students/            # Multi-tenant Student Directory CRUD
│   ├── tenants/             # Tenant workspace provisioning & management
│   └── users/               # User accounts & device session management
├── seeds/                   # Database seeding scripts
│   ├── master.seed.ts       # Master seeder CLI entrypoint
│   ├── tenant.seed.ts       # Default tenant seeder
│   └── user.seed.ts         # Default users seeder
└── utils/                   # Shared utility functions, Custom Error classes & response envelopes
```

---

## 3. Client Folder Structure (`client/src/`)

```
client/src/
├── app/                     # Application shell, routing & top-level providers
│   ├── providers/           # ThemeProvider, ToastProvider, AuthProvider
│   ├── router/              # Route path definitions & Lazy components
│   └── App.tsx              # Root React component
├── components/              # Reusable UI component library
│   ├── common/              # EmptyState, ErrorBoundary, PageHeader, OfflineBanner
│   ├── data-display/        # StatCard, KPI analytics widgets
│   └── ui/                  # Atomic controls (Button, Input, Dropdown, MultiSelect, Badge, Skeleton, Pagination, Modal)
├── context/                 # React Contexts (ThemeContext, ToastContext)
├── guards/                  # Route protection guards (ProtectedRoute, GuestGuard, RoleGuard)
├── hooks/                   # Custom hooks (useDisclosure, useMediaQuery, useDebounce)
├── layouts/                 # Page wrappers (MainLayout with Navbar, AuthLayout)
├── modules/                 # Feature-based pages & business UI
│   ├── auth/                # Login page & authentication flow
│   ├── gallery/             # UI Component Gallery showcase
│   └── students/            # Student Directory table, filters, modals
├── services/                # API communication layer
│   ├── api/                 # Axios instance with Automatic 401 Token Refresh Interceptor
│   ├── auth.service.ts      # Authentication API endpoints
│   └── student.service.ts   # Student API endpoints
├── styles/                  # Enterprise CSS design token system
│   ├── base.css             # Foundational resets, card, and page container styles
│   ├── components/          # 15 modular component stylesheets (buttons, inputs, table, pagination, etc.)
│   ├── globals.css          # Tailwind CSS v4 & component imports
│   └── variables.css        # CSS design tokens (Light & Dark mode)
└── types/                   # Frontend TypeScript interfaces
```
