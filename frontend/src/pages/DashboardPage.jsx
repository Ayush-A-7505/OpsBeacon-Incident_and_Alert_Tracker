import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  Flame,
  Layers,
  RefreshCw,
  ShieldAlert,
  Webhook,
} from "lucide-react";
import { Link } from "react-router-dom";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { DedupBadge } from "../components/DedupBadge.jsx";
import { EmptyState } from "../components/EmptyState.jsx";
import { SeverityBadge } from "../components/SeverityBadge.jsx";
import { SlaBadge } from "../components/SlaBadge.jsx";
import { StatCard } from "../components/StatCard.jsx";
import { StatusBadge } from "../components/StatusBadge.jsx";
import { SEVERITY_CHART_COLORS, SEVERITY_LABELS } from "../constants/incident.js";
import { extractApiError, fetchStatsSummary } from "../services/api.js";
import { formatMinutes } from "../utils/format.js";

export function DashboardPage({ refreshKey, onOpenSimulate }) {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState(null);

  const loadStats = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await fetchStatsSummary();
      setStats(data);
      setLastUpdated(new Date());
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStats();
  }, [loadStats, refreshKey]);

  const severityChartData = (stats?.bySeverity || []).map((item) => ({
    name: SEVERITY_LABELS[item.severity] || item.severity,
    severity: item.severity,
    count: item.count,
  }));

  const serviceChartData = stats?.byService || [];
  const kpis = stats?.kpis;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Operations Dashboard</h1>
          <p className="page-subtitle">
            Live incident health, SLA compliance, and alert deduplication metrics.
          </p>
        </div>
        <div className="header-actions">
          {lastUpdated ? (
            <span style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
              Updated {lastUpdated.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
            </span>
          ) : null}
          <button type="button" className="btn btn-secondary" onClick={loadStats} disabled={loading}>
            <RefreshCw size={15} />
            Refresh
          </button>
        </div>
      </div>

      {error ? (
        <div className="card card-pad">
          <EmptyState
            icon={AlertTriangle}
            title="Could not load dashboard metrics"
            message={error}
            action={
              <button type="button" className="btn btn-primary" onClick={loadStats}>
                Retry
              </button>
            }
          />
        </div>
      ) : loading && !stats ? (
        <div className="card card-pad">
          <div className="empty-state">
            <div className="spinner" />
            <p>Loading metrics from MongoDB...</p>
          </div>
        </div>
      ) : (
        <>
          <section className="kpi-grid">
            <StatCard
              label="Open Incidents"
              value={kpis.openCount}
              subtext={`${kpis.acknowledgedCount} acknowledged · ${kpis.resolvedCount} resolved`}
              icon={AlertTriangle}
              tone={kpis.openCount > 0 ? "high" : "success"}
            />
            <StatCard
              label="Critical Active"
              value={kpis.criticalActiveCount}
              subtext="15 min acknowledge SLA"
              icon={Flame}
              tone={kpis.criticalActiveCount > 0 ? "critical" : "success"}
            />
            <StatCard
              label="SLA Breached"
              value={kpis.slaBreachedCount}
              subtext="Unacknowledged past target"
              icon={ShieldAlert}
              tone={kpis.slaBreachedCount > 0 ? "critical" : "success"}
            />
            <StatCard
              label="Avg MTTA / MTTR"
              value={formatMinutes(kpis.avgMttaMinutes)}
              subtext={`Resolve avg: ${formatMinutes(kpis.avgMttrMinutes)}`}
              icon={Clock}
              tone="accent"
            />
            <StatCard
              label="Duplicates Suppressed"
              value={kpis.duplicatesSuppressed}
              subtext={`Across ${kpis.totalIncidents} total incidents`}
              icon={Layers}
              tone="accent"
            />
          </section>

          <section className="charts-grid">
            <div className="card card-pad">
              <div className="card-header">
                <div>
                  <h2 className="card-title">Incidents by Severity</h2>
                  <div className="card-subtitle">Distribution across all recorded incidents</div>
                </div>
              </div>
              <div className="chart-wrap">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={severityChartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 12, fill: "#475569" }} axisLine={false} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: "#64748b" }} axisLine={false} tickLine={false} />
                    <Tooltip
                      cursor={{ fill: "#f1f5f9" }}
                      contentStyle={{ borderRadius: 8, border: "1px solid #e2e8f0", fontSize: 13 }}
                    />
                    <Bar dataKey="count" radius={[6, 6, 0, 0]} maxBarSize={54}>
                      {severityChartData.map((entry) => (
                        <Cell
                          key={entry.severity}
                          fill={SEVERITY_CHART_COLORS[entry.severity] || "#2563eb"}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="card card-pad">
              <div className="card-header">
                <div>
                  <h2 className="card-title">Incidents by Service</h2>
                  <div className="card-subtitle">Active vs. total alerts per service</div>
                </div>
              </div>
              <div className="chart-wrap">
                {serviceChartData.length === 0 ? (
                  <EmptyState title="No service data yet" message="Create or simulate an alert to populate this chart." />
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={serviceChartData}
                      layout="vertical"
                      margin={{ top: 4, right: 18, left: 20, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                      <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12, fill: "#64748b" }} axisLine={false} tickLine={false} />
                      <YAxis
                        dataKey="service"
                        type="category"
                        width={120}
                        tick={{ fontSize: 11.5, fill: "#334155", fontFamily: "JetBrains Mono, monospace" }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        cursor={{ fill: "#f1f5f9" }}
                        contentStyle={{ borderRadius: 8, border: "1px solid #e2e8f0", fontSize: 13 }}
                      />
                      <Bar dataKey="total" name="Total" fill="#cbd5e1" radius={[0, 4, 4, 0]} barSize={14} />
                      <Bar dataKey="active" name="Active" fill="#2563eb" radius={[0, 4, 4, 0]} barSize={14} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>
          </section>

          <section className="card card-pad">
            <div className="card-header">
              <div>
                <h2 className="card-title">Attention Required</h2>
                <div className="card-subtitle">Active critical or SLA-breached incidents</div>
              </div>
              <Link to="/incidents?status=active" className="btn btn-ghost btn-sm">
                View all active <ArrowRight size={14} />
              </Link>
            </div>

            {stats.urgentQueue.length === 0 ? (
              <EmptyState
                title="All clear!"
                message="No active critical or SLA-breached incidents right now."
              />
            ) : (
              <div className="queue-list">
                {stats.urgentQueue.map((inc) => (
                  <div key={inc._id} className="queue-item">
                    <div style={{ minWidth: 0 }}>
                      <Link to={`/incidents/${inc._id}`} className="incident-link">
                        {inc.title}
                      </Link>
                      <div className="incident-meta">
                        <span className="mono">{inc.service}</span>
                        <span>&middot;</span>
                        <span>{inc.environment}</span>
                        {inc.assignee ? (
                          <>
                            <span>&middot;</span>
                            <span>Owner: {inc.assignee}</span>
                          </>
                        ) : null}
                      </div>
                    </div>
                    <div className="queue-badges">
                      <DedupBadge count={inc.occurrenceCount} />
                      <SeverityBadge severity={inc.severity} />
                      <StatusBadge status={inc.status} />
                      <SlaBadge incident={inc} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <div className="callout">
            <div>
              <strong style={{ fontSize: "0.92rem" }}>Try Alert Deduplication Live</strong>
              <div style={{ fontSize: "0.82rem", color: "var(--text-secondary)", marginTop: 2 }}>
                Send the same monitoring webhook payload twice and watch OpsBeacon group duplicates instead of creating alert noise.
              </div>
            </div>
            <button type="button" className="btn btn-primary" onClick={onOpenSimulate}>
              <Webhook size={15} />
              Simulate Webhook Alert
            </button>
          </div>
        </>
      )}
    </div>
  );
}
