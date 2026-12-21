import { useState } from "react";
import { X } from "lucide-react";

export function ResolveModal({
  incidentTitle,
  operatorName = "Operator",
  loading,
  error,
  fieldErrors = {},
  onSubmit,
  onClose,
}) {
  const [actor, setActor] = useState(operatorName);
  const [rootCause, setRootCause] = useState("");
  const [resolutionSummary, setResolutionSummary] = useState("");

  function handleSubmit(e) {
    e.preventDefault();
    onSubmit({ actor, rootCause, resolutionSummary });
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="modal-header">
          <h2 className="modal-title">Resolve Incident &amp; Post-Mortem</h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            <X size={17} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            <div style={{ fontSize: "0.86rem", color: "var(--text-secondary)" }}>
              Resolving <strong>{incidentTitle}</strong>. Capture a brief root cause and fix summary so the team learns from it.
            </div>

            {error ? <div className="alert-banner alert-error">{error}</div> : null}

            <div className="form-field">
              <label className="form-label" htmlFor="resolve-actor">Resolved by</label>
              <input
                id="resolve-actor"
                className="input"
                value={actor}
                onChange={(e) => setActor(e.target.value)}
                placeholder="Your name"
              />
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="resolve-rootcause">Root cause *</label>
              <textarea
                id="resolve-rootcause"
                className="textarea"
                required
                value={rootCause}
                onChange={(e) => setRootCause(e.target.value)}
                placeholder="e.g., Connection pool exhausted by unindexed reporting query."
              />
              {fieldErrors.rootCause ? (
                <span className="field-error">{fieldErrors.rootCause}</span>
              ) : null}
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="resolve-summary">Resolution summary *</label>
              <textarea
                id="resolve-summary"
                className="textarea"
                required
                value={resolutionSummary}
                onChange={(e) => setResolutionSummary(e.target.value)}
                placeholder="e.g., Added compound index, restarted workers, verified p95 latency recovered."
              />
              {fieldErrors.resolutionSummary ? (
                <span className="field-error">{fieldErrors.resolutionSummary}</span>
              ) : null}
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={loading}>
              Cancel
            </button>
            <button type="submit" className="btn btn-success" disabled={loading}>
              {loading ? "Resolving..." : "Mark as Resolved"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
