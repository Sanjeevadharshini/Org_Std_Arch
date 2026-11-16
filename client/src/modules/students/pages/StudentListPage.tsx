import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { Plus, Trash2, Search, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import Swal from 'sweetalert2';

import { studentService } from '../../../services/student.service';
import { getErrorMessage } from '../../../services/api';
import type { Student } from '../../../types/student.types';
import { formatValue } from '../../../utils/format';
import { formatDate } from '../../../utils/date';
import { useDisclosure } from '../../../hooks';

import {
  Button,
  Input,
  Dropdown,
  Badge,
  Skeleton,
  Modal,
  Pagination
} from '../../../components/ui';
import { EmptyState, PageHeader } from '../../../components/common';

export const StudentListPage: React.FC = () => {
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters & Pagination state
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedGrade, setSelectedGrade] = useState<string | null>('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  // Debounce search input to avoid request spamming & rate limiting
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [search]);

  // Modal disclosure hook
  const { isOpen: isAddOpen, onOpen: onOpenAdd, onClose: onCloseAdd } = useDisclosure();

  // Add form state
  const [rollNumber, setRollNumber] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [grade, setGrade] = useState<string | null>('10');
  const [section, setSection] = useState('A');
  const [gender, setGender] = useState<string | null>('male');
  const [parentPhone, setParentPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Grade options for Dropdown
  const gradeOptions = useMemo(
    () => [
      { label: 'Grade 8', value: '8' },
      { label: 'Grade 9', value: '9' },
      { label: 'Grade 10', value: '10' },
      { label: 'Grade 11', value: '11' },
      { label: 'Grade 12', value: '12' }
    ],
    []
  );

  const filterGradeOptions = useMemo(
    () => [{ label: 'All Grades', value: '' }, ...gradeOptions],
    [gradeOptions]
  );

  const genderOptions = useMemo(
    () => [
      { label: 'Male', value: 'male' },
      { label: 'Female', value: 'female' },
      { label: 'Other', value: 'other' }
    ],
    []
  );

  const fetchStudents = useCallback(async () => {
    try {
      setLoading(true);
      const res = await studentService.getStudents({
        page,
        limit,
        search: debouncedSearch.trim() || undefined,
        grade: selectedGrade || undefined
      });
      setStudents(res.students);
      setTotalPages(res.totalPages);
      setTotalCount(res.total);
      setError(null);
    } catch (err: unknown) {
      const msg = getErrorMessage(err, 'Failed to load students.');
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [page, limit, debouncedSearch, selectedGrade]);

  useEffect(() => {
    fetchStudents();
  }, [fetchStudents]);

  const handleCreateStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!grade || !gender) {
      toast.error('Please select both Grade and Gender.');
      return;
    }

    setSubmitting(true);
    try {
      await studentService.createStudent({
        rollNumber,
        firstName,
        lastName,
        email,
        grade,
        section,
        gender,
        parentPhone: parentPhone.trim() ? parentPhone.trim() : undefined,
        status: 'active'
      });

      onCloseAdd();
      setRollNumber('');
      setFirstName('');
      setLastName('');
      setEmail('');
      setParentPhone('');
      toast.success(`Student ${firstName} ${lastName} enrolled successfully!`);
      fetchStudents();
    } catch (err: unknown) {
      const msg = getErrorMessage(err, 'Failed to create student.');
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string, name: string) => {
    const result = await Swal.fire({
      title: 'Are you sure?',
      text: `Do you really want to remove student "${name}"? This action cannot be undone.`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: 'var(--danger)',
      cancelButtonColor: 'var(--neutral)',
      confirmButtonText: 'Yes, delete student',
      cancelButtonText: 'Cancel',
      background: 'var(--bg-surface)',
      color: 'var(--text-primary)'
    });

    if (result.isConfirmed) {
      try {
        await studentService.deleteStudent(id);
        toast.success(`Student "${name}" removed successfully.`);
        fetchStudents();
      } catch (err: unknown) {
        const msg = getErrorMessage(err, 'Failed to delete student.');
        toast.error(msg);
      }
    }
  };

  return (
    <div className="page-container">
      {/* Standard Page Header */}
      <PageHeader
        title="Student Directory"
        description={`Multi-tenant isolated business module (${totalCount} total students)`}
        actions={
          <Button onClick={onOpenAdd} icon={<Plus size={16} />}>
            Add Student
          </Button>
        }
      />

      {error && (
        <div className="alert-banner-danger" role="alert">
          <AlertCircle size={18} style={{ flexShrink: 0 }} />
          <span>{error}</span>
        </div>
      )}

      {/* Main Table Card */}
      <div className="card">
        {/* Search & Filter Bar */}
        <div
          style={{
            padding: '16px 20px',
            borderBottom: '1px solid var(--border)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '12px'
          }}
        >
          <div style={{ flex: '1 1 240px', maxWidth: '360px' }}>
            <Input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search by name, roll no..."
              leftIcon={<Search size={16} />}
            />
          </div>

          <div style={{ flex: '0 1 180px', minWidth: '150px' }}>
            <Dropdown
              options={filterGradeOptions}
              value={selectedGrade}
              onChange={(val) => {
                setSelectedGrade(val);
                setPage(1);
              }}
              clearable={false}
              searchable={false}
              placeholder="All Grades"
            />
          </div>
        </div>

        {/* Shimmer Loading / Empty State / Table Content */}
        {loading ? (
          <div style={{ padding: '0 20px' }}>
            <Skeleton.Table rows={6} columns={8} />
          </div>
        ) : students.length === 0 ? (
          <div style={{ padding: '0 20px 20px' }}>
            <EmptyState
              title="No students found"
              description={
                search || selectedGrade
                  ? 'No students match your search criteria.'
                  : 'There are currently no students registered in this organization.'
              }
              actionText={search || selectedGrade ? 'Clear Filters' : '+ Enrol First Student'}
              onAction={() => {
                if (search || selectedGrade) {
                  setSearch('');
                  setSelectedGrade('');
                } else {
                  onOpenAdd();
                }
              }}
            />
          </div>
        ) : (
          <>
            <div className="table-wrapper">
              <table className="table">
                <thead>
                  <tr>
                    <th>Roll No</th>
                    <th>Student Name</th>
                    <th>Email</th>
                    <th>Class & Section</th>
                    <th>Parent Phone</th>
                    <th>Enrolled Date</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {students.map((student) => {
                    const fullName = `${formatValue(student.firstName)} ${formatValue(student.lastName)}`;
                    const rawGrade = student.grade ? String(student.grade).trim() : '';
                    const displayGrade = rawGrade.toLowerCase().startsWith('grade')
                      ? rawGrade
                      : rawGrade
                      ? `Grade ${rawGrade}`
                      : 'N/A';

                    return (
                      <tr key={student._id}>
                        <td style={{ fontWeight: 600 }}>{formatValue(student.rollNumber)}</td>
                        <td style={{ fontWeight: 500 }}>{fullName}</td>
                        <td style={{ color: 'var(--text-muted)' }}>{formatValue(student.email)}</td>
                        <td style={{ color: 'var(--text-muted)' }}>
                          {displayGrade}
                          {student.section ? ` - ${student.section}` : ''}
                        </td>
                        <td style={{ color: 'var(--text-muted)', fontFamily: 'monospace' }}>
                          {formatValue(student.parentPhone, 'N/A')}
                        </td>
                        <td style={{ color: 'var(--text-muted)' }}>
                          {formatDate(student.createdAt)}
                        </td>
                        <td>
                          <Badge variant={student.status === 'active' ? 'success' : 'danger'} dot>
                            {formatValue(student.status)}
                          </Badge>
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <Button
                            variant="danger"
                            size="sm"
                            onClick={() => handleDelete(student._id, fullName)}
                            icon={<Trash2 size={14} />}
                          >
                            Delete
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Enterprise Pagination Bar with Rows-Per-Page Selector */}
            <Pagination
              page={page}
              totalPages={totalPages}
              total={totalCount}
              limit={limit}
              onPageChange={setPage}
              onLimitChange={(newLimit) => {
                setLimit(newLimit);
                setPage(1);
              }}
              pageSizeOptions={[10, 20, 50, 100]}
            />
          </>
        )}
      </div>

      {/* Enrol Student Modal Dialog */}
      <Modal
        isOpen={isAddOpen}
        onClose={onCloseAdd}
        title="Enrol New Student"
        size="lg"
        footer={
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', width: '100%' }}>
            <Button variant="secondary" onClick={onCloseAdd} disabled={submitting}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="enrol-student-form"
              loading={submitting}
              icon={<Plus size={16} />}
            >
              Enrol Student
            </Button>
          </div>
        }
      >
        <form id="enrol-student-form" onSubmit={handleCreateStudent}>
          <div className="form-grid">
            <Input
              label="Roll Number"
              required
              value={rollNumber}
              onChange={(e) => setRollNumber(e.target.value)}
              placeholder="e.g. STU-1001"
            />
            <Input
              label="Email Address"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="student@school.edu"
            />
            <Input
              label="First Name"
              required
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              placeholder="e.g. John"
            />
            <Input
              label="Last Name"
              required
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              placeholder="e.g. Doe"
            />
            <Dropdown
              label="Grade / Class"
              required
              options={gradeOptions}
              value={grade}
              onChange={setGrade}
              clearable={false}
              searchable={false}
            />
            <Input
              label="Section"
              required
              value={section}
              onChange={(e) => setSection(e.target.value)}
              placeholder="e.g. A"
            />
            <Dropdown
              label="Gender"
              required
              options={genderOptions}
              value={gender}
              onChange={setGender}
              clearable={false}
              searchable={false}
            />
            <Input
              label="Parent Phone"
              value={parentPhone}
              onChange={(e) => setParentPhone(e.target.value)}
              placeholder="+91 98765 43210"
            />
          </div>
        </form>
      </Modal>
    </div>
  );
};
