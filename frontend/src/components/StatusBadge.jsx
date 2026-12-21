import { STATUS_LABELS } from "../constants/incident.js";

const STATUS_CLASS = {
  open: "badge-high",
  acknowledged: "badge-medium",
  resolved: "badge-success",
};

export function StatusBadge({ status }) {
  return (
    <span className={`badge ${STATUS_CLASS[status] || "badge-neutral"}`}>
      {STATUS_LABELS[status] || status}
    </span>
  );
}
