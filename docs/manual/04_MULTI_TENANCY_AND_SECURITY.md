# 04. Multi-Tenancy & Enterprise Security Architecture

This document details the multi-tenant isolation mechanics and multi-layered security controls governing Triune Enterprise SaaS.

---

## 1. Multi-Tenant Database Isolation Model

Triune implements a **Shared Database, Isolated Documents (Tenant-ID Discriminator)** pattern:
- **Cost & Operational Efficiency**: Single MongoDB replica set serving multiple tenants without the overhead of spinning up separate databases per client.
- **Strict Cryptographic Scoping**: Every tenant-bound collection (`students`, `users`, etc.) mandates a `tenantId` field and an indexed compound key.

### Automatic Tenant Context via `BaseTenantRepository<T>`
Developers NEVER need to manually pass or append `{ tenantId: req.tenantId }` in raw database queries. The repository reads `tenantId` directly from the `AsyncLocalStorage` request context:

```typescript
// server/src/core/database/base-tenant.repository.ts
export abstract class BaseTenantRepository<T extends BaseTenantDocument> {
  protected getTenantId(): string {
    return tenantContext.getTenantId();
  }

  public async findById(id: string): Promise<T | null> {
    const tenantId = this.getTenantId();
    // tenantId and soft-delete checks are automatically scoped
    return this.model.findOne({ _id: id, tenantId, isDeleted: { $ne: true } });
  }

  public async create(data: Partial<T>): Promise<T> {
    const tenantId = this.getTenantId();
    const record = new this.model({ ...data, tenantId, isDeleted: false });
    return record.save();
  }
}
```

---

## 2. Role-Based Access Control (RBAC)

The platform supports four strict hierarchical role tiers:

| Role | Scope | Permissions & Capabilities |
|---|---|---|
| **SUPER_ADMIN** | Cross-Tenant Global | Can create, suspend, and view all tenant organizations across the entire database. |
| **TENANT_ADMIN** | Tenant Workspace | Full administrative control within their assigned `tenantId` (manage staff, students, settings). |
| **STAFF** | Tenant Workspace | Operational access (create, edit, view students and academic records). |
| **USER** | Tenant Workspace | Read-only access to their own student/parent records. |

### Route Protection Middleware
```typescript
import { requireRole } from '../../middlewares/role.middleware.js';

// Restrict action to Tenant Admin and Super Admin
router.post('/', authenticate, requireRole('TENANT_ADMIN'), studentController.create);
```

---

## 3. Defense-in-Depth Security Layers

1. **Helmet HTTP Headers**: Automatically configures `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Strict-Transport-Security`, and CSP.
2. **Strict CORS Whitelist**: Dynamic origin validation ensuring only approved frontend domains can invoke endpoints.
3. **Dual Rate Limiting**:
   - **Global Gateway**: 100 requests per 15 minutes per IP (`RATE_LIMIT_MAX_REQUESTS=100`).
   - **Auth Endpoints**: 20 requests per 15 minutes per IP to prevent brute-force dictionary attacks (`AUTH_RATE_LIMIT_MAX_REQUESTS=20`).
4. **Data Sanitization**: Rejects NoSQL injection operators (`$gt`, `$ne`, `$where`) in payload bodies.
5. **Secure Password Hashing**: Passwords are cryptographically hashed using salted Bcrypt with 12 salt rounds (`bcryptjs`). Raw passwords are never logged or stored.
