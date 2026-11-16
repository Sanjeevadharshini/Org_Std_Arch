# 06. Frontend Feature Guide & Enterprise UI System

Triune's frontend architecture combines React 18, Vite, TypeScript, and a unified CSS Design Token System that supports automatic Dark Mode and responsive mobile viewports.

---

## 1. Design Token System (`variables.css`)

All colors, typography, borders, and shadows are mapped to native CSS variables:

| CSS Variable | Light Mode | Dark Mode (`[data-theme="dark"]`, `.dark`) | Usage |
|---|---|---|---|
| `--bg-page` | `#f8fafc` | `#0b0f19` | Application backdrop canvas |
| `--bg-surface` | `#ffffff` | `#111827` | Cards, tables, modal dialogs |
| `--primary` | `#2563eb` | `#3b82f6` | Brand buttons, active nav pills |
| `--border` | `#e2e8f0` | `#334155` | Dividers, table borders, input outlines |
| `--table-header-bg` | `#f1f5f9` | `#1e293b` | Table header, secondary button background |
| `--table-row-hover` | `#f8fafc` | `#263347` | Table hover, dropdown option hover |
| `--text-primary` | `#0f172a` | `#f9fafb` | Headings, primary text |
| `--text-muted` | `#64748b` | `#9ca3af` | Secondary labels, descriptions |
| `--danger` | `#ef4444` | `#f87171` | Delete buttons, error alerts |
| `--success` | `#10b981` | `#34d399` | Active status badges, success alerts |

---

## 2. Core UI Component Catalog

### `Button` (`components/ui/Button`)
- **5 Variants**: `primary`, `secondary`, `outline`, `ghost`, `danger`.
- **3 Sizes**: `sm` (32px), `md` (40px - Default), `lg` (46px).
- **Features**: Auto loading spinner, left icon support, disabled state.

```tsx
import { Button } from '@/components/ui';
import { Plus, Trash2 } from 'lucide-react';

<Button variant="primary" loading={isSubmitting} icon={<Plus size={16} />}>
  Add Record
</Button>
<Button variant="secondary" onClick={onCancel}>Cancel</Button>
<Button variant="danger" icon={<Trash2 size={15} />} onClick={onDelete}>Delete</Button>
```

### `Input` (`components/ui/Input`)
- **Left Icon Support**: Dedicated 44px left padding so icons never collide with placeholder or text.
- **Right Element Support**: Eye toggle for passwords, clear buttons.
- **Validation**: Red border & accessible `role="alert"` error message.

```tsx
import { Input } from '@/components/ui';
import { Mail, Lock, Eye, EyeOff } from 'lucide-react';

<Input
  label="Email Address"
  type="email"
  leftIcon={<Mail size={16} />}
  error={errors.email}
  placeholder="user@triune.edu"
/>
```

### `Dropdown` & `MultiSelect` (`components/ui/Dropdown`, `components/ui/MultiSelect`)
- Searchable, clearable, keyboard accessible comboboxes (Arrow keys, Enter, Esc).

```tsx
import { Dropdown, MultiSelect } from '@/components/ui';

<Dropdown
  label="User Role"
  required
  options={[{ label: 'Admin', value: 'admin' }, { label: 'Teacher', value: 'teacher' }]}
  value={selectedRole}
  onChange={setSelectedRole}
  clearable
  searchable
/>
```

### `StatCard` (`components/data-display/StatCard`)
- KPI analytics cards rendered inside `.stat-grid`:
  - **Desktop (> 1200px)**: 4 columns.
  - **Tablet (600px–1200px)**: 2 columns.
  - **Mobile (< 600px)**: 1 column.

```tsx
import { StatCard } from '@/components/data-display';
import { DollarSign } from 'lucide-react';

<div className="stat-grid">
  <StatCard
    title="Total Revenue"
    value="$124,500"
    icon={<DollarSign size={20} />}
    trend={{ value: "12.5%", isPositive: true, label: "vs last month" }}
  />
</div>
```

### `Pagination` (`components/ui/Pagination`)
- **Desktop**: Rows per page selector + records count on the left; navigation buttons on the right.
- **Mobile (< 768px)**: Clean 2-row layout. On `< 480px`, Previous/Next convert to compact icon buttons (`<` and `>`), rendering all 5 controls on a single row without orphan button wrapping.

```tsx
import { Pagination } from '@/components/ui';

<Pagination
  page={page}
  totalPages={totalPages}
  total={totalCount}
  limit={limit}
  onPageChange={setPage}
  onLimitChange={(newLimit) => { setLimit(newLimit); setPage(1); }}
  pageSizeOptions={[5, 10, 20, 50]}
/>
```

### `Skeleton` (`components/ui/Skeleton`)
- `Skeleton.Table`: Structured table frame with table header, row borders, and mobile touch scroll.
- `Skeleton.Card`: Structured card placeholder.

### `Modal` (`components/ui/Modal`)
- Modal dialog with sizes `sm`, `md`, `lg`, `xl`, backdrop blur, and mobile responsive button stacking.

```tsx
import { Modal, Button } from '@/components/ui';
import { useDisclosure } from '@/hooks';

const { isOpen, onOpen, onClose } = useDisclosure();

<Modal
  isOpen={isOpen}
  onClose={onClose}
  title="Create Course"
  size="md"
  footer={
    <>
      <Button variant="secondary" onClick={onClose}>Cancel</Button>
      <Button variant="primary" onClick={handleSubmit}>Save Course</Button>
    </>
  }
>
  <form>{/* Inputs */}</form>
</Modal>
```

### `Badge` (`components/ui/Badge`)
- Semantic variants: `primary`, `success`, `warning`, `danger`, `info`, `neutral`. Optional pulse `dot`.

---

## 3. Custom Utility Hooks (`client/src/hooks/`)

| Hook | Purpose | Example |
|---|---|---|
| `useDisclosure` | Manages boolean open/close state for modals and drawers. | `const { isOpen, onOpen, onClose, onToggle } = useDisclosure();` |
| `useMediaQuery` | Detects responsive screen widths in JavaScript. | `const isMobile = useMediaQuery('(max-width: 768px)');` |
| `useDebounce` | Debounces search input values to reduce API requests. | `const debouncedSearch = useDebounce(searchTerm, 350);` |

---

## 4. End-to-End Feature Creation Guide

Follow this pattern to add a new business feature (e.g. `Courses`):

### Step 1: Create the API Service (`client/src/services/course.service.ts`)
```typescript
import { apiClient } from './api/apiClient';

export interface Course {
  id: string;
  code: string;
  title: string;
  credits: number;
  status: 'active' | 'archived';
  createdAt: string;
}

export const courseService = {
  async getCourses(params: { page: number; limit: number; search?: string }) {
    const { data } = await apiClient.get('/v1/courses', { params });
    return data;
  },

  async createCourse(payload: { code: string; title: string; credits: number }) {
    const { data } = await apiClient.post('/v1/courses', payload);
    return data;
  },

  async deleteCourse(id: string) {
    const { data } = await apiClient.delete(`/v1/courses/${id}`);
    return data;
  }
};
```

### Step 2: Build the Page Component (`client/src/modules/courses/pages/CourseListPage.tsx`)
```tsx
import React, { useState, useEffect } from 'react';
import { PageHeader, EmptyState } from '@/components/common';
import { Button, Input, Badge, Pagination, Skeleton, Modal } from '@/components/ui';
import { useDisclosure } from '@/hooks';
import { courseService, Course } from '@/services/course.service';
import { Plus, Search, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

export const CourseListPage: React.FC = () => {
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [totalCount, setTotalCount] = useState(0);
  const [search, setSearch] = useState('');

  const { isOpen, onOpen, onClose } = useDisclosure();
  const [newCode, setNewCode] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newCredits, setNewCredits] = useState(3);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchCourses = async () => {
    try {
      setLoading(true);
      const res = await courseService.getCourses({ page, limit, search });
      setCourses(res.data);
      setTotalCount(res.meta?.pagination?.total || 0);
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to fetch courses');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCourses();
  }, [page, limit, search]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setIsSubmitting(true);
      await courseService.createCourse({ code: newCode, title: newTitle, credits: Number(newCredits) });
      toast.success('Course created successfully');
      onClose();
      fetchCourses();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to create course');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (id: string, title: string) => {
    if (!window.confirm(`Delete course "${title}"?`)) return;
    try {
      await courseService.deleteCourse(id);
      toast.success('Course deleted');
      fetchCourses();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to delete course');
    }
  };

  return (
    <div className="page-container">
      <PageHeader
        title="Courses Management"
        description="Course catalog and academic curriculum"
        actions={
          <Button variant="primary" icon={<Plus size={16} />} onClick={onOpen}>
            Add Course
          </Button>
        }
      />

      <div className="card">
        {/* Search Bar */}
        <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border)' }}>
          <div style={{ maxWidth: '340px' }}>
            <Input
              type="text"
              placeholder="Search courses..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              leftIcon={<Search size={16} />}
            />
          </div>
        </div>

        {/* Content Body */}
        {loading ? (
          <div style={{ padding: '0 20px' }}>
            <Skeleton.Table rows={5} columns={5} />
          </div>
        ) : courses.length === 0 ? (
          <EmptyState
            title="No courses found"
            description="Create your first academic course to get started."
            actionText="+ Add Course"
            onAction={onOpen}
          />
        ) : (
          <>
            <div className="table-wrapper">
              <table className="table">
                <thead>
                  <tr>
                    <th>Code</th>
                    <th>Title</th>
                    <th>Credits</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {courses.map((item) => (
                    <tr key={item.id}>
                      <td style={{ fontWeight: 600, fontFamily: 'monospace' }}>{item.code}</td>
                      <td style={{ fontWeight: 500 }}>{item.title}</td>
                      <td>{item.credits}</td>
                      <td>
                        <Badge variant={item.status === 'active' ? 'success' : 'neutral'} dot>
                          {item.status}
                        </Badge>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <Button
                          variant="danger"
                          size="sm"
                          icon={<Trash2 size={14} />}
                          onClick={() => handleDelete(item.id, item.title)}
                        >
                          Delete
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <Pagination
              page={page}
              totalPages={Math.ceil(totalCount / limit) || 1}
              total={totalCount}
              limit={limit}
              onPageChange={setPage}
              onLimitChange={(l) => { setLimit(l); setPage(1); }}
              pageSizeOptions={[5, 10, 20]}
            />
          </>
        )}
      </div>

      {/* Create Modal */}
      <Modal
        isOpen={isOpen}
        onClose={onClose}
        title="Create New Course"
        footer={
          <>
            <Button variant="secondary" onClick={onClose}>Cancel</Button>
            <Button variant="primary" loading={isSubmitting} onClick={handleCreate}>Save Course</Button>
          </>
        }
      >
        <form onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <Input label="Course Code" value={newCode} onChange={(e) => setNewCode(e.target.value)} required placeholder="e.g. CS-101" />
          <Input label="Course Title" value={newTitle} onChange={(e) => setNewTitle(e.target.value)} required placeholder="e.g. Intro to Computer Science" />
          <Input label="Credits" type="number" value={newCredits} onChange={(e) => setNewCredits(Number(e.target.value))} required min={1} max={10} />
        </form>
      </Modal>
    </div>
  );
};
```

### Step 3: Wire Route in `client/src/app/App.tsx`
```tsx
import { CourseListPage } from '../modules/courses/pages/CourseListPage';

<Route path="/courses" element={<ProtectedRoute><MainLayout><CourseListPage /></MainLayout></ProtectedRoute>} />
```
