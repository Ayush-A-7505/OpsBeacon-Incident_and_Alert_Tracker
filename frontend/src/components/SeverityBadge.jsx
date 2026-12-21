import { SEVERITY_LABELS } from "../constants/incident.js";

export function SeverityBadge({ severity }) {
  return (
    <span className={`badge badge-${severity}`}>
      {SEVERITY_LABELS[severity] || severity}
    </span>
  );
}
