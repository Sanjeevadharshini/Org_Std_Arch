# 05. Backend Feature Creation Guide (6-Layer Architecture)

Follow this step-by-step guide to add any new business module (e.g. `courses`, `invoices`, `departments`) in the backend.

---

## 1. Directory Structure

Create a new directory in `server/src/modules/<feature>/`:

```
server/src/modules/courses/
├── course.types.ts       # 1. TypeScript interfaces & DTOs
├── course.schema.ts      # 2. Mongoose Schema & Indexes
├── course.repository.ts  # 3. Data access (extends BaseTenantRepository)
├── course.validator.ts   # 4. Zod Request validation schemas
├── course.service.ts     # 5. Pure business logic
├── course.controller.ts  # 6. HTTP Request/Response handling
└── course.routes.ts      # 7. Router & Middleware stack
```

---

## 2. Implementation Steps

### Step 1: Types (`course.types.ts`)
```typescript
import { BaseTenantDocument } from '../../core/database/base-tenant.repository.js';

export interface ICourse {
  code: string;
  title: string;
  credits: number;
  status: 'active' | 'archived';
}

export interface CourseDocument extends BaseTenantDocument, ICourse {}
```

### Step 2: Schema (`course.schema.ts`)
```typescript
import { Schema, model } from 'mongoose';
import { CourseDocument } from './course.types.js';

const courseSchema = new Schema<CourseDocument>(
  {
    tenantId: { type: String, required: true, index: true },
    code: { type: String, required: true, trim: true },
    title: { type: String, required: true, trim: true },
    credits: { type: Number, required: true, min: 1 },
    status: { type: String, enum: ['active', 'archived'], default: 'active' },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date }
  },
  { timestamps: true }
);

courseSchema.index({ tenantId: 1, code: 1 }, { unique: true });

export const CourseModel = model<CourseDocument>('Course', courseSchema);
```

### Step 3: Repository (`course.repository.ts`)
```typescript
import { BaseTenantRepository } from '../../core/database/base-tenant.repository.js';
import { CourseDocument } from './course.types.js';
import { CourseModel } from './course.schema.js';

export class CourseRepository extends BaseTenantRepository<CourseDocument> {
  constructor() {
    super(CourseModel);
  }
}
```

### Step 4: Validator (`course.validator.ts`)
```typescript
import { z } from 'zod';
import { paginationQuerySchema } from '../../core/validation/common.schemas.js';

export const createCourseSchema = z.object({
  code: z.string().min(2).max(10).trim(),
  title: z.string().min(3).max(100).trim(),
  credits: z.number().int().min(1).max(10)
});

export const queryCourseSchema = paginationQuerySchema.extend({
  status: z.enum(['active', 'archived']).optional()
});
```

### Step 5: Service (`course.service.ts`)
```typescript
import { CourseRepository } from './course.repository.js';
import { ConflictError, NotFoundError } from '../../utils/errors.js';

export class CourseService {
  constructor(private readonly courseRepo: CourseRepository = new CourseRepository()) {}

  public async createCourse(tenantId: string, data: { code: string; title: string; credits: number }) {
    const existing = await this.courseRepo.findOne(tenantId, { code: data.code });
    if (existing) {
      throw new ConflictError(`Course code "${data.code}" already exists.`);
    }
    return this.courseRepo.create(tenantId, data);
  }

  public async listCourses(tenantId: string, query: any) {
    return this.courseRepo.findPaginated(tenantId, {}, {
      page: query.page,
      limit: query.limit,
      sort: { createdAt: -1 }
    });
  }
}
```

### Step 6: Controller (`course.controller.ts`)
```typescript
import { Request, Response, NextFunction } from 'express';
import { CourseService } from './course.service.js';
import { sendSuccess, sendCreated } from '../../utils/response.js';

export class CourseController {
  constructor(private readonly courseService: CourseService = new CourseService()) {}

  public create = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const course = await this.courseService.createCourse(req.tenantId!, req.body);
      return sendCreated(res, course, 'Course created successfully');
    } catch (err) {
      next(err);
    }
  };

  public list = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.courseService.listCourses(req.tenantId!, req.query);
      return sendSuccess(res, result.data, 'Courses retrieved', { pagination: result.meta });
    } catch (err) {
      next(err);
    }
  };
}
```

### Step 7: Routes (`course.routes.ts`) & Mount
```typescript
import { Router } from 'express';
import { CourseController } from './course.controller.js';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { requireRole } from '../../middlewares/role.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { createCourseSchema, queryCourseSchema } from './course.validator.js';

const router = Router();
const controller = new CourseController();

router.use(authenticate);

router.post(
  '/',
  requireRole('TENANT_ADMIN', 'STAFF'),
  validate({ body: createCourseSchema }),
  controller.create
);

router.get(
  '/',
  validate({ query: queryCourseSchema }),
  controller.list
);

export const courseRoutes = router;
```

Mount in `server/src/app.ts`:
```typescript
// server/src/app.ts
import { courseRoutes } from './modules/courses/course.routes.js';

// Inside createApp():
app.use('/api/v1/courses', courseRoutes);
```
