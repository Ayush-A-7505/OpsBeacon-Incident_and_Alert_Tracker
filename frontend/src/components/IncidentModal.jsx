import { useState } from "react";
import { X } from "lucide-react";
import { ENVIRONMENTS, SEVERITIES, SEVERITY_LABELS } from "../constants/incident.js";
import { createIncident, extractApiError, updateIncident } from "../services/api.js";

export function IncidentModal({
  initialData = null,
  operatorName = "Operator",
  onSaved,
  onClose,
}) {
  const isEdit = Boolean(initialData);
  const [form, setForm] = useState({
    title: initialData?.title || "",
    description: initialData?.description || "",
    service: initialData?.service || "",
    environment: initialData?.environment || "production",
    severity: initialData?.severity || "high",
    reporter: initialData?.reporter || operatorName,
    assignee: initialData?.assignee || "",
    alertKey: initialData?.alertKey || "",
    tagsText: initialData?.tags ? initialData.tags.join(", ") : "",
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});

  function updateField(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (fieldErrors[key]) {
      setFieldErrors((prev) => ({ ...prev, [key]: undefined }));
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setLoading(true);
    setError("");
    setFieldErrors({});

    const tags = form.tagsText
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 8);

    const payload = {
      title: form.title,
      description: form.description,
      service: form.service,
      environment: form.environment,
      severity: form.severity,
      assignee: form.assignee,
      tags,
    };

    try {
      const result = isEdit
        ? await updateIncident(initialData._id, { ...payload, actor: form.reporter || "Operator" })
        : await createIncident({
            ...payload,
            reporter: form.reporter,
            alertKey: form.alertKey,
          });
      onSaved(result);
    } catch (err) {
      const parsed = extractApiError(err);
      setError(parsed.message);
      setFieldErrors(parsed.fieldErrors);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="modal-header">
          <h2 className="modal-title">{isEdit ? "Edit Incident" : "Create New Incident"}</h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            <X size={17} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            {error ? <div className="alert-banner alert-error">{error}</div> : null}

            <div className="form-field">
              <label className="form-label" htmlFor="inc-title">Title *</label>
              <input
                id="inc-title"
                className="input"
                required
                value={form.title}
                onChange={(e) => updateField("title", e.target.value)}
                placeholder="e.g., API gateway returning 502 errors"
              />
              {fieldErrors.title ? <span className="field-error">{fieldErrors.title}</span> : null}
            </div>

            <div className="form-grid">
              <div className="form-field">
                <label className="form-label" htmlFor="inc-service">Service *</label>
                <input
                  id="inc-service"
                  className="input"
                  required
                  value={form.service}
                  onChange={(e) => updateField("service", e.target.value)}
                  placeholder="e.g., payments-svc"
                />
                {fieldErrors.service ? <span className="field-error">{fieldErrors.service}</span> : null}
              </div>

              <div className="form-field">
                <label className="form-label" htmlFor="inc-severity">Severity *</label>
                <select
                  id="inc-severity"
                  className="select"
                  value={form.severity}
                  onChange={(e) => updateField("severity", e.target.value)}
                >
                  {SEVERITIES.map((sev) => (
                    <option key={sev} value={sev}>
                      {SEVERITY_LABELS[sev]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="form-grid">
              <div className="form-field">
                <label className="form-label" htmlFor="inc-env">Environment</label>
                <select
                  id="inc-env"
                  className="select"
                  value={form.environment}
                  onChange={(e) => updateField("environment", e.target.value)}
                >
                  {ENVIRONMENTS.map((env) => (
                    <option key={env} value={env}>
                      {env}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-field">
                <label className="form-label" htmlFor="inc-assignee">Assignee</label>
                <input
                  id="inc-assignee"
                  className="input"
                  value={form.assignee}
                  onChange={(e) => updateField("assignee", e.target.value)}
                  placeholder="Optional owner name"
                />
              </div>
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="inc-desc">Description *</label>
              <textarea
                id="inc-desc"
                className="textarea"
                required
                value={form.description}
                onChange={(e) => updateField("description", e.target.value)}
                placeholder="Describe symptoms, impact, and any initial observations..."
              />
              {fieldErrors.description ? (
                <span className="field-error">{fieldErrors.description}</span>
              ) : null}
            </div>

            <div className="form-grid">
              <div className="form-field">
                <label className="form-label" htmlFor="inc-tags">Tags (comma separated)</label>
                <input
                  id="inc-tags"
                  className="input"
                  value={form.tagsText}
                  onChange={(e) => updateField("tagsText", e.target.value)}
                  placeholder="timeout, database, api"
                />
              </div>

              {!isEdit ? (
                <div className="form-field">
                  <label className="form-label" htmlFor="inc-alertkey">Alert key (optional)</label>
                  <input
                    id="inc-alertkey"
                    className="input mono"
                    value={form.alertKey}
                    onChange={(e) => updateField("alertKey", e.target.value)}
                    placeholder="custom dedup key"
                  />
                </div>
              ) : (
                <div className="form-field">
                  <label className="form-label" htmlFor="inc-actor">Updated by</label>
                  <input
                    id="inc-actor"
                    className="input"
                    value={form.reporter}
                    onChange={(e) => updateField("reporter", e.target.value)}
                    placeholder="Your name"
                  />
                </div>
              )}
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={loading}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={loading}>
              {loading ? "Saving..." : isEdit ? "Save Changes" : "Create Incident"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
