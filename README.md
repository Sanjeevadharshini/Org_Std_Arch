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
