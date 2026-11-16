import React, { useState, useMemo } from "react";
import {
  Sparkles,
  Mail,
  Lock,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Info,
  Code2,
  Copy,
  Check,
  RefreshCw,
  Plus,
  Trash2,
  Edit2,
  DollarSign,
  Users,
  GraduationCap,
  Activity,
  Maximize2,
} from "lucide-react";
import { toast } from "sonner";
import Swal from "sweetalert2";

import {
  Button,
  Input,
  Dropdown,
  MultiSelect,
  Badge,
  Skeleton,
  Modal,
  Pagination,
} from "../../../components/ui";
import { PageHeader, EmptyState } from "../../../components/common";
import { StatCard } from "../../../components/data-display";
import { useDisclosure } from "../../../hooks";

// Helper component for copyable code snippet block
const CodeSnippet: React.FC<{ code: string }> = ({ code }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    toast.success("Code copied to clipboard!");
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div
      style={{
        marginTop: "16px",
        backgroundColor: "var(--table-header-bg)",
        border: "1px solid var(--border)",
        borderRadius: "8px",
        overflow: "hidden",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "8px 14px",
          borderBottom: "1px solid var(--border)",
          backgroundColor: "var(--bg-surface)",
          fontSize: "11px",
          fontWeight: 600,
          color: "var(--text-muted)",
        }}
      >
        <span style={{ display: "flex", alignItems: "center", gap: "6px" }}>
          <Code2 size={13} />
          TSX Code Snippet
        </span>
        <button
          onClick={handleCopy}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "4px",
            background: "transparent",
            border: "none",
            color: copied ? "var(--success)" : "var(--text-muted)",
            cursor: "pointer",
            fontSize: "11px",
            fontWeight: 600,
          }}
        >
          {copied ? <Check size={12} /> : <Copy size={12} />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre
        style={{
          margin: 0,
          padding: "12px 14px",
          fontFamily: "monospace",
          fontSize: "12px",
          color: "var(--text-primary)",
          overflowX: "auto",
          lineHeight: "1.5",
        }}
      >
        {code}
      </pre>
    </div>
  );
};

export const ComponentGalleryPage: React.FC = () => {
  // Interactive Button state
  const [btnLoading, setBtnLoading] = useState(false);

  // Interactive Form state
  const [inputValue, setInputValue] = useState("");
  const [passwordValue, setPasswordValue] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [inputError, setInputError] = useState("");

  // Interactive Dropdown state
  const [selectedRole, setSelectedRole] = useState<string | null>("teacher");
  const [selectedCity, setSelectedCity] = useState<string | null>("");

  const roleOptions = useMemo(
    () => [
      { label: "School Administrator", value: "admin" },
      { label: "Senior Teacher", value: "teacher" },
      { label: "Parent / Guardian", value: "parent" },
      { label: "Transport Driver", value: "driver" },
      { label: "Guest User (Archived)", value: "guest", disabled: true },
    ],
    [],
  );

  const cityOptions = useMemo(
    () => [
      { label: "Chennai, TN", value: "chennai" },
      { label: "Bangalore, KA", value: "bangalore" },
      { label: "Hyderabad, TS", value: "hyderabad" },
      { label: "Mumbai, MH", value: "mumbai" },
      { label: "New Delhi, DL", value: "delhi" },
    ],
    [],
  );

  // Interactive MultiSelect state
  const [selectedSkills, setSelectedSkills] = useState<string[]>(["react", "ts"]);
  const [selectedGrades, setSelectedGrades] = useState<string[]>(["10", "11"]);

  const skillOptions = useMemo(
    () => [
      { label: "React 18", value: "react", subLabel: "Frontend framework" },
      { label: "TypeScript", value: "ts", subLabel: "Type-safe JavaScript" },
      { label: "Node.js", value: "node", subLabel: "Backend runtime" },
      { label: "Express.js", value: "express", subLabel: "Web server" },
      { label: "MongoDB", value: "mongo", subLabel: "Document database" },
      { label: "Tailwind CSS", value: "tailwind", subLabel: "Utility-first styling" },
      { label: "GraphQL", value: "graphql", disabled: true, subLabel: "Coming soon" },
    ],
    [],
  );

  const gradeOptions = useMemo(
    () => [
      { label: "Grade 8", value: "8" },
      { label: "Grade 9", value: "9" },
      { label: "Grade 10", value: "10" },
      { label: "Grade 11", value: "11" },
      { label: "Grade 12", value: "12" },
    ],
    [],
  );

  // Interactive Skeleton toggle
  const [simulateLoading, setSimulateLoading] = useState(false);

  const handleSimulateShimmer = () => {
    setSimulateLoading(true);
    setTimeout(() => {
      setSimulateLoading(false);
      toast.success("Data loading complete!");
    }, 2000);
  };

  // Interactive Modal state
  const {
    isOpen: isModalOpen,
    onOpen: onOpenModal,
    onClose: onCloseModal,
  } = useDisclosure();
  const [modalSize, setModalSize] = useState<"sm" | "md" | "lg" | "xl">("md");

  // Interactive Table & Pagination state
  const [tablePage, setTablePage] = useState(1);
  const [tableLimit, setTableLimit] = useState(5);

  const mockUsers = useMemo(
    () => [
      {
        id: "USR-001",
        name: "Dr. Ramesh Kumar",
        email: "ramesh@triune.edu",
        role: "Principal",
        status: "active",
        joined: "12 Jan 2026",
      },
      {
        id: "USR-002",
        name: "Priya Sharma",
        email: "priya.s@triune.edu",
        role: "Teacher",
        status: "active",
        joined: "15 Feb 2026",
      },
      {
        id: "USR-003",
        name: "Vikram Singh",
        email: "vikram@triune.edu",
        role: "Admin",
        status: "active",
        joined: "01 Mar 2026",
      },
      {
        id: "USR-004",
        name: "Ananya Reddy",
        email: "ananya@triune.edu",
        role: "Counselor",
        status: "inactive",
        joined: "18 Apr 2026",
      },
      {
        id: "USR-005",
        name: "Karthik Raja",
        email: "karthik@triune.edu",
        role: "Driver",
        status: "active",
        joined: "22 May 2026",
      },
      {
        id: "USR-006",
        name: "Meena Sundaram",
        email: "meena@triune.edu",
        role: "Teacher",
        status: "active",
        joined: "05 Jun 2026",
      },
      {
        id: "USR-007",
        name: "Sanjay Patel",
        email: "sanjay@triune.edu",
        role: "Accountant",
        status: "inactive",
        joined: "14 Jul 2026",
      },
      {
        id: "USR-008",
        name: "Divya Nair",
        email: "divya@triune.edu",
        role: "Teacher",
        status: "active",
        joined: "30 Aug 2026",
      },
      {
        id: "USR-009",
        name: "Arun Prakash",
        email: "arun@triune.edu",
        role: "Staff",
        status: "active",
        joined: "10 Sep 2026",
      },
      {
        id: "USR-010",
        name: "Lakshmi Narayanan",
        email: "lakshmi@triune.edu",
        role: "Librarian",
        status: "active",
        joined: "19 Oct 2026",
      },
      {
        id: "USR-011",
        name: "Gopal Krishnan",
        email: "gopal@triune.edu",
        role: "Security",
        status: "active",
        joined: "02 Nov 2026",
      },
      {
        id: "USR-012",
        name: "Sneha Roy",
        email: "sneha@triune.edu",
        role: "Teacher",
        status: "inactive",
        joined: "08 Nov 2026",
      },
    ],
    [],
  );

  const paginatedUsers = useMemo(() => {
    const start = (tablePage - 1) * tableLimit;
    return mockUsers.slice(start, start + tableLimit);
  }, [mockUsers, tablePage, tableLimit]);

  const totalTablePages = Math.ceil(mockUsers.length / tableLimit);

  // SweetAlert confirmation trigger
  const handleTriggerSwal = async () => {
    const result = await Swal.fire({
      title: "Delete Tenant Workspace?",
      text: "This action will permanently delete all associated student and parent records.",
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Yes, proceed",
      cancelButtonText: "Cancel",
    });

    if (result.isConfirmed) {
      toast.success("Confirmation accepted!");
    }
  };

  const handleTriggerSwalSuccess = async () => {
    await Swal.fire({
      title: "Settings Saved!",
      text: "All tenant configuration parameters have been updated.",
      icon: "success",
      confirmButtonText: "Done",
    });
  };

  const handleTriggerSwalWarning = async () => {
    const result = await Swal.fire({
      title: "Discard Unsaved Changes?",
      text: "Any modifications you made will be permanently lost.",
      icon: "question",
      showCancelButton: true,
      confirmButtonText: "Yes, discard",
      cancelButtonText: "Keep editing",
    });

    if (result.isConfirmed) {
      toast.info("Changes discarded.");
    }
  };

  return (
    <div className="page-container">
      {/* Page Header */}
      <PageHeader
        title="UI Component Gallery"
        description="Comprehensive live interactive showcase and TSX reference of Triune's atomic design system"
        badge={
          <Badge variant="primary" dot>
            v1.0 Ready
          </Badge>
        }
        actions={
          <div style={{ display: "flex", gap: "10px" }}>
            <Button
              variant="outline"
              icon={
                <RefreshCw
                  size={14}
                  className={simulateLoading ? "animate-spin" : ""}
                />
              }
              onClick={handleSimulateShimmer}
            >
              Test Shimmer
            </Button>
            <Button
              variant="primary"
              icon={<Plus size={16} />}
              onClick={() => {
                setModalSize("md");
                onOpenModal();
              }}
            >
              Open Modal
            </Button>
          </div>
        }
      />

      {/* Quick Navigation Anchor Bar */}
      <div
        className="card"
        style={{
          padding: "12px 18px",
          marginBottom: "28px",
          display: "flex",
          alignItems: "center",
          gap: "10px",
          flexWrap: "wrap",
        }}
      >
        <span
          style={{
            fontSize: "12px",
            fontWeight: 700,
            color: "var(--text-muted)",
            textTransform: "uppercase",
          }}
        >
          Quick Jump:
        </span>
        {[
          { label: "Buttons", href: "#section-buttons" },
          { label: "Form Controls", href: "#section-forms" },
          { label: "Dropdown", href: "#section-dropdown" },
          { label: "MultiSelect", href: "#section-multiselect" },
          { label: "Badges", href: "#section-badges" },
          { label: "Stat Cards", href: "#section-stats" },
          { label: "Skeletons", href: "#section-skeletons" },
          { label: "Modals & Dialogs", href: "#section-modals" },
          { label: "Data Table", href: "#section-table" },
          { label: "Alert Banners", href: "#section-alerts" },
        ].map((item) => (
          <a
            key={item.href}
            href={item.href}
            style={{
              padding: "4px 10px",
              borderRadius: "6px",
              backgroundColor: "var(--table-row-hover)",
              color: "var(--text-primary)",
              fontSize: "12px",
              fontWeight: 600,
              textDecoration: "none",
            }}
          >
            {item.label}
          </a>
        ))}
      </div>

      {/* ======================================================================
          SECTION 1: BUTTONS & ACTIONS
          ====================================================================== */}
      <div
        id="section-buttons"
        className="card"
        style={{ marginBottom: "28px" }}
      >
        <div className="card-header">
          <div>
            <h3
              style={{
                fontSize: "16px",
                fontWeight: 700,
                color: "var(--text-primary)",
              }}
            >
              1. Buttons & Action Triggers (`&lt;Button /&gt;`)
            </h3>
            <p
              style={{
                fontSize: "13px",
                color: "var(--text-muted)",
                marginTop: "2px",
              }}
            >
              Standard action buttons with 5 style variants, 3 size options,
              loading spinner, and icon support.
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setBtnLoading(!btnLoading)}
          >
            Toggle Loading State ({btnLoading ? "ON" : "OFF"})
          </Button>
        </div>

        <div className="card-body">
          {/* Variants */}
          <div style={{ marginBottom: "20px" }}>
            <div
              style={{
                fontSize: "12px",
                fontWeight: 600,
                color: "var(--text-muted)",
                marginBottom: "12px",
                letterSpacing: "0.03em"
              }}
            >
              STYLE VARIANTS:
            </div>
            <div
              style={{
                display: "flex",
                gap: "12px",
                flexWrap: "wrap",
                alignItems: "center",
              }}
            >
              <Button variant="primary" loading={btnLoading}>
                Primary
              </Button>
              <Button variant="secondary" loading={btnLoading}>
                Secondary
              </Button>
              <Button variant="outline" loading={btnLoading}>
                Outline
              </Button>
              <Button variant="ghost" loading={btnLoading}>
                Ghost
              </Button>
              <Button
                variant="danger"
                loading={btnLoading}
                icon={<Trash2 size={15} />}
              >
                Danger
              </Button>
              <Button variant="primary" disabled>
                Disabled
              </Button>
            </div>
          </div>

          {/* Sizes */}
          <div style={{ marginBottom: "28px" }}>
            <div
              style={{
                fontSize: "12px",
                fontWeight: 600,
                color: "var(--text-muted)",
                marginBottom: "12px",
                letterSpacing: "0.03em"
              }}
            >
              SIZES (sm | md | lg):
            </div>
            <div
              style={{
                display: "flex",
                gap: "12px",
                flexWrap: "wrap",
                alignItems: "center",
              }}
            >
              <Button variant="primary" size="sm">
                Small (sm)
              </Button>
              <Button variant="primary" size="md">
                Medium (md - Default)
              </Button>
              <Button variant="primary" size="lg">
                Large (lg)
              </Button>
            </div>
          </div>

          {/* Icon Buttons */}
          <div>
            <div
              style={{
                fontSize: "12px",
                fontWeight: 600,
                color: "var(--text-muted)",
                marginBottom: "12px",
                letterSpacing: "0.03em"
              }}
            >
              ICON ADORNMENTS:
            </div>
            <div
              style={{
                display: "flex",
                gap: "12px",
                flexWrap: "wrap",
                alignItems: "center",
              }}
            >
              <Button variant="primary" icon={<Plus size={16} />}>
                Add Record
              </Button>
              <Button variant="outline" icon={<Edit2 size={14} />}>
                Edit
              </Button>
              <Button variant="secondary" icon={<Sparkles size={16} />}>
                AI Assistant
              </Button>
              <Button
                variant="outline"
                icon={<Maximize2 size={14} />}
                aria-label="Maximize"
              />
            </div>
          </div>

          <CodeSnippet
            code={`import { Button } from '@/components/ui';

// Standard action
<Button variant="primary" onClick={handleClick}>Save Changes</Button>

// With left icon & loading spinner
<Button variant="primary" loading={isSubmitting} icon={<Plus size={16} />}>
  Enrol Student
</Button>

// Secondary / Cancel
<Button variant="secondary" onClick={onClose}>Cancel</Button>

// Destructive action
<Button variant="danger" icon={<Trash2 size={15} />} onClick={handleDelete}>
  Delete
</Button>`}
          />
        </div>
      </div>

      {/* ======================================================================
          SECTION 2: INPUTS & FORM CONTROLS
          ====================================================================== */}
      <div id="section-forms" className="card" style={{ marginBottom: "28px" }}>
        <div className="card-header">
          <div>
            <h3
              style={{
                fontSize: "16px",
                fontWeight: 700,
                color: "var(--text-primary)",
              }}
            >
              2. Text Inputs & Form Fields (`&lt;Input /&gt;`)
            </h3>
            <p
              style={{
                fontSize: "13px",
                color: "var(--text-muted)",
                marginTop: "2px",
              }}
            >
              Standard form controls supporting labels, required asterisks,
              helper text, error validations, left icons, and right interactive
              elements.
            </p>
          </div>
        </div>

        <div className="card-body">
          <div className="form-grid" style={{ marginBottom: "16px" }}>
            {/* Standard Input */}
            <Input
              label="Standard Text Input"
              placeholder="e.g. John Doe"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              helperText="Helper description appears below the control."
            />

            {/* Input with Left Icon */}
            <Input
              label="Input with Left Icon"
              placeholder="search.user@triune.edu"
              type="email"
              leftIcon={<Mail size={16} />}
              helperText="Left icon indicates semantic field context."
            />

            {/* Password input with Right Toggle Element */}
            <Input
              label="Password Input with Eye Toggle"
              type={showPassword ? "text" : "password"}
              value={passwordValue}
              onChange={(e) => setPasswordValue(e.target.value)}
              placeholder="Enter secure password"
              leftIcon={<Lock size={16} />}
              rightElement={
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  style={{
                    background: "transparent",
                    border: "none",
                    color: "var(--text-muted)",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    padding: 0,
                  }}
                  title={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              }
              helperText="Click the eye icon to inspect password mask."
            />

            {/* Input with Validation Error */}
            <div>
              <Input
                label="Validation Error State"
                value="invalid-format-123"
                error={
                  inputError ||
                  "Please enter a valid academic roll number format (e.g. STU-1001)."
                }
                onChange={() => {}}
                required
              />
              <button
                type="button"
                onClick={() =>
                  setInputError(
                    inputError ? "" : "Custom triggered error message.",
                  )
                }
                style={{
                  marginTop: "6px",
                  background: "transparent",
                  border: "none",
                  color: "var(--primary)",
                  fontSize: "11px",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Toggle Error State
              </button>
            </div>
          </div>

          <CodeSnippet
            code={`import { Input } from '@/components/ui';
import { Mail, Lock, Eye, EyeOff } from 'lucide-react';

// Input with left icon & required indicator
<Input
  label="Email Address"
  type="email"
  required
  leftIcon={<Mail size={16} />}
  value={email}
  onChange={(e) => setEmail(e.target.value)}
  error={errors.email}
  helperText="Official school domain only."
/>

// Password input with show/hide toggle
<Input
  label="Password"
  type={showPassword ? 'text' : 'password'}
  leftIcon={<Lock size={16} />}
  rightElement={
    <button type="button" onClick={() => setShowPassword(!showPassword)}>
      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
    </button>
  }
/>`}
          />
        </div>
      </div>

      {/* ======================================================================
          SECTION 3: ACCESSIBLE DROPDOWN
          ====================================================================== */}
      <div
        id="section-dropdown"
        className="card"
        style={{ marginBottom: "28px" }}
      >
        <div className="card-header">
          <div>
            <h3
              style={{
                fontSize: "16px",
                fontWeight: 700,
                color: "var(--text-primary)",
              }}
            >
              3. Searchable Dropdown Combobox (`&lt;Dropdown /&gt;`)
            </h3>
            <p
              style={{
                fontSize: "13px",
                color: "var(--text-muted)",
                marginTop: "2px",
              }}
            >
              Full WAI-ARIA combobox with live search filtering, clear button,
              disabled option skipping, keyboard navigation (Arrow Up/Down,
              Enter, Esc, Home, End), and focus restoration.
            </p>
          </div>
        </div>

        <div className="card-body">
          <div className="form-grid" style={{ marginBottom: "16px" }}>
            {/* Searchable Single Select */}
            <Dropdown
              label="Select User Role (Searchable)"
              required
              options={roleOptions}
              value={selectedRole}
              onChange={setSelectedRole}
              placeholder="Choose a role..."
              helperText="Type to search. Arrow keys to navigate, Enter to select, Esc to close."
            />

            {/* Clearable Location Dropdown */}
            <Dropdown
              label="Select Branch / City (Clearable)"
              options={cityOptions}
              value={selectedCity}
              onChange={setSelectedCity}
              clearable={true}
              placeholder="Search cities..."
              helperText="Has a clear 'x' button when an item is chosen."
            />
          </div>

          {/* Value Preview Bar */}
          <div
            style={{
              padding: "10px 14px",
              backgroundColor: "var(--table-header-bg)",
              borderRadius: "6px",
              fontSize: "12px",
              color: "var(--text-muted)",
            }}
          >
            Active selections: <strong>Role:</strong> {selectedRole || "None"} |{" "}
            <strong>City:</strong> {selectedCity || "None"}
          </div>

          <CodeSnippet
            code={`import { Dropdown } from '@/components/ui';

const roleOptions = [
  { label: 'School Administrator', value: 'admin' },
  { label: 'Senior Teacher', value: 'teacher' },
  { label: 'Parent / Guardian', value: 'parent' },
  { label: 'Archived User', value: 'archived', disabled: true }
];

<Dropdown
  label="Assign Role"
  required
  options={roleOptions}
  value={selectedRole}
  onChange={(val) => setSelectedRole(val)}
  placeholder="Select role..."
  clearable={true}
  searchable={true}
  helperText="Accessible via Arrow keys, Enter, Esc, Home, End"
/>`}
          />
        </div>
      </div>

      {/* ======================================================================
          SECTION 4: MULTI-SELECT COMBOBOX
          ====================================================================== */}
      <div
        id="section-multiselect"
        className="card"
        style={{ marginBottom: "28px" }}
      >
        <div className="card-header">
          <div>
            <h3
              style={{
                fontSize: "16px",
                fontWeight: 700,
                color: "var(--text-primary)",
              }}
            >
              4. Multi-Select Combobox (`&lt;MultiSelect /&gt;`)
            </h3>
            <p
              style={{
                fontSize: "13px",
                color: "var(--text-muted)",
                marginTop: "2px",
              }}
            >
              Enterprise multi-selection with removable chips/tags, overflow indicator (+N more),
              checkbox options, Select All / Clear All quick actions, and keyboard navigation.
            </p>
          </div>
        </div>

        <div className="card-body">
          <div className="form-grid" style={{ marginBottom: "16px" }}>
            {/* MultiSelect Tech Skills */}
            <MultiSelect
              label="Select Tech Stack (Multi-Select)"
              required
              options={skillOptions}
              value={selectedSkills}
              onChange={setSelectedSkills}
              placeholder="Select skills..."
              maxDisplayedTags={3}
              helperText="Click chips to remove, or use Select All / Clear All in menu."
            />

            {/* MultiSelect Grade Filter */}
            <MultiSelect
              label="Filter Multiple Grades (Clearable)"
              options={gradeOptions}
              value={selectedGrades}
              onChange={setSelectedGrades}
              clearable={true}
              placeholder="Choose grades to include..."
              maxDisplayedTags={2}
              helperText="Allows multi-tenant filtering across multiple grade tiers."
            />
          </div>

          {/* Value Preview Bar */}
          <div
            style={{
              padding: "10px 14px",
              backgroundColor: "var(--table-header-bg)",
              borderRadius: "6px",
              fontSize: "12px",
              color: "var(--text-muted)",
            }}
          >
            Active selections: <strong>Skills ({selectedSkills.length}):</strong>{" "}
            {selectedSkills.join(", ") || "None"} |{" "}
            <strong>Grades ({selectedGrades.length}):</strong>{" "}
            {selectedGrades.join(", ") || "None"}
          </div>

          <CodeSnippet
            code={`import { MultiSelect } from '@/components/ui';

const skillOptions = [
  { label: 'React 18', value: 'react', subLabel: 'Frontend' },
  { label: 'TypeScript', value: 'ts', subLabel: 'Language' },
  { label: 'Node.js', value: 'node', subLabel: 'Backend' },
  { label: 'Tailwind CSS', value: 'tailwind', subLabel: 'Styling' }
];

<MultiSelect
  label="Required Skills"
  required
  options={skillOptions}
  value={selectedSkills}
  onChange={(vals) => setSelectedSkills(vals)}
  placeholder="Select skills..."
  maxDisplayedTags={3}
  clearable={true}
  searchable={true}
/>`}
          />
        </div>
      </div>

      {/* ======================================================================
          SECTION 4: BADGES & STATUS CHIPS
          ====================================================================== */}
      <div
        id="section-badges"
        className="card"
        style={{ marginBottom: "28px" }}
      >
        <div className="card-header">
          <div>
            <h3
              style={{
                fontSize: "16px",
                fontWeight: 700,
                color: "var(--text-primary)",
              }}
            >
              4. Badges & Status Chips (`&lt;Badge /&gt;`)
            </h3>
            <p
              style={{
                fontSize: "13px",
                color: "var(--text-muted)",
                marginTop: "2px",
              }}
            >
              Semantic status indicators with pulse dot animations for live
              system status.
            </p>
          </div>
        </div>

        <div className="card-body">
          <div style={{ marginBottom: "28px" }}>
            <div
              style={{
                fontSize: "12px",
                fontWeight: 600,
                color: "var(--text-muted)",
                marginBottom: "12px",
                letterSpacing: "0.03em"
              }}
            >
              WITH PULSE DOT INDICATOR (`dot={true}`):
            </div>
            <div
              style={{
                display: "flex",
                gap: "14px",
                flexWrap: "wrap",
                alignItems: "center",
              }}
            >
              <Badge variant="success" dot>
                Active
              </Badge>
              <Badge variant="warning" dot>
                Pending Approval
              </Badge>
              <Badge variant="danger" dot>
                Suspended
              </Badge>
              <Badge variant="info" dot>
                In Review
              </Badge>
              <Badge variant="primary" dot>
                Production
              </Badge>
              <Badge variant="neutral" dot>
                Draft
              </Badge>
            </div>
          </div>

          <div>
            <div
              style={{
                fontSize: "12px",
                fontWeight: 600,
                color: "var(--text-muted)",
                marginBottom: "12px",
                letterSpacing: "0.03em"
              }}
            >
              STANDALONE CHIPS:
            </div>
            <div
              style={{
                display: "flex",
                gap: "14px",
                flexWrap: "wrap",
                alignItems: "center",
              }}
            >
              <Badge variant="success">Completed</Badge>
              <Badge variant="warning">Expiring Soon</Badge>
              <Badge variant="danger">Failed</Badge>
              <Badge variant="info">Synced</Badge>
              <Badge variant="primary">v1.0</Badge>
              <Badge variant="neutral">Archived</Badge>
            </div>
          </div>

          <CodeSnippet
            code={`import { Badge } from '@/components/ui';

// Live active status with pulsing dot
<Badge variant="success" dot>Active</Badge>

// Other semantic states
<Badge variant="warning" dot>Pending</Badge>
<Badge variant="danger" dot>Revoked</Badge>
<Badge variant="info">In Review</Badge>
<Badge variant="neutral">Archived</Badge>`}
          />
        </div>
      </div>

      {/* ======================================================================
          SECTION 5: KPI STAT CARDS
          ====================================================================== */}
      <div id="section-stats" className="card" style={{ marginBottom: "28px" }}>
        <div className="card-header">
          <div>
            <h3
              style={{
                fontSize: "16px",
                fontWeight: 700,
                color: "var(--text-primary)",
              }}
            >
              5. Metric Stat Cards (`&lt;StatCard /&gt;`)
            </h3>
            <p
              style={{
                fontSize: "13px",
                color: "var(--text-muted)",
                marginTop: "2px",
              }}
            >
              Dashboard analytics cards displaying key performance metrics and
              percentage trends.
            </p>
          </div>
        </div>

        <div className="card-body">
          <div className="stat-grid">
            <StatCard
              title="Total Revenue"
              value="$124,500"
              icon={<DollarSign size={20} />}
              trend={{
                value: "12.5%",
                isPositive: true,
                label: "vs last month",
              }}
            />
            <StatCard
              title="Active Students"
              value="1,420"
              icon={<GraduationCap size={20} />}
              trend={{ value: "4.8%", isPositive: true, label: "vs last term" }}
            />
            <StatCard
              title="Pending Fees"
              value="$18,250"
              icon={<Users size={20} />}
              trend={{ value: "-8.1%", isPositive: false, label: "vs target" }}
            />
            <StatCard
              title="Platform Uptime"
              value="99.98%"
              icon={<Activity size={20} />}
              description="Last 30-day average"
            />
          </div>

          <CodeSnippet
            code={`import { StatCard } from '@/components/data-display';
import { DollarSign, GraduationCap } from 'lucide-react';

<StatCard
  title="Total Revenue"
  value="$124,500"
  icon={<DollarSign size={20} />}
  trend={{ value: 12.5, label: 'vs last month' }}
/>

<StatCard
  title="Active Students"
  value="1,420"
  icon={<GraduationCap size={20} />}
  trend={{ value: 4.8, label: 'vs last term' }}
/>`}
          />
        </div>
      </div>

      {/* ======================================================================
          SECTION 6: SKELETON SHIMMER LOADING
          ====================================================================== */}
      <div
        id="section-skeletons"
        className="card"
        style={{ marginBottom: "28px" }}
      >
        <div className="card-header">
          <div>
            <h3
              style={{
                fontSize: "16px",
                fontWeight: 700,
                color: "var(--text-primary)",
              }}
            >
              6. Shimmer Loading Skeletons (`&lt;Skeleton /&gt;`)
            </h3>
            <p
              style={{
                fontSize: "13px",
                color: "var(--text-muted)",
                marginTop: "2px",
              }}
            >
              Smooth zero-layout-shift shimmer placeholders for tables, cards,
              and text lines.
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            icon={
              <RefreshCw
                size={14}
                className={simulateLoading ? "animate-spin" : ""}
              />
            }
            onClick={handleSimulateShimmer}
          >
            {simulateLoading ? "Loading..." : "Simulate 2s Shimmer"}
          </Button>
        </div>

        <div className="card-body">
          {simulateLoading ? (
            <div>
              <div style={{ marginBottom: "20px" }}>
                <div
                  style={{
                    fontSize: "12px",
                    fontWeight: 600,
                    color: "var(--text-muted)",
                    marginBottom: "8px",
                  }}
                >
                  TABLE SHIMMER PLACEHOLDER:
                </div>
                <Skeleton.Table rows={4} columns={5} />
              </div>

              <div>
                <div
                  style={{
                    fontSize: "12px",
                    fontWeight: 600,
                    color: "var(--text-muted)",
                    marginBottom: "8px",
                  }}
                >
                  CARD SHIMMER PLACEHOLDER:
                </div>
                <Skeleton.Card />
              </div>
            </div>
          ) : (
            <div>
              <div
                style={{
                  padding: "16px",
                  backgroundColor: "var(--table-header-bg)",
                  borderRadius: "8px",
                  border: "1px dashed var(--border)",
                  marginBottom: "16px",
                  textAlign: "center",
                }}
              >
                <p
                  style={{
                    fontSize: "13px",
                    color: "var(--text-muted)",
                    margin: 0,
                  }}
                >
                  Content is currently rendered. Click{" "}
                  <strong>"Simulate 2s Shimmer"</strong> above to see the
                  loading skeleton effect!
                </p>
              </div>

              {/* Static Shimmer Previews */}
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "10px",
                }}
              >
                <Skeleton width="40%" height="20px" />
                <Skeleton width="75%" height="14px" />
                <Skeleton width="60%" height="14px" />
              </div>
            </div>
          )}

          <CodeSnippet
            code={`import { Skeleton } from '@/components/ui';

// Table shimmer loader while fetching
{loading ? (
  <Skeleton.Table rows={6} columns={8} />
) : (
  <DataTable data={data} />
)}

// Card shimmer loader
<Skeleton.Card />

// Custom atomic placeholders
<Skeleton width="180px" height="24px" />
<Skeleton circle width="48px" height="48px" />`}
          />
        </div>
      </div>

      {/* ======================================================================
          SECTION 7: MODAL DIALOGS & NOTIFICATIONS
          ====================================================================== */}
      <div
        id="section-modals"
        className="card"
        style={{ marginBottom: "28px" }}
      >
        <div className="card-header">
          <div>
            <h3
              style={{
                fontSize: "16px",
                fontWeight: 700,
                color: "var(--text-primary)",
              }}
            >
              7. Overlays, Modals & Toast Feedback
            </h3>
            <p
              style={{
                fontSize: "13px",
                color: "var(--text-muted)",
                marginTop: "2px",
              }}
            >
              Accessible modals with backdrop blur, body scroll lock,
              SweetAlert2 confirm dialogs, and Sonner toast triggers.
            </p>
          </div>
        </div>

        <div className="card-body">
          {/* Modal Triggers */}
          <div style={{ marginBottom: "20px" }}>
            <div
              style={{
                fontSize: "12px",
                fontWeight: 600,
                color: "var(--text-muted)",
                marginBottom: "8px",
              }}
            >
              MODAL SIZES (`sm` | `md` | `lg` | `xl`):
            </div>
            <div
              style={{
                display: "flex",
                gap: "10px",
                flexWrap: "wrap",
                alignItems: "center",
              }}
            >
              {(["sm", "md", "lg", "xl"] as const).map((sz) => (
                <Button
                  key={sz}
                  variant="outline"
                  onClick={() => {
                    setModalSize(sz);
                    onOpenModal();
                  }}
                >
                  Open Modal ({sz.toUpperCase()})
                </Button>
              ))}
            </div>
          </div>

          {/* SweetAlert & Toasts */}
          <div>
            <div
              style={{
                fontSize: "12px",
                fontWeight: 600,
                color: "var(--text-muted)",
                marginBottom: "8px",
              }}
            >
              NOTIFICATIONS & CONFIRM DIALOGS:
            </div>
            <div
              style={{
                display: "flex",
                gap: "10px",
                flexWrap: "wrap",
                alignItems: "center",
              }}
            >
              <Button
                variant="danger"
                icon={<AlertTriangle size={15} />}
                onClick={handleTriggerSwal}
              >
                Swal Delete Confirm
              </Button>

              <Button
                variant="outline"
                icon={<CheckCircle2 size={15} color="var(--success)" />}
                onClick={handleTriggerSwalSuccess}
              >
                Swal Success Modal
              </Button>

              <Button
                variant="outline"
                icon={<AlertCircle size={15} color="var(--warning)" />}
                onClick={handleTriggerSwalWarning}
              >
                Swal Discard Dialog
              </Button>

              <Button
                variant="outline"
                icon={<CheckCircle2 size={15} color="var(--success)" />}
                onClick={() =>
                  toast.success("Operation completed successfully!")
                }
              >
                Toast Success
              </Button>

              <Button
                variant="outline"
                icon={<AlertCircle size={15} color="var(--danger)" />}
                onClick={() => toast.error("Failed to update tenant record.")}
              >
                Toast Error
              </Button>

              <Button
                variant="outline"
                icon={<Info size={15} color="var(--primary)" />}
                onClick={() =>
                  toast.info("System maintenance scheduled at 02:00 UTC.")
                }
              >
                Toast Info
              </Button>
            </div>
          </div>

          <CodeSnippet
            code={`import { Modal, Button } from '@/components/ui';
import { useDisclosure } from '@/hooks';
import { toast } from 'sonner';
import Swal from 'sweetalert2';

const { isOpen, onOpen, onClose } = useDisclosure();

// Interactive Modal
<Modal
  isOpen={isOpen}
  onClose={onClose}
  title="Edit Tenant Configuration"
  size="lg" // 'sm' | 'md' | 'lg' | 'xl'
  footer={
    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', width: '100%' }}>
      <Button variant="secondary" onClick={onClose}>Cancel</Button>
      <Button variant="primary" onClick={handleSave}>Save Changes</Button>
    </div>
  }
>
  <form>{/* Form fields */}</form>
</Modal>

// Sonner Toasts
toast.success('Record saved!');
toast.error('An error occurred.');

// SweetAlert2 Confirmation Dialog
const result = await Swal.fire({
  title: 'Are you sure?',
  text: 'Action cannot be undone.',
  icon: 'warning',
  showCancelButton: true,
  confirmButtonText: 'Yes, proceed',
  cancelButtonText: 'Cancel'
});`}
          />
        </div>
      </div>

      {/* ======================================================================
          SECTION 8: DATA TABLE & PAGINATION BAR
          ====================================================================== */}
      <div id="section-table" className="card" style={{ marginBottom: "28px" }}>
        <div className="card-header">
          <div>
            <h3
              style={{
                fontSize: "16px",
                fontWeight: 700,
                color: "var(--text-primary)",
              }}
            >
              8. Complete Data Table & Dynamic Pagination Bar (`&lt;Pagination
              /&gt;`)
            </h3>
            <p
              style={{
                fontSize: "13px",
                color: "var(--text-muted)",
                marginTop: "2px",
              }}
            >
              Production table layout with dynamic rows-per-page selector (5,
              10, 20), record count, and accessible navigation buttons.
            </p>
          </div>
        </div>

        <div className="table-wrapper">
          <table className="table">
            <thead>
              <tr>
                <th>User ID</th>
                <th>Full Name</th>
                <th>Email Address</th>
                <th>Role</th>
                <th>Joined Date</th>
                <th>Status</th>
                <th style={{ textAlign: "right" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {paginatedUsers.map((item) => (
                <tr key={item.id}>
                  <td style={{ fontWeight: 600, fontFamily: "monospace" }}>
                    {item.id}
                  </td>
                  <td style={{ fontWeight: 500 }}>{item.name}</td>
                  <td style={{ color: "var(--text-muted)" }}>{item.email}</td>
                  <td>
                    <Badge variant="neutral">{item.role}</Badge>
                  </td>
                  <td style={{ color: "var(--text-muted)" }}>{item.joined}</td>
                  <td>
                    <Badge
                      variant={item.status === "active" ? "success" : "neutral"}
                      dot
                    >
                      {item.status}
                    </Badge>
                  </td>
                  <td style={{ textAlign: "right" }}>
                    <div style={{ display: "inline-flex", gap: "8px", justifyContent: "flex-end" }}>
                      <button
                        type="button"
                        className="table-action-btn"
                        title={`Edit ${item.name}`}
                        onClick={() => toast.info(`Editing ${item.name}`)}
                      >
                        <Edit2 size={14} />
                      </button>
                      <button
                        type="button"
                        className="table-action-btn table-action-btn-danger"
                        title={`Delete ${item.name}`}
                        onClick={() => toast.error(`Deleting ${item.name}`)}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Dynamic Pagination Bar */}
        <Pagination
          page={tablePage}
          totalPages={totalTablePages}
          total={mockUsers.length}
          limit={tableLimit}
          onPageChange={setTablePage}
          onLimitChange={(newLimit) => {
            setTableLimit(newLimit);
            setTablePage(1);
          }}
          pageSizeOptions={[5, 10, 20]}
        />

        <div style={{ padding: "0 24px 24px" }}>
          <CodeSnippet
            code={`import { Pagination } from '@/components/ui';

<Pagination
  page={page}
  totalPages={totalPages}
  total={totalRecords}
  limit={limit}
  onPageChange={(newPage) => setPage(newPage)}
  onLimitChange={(newLimit) => {
    setLimit(newLimit);
    setPage(1);
  }}
  pageSizeOptions={[10, 20, 50, 100]}
/>`}
          />
        </div>
      </div>

      {/* ======================================================================
          SECTION 9: ALERT BANNERS & EMPTY STATE
          ====================================================================== */}
      <div
        id="section-alerts"
        className="card"
        style={{ marginBottom: "28px" }}
      >
        <div className="card-header">
          <div>
            <h3
              style={{
                fontSize: "16px",
                fontWeight: 700,
                color: "var(--text-primary)",
              }}
            >
              9. Contextual Alert Banners & Empty States
            </h3>
            <p
              style={{
                fontSize: "13px",
                color: "var(--text-muted)",
                marginTop: "2px",
              }}
            >
              Standard system notices with pure CSS variables and zero-data
              fallback states.
            </p>
          </div>
        </div>

        <div className="card-body">
          {/* Alerts */}
          <div style={{ marginBottom: "24px" }}>
            <div className="alert-banner-info" role="alert">
              <Info size={18} style={{ flexShrink: 0 }} />
              <span>
                <strong>Information:</strong> Regular system backup completed
                successfully at 03:00 AM IST.
              </span>
            </div>

            <div className="alert-banner-success" role="alert">
              <CheckCircle2 size={18} style={{ flexShrink: 0 }} />
              <span>
                <strong>Success:</strong> Multi-tenant isolation verified with
                AsyncLocalStorage context.
              </span>
            </div>

            <div className="alert-banner-warning" role="alert">
              <AlertTriangle size={18} style={{ flexShrink: 0 }} />
              <span>
                <strong>Warning:</strong> Trial subscription expires in 3 days.
                Please upgrade to a paid plan.
              </span>
            </div>

            <div className="alert-banner-danger" role="alert">
              <AlertCircle size={18} style={{ flexShrink: 0 }} />
              <span>
                <strong>Error Notice:</strong> Database connection pool exceeded
                maximum active clients.
              </span>
            </div>
          </div>

          {/* Empty State */}
          <div>
            <div
              style={{
                fontSize: "12px",
                fontWeight: 600,
                color: "var(--text-muted)",
                marginBottom: "8px",
              }}
            >
              EMPTY STATE PREVIEW:
            </div>
            <EmptyState
              title="No notifications to display"
              description="You are completely caught up! New alerts and notifications will appear here in real-time."
              actionText="+ Create Test Notification"
              onAction={() => toast.success("Test notification created!")}
            />
          </div>

          <CodeSnippet
            code={`import { EmptyState } from '@/components/common';
import { AlertCircle } from 'lucide-react';

// Contextual Danger Alert
<div className="alert-banner-danger" role="alert">
  <AlertCircle size={18} style={{ flexShrink: 0 }} />
  <span>{errorMessage}</span>
</div>

// Empty State Fallback
<EmptyState
  title="No records found"
  description="There are currently no items matching your criteria."
  actionText="+ Create First Item"
  onAction={() => openCreateModal()}
/>`}
          />
        </div>
      </div>

      {/* ======================================================================
          INTERACTIVE DEMO MODAL
          ====================================================================== */}
      <Modal
        isOpen={isModalOpen}
        onClose={onCloseModal}
        title={`Demo Modal Dialog (Size: ${modalSize.toUpperCase()})`}
        size={modalSize}
        footer={
          <div
            style={{
              display: "flex",
              justifyContent: "flex-end",
              gap: "10px",
              width: "100%",
            }}
          >
            <Button variant="secondary" onClick={onCloseModal}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                toast.success("Modal confirmed!");
                onCloseModal();
              }}
            >
              Confirm Action
            </Button>
          </div>
        }
      >
        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <p
            style={{
              fontSize: "14px",
              color: "var(--text-muted)",
              margin: 0,
              lineHeight: "1.5",
            }}
          >
            This modal dialog demonstrates the size{" "}
            <strong>{modalSize.toUpperCase()}</strong> with backdrop blur,
            smooth entrance animation, header slot, body scroll lock, and
            customizable footer actions.
          </p>

          <Input
            label="Example Field"
            placeholder="Type inside modal to test focus..."
            helperText="Modal manages focus and locks background page scrolling."
          />

          <Dropdown
            label="Dropdown Inside Modal"
            options={roleOptions}
            value={selectedRole}
            onChange={setSelectedRole}
            placeholder="Test z-index and portal..."
            clearable={false}
          />
        </div>
      </Modal>
    </div>
  );
};
