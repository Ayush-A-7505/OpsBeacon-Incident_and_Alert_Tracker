import { useState } from "react";
import { ArrowRight, Send, X } from "lucide-react";
import { Link } from "react-router-dom";
import { SAMPLE_ALERT_PRESETS } from "../constants/incident.js";
import { extractApiError, sendWebhookAlert } from "../services/api.js";

export function SimulateAlertModal({ onAlertSent, onClose }) {
  const [selectedId, setSelectedId] = useState(SAMPLE_ALERT_PRESETS[0].id);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [response, setResponse] = useState(null);

  const selected =
    SAMPLE_ALERT_PRESETS.find((p) => p.id === selectedId) || SAMPLE_ALERT_PRESETS[0];

  async function handleSend() {
    setLoading(true);
    setError("");
    try {
      const result = await sendWebhookAlert(selected.payload);
      setResponse(result);
      onAlertSent(result);
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" style={{ maxWidth: 620 }} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="modal-header">
          <h2 className="modal-title">Simulate Webhook Alert</h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            <X size={17} />
          </button>
        </div>

        <div className="modal-body">
          <p style={{ margin: 0, fontSize: "0.87rem", color: "var(--text-secondary)" }}>
            Send a realistic monitoring payload to <code className="mono">POST /api/alerts/webhook</code>. Fire the same preset twice to watch OpsBeacon deduplicate and increment the occurrence count.
          </p>

          <div className="preset-row">
            {SAMPLE_ALERT_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className={`btn btn-sm ${
                  selectedId === preset.id ? "btn-primary" : "btn-secondary"
                }`}
                onClick={() => {
                  setSelectedId(preset.id);
                  setResponse(null);
                  setError("");
                }}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <pre className="code-preview">{JSON.stringify(selected.payload, null, 2)}</pre>

          {error ? <div className="alert-banner alert-error">{error}</div> : null}

          {response ? (
            <div
              className={`alert-banner ${
                response.deduplicated ? "alert-dedup" : "alert-success"
              }`}
              style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}
            >
              <div>
                <strong>{response.deduplicated ? "Deduplicated (200 OK)" : "Created (201 Created)"}:</strong>{" "}
                {response.message}
              </div>
              <Link
                to={`/incidents/${response.data._id}`}
                className="btn btn-secondary btn-sm"
                onClick={onClose}
              >
                Open Incident <ArrowRight size={14} />
              </Link>
            </div>
          ) : null}
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Close
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleSend}
            disabled={loading}
          >
            <Send size={15} />
            {loading ? "Sending..." : "Send Webhook Alert"}
          </button>
        </div>
      </div>
    </div>
  );
}
