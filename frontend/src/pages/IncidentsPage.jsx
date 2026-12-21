import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Plus, Search, Webhook } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { DedupBadge } from "../components/DedupBadge.jsx";
import { EmptyState } from "../components/EmptyState.jsx";
import { SeverityBadge } from "../components/SeverityBadge.jsx";
import { SlaBadge } from "../components/SlaBadge.jsx";
import { StatusBadge } from "../components/StatusBadge.jsx";
import { SEVERITIES, SEVERITY_LABELS } from "../constants/incident.js";
import { extractApiError, fetchIncidents } from "../services/api.js";
import { formatRelativeTime } from "../utils/format.js";

const STATUS_TABS = [
  { value: "", label: "All" },
  { value: "active", label: "Active" },
  { value: "open", label: "Open" },
  { value: "acknowledged", label: "Acknowledged" },
  { value: "resolved", label: "Resolved" },
];

export function IncidentsPage({ refreshKey, onOpenCreate, onOpenSimulate }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const search = searchParams.get("search") || "";
  const [searchInput, setSearchInput] = useState(search);
  const [retryKey, setRetryKey] = useState(0);

  const status = searchParams.get("status") || "";
  const severity = searchParams.get("severity") || "";
  const service = searchParams.get("service") || "";
  const sort = searchParams.get("sort") || "newest";
  const page = Number(searchParams.get("page")) || 1;

  const [incidents, setIncidents] = useState([]);
  const [services, setServices] = useState([]);
  const [meta, setMeta] = useState({ total: 0, page: 1, limit: 10, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const updateParam = useCallback((key, value) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== "page") next.set("page", "1");
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);

  // Apply the search and page reset together, after the user stops typing.
  useEffect(() => {
    setSearchInput(search);
  }, [search]);

  useEffect(() => {
    const value = searchInput.trim();
    if (value === search) return;
    const timer = setTimeout(() => updateParam("search", value), 300);
    return () => clearTimeout(timer);
  }, [searchInput, search, updateParam]);

  function clearFilters() {
    setSearchInput("");
    setSearchParams({}, { replace: true });
  }

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    fetchIncidents({ search, status, severity, service, sort, page, limit: 10 })
      .then((res) => {
        if (cancelled) return;
        setIncidents(res.data);
        setMeta(res.meta);
        setServices(res.services || []);
      })
      .catch((err) => {
        if (!cancelled) setError(extractApiError(err).message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [search, status, severity, service, sort, page, refreshKey, retryKey]);

  const hasFilters = Boolean(search || status || severity || service || sort !== "newest");

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Incidents Console</h1>
          <p className="page-subtitle">
            Search, filter, group duplicates, and track SLAs across every service.
          </p>
        </div>
        <div className="header-actions">
          <button type="button" className="btn btn-secondary" onClick={onOpenSimulate}>
            <Webhook size={15} />
            Simulate Alert
          </button>
          <button type="button" className="btn btn-primary" onClick={onOpenCreate}>
            <Plus size={15} />
            New Incident
          </button>
        </div>
      </div>

      <div className="card">
        <div className="toolbar">
          <div className="toolbar-row" style={{ justifyContent: "space-between" }}>
            <div className="tabs" role="tablist" aria-label="Filter by status">
              {STATUS_TABS.map((tab) => (
                <button
                  key={tab.value || "all"}
                  type="button"
                  role="tab"
                  aria-selected={status === tab.value}
                  className={`tab-btn ${status === tab.value ? "active" : ""}`}
                  onClick={() => updateParam("status", tab.value)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            {hasFilters ? (
              <button type="button" className="btn btn-ghost btn-sm" onClick={clearFilters}>
                Clear filters
              </button>
            ) : null}
          </div>

          <div className="toolbar-row">
            <div className="search-box">
              <Search size={15} />
              <input
                className="input"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search title, service, assignee, or alert key..."
                aria-label="Search incidents"
              />
            </div>

            <select
              className="select filter-select"
              value={severity}
              onChange={(e) => updateParam("severity", e.target.value)}
              aria-label="Filter by severity"
            >
              <option value="">All severities</option>
              {SEVERITIES.map((sev) => (
                <option key={sev} value={sev}>
                  {SEVERITY_LABELS[sev]}
                </option>
              ))}
            </select>

            <select
              className="select filter-select"
              value={service}
              onChange={(e) => updateParam("service", e.target.value)}
              aria-label="Filter by service"
            >
              <option value="">All services</option>
              {services.map((svc) => (
                <option key={svc} value={svc}>
                  {svc}
                </option>
              ))}
            </select>

            <select
              className="select filter-select"
              value={sort}
              onChange={(e) => updateParam("sort", e.target.value)}
              aria-label="Sort incidents"
            >
              <option value="newest">Sort: Newest</option>
              <option value="oldest">Sort: Oldest</option>
              <option value="severity">Sort: Severity</option>
              <option value="occurrences">Sort: Most Grouped</option>
              <option value="lastSeen">Sort: Last Seen</option>
            </select>
          </div>
        </div>

        {error ? (
          <EmptyState
            icon={AlertTriangle}
            title="Failed to load incidents"
            message={error}
            action={
              <button type="button" className="btn btn-primary" onClick={() => setRetryKey((k) => k + 1)}>
                Retry
              </button>
            }
          />
        ) : loading ? (
          <div className="empty-state">
            <div className="spinner" />
            <p>Fetching incidents...</p>
          </div>
        ) : incidents.length === 0 ? (
          <EmptyState
            icon={Search}
            title="No matching incidents"
            message={
              hasFilters
                ? "Try adjusting your search or clearing active filters."
                : "Create your first incident or simulate a webhook alert to get started."
            }
            action={
              hasFilters ? (
                <button type="button" className="btn btn-secondary" onClick={clearFilters}>
                  Clear filters
                </button>
              ) : (
                <button type="button" className="btn btn-primary" onClick={onOpenCreate}>
                  New Incident
                </button>
              )
            }
          />
        ) : (
          <>
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Incident</th>
                    <th>Severity</th>
                    <th>Status</th>
                    <th>SLA</th>
                    <th>Assignee</th>
                    <th>Last Seen</th>
                  </tr>
                </thead>
                <tbody>
                  {incidents.map((inc) => (
                    <tr key={inc._id}>
                      <td style={{ minWidth: 260 }}>
                        <Link to={`/incidents/${inc._id}`} className="incident-link">
                          {inc.title}
                        </Link>
                        <div className="incident-meta">
                          <span className="mono">{inc.service}</span>
                          <span>&middot;</span>
                          <span>{inc.environment}</span>
                          {inc.source === "webhook" ? (
                            <span className="badge badge-neutral" style={{ padding: "1px 6px", fontSize: "0.68rem" }}>
                              webhook
                            </span>
                          ) : null}
                          <DedupBadge count={inc.occurrenceCount} />
                        </div>
                      </td>
                      <td>
                        <SeverityBadge severity={inc.severity} />
                      </td>
                      <td>
                        <StatusBadge status={inc.status} />
                      </td>
                      <td>
                        <SlaBadge incident={inc} />
                      </td>
                      <td style={{ color: inc.assignee ? "var(--text-primary)" : "var(--text-muted)" }}>
                        {inc.assignee || "Unassigned"}
                      </td>
                      <td style={{ color: "var(--text-muted)", whiteSpace: "nowrap" }}>
                        {formatRelativeTime(inc.lastSeenAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="pagination">
              <span>
                Showing {(meta.page - 1) * meta.limit + 1}–
                {Math.min(meta.page * meta.limit, meta.total)} of {meta.total} incident
                {meta.total === 1 ? "" : "s"}
              </span>
              <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={meta.page <= 1}
                  onClick={() => updateParam("page", String(meta.page - 1))}
                >
                  Previous
                </button>
                <span style={{ padding: "0 6px" }}>
                  Page {meta.page} / {meta.totalPages}
                </span>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={meta.page >= meta.totalPages}
                  onClick={() => updateParam("page", String(meta.page + 1))}
                >
                  Next
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
