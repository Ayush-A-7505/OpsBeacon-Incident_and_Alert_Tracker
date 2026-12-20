import {
  ALLOWED_TRANSITIONS,
  SEVERITY_RANK,
  SLA_MINUTES_BY_SEVERITY,
} from "../constants/incident.js";
import { Incident } from "../models/Incident.js";
import { ApiError } from "../utils/ApiError.js";

function roundOneDecimal(value) {
  return Math.round(value * 10) / 10;
}

export function minutesBetween(startDate, endDate) {
  const diffMs = Math.max(0, new Date(endDate).getTime() - new Date(startDate).getTime());
  return roundOneDecimal(diffMs / 60000);
}

// Deterministic fingerprint so repeated active alerts get grouped instead of duplicating
export function buildFingerprint({ service, title, alertKey }) {
  if (alertKey && alertKey.trim()) {
    return `key::${alertKey.trim().toLowerCase()}`;
  }
  const normalizedService = service.trim().toLowerCase().replace(/\s+/g, "-");
  const normalizedTitle = title.trim().toLowerCase().replace(/\s+/g, " ");
  return `${normalizedService}::${normalizedTitle}`;
}

export function getSlaDueDate(severity, fromDate = new Date()) {
  const targetMinutes = SLA_MINUTES_BY_SEVERITY[severity] || 120;
  return {
    slaTargetMinutes: targetMinutes,
    slaDueAt: new Date(new Date(fromDate).getTime() + targetMinutes * 60000),
  };
}

/**
 * Ingests a manual incident or incoming webhook alert.
 * If an active (open/acknowledged) incident shares the same fingerprint,
 * groups the alert by incrementing occurrenceCount instead of creating noise.
 */
export async function ingestAlert(payload, source = "manual") {
  const now = new Date();
  const fingerprint = buildFingerprint(payload);
  const actor =
    source === "webhook"
      ? `webhook:${payload.reporter || "monitoring"}`
      : payload.reporter || "Manual User";

  const existing = await Incident.findOne({
    fingerprint,
    status: { $in: ["open", "acknowledged"] },
  });

  if (existing) {
    existing.occurrenceCount += 1;
    existing.lastSeenAt = now;

    // Auto-escalate severity if the duplicate alert is more severe
    const incomingRank = SEVERITY_RANK[payload.severity];
    const currentRank = SEVERITY_RANK[existing.severity];
    if (incomingRank > currentRank) {
      const previousSeverity = existing.severity;
      existing.severity = payload.severity;
      const { slaTargetMinutes, slaDueAt } = getSlaDueDate(
        payload.severity,
        existing.createdAt
      );
      existing.slaTargetMinutes = slaTargetMinutes;
      existing.slaDueAt = slaDueAt;
      existing.timeline.push({
        type: "severity_changed",
        message: `Severity escalated from ${previousSeverity} to ${payload.severity} by incoming alert.`,
        actor,
        createdAt: now,
      });
    }

    existing.timeline.push({
      type: "deduplicated",
      message: `Duplicate ${source} alert grouped (occurrence #${existing.occurrenceCount}).`,
      actor,
      createdAt: now,
    });

    await existing.save();
    return { incident: existing, deduplicated: true };
  }

  const { slaTargetMinutes, slaDueAt } = getSlaDueDate(payload.severity, now);

  const incident = await Incident.create({
    title: payload.title,
    description: payload.description,
    service: payload.service,
    environment: payload.environment,
    severity: payload.severity,
    status: "open",
    source,
    reporter: payload.reporter,
    assignee: payload.assignee || "",
    alertKey: payload.alertKey || "",
    fingerprint,
    occurrenceCount: 1,
    firstSeenAt: now,
    lastSeenAt: now,
    slaTargetMinutes,
    slaDueAt,
    slaBreached: false,
    tags: payload.tags || [],
    timeline: [
      {
        type: "created",
        message:
          source === "webhook"
            ? `Incident created from webhook alert (${payload.severity}).`
            : `Incident created manually (${payload.severity}).`,
        actor,
        createdAt: now,
      },
    ],
  });

  return { incident, deduplicated: false };
}

/**
 * Updates editable incident metadata and logs audit trail entries
 * whenever severity or assignee changes.
 */
export async function updateIncidentMetadata(id, updates) {
  const incident = await Incident.findById(id);
  if (!incident) {
    throw new ApiError(404, "INCIDENT_NOT_FOUND", "Incident not found.");
  }

  const actor = updates.actor || "Operator";
  const now = new Date();

  if (updates.severity && updates.severity !== incident.severity) {
    const oldSeverity = incident.severity;
    incident.severity = updates.severity;
    const { slaTargetMinutes, slaDueAt } = getSlaDueDate(
      updates.severity,
      incident.createdAt
    );
    incident.slaTargetMinutes = slaTargetMinutes;
    incident.slaDueAt = slaDueAt;
    incident.timeline.push({
      type: "severity_changed",
      message: `Severity changed from ${oldSeverity} to ${updates.severity}.`,
      actor,
      createdAt: now,
    });
  }

  if (typeof updates.assignee === "string" && updates.assignee !== incident.assignee) {
    const oldAssignee = incident.assignee || "Unassigned";
    const newAssignee = updates.assignee || "Unassigned";
    incident.assignee = updates.assignee;
    incident.timeline.push({
      type: "assignee_changed",
      message: `Assignee changed from ${oldAssignee} to ${newAssignee}.`,
      actor,
      createdAt: now,
    });
  }

  if (updates.title !== undefined) incident.title = updates.title;
  if (updates.description !== undefined) incident.description = updates.description;
  if (updates.service !== undefined) incident.service = updates.service;
  if (updates.environment !== undefined) incident.environment = updates.environment;
  if (updates.tags !== undefined) incident.tags = updates.tags;

  await incident.save();
  return incident;
}

/**
 * Enforces the incident lifecycle state machine and computes MTTA / MTTR / SLA state.
 */
export async function transitionIncidentStatus(id, payload) {
  const incident = await Incident.findById(id);
  if (!incident) {
    throw new ApiError(404, "INCIDENT_NOT_FOUND", "Incident not found.");
  }

  const currentStatus = incident.status;
  const nextStatus = payload.status;
  const allowed = ALLOWED_TRANSITIONS[currentStatus] || [];

  if (!allowed.includes(nextStatus)) {
    throw new ApiError(
      400,
      "INVALID_TRANSITION",
      `Cannot move incident from '${currentStatus}' to '${nextStatus}'.`
    );
  }

  const now = new Date();
  const actor = payload.actor || "Operator";

  if (typeof payload.assignee === "string" && payload.assignee.trim()) {
    incident.assignee = payload.assignee.trim();
  }

  if (nextStatus === "acknowledged") {
    incident.status = "acknowledged";
    if (!incident.acknowledgedAt) {
      incident.acknowledgedAt = now;
      incident.mttaMinutes = minutesBetween(incident.createdAt, now);
      incident.slaBreached = now > incident.slaDueAt;
    }
    const suffix = payload.note ? ` — ${payload.note}` : "";
    incident.timeline.push({
      type: "status_changed",
      message: `Incident acknowledged (MTTA: ${incident.mttaMinutes} min)${suffix}`,
      actor,
      createdAt: now,
    });
  } else if (nextStatus === "resolved") {
    incident.status = "resolved";
    if (!incident.acknowledgedAt) {
      incident.acknowledgedAt = now;
      incident.mttaMinutes = minutesBetween(incident.createdAt, now);
      incident.slaBreached = now > incident.slaDueAt;
    }
    incident.resolvedAt = now;
    incident.mttrMinutes = minutesBetween(incident.createdAt, now);
    incident.rootCause = payload.rootCause.trim();
    incident.resolutionSummary = payload.resolutionSummary.trim();
    incident.timeline.push({
      type: "resolved",
      message: `Incident resolved (MTTR: ${incident.mttrMinutes} min). Root cause: ${incident.rootCause}`,
      actor,
      createdAt: now,
    });
  } else if (nextStatus === "open") {
    // Reopen flow from resolved
    incident.status = "open";
    incident.resolvedAt = null;
    incident.mttrMinutes = null;
    const { slaDueAt } = getSlaDueDate(incident.severity, now);
    incident.slaDueAt = slaDueAt;
    incident.slaBreached = false;
    const reason = payload.note ? `: ${payload.note}` : ".";
    incident.timeline.push({
      type: "reopened",
      message: `Incident reopened${reason}`,
      actor,
      createdAt: now,
    });
  }

  await incident.save();
  return incident;
}

export async function addIncidentComment(id, { actor, message }) {
  const incident = await Incident.findById(id);
  if (!incident) {
    throw new ApiError(404, "INCIDENT_NOT_FOUND", "Incident not found.");
  }

  incident.timeline.push({
    type: "comment",
    actor: actor || "Operator",
    message,
    createdAt: new Date(),
  });

  await incident.save();
  return incident;
}
