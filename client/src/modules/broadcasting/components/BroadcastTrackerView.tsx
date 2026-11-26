import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  Check,
  CheckCheck,
  AlertCircle,
  RotateCw,
  Search,
  X,
  FilterX,
  MessageSquareCode,
  Info,
  Send,
  Clock,
  Calendar,
} from "lucide-react";
import {
  Button,
  Input,
  Dropdown,
  Skeleton,
  Pagination,
  Modal,
} from "../../../components/ui";
import type { DropdownOption } from "../../../components/ui/Dropdown/Dropdown.types";
import type { Application } from "../../../types/application.types";
import { broadcastService } from "../../../services/broadcast.service";
import type {
  MessageLog,
  BroadcastStatsSummary,
  BroadcastCampaign,
} from "../../../types/broadcast.types";
import { toast } from "sonner";
import Swal from "sweetalert2";

type DateRangePreset = "TODAY" | "THIS_WEEK" | "THIS_MONTH" | "CUSTOM";

const IST_OFFSET_MS = 330 * 60 * 1000; // UTC+05:30

const getIstTodayDateString = (): string => {
  const istNow = new Date(Date.now() + IST_OFFSET_MS);
  const y = istNow.getUTCFullYear();
  const m = String(istNow.getUTCMonth() + 1).padStart(2, "0");
  const d = String(istNow.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

const computeIstDateRange = (
  preset: DateRangePreset,
  customFrom: string,
  customTo: string,
): { startDate: string; endDate: string; label: string } => {
  const nowMs = Date.now();
  const istNow = new Date(nowMs + IST_OFFSET_MS);
  const y = istNow.getUTCFullYear();
  const m = istNow.getUTCMonth();
  const d = istNow.getUTCDate();
  const dayOfWeek = istNow.getUTCDay(); // 0 = Sunday

  const fmtIst = (ms: number) =>
    new Date(ms).toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });

  if (preset === "TODAY") {
    const startMs = Date.UTC(y, m, d, 0, 0, 0, 0) - IST_OFFSET_MS;
    const endMs = nowMs;
    return {
      startDate: new Date(startMs).toISOString(),
      endDate: new Date(endMs).toISOString(),
      label: `${fmtIst(startMs)} – ${fmtIst(endMs)} (IST)`,
    };
  }

  if (preset === "THIS_WEEK") {
    // Sunday 00:00:00 IST to current date/time
    const startMs = Date.UTC(y, m, d - dayOfWeek, 0, 0, 0, 0) - IST_OFFSET_MS;
    const endMs = nowMs;
    return {
      startDate: new Date(startMs).toISOString(),
      endDate: new Date(endMs).toISOString(),
      label: `${fmtIst(startMs)} – ${fmtIst(endMs)} (IST)`,
    };
  }

  if (preset === "THIS_MONTH") {
    // Start of 1st day of month 00:00:00 IST to end of last day of month 23:59:59.999 IST
    const startMs = Date.UTC(y, m, 1, 0, 0, 0, 0) - IST_OFFSET_MS;
    const endMs = Date.UTC(y, m + 1, 0, 23, 59, 59, 999) - IST_OFFSET_MS;
    return {
      startDate: new Date(startMs).toISOString(),
      endDate: new Date(endMs).toISOString(),
      label: `${fmtIst(startMs)} – ${fmtIst(endMs)} (IST)`,
    };
  }

  // CUSTOM: From Date 00:00:00 IST to To Date 23:59:59.999 IST
  const [fy, fm, fd] = (customFrom || getIstTodayDateString()).split("-").map(Number);
  const [ty, tm, td] = (customTo || customFrom || getIstTodayDateString()).split("-").map(Number);
  const startMs = Date.UTC(fy, fm - 1, fd, 0, 0, 0, 0) - IST_OFFSET_MS;
  const endMs = Date.UTC(ty, tm - 1, td, 23, 59, 59, 999) - IST_OFFSET_MS;

  return {
    startDate: new Date(startMs).toISOString(),
    endDate: new Date(Math.max(startMs, endMs)).toISOString(),
    label: `${fmtIst(startMs)} – ${fmtIst(Math.max(startMs, endMs))} (IST)`,
  };
};

interface BroadcastTrackerViewProps {
  applications: Application[];
}

export const BroadcastTrackerView: React.FC<BroadcastTrackerViewProps> = ({
  applications,
}) => {
  // Stats State
  const [stats, setStats] = useState<BroadcastStatsSummary>({
    totalMessages: 0,
    sent: 0,
    delivered: 0,
    read: 0,
    failed: 0,
    deliveryRate: 0,
    readRate: 0,
  });

  // Logs State
  const [logs, setLogs] = useState<MessageLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Pagination State
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  // Filters State
  const [search, setSearch] = useState("");
  const [submittedSearch, setSubmittedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string | null>(null);
  const [appFilter, setAppFilter] = useState<string | null>(null);
  const [campaignFilter, setCampaignFilter] = useState<string | null>(null);
  const [sourceFilter, setSourceFilter] = useState<string | null>(null);

  // IST Date Range Filter State (Default: TODAY)
  const [datePreset, setDatePreset] = useState<DateRangePreset>("TODAY");
  const [customFromDate, setCustomFromDate] = useState<string>(() =>
    getIstTodayDateString(),
  );
  const [customToDate, setCustomToDate] = useState<string>(() =>
    getIstTodayDateString(),
  );

  const activeDateRange = useMemo(
    () => computeIstDateRange(datePreset, customFromDate, customToDate),
    [datePreset, customFromDate, customToDate],
  );

  // Campaigns list for dropdown
  const [campaigns, setCampaigns] = useState<BroadcastCampaign[]>([]);

  // Selected Log for Details Modal
  const [selectedLogForDetails, setSelectedLogForDetails] =
    useState<MessageLog | null>(null);
  const [retryingLogId, setRetryingLogId] = useState<string | null>(null);
  const [retryingAll, setRetryingAll] = useState(false);

  // Load Stats
  const fetchStats = useCallback(async () => {
    try {
      const data = await broadcastService.getStats(
        appFilter || undefined,
        sourceFilter || undefined,
        activeDateRange.startDate,
        activeDateRange.endDate,
      );
      setStats(data);
    } catch (err: unknown) {
      console.warn("Could not load broadcast stats:", err);
    }
  }, [appFilter, sourceFilter, activeDateRange]);

  // Load Campaigns
  const fetchCampaigns = useCallback(async () => {
    try {
      const data = await broadcastService.getCampaigns({
        limit: 100,
        applicationId: appFilter || undefined,
      });
      setCampaigns(data.campaigns || []);
    } catch (err: unknown) {
      console.warn("Could not load campaigns:", err);
    }
  }, [appFilter]);

  // Load Message Logs
  const fetchLogs = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await broadcastService.getLogs({
        page,
        limit,
        status: statusFilter || undefined,
        applicationId: appFilter || undefined,
        campaignId: campaignFilter || undefined,
        source: sourceFilter || undefined,
        startDate: activeDateRange.startDate,
        endDate: activeDateRange.endDate,
        search: submittedSearch || undefined,
      });
      setLogs(res.logs || []);
      setTotalPages(res.totalPages || 1);
      setTotalCount(res.total || 0);
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : "Failed to load message dispatch logs";
      setError(msg);
      toast.error("Failed to load logs", { description: msg });
    } finally {
      setLoading(false);
    }
  }, [page, limit, statusFilter, appFilter, campaignFilter, sourceFilter, activeDateRange, submittedSearch]);

  useEffect(() => {
    fetchStats();
    fetchCampaigns();
  }, [fetchStats, fetchCampaigns]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  // Search actions
  const handleTriggerSearch = () => {
    setSubmittedSearch(search.trim());
    setPage(1);
  };

  const handleClearSearch = () => {
    setSearch("");
    setSubmittedSearch("");
    setPage(1);
  };

  const handleResetFilters = () => {
    setSearch("");
    setSubmittedSearch("");
    setStatusFilter(null);
    setAppFilter(null);
    setCampaignFilter(null);
    setSourceFilter(null);
    setDatePreset("TODAY");
    setPage(1);
  };

  // Action: Refresh logs and stats from DB
  const handleRefresh = async () => {
    try {
      setLoading(true);
      await Promise.all([fetchLogs(), fetchStats(), fetchCampaigns()]);
    } catch (err: unknown) {
      console.warn("Refresh error:", err);
    } finally {
      setLoading(false);
    }
  };

  // Action: Retry Single Failed Message
  const handleRetrySingle = async (log: MessageLog) => {
    try {
      setRetryingLogId(log._id);
      await broadcastService.retryMessage(log._id);
      toast.success(`Message to ${log.recipientPhone} retried!`, {
        description: "Accepted by WhatsApp Cloud API.",
      });
      fetchLogs();
      fetchStats();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Retry failed";
      toast.error("Retry failed", { description: msg });
    } finally {
      setRetryingLogId(null);
    }
  };

  // Action: Retry All Failed Messages in current view or selected campaign
  const handleRetryAllFailed = async () => {
    const failedCount = stats.failed;
    if (failedCount === 0) {
      toast.info("No failed messages to retry.");
      return;
    }

    const confirmResult = await Swal.fire({
      title: "Retry Failed Messages?",
      text: `Are you sure you want to re-dispatch ${failedCount} failed message(s)?`,
      icon: "question",
      showCancelButton: true,
      confirmButtonColor: "var(--primary)",
      cancelButtonColor: "var(--neutral)",
      confirmButtonText: "Yes, Retry All",
      cancelButtonText: "Cancel",
      background: "var(--bg-surface)",
      color: "var(--text-primary)",
    });

    if (!confirmResult.isConfirmed) return;

    try {
      setRetryingAll(true);
      // If a campaign is filtered, retry campaign
      if (campaignFilter) {
        const res = await broadcastService.retryCampaignFailed(campaignFilter);
        toast.success(
          `Retried ${res.retried} messages (${res.successful} successful).`,
        );
      } else {
        // Find failed logs in current page and retry
        const failedLogs = logs.filter((l) => l.status === "FAILED");
        let success = 0;
        for (const l of failedLogs) {
          try {
            await broadcastService.retryMessage(l._id);
            success++;
          } catch {
            // ignore
          }
        }
        toast.success(
          `Retried ${failedLogs.length} messages (${success} successful).`,
        );
      }
      fetchLogs();
      fetchStats();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Retry failed";
      toast.error("Failed to retry all", { description: msg });
    } finally {
      setRetryingAll(false);
    }
  };

  // Render Status Badge with live WhatsApp icons
  const renderStatusBadge = (log: MessageLog) => {
    switch (log.status) {
      case "READ":
        return (
          <span
            className="delivery-badge read"
            title={`Seen at ${log.readAt ? new Date(log.readAt).toLocaleTimeString() : ""}`}
          >
            <CheckCheck size={14} style={{ color: "#10b981" }} /> Read (Seen)
          </span>
        );
      case "DELIVERED":
        return (
          <span
            className="delivery-badge delivered"
            title={`Delivered at ${log.deliveredAt ? new Date(log.deliveredAt).toLocaleTimeString() : ""}`}
          >
            <CheckCheck size={14} style={{ color: "#06b6d4" }} /> Delivered
          </span>
        );
      case "SENT":
        return (
          <span
            className="delivery-badge sent"
            title={`Accepted by Meta at ${log.sentAt ? new Date(log.sentAt).toLocaleTimeString() : ""}`}
          >
            <Check size={14} style={{ color: "#6366f1" }} /> Sent
          </span>
        );
      case "FAILED":
        return (
          <span
            className="delivery-badge failed"
            title={log.failureReason || "Dispatch failed"}
          >
            <AlertCircle size={14} style={{ color: "#ef4444" }} /> Failed
          </span>
        );
      default:
        return (
          <span className="delivery-badge queued">
            <Clock size={14} /> Queued
          </span>
        );
    }
  };

  // Helper for App display name
  const getAppDisplayName = (appId: string) => {
    const found = applications.find((a) => a.appId === appId);
    return found ? found.name : appId;
  };

  // Dropdown options
  const statusOptions: DropdownOption<string>[] = useMemo(
    () => [
      { label: "All Statuses", value: "ALL" },
      { label: "Read / Seen", value: "READ" },
      { label: "Delivered", value: "DELIVERED" },
      { label: "Sent / Accepted", value: "SENT" },
      { label: "Failed", value: "FAILED" },
    ],
    [],
  );

  const appOptions: DropdownOption<string>[] = useMemo(
    () => applications.map((a) => ({ label: a.name, value: a.appId })),
    [applications],
  );

  const campaignOptions: DropdownOption<string>[] = useMemo(
    () => campaigns.map((c) => ({ label: c.title, value: c.campaignId })),
    [campaigns],
  );

  const sourceOptions: DropdownOption<string>[] = useMemo(
    () => [
      { label: "All Sources", value: "ALL" },
      { label: "Broadcast Hub", value: "BROADCAST" },
      { label: "Template Playground", value: "PLAYGROUND" },
    ],
    [],
  );

  // return (
  //   <div
  //     style={{ display: "flex", flexDirection: "column", gap: "20px" }}
  //   ></div>
  // );
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
      {/* ========================================================================= */}
      {/* Top 5 Metrics Cards */}
      {/* ========================================================================= */}
      <div className="broadcast-metrics-grid">
        {/* Total Dispatched */}
        <div className="broadcast-metric-card">
          <div className="broadcast-metric-info">
            <span className="broadcast-metric-label">Total Dispatched</span>
            <span className="broadcast-metric-value">
              {stats.totalMessages}
            </span>
          </div>
          <div
            className="broadcast-metric-icon"
            style={{
              background: "rgba(99, 102, 241, 0.12)",
              color: "var(--primary)",
            }}
          >
            <Send size={22} />
          </div>
        </div>

        {/* Sent / Accepted */}
        <div className="broadcast-metric-card">
          <div className="broadcast-metric-info">
            <span className="broadcast-metric-label">Sent (Accepted)</span>
            <span
              className="broadcast-metric-value"
              style={{ color: "#6366f1" }}
            >
              {stats.sent}
            </span>
          </div>
          <div
            className="broadcast-metric-icon"
            style={{ background: "rgba(99, 102, 241, 0.12)", color: "#6366f1" }}
          >
            <Check size={22} />
          </div>
        </div>

        {/* Delivered */}
        <div className="broadcast-metric-card">
          <div className="broadcast-metric-info">
            <span className="broadcast-metric-label">
              Delivered ({stats.deliveryRate}%)
            </span>
            <span
              className="broadcast-metric-value"
              style={{ color: "#06b6d4" }}
            >
              {stats.delivered}
            </span>
          </div>
          <div
            className="broadcast-metric-icon"
            style={{ background: "rgba(6, 182, 212, 0.12)", color: "#06b6d4" }}
          >
            <CheckCheck size={22} />
          </div>
        </div>

        {/* Read / Seen */}
        <div className="broadcast-metric-card">
          <div className="broadcast-metric-info">
            <span className="broadcast-metric-label">
              Read / Seen ({stats.readRate}%)
            </span>
            <span
              className="broadcast-metric-value"
              style={{ color: "#10b981" }}
            >
              {stats.read}
            </span>
          </div>
          <div
            className="broadcast-metric-icon"
            style={{ background: "rgba(16, 185, 129, 0.12)", color: "#10b981" }}
          >
            <CheckCheck size={22} />
          </div>
        </div>

        {/* Failed */}
        <div className="broadcast-metric-card">
          <div className="broadcast-metric-info">
            <span className="broadcast-metric-label">Failed</span>
            <span
              className="broadcast-metric-value"
              style={{ color: "#ef4444" }}
            >
              {stats.failed}
            </span>
          </div>
          <div
            className="broadcast-metric-icon"
            style={{ background: "rgba(239, 68, 68, 0.12)", color: "#ef4444" }}
          >
            <AlertCircle size={22} />
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* IST Date Range Filter Tabs (Above Search Box) */}
      {/* ========================================================================= */}
      <div
        style={{
          padding: "10px 16px",
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "12px",
          backgroundColor: "var(--bg-surface)",
          border: "1px solid var(--border)",
          borderRadius: "10px",
          boxShadow: "var(--card-shadow)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "12px", fontWeight: 600, color: "var(--text-secondary)", marginRight: "4px" }}>
            <Calendar size={14} style={{ color: "var(--primary)" }} />
            <span>Period (IST):</span>
          </div>

          {(
            [
              { key: "TODAY", label: "Today" },
              { key: "THIS_WEEK", label: "This Week" },
              { key: "THIS_MONTH", label: "This Month" },
              { key: "CUSTOM", label: "Custom" },
            ] as const
          ).map((tab) => {
            const isActive = datePreset === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setDatePreset(tab.key);
                  setPage(1);
                }}
                style={{
                  padding: "6px 12px",
                  borderRadius: "7px",
                  fontSize: "12.5px",
                  fontWeight: 600,
                  cursor: "pointer",
                  border: isActive ? "1px solid var(--primary)" : "1px solid var(--border)",
                  backgroundColor: isActive ? "var(--primary)" : "var(--bg-subtle)",
                  color: isActive ? "#ffffff" : "var(--text-secondary)",
                  transition: "all 0.15s ease",
                }}
              >
                {tab.label}
              </button>
            );
          })}

          {datePreset === "CUSTOM" && (
            <div style={{ display: "flex", alignItems: "center", gap: "8px", marginLeft: "6px", flexWrap: "wrap" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "5px" }}>
                <span style={{ fontSize: "11.5px", fontWeight: 600, color: "var(--text-muted)" }}>From:</span>
                <input
                  type="date"
                  value={customFromDate}
                  max={customToDate || undefined}
                  onChange={(e) => {
                    setCustomFromDate(e.target.value);
                    setPage(1);
                  }}
                  style={{
                    padding: "5px 8px",
                    borderRadius: "6px",
                    border: "1px solid var(--border)",
                    backgroundColor: "var(--bg-surface)",
                    color: "var(--text-primary)",
                    fontSize: "12px",
                  }}
                />
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "5px" }}>
                <span style={{ fontSize: "11.5px", fontWeight: 600, color: "var(--text-muted)" }}>To:</span>
                <input
                  type="date"
                  value={customToDate}
                  min={customFromDate || undefined}
                  onChange={(e) => {
                    setCustomToDate(e.target.value);
                    setPage(1);
                  }}
                  style={{
                    padding: "5px 8px",
                    borderRadius: "6px",
                    border: "1px solid var(--border)",
                    backgroundColor: "var(--bg-surface)",
                    color: "var(--text-primary)",
                    fontSize: "12px",
                  }}
                />
              </div>
            </div>
          )}
        </div>

        <span style={{ fontSize: "11.5px", color: "var(--text-muted)", fontWeight: 500 }}>
          {activeDateRange.label}
        </span>
      </div>

      {/* ========================================================================= */}
      {/* Search & Filter Bar - Exactly matching Templates & Bot Studio layout */}
      {/* ========================================================================= */}
      <div
        style={{
          padding: "12px 16px",
          display: "flex",
          gap: "12px",
          flexWrap: "wrap",
          alignItems: "center",
          backgroundColor: "var(--bg-surface)",
          border: "1px solid var(--border)",
          borderRadius: "10px",
          boxShadow: "var(--card-shadow)",
          position: "relative",
          zIndex: 30,
        }}
      >
        {/* Search Input */}
        <div style={{ flex: "2 1 280px", minWidth: "240px" }}>
          <Input
            placeholder="Search phone, recipient name, template... (Press Enter)"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleTriggerSearch();
              }
            }}
            rightElement={
              <div
                style={{ display: "flex", alignItems: "center", gap: "6px" }}
              >
                {search && (
                  <button
                    type="button"
                    className="btn-icon"
                    onClick={handleClearSearch}
                    title="Clear search"
                    style={{
                      width: "22px",
                      height: "22px",
                      padding: "2px",
                      color: "var(--text-muted)",
                      background: "transparent",
                      border: "none",
                      cursor: "pointer",
                    }}
                  >
                    <X size={14} />
                  </button>
                )}
                <button
                  type="button"
                  className="btn-icon"
                  onClick={handleTriggerSearch}
                  title="Search"
                  style={{
                    width: "28px",
                    height: "28px",
                    padding: "5px",
                    color: "var(--primary)",
                    backgroundColor: "var(--primary-light)",
                    borderRadius: "6px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    border: "1px solid var(--primary-border)",
                    cursor: "pointer",
                  }}
                >
                  <Search size={14} />
                </button>
              </div>
            }
          />
        </div>

        {/* Status Dropdown */}
        <div style={{ flex: "1 1 150px", minWidth: "130px" }}>
          <Dropdown
            options={statusOptions}
            value={statusFilter}
            onChange={(val) => {
              setStatusFilter(val === "ALL" ? null : val);
              setPage(1);
            }}
            placeholder="Status"
          />
        </div>

        {/* Application Dropdown */}
        <div style={{ flex: "1 1 170px", minWidth: "150px" }}>
          <Dropdown
            options={appOptions}
            value={appFilter}
            onChange={(val) => {
              setAppFilter(val);
              setPage(1);
            }}
            placeholder="Application"
          />
        </div>

        {/* Campaign Dropdown */}
        {campaigns.length > 0 && (
          <div style={{ flex: "1 1 180px", minWidth: "160px" }}>
            <Dropdown
              options={campaignOptions}
              value={campaignFilter}
              onChange={(val) => {
                setCampaignFilter(val);
                setPage(1);
              }}
              placeholder="Campaign"
            />
          </div>
        )}

        {/* Source Dropdown (Broadcast / Playground / Extensible) */}
        <div style={{ flex: "1 1 160px", minWidth: "150px" }}>
          <Dropdown
            options={sourceOptions}
            value={sourceFilter}
            onChange={(val) => {
              setSourceFilter(val === "ALL" ? null : val);
              setPage(1);
            }}
            placeholder="Source"
          />
        </div>

        {/* Refresh & Retry All Actions */}
        <div style={{ display: "flex", gap: "8px", marginLeft: "auto" }}>
          <Button
            variant="outline"
            size="sm"
            icon={<RotateCw size={14} className={loading ? "spin" : ""} />}
            onClick={handleRefresh}
            title="Refresh and sync latest message statuses"
          >
            Refresh
          </Button>

          {stats.failed > 0 && (
            <Button
              variant="primary"
              size="sm"
              icon={<RotateCw size={14} />}
              onClick={handleRetryAllFailed}
              loading={retryingAll}
              style={{
                backgroundColor: "var(--danger)",
                borderColor: "var(--danger)",
              }}
            >
              Retry All Failed ({stats.failed})
            </Button>
          )}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* Logs Table */}
      {/* ========================================================================= */}
      {loading ? (
        <div className="card" style={{ padding: "24px" }}>
          <Skeleton count={6} height={40} />
        </div>
      ) : error ? (
        <div className="card" style={{ padding: "36px", textAlign: "center" }}>
          <AlertCircle
            size={36}
            style={{ color: "var(--danger)", margin: "0 auto 12px" }}
          />
          <h4 style={{ color: "var(--danger)", fontWeight: 700 }}>
            Failed to load dispatch tracker
          </h4>
          <p style={{ color: "var(--text-muted)", fontSize: "13px" }}>
            {error}
          </p>
          <Button
            variant="outline"
            size="sm"
            onClick={fetchLogs}
            style={{ marginTop: "12px" }}
          >
            Try Again
          </Button>
        </div>
      ) : logs.length === 0 ? (
        <div
          className="card"
          style={{ padding: "48px 20px", textAlign: "center" }}
        >
          <FilterX
            size={40}
            style={{ color: "var(--text-muted)", margin: "0 auto 12px" }}
          />
          <h4
            style={{
              fontSize: "15px",
              fontWeight: 700,
              color: "var(--text-primary)",
            }}
          >
            No Message Logs Found
          </h4>
          <p
            style={{
              fontSize: "13px",
              color: "var(--text-muted)",
              maxWidth: "420px",
              margin: "0 auto 16px",
            }}
          >
            No message dispatches match your selected search or filter criteria.
          </p>
          <Button variant="outline" size="sm" onClick={handleResetFilters}>
            Clear Filters
          </Button>
        </div>
      ) : (
        <div className="broadcast-table-container">
          <table className="broadcast-table">
            <thead>
              <tr>
                <th>Recipient</th>
                <th>Template & Application</th>
                <th>Variables & Header</th>
                <th>Status</th>
                <th>Dispatched</th>
                <th style={{ textAlign: "right" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((log) => {
                const varKeys = Object.keys(log.variables || {});
                return (
                  <tr key={log._id}>
                    {/* Recipient */}
                    <td>
                      <div
                        style={{
                          fontWeight: 700,
                          color: "var(--text-primary)",
                        }}
                      >
                        {log.recipientPhone}
                      </div>
                      {log.recipientName && (
                        <div
                          style={{
                            fontSize: "11px",
                            color: "var(--text-muted)",
                          }}
                        >
                          {log.recipientName}
                        </div>
                      )}
                    </td>

                    {/* Template & App */}
                    <td>
                      <div
                        style={{
                          fontWeight: 600,
                          color: "var(--primary)",
                          display: "flex",
                          alignItems: "center",
                          gap: "4px",
                        }}
                      >
                        <MessageSquareCode size={13} /> {log.templateName}
                      </div>
                      <div
                        style={{
                          fontSize: "11px",
                          color: "var(--text-muted)",
                          display: "flex",
                          alignItems: "center",
                          gap: "6px",
                          marginTop: "2px",
                        }}
                      >
                        <span>{getAppDisplayName(log.applicationId)}</span>
                        <span
                          style={{
                            fontSize: "10px",
                            fontWeight: 600,
                            padding: "1px 6px",
                            borderRadius: "4px",
                            backgroundColor:
                              log.source === "PLAYGROUND"
                                ? "rgba(245, 158, 11, 0.12)"
                                : "rgba(99, 102, 241, 0.1)",
                            color:
                              log.source === "PLAYGROUND"
                                ? "#d97706"
                                : "var(--primary)",
                          }}
                        >
                          {log.source === "PLAYGROUND"
                            ? "Playground"
                            : "Broadcast"}
                        </span>
                      </div>
                    </td>

                    {/* Variables & Header */}
                    <td>
                      {varKeys.length > 0 ? (
                        <div
                          style={{
                            display: "flex",
                            flexWrap: "wrap",
                            gap: "4px",
                          }}
                        >
                          {varKeys.map((k) => (
                            <span
                              key={k}
                              style={{
                                fontSize: "11px",
                                background: "var(--bg-hover)",
                                padding: "1px 6px",
                                borderRadius: "4px",
                              }}
                            >
                              {k}: {log.variables?.[k]}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span
                          style={{
                            fontSize: "11px",
                            color: "var(--text-muted)",
                          }}
                        >
                          None
                        </span>
                      )}
                      {log.headerContent && (
                        <div
                          style={{
                            fontSize: "10.5px",
                            color: "var(--text-muted)",
                            marginTop: "2px",
                            wordBreak: "break-all",
                          }}
                        >
                          Header:{" "}
                          {log.headerContent.length > 30
                            ? log.headerContent.substring(0, 30) + "..."
                            : log.headerContent}
                        </div>
                      )}
                    </td>

                    {/* Status Badge */}
                    <td>
                      {renderStatusBadge(log)}
                      {log.failureReason && (
                        <div
                          style={{
                            fontSize: "10.5px",
                            color: "var(--danger)",
                            marginTop: "3px",
                            maxWidth: "240px",
                            wordBreak: "break-word",
                          }}
                        >
                          {log.failureReason}
                        </div>
                      )}
                    </td>

                    {/* Dispatched Date */}
                    <td>
                      <div
                        style={{
                          fontSize: "12px",
                          color: "var(--text-primary)",
                        }}
                      >
                        {new Date(log.createdAt).toLocaleDateString()}
                      </div>
                      <div
                        style={{ fontSize: "11px", color: "var(--text-muted)" }}
                      >
                        {new Date(log.createdAt).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </div>
                    </td>

                    {/* Actions */}
                    <td style={{ textAlign: "right" }}>
                      <div style={{ display: "inline-flex", gap: "6px" }}>
                        {log.status === "FAILED" && (
                          <Button
                            variant="outline"
                            size="sm"
                            icon={<RotateCw size={13} />}
                            onClick={() => handleRetrySingle(log)}
                            loading={retryingLogId === log._id}
                            style={{
                              color: "var(--danger)",
                              borderColor: "var(--danger-border)",
                            }}
                            title="Retry dispatching to Meta"
                          >
                            Retry
                          </Button>
                        )}

                        <Button
                          variant="ghost"
                          size="sm"
                          icon={<Info size={14} />}
                          onClick={() => setSelectedLogForDetails(log)}
                          title="View Delivery Details"
                        />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination */}
      {!loading && logs.length > 0 && (
        <Pagination
          page={page}
          totalPages={totalPages}
          total={totalCount}
          limit={limit}
          onPageChange={(p) => setPage(p)}
          onLimitChange={(l) => {
            setLimit(l);
            setPage(1);
          }}
          pageSizeOptions={[6, 10, 20, 50]}
        />
      )}

      {/* ========================================================================= */}
      {/* Delivery Details Modal */}
      {/* ========================================================================= */}
      {selectedLogForDetails && (
        <Modal
          isOpen={Boolean(selectedLogForDetails)}
          onClose={() => setSelectedLogForDetails(null)}
          title={`Message Details: ${selectedLogForDetails.recipientPhone}`}
        >
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "14px",
              fontSize: "13px",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <span style={{ fontWeight: 600 }}>Delivery Status:</span>
              {renderStatusBadge(selectedLogForDetails)}
            </div>

            <div
              style={{
                background: "var(--bg-hover)",
                padding: "12px",
                borderRadius: "8px",
              }}
            >
              <div>
                <strong>Meta Template:</strong>{" "}
                {selectedLogForDetails.templateName}
              </div>
              <div style={{ marginTop: "4px" }}>
                <strong>Application:</strong>{" "}
                {getAppDisplayName(selectedLogForDetails.applicationId)}
              </div>
              {selectedLogForDetails.wamid && (
                <div
                  style={{
                    marginTop: "4px",
                    wordBreak: "break-all",
                    fontSize: "11px",
                    fontFamily: "monospace",
                  }}
                >
                  <strong>WAMID:</strong> {selectedLogForDetails.wamid}
                </div>
              )}
            </div>

            {/* Delivery Timeline */}
            <div>
              <div style={{ fontWeight: 700, marginBottom: "8px" }}>
                Delivery Timeline:
              </div>
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "8px",
                  paddingLeft: "8px",
                  borderLeft: "2px solid var(--border)",
                }}
              >
                <div>
                  <strong>Created / Queued:</strong>{" "}
                  {new Date(selectedLogForDetails.createdAt).toLocaleString()}
                </div>
                {selectedLogForDetails.sentAt && (
                  <div>
                    <strong>Sent (Accepted by Meta):</strong>{" "}
                    {new Date(selectedLogForDetails.sentAt).toLocaleString()}
                  </div>
                )}
                {selectedLogForDetails.deliveredAt && (
                  <div style={{ color: "#06b6d4" }}>
                    <strong>Delivered to Device:</strong>{" "}
                    {new Date(
                      selectedLogForDetails.deliveredAt,
                    ).toLocaleString()}
                  </div>
                )}
                {selectedLogForDetails.readAt && (
                  <div style={{ color: "#10b981" }}>
                    <strong>Read / Seen by Recipient:</strong>{" "}
                    {new Date(selectedLogForDetails.readAt).toLocaleString()}
                  </div>
                )}
                {selectedLogForDetails.failedAt && (
                  <div style={{ color: "#ef4444" }}>
                    <strong>Failed:</strong>{" "}
                    {new Date(selectedLogForDetails.failedAt).toLocaleString()}
                    <div
                      style={{
                        fontSize: "12px",
                        color: "var(--danger)",
                        marginTop: "2px",
                      }}
                    >
                      Reason: {selectedLogForDetails.failureReason}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Failure Reason & Retry */}
            {selectedLogForDetails.status === "FAILED" && (
              <div style={{ marginTop: "8px" }}>
                <Button
                  variant="primary"
                  icon={<RotateCw size={14} />}
                  onClick={() => {
                    handleRetrySingle(selectedLogForDetails);
                    setSelectedLogForDetails(null);
                  }}
                  style={{ width: "100%" }}
                >
                  Retry Dispatch Now
                </Button>
              </div>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
};
