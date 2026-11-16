# 01. Initial Setup & Quickstart Guide

This guide walks you through setting up and running the Triune Enterprise SaaS Starter (TES v1.0) locally in under 3 minutes.

---

## 1. Prerequisites

Ensure the following tools are installed on your machine:
- **Node.js**: v20.x or higher (`node -v`)
- **npm**: v10.x or higher (`npm -v`)
- **MongoDB**: Local MongoDB instance (`mongodb://127.0.0.1:27017`) or MongoDB Atlas URI.

---

## 2. Environment Configuration

### Backend Configuration (`server/.env`)
Create `server/.env` (or copy from `server/.env.example`):

```env
APP_NAME=Triune Enterprise SaaS
PORT=5000
NODE_ENV=development
MONGO_URI=mongodb://127.0.0.1:27017/triune_saas

# JWT Secrets (Minimum 32 characters in production)
JWT_ACCESS_SECRET=triune_super_secure_access_secret_change_in_production_123456
JWT_ACCESS_EXPIRES_IN=15m
JWT_REFRESH_SECRET=triune_super_secure_refresh_secret_change_in_production_654321
JWT_REFRESH_EXPIRES_IN=7d

# CORS Allowed Origins (Comma-separated)
CORS_ORIGIN=http://localhost:3000,http://localhost:5173

# Rate Limiting
RATE_LIMIT_WINDOW_MINUTES=15
RATE_LIMIT_MAX_REQUESTS=100
AUTH_RATE_LIMIT_WINDOW_MINUTES=15
AUTH_RATE_LIMIT_MAX_REQUESTS=20
```

### Frontend Configuration (`client/.env`)
Create `client/.env`:

```env
# Points to Express /api gateway
VITE_API_BASE_URL=http://localhost:5000/api
```

---

## 3. Dependency Installation

Open your terminal in the root directory and install dependencies for both applications:

```bash
# 1. Install Backend Dependencies
cd server
npm install

# 2. Install Frontend Dependencies
cd ../client
npm install
```

---

## 4. Running the Development Servers

Open two terminal tabs:

### Terminal 1: Backend Server (Node.js + TypeScript + Express)
```bash
cd server
npm run dev
```
* Backend runs at: `http://localhost:5000`
* Health Check: `http://localhost:5000/health`

### Terminal 2: Frontend Client (Vite + React 18 + TypeScript)
```bash
cd client
npm run dev
```
* Frontend runs at: `http://localhost:3000`

---

## 5. First-Time Database Seeding & Verification

To populate the database with default demonstration tenants and test accounts:

```bash
cd server
npm run seed
```

Then open `http://localhost:3000` in your browser and sign in:
- **Tenant Slug**: `triune-demo`
- **Admin Email**: `admin@triunedemo.com`
- **Password**: `Admin@123`

Verify that you can sign in and access the **Student Directory** and the **UI Component Gallery**.
