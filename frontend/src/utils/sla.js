// Computes the live SLA status badge from an incident's timestamps
export function getSlaInfo(incident) {
  const dueAtMs = new Date(incident.slaDueAt).getTime();
  const targetMs = (incident.slaTargetMinutes || 120) * 60000;

  // Already acknowledged or resolved: evaluate actual response against SLA
  if (incident.acknowledgedAt || incident.resolvedAt) {
    const respondedAtMs = new Date(
      incident.acknowledgedAt || incident.resolvedAt
    ).getTime();
    if (respondedAtMs <= dueAtMs) {
      return { state: "met", label: "SLA Met", tone: "success" };
    }
    return { state: "missed", label: "SLA Missed", tone: "critical" };
  }

  // Still open: evaluate remaining countdown against now
  const remainingMs = dueAtMs - Date.now();
  if (remainingMs <= 0) {
    const overdueMins = Math.max(1, Math.round(Math.abs(remainingMs) / 60000));
    return {
      state: "breached",
      label: `Breached (${overdueMins}m)`,
      tone: "critical",
    };
  }

  const remainingMins = Math.ceil(remainingMs / 60000);
  if (remainingMs <= targetMs * 0.25) {
    return {
      state: "at_risk",
      label: `At Risk (${remainingMins}m left)`,
      tone: "high",
    };
  }

  const label =
    remainingMins >= 60
      ? `SLA ${Math.floor(remainingMins / 60)}h ${remainingMins % 60}m`
      : `SLA ${remainingMins}m`;

  return { state: "within_sla", label, tone: "success" };
}
