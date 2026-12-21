import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Pencil,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ConfirmModal } from "../components/ConfirmModal.jsx";
import { DedupBadge } from "../components/DedupBadge.jsx";
import { EmptyState } from "../components/EmptyState.jsx";
import { IncidentModal } from "../components/IncidentModal.jsx";
import { ResolveModal } from "../components/ResolveModal.jsx";
import { SeverityBadge } from "../components/SeverityBadge.jsx";
import { SlaBadge } from "../components/SlaBadge.jsx";
import { StatusBadge } from "../components/StatusBadge.jsx";
import { Timeline } from "../components/Timeline.jsx";
import {
  addComment,
  deleteIncident,
  extractApiError,
  fetchIncidentById,
  transitionIncidentStatus,
} from "../services/api.js";
import { formatDateTime, formatMinutes } from "../utils/format.js";

export function IncidentDetailPage({
  operatorName = "Operator",
  onOperatorChange,
  notify,
  onDataChanged,
}) {
  const { id } = useParams();
  const navigate = useNavigate();

  const [incident, setIncident] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionLoading, setActionLoading] = useState(false);

  const [showEdit, setShowEdit] = useState(false);
  const [showResolve, setShowResolve] = useState(false);
  const [resolveError, setResolveError] = useState("");
  const [resolveFieldErrors, setResolveFieldErrors] = useState({});
  const [showDelete, setShowDelete] = useState(false);

  const loadIncident = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await fetchIncidentById(id);
      setIncident(data);
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadIncident();
  }, [loadIncident]);

  const currentActor = operatorName.trim() || "Operator";

  async function handleAcknowledge() {
    setActionLoading(true);
    try {
      const res = await transitionIncidentStatus(id, {
        status: "acknowledged",
        actor: currentActor,
      });
      setIncident(res.data);
      notify(`Incident acknowledged by ${currentActor}.`, "success");
      onDataChanged();
    } catch (err) {
      notify(extractApiError(err).message, "error");
    } finally {
      setActionLoading(false);
    }
  }

  async function handleResolveSubmit({ actor, rootCause, resolutionSummary }) {
    const resolvedActor = actor.trim() || currentActor;
    onOperatorChange?.(resolvedActor);
    setActionLoading(true);
    setResolveError("");
    setResolveFieldErrors({});
    try {
      const res = await transitionIncidentStatus(id, {
        status: "resolved",
        actor: resolvedActor,
        rootCause,
        resolutionSummary,
      });
      setIncident(res.data);
      setShowResolve(false);
      notify("Incident resolved and post-mortem saved.", "success");
      onDataChanged();
    } catch (err) {
      const parsed = extractApiError(err);
      setResolveError(parsed.message);
      setResolveFieldErrors(parsed.fieldErrors);
    } finally {
      setActionLoading(false);
    }
  }

  async function handleReopen() {
    setActionLoading(true);
    try {
      const res = await transitionIncidentStatus(id, {
        status: "open",
        actor: currentActor,
        note: "Reopened from incident detail console.",
      });
      setIncident(res.data);
      notify(`Incident reopened by ${currentActor}.`, "success");
      onDataChanged();
    } catch (err) {
      notify(extractApiError(err).message, "error");
    } finally {
      setActionLoading(false);
    }
  }

  async function handleAddComment(payload) {
    if (payload.actor?.trim()) {
      onOperatorChange?.(payload.actor.trim());
    }
    setActionLoading(true);
    try {
      const res = await addComment(id, payload);
      setIncident(res.data);
      notify("Investigation note added.", "success");
      return true;
    } catch (err) {
      notify(extractApiError(err).message, "error");
      return false;
    } finally {
      setActionLoading(false);
    }
  }

  async function handleDelete() {
    setActionLoading(true);
    try {
      await deleteIncident(id);
      notify("Incident deleted.", "success");
      onDataChanged();
      navigate("/incidents");
    } catch (err) {
      notify(extractApiError(err).message, "error");
      setActionLoading(false);
    }
  }

  if (loading) {
    return (
      <div className="card card-pad">
        <div className="empty-state">
          <div className="spinner" />
          <p>Loading incident details...</p>
        </div>
      </div>
    );
  }

  if (error || !incident) {
    return (
      <div className="card card-pad">
        <EmptyState
          icon={AlertTriangle}
          title="Incident unavailable"
          message={error || "The requested incident could not be found."}
          action={
            <Link to="/incidents" className="btn btn-primary">
              Back to Incidents
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div>
      <Link
        to="/incidents"
        className="btn btn-ghost btn-sm"
        style={{ marginBottom: 14, paddingLeft: 4 }}
      >
        <ArrowLeft size={15} /> Back to Incidents
      </Link>

      <div className="page-header" style={{ marginBottom: 18 }}>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div className="detail-badges">
            <SeverityBadge severity={incident.severity} />
            <StatusBadge status={incident.status} />
            <SlaBadge incident={incident} />
            <DedupBadge count={incident.occurrenceCount} />
          </div>
          <h1 className="page-title" style={{ fontSize: "1.4rem" }}>
            {incident.title}
          </h1>
          <p className="page-subtitle mono" style={{ fontSize: "0.8rem" }}>
            {incident.service} &middot; {incident.environment} &middot; source: {incident.source}
          </p>
        </div>

        <div className="header-actions">
          {incident.status === "open" ? (
            <button
              type="button"
              className="btn btn-secondary"
              disabled={actionLoading}
              onClick={handleAcknowledge}
            >
              <CheckCircle2 size={15} />
              Acknowledge
            </button>
          ) : null}

          {incident.status !== "resolved" ? (
            <button
              type="button"
              className="btn btn-success"
              disabled={actionLoading}
              onClick={() => {
                setResolveError("");
                setResolveFieldErrors({});
                setShowResolve(true);
              }}
            >
              Resolve
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-secondary"
              disabled={actionLoading}
              onClick={handleReopen}
            >
              <RotateCcw size={15} />
              Reopen
            </button>
          )}

          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setShowEdit(true)}
            disabled={actionLoading}
          >
            <Pencil size={15} />
            Edit
          </button>

          <button
            type="button"
            className="btn btn-danger"
            onClick={() => setShowDelete(true)}
            disabled={actionLoading}
            aria-label="Delete incident"
          >
            <Trash2 size={15} />
          </button>
        </div>
      </div>

      <section className="detail-metrics">
        <div className="metric-box">
          <div className="metric-label">Ack SLA Target</div>
          <div className="metric-value">{formatMinutes(incident.slaTargetMinutes)}</div>
        </div>
        <div className="metric-box">
          <div className="metric-label">MTTA (Response)</div>
          <div className="metric-value">{formatMinutes(incident.mttaMinutes)}</div>
        </div>
        <div className="metric-box">
          <div className="metric-label">MTTR (Resolve)</div>
          <div className="metric-value">{formatMinutes(incident.mttrMinutes)}</div>
        </div>
        <div className="metric-box">
          <div className="metric-label">Grouped Alerts</div>
          <div className="metric-value">{incident.occurrenceCount}</div>
        </div>
      </section>

      <div className="detail-grid">
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          {incident.status === "resolved" && incident.rootCause ? (
            <div className="postmortem-card">
              <div style={{ fontWeight: 700, color: "#065f46", marginBottom: 8, fontSize: "0.92rem" }}>
                Post-Mortem Summary
              </div>
              <div style={{ marginBottom: 8, fontSize: "0.87rem" }}>
                <strong>Root Cause:</strong> {incident.rootCause}
              </div>
              <div style={{ fontSize: "0.87rem" }}>
                <strong>Resolution:</strong> {incident.resolutionSummary}
              </div>
            </div>
          ) : null}

          <div className="card card-pad">
            <h3 className="card-title" style={{ marginBottom: 8 }}>Description</h3>
            <p style={{ margin: 0, color: "var(--text-secondary)", fontSize: "0.9rem", whiteSpace: "pre-wrap" }}>
              {incident.description}
            </p>
            {incident.tags?.length ? (
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 14 }}>
                {incident.tags.map((tag) => (
                  <span key={tag} className="badge badge-neutral mono">
                    #{tag}
                  </span>
                ))}
              </div>
            ) : null}
          </div>

          <Timeline
            entries={incident.timeline || []}
            operatorName={operatorName}
            onAddComment={handleAddComment}
            submitting={actionLoading}
          />
        </div>

        <aside className="card card-pad">
          <h3 className="card-title" style={{ marginBottom: 14 }}>Metadata &amp; Deduplication</h3>
          <div className="kv-list">
            <div className="kv-row">
              <span className="kv-key">Assignee</span>
              <span className="kv-val">{incident.assignee || "Unassigned"}</span>
            </div>
            <div className="kv-row">
              <span className="kv-key">Reporter</span>
              <span className="kv-val">{incident.reporter || "System"}</span>
            </div>
            <div className="kv-row">
              <span className="kv-key">Fingerprint</span>
              <span className="kv-val mono" style={{ fontSize: "0.75rem" }}>
                {incident.fingerprint}
              </span>
            </div>
            {incident.alertKey ? (
              <div className="kv-row">
                <span className="kv-key">Alert Key</span>
                <span className="kv-val mono" style={{ fontSize: "0.78rem" }}>
                  {incident.alertKey}
                </span>
              </div>
            ) : null}
            <div className="kv-row">
              <span className="kv-key">First Seen</span>
              <span className="kv-val">{formatDateTime(incident.firstSeenAt)}</span>
            </div>
            <div className="kv-row">
              <span className="kv-key">Last Seen</span>
              <span className="kv-val">{formatDateTime(incident.lastSeenAt)}</span>
            </div>
            <div className="kv-row">
              <span className="kv-key">SLA Due</span>
              <span className="kv-val">{formatDateTime(incident.slaDueAt)}</span>
            </div>
            <div className="kv-row">
              <span className="kv-key">Acknowledged At</span>
              <span className="kv-val">{formatDateTime(incident.acknowledgedAt)}</span>
            </div>
            <div className="kv-row">
              <span className="kv-key">Resolved At</span>
              <span className="kv-val">{formatDateTime(incident.resolvedAt)}</span>
            </div>
          </div>
        </aside>
      </div>

      {showEdit ? (
        <IncidentModal
          initialData={incident}
          operatorName={operatorName}
          onClose={() => setShowEdit(false)}
          onSaved={(result) => {
            setIncident(result.data);
            setShowEdit(false);
            notify("Incident updated.", "success");
            onDataChanged();
          }}
        />
      ) : null}

      {showResolve ? (
        <ResolveModal
          incidentTitle={incident.title}
          operatorName={operatorName}
          loading={actionLoading}
          error={resolveError}
          fieldErrors={resolveFieldErrors}
          onClose={() => setShowResolve(false)}
          onSubmit={handleResolveSubmit}
        />
      ) : null}

      {showDelete ? (
        <ConfirmModal
          title="Delete Incident"
          message={`Are you sure you want to permanently delete "${incident.title}"? This action cannot be undone.`}
          confirmLabel="Delete Incident"
          loading={actionLoading}
          onClose={() => setShowDelete(false)}
          onConfirm={handleDelete}
        />
      ) : null}
    </div>
  );
}
