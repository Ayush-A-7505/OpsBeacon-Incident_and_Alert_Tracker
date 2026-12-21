import { Clock } from "lucide-react";
import { getSlaInfo } from "../utils/sla.js";

export function SlaBadge({ incident }) {
  const info = getSlaInfo(incident);
  return (
    <span className={`badge badge-${info.tone}`} title={`SLA target: ${incident.slaTargetMinutes} min`}>
      <Clock size={12} />
      {info.label}
    </span>
  );
}
