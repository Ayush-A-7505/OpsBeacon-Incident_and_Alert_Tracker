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
 * Atomically groups an incoming alert into an existing active incident.
 * Uses $inc/$set/$push so concurrent requests never lose occurrence counts.
 */
async function groupIntoActiveIncident(fingerprint, payload, actor, source, now) {
  let updated = await Incident.findOneAndUpdate(
    {
      fingerprint,
      status: { $in: ["open", "acknowledged"] },
    },
    {
      $inc: { occurrenceCount: 1 },
      $set: { lastSeenAt: now },
      $push: {
        timeline: {
          type: "deduplicated",
          message: `Duplicate ${source} alert grouped into this incident.`,
          actor,
          createdAt: now,
        },
      },
    },
    { new: true }
  );

  if (!updated) {
    return null;
  }

  // Conditionally escalate severity only if the incoming alert is strictly higher
  const incomingRank = SEVERITY_RANK[payload.severity];
  const lowerSeverities = Object.entries(SEVERITY_RANK)
    .filter(([, rank]) => rank < incomingRank)
    .map(([sev]) => sev);

  if (lowerSeverities.length > 0 && SEVERITY_RANK[updated.severity] < incomingRank) {
    const previousSeverity = updated.severity;
    const { slaTargetMinutes, slaDueAt } = getSlaDueDate(
      payload.severity,
      updated.createdAt
    );

    const escalated = await Incident.findOneAndUpdate(
      {
        _id: updated._id,
        severity: { $in: lowerSeverities },
      },
      {
        $set: {
          severity: payload.severity,
          slaTargetMinutes,
          slaDueAt,
        },
        $push: {
          timeline: {
            type: "severity_changed",
            message: `Severity escalated from ${previousSeverity} to ${payload.severity} by incoming alert.`,
            actor,
            createdAt: now,
          },
        },
      },
      { new: true }
    );

    if (escalated) {
      updated = escalated;
    }
  }

  return updated;
}

/**
 * Ingests a manual incident or incoming webhook alert.
 * Uses an atomic findOneAndUpdate + partial unique index retry on E11000
 * so concurrent duplicate alerts stay grouped into a single active incident.
 */
export async function ingestAlert(payload, source = "manual") {
  const now = new Date();
  const fingerprint = buildFingerprint(payload);
  const actor =
    source === "webhook"
      ? `webhook:${payload.reporter || "monitoring"}`
      : payload.reporter || "Manual User";

  const existing = await groupIntoActiveIncident(
    fingerprint,
    payload,
    actor,
    source,
    now
  );
  if (existing) {
    return { incident: existing, deduplicated: true };
  }

  const { slaTargetMinutes, slaDueAt } = getSlaDueDate(payload.severity, now);

  try {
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
  } catch (err) {
    // Another concurrent request won the race to create the active incident
    if (err.code === 11000) {
      const winner = await groupIntoActiveIncident(
        fingerprint,
        payload,
        actor,
        source,
        now
      );
      if (winner) {
        return { incident: winner, deduplicated: true };
      }
    }
    throw err;
  }
}

/**
 * Updates editable incident metadata, recomputes dedup fingerprint when
 * title or service changes, and logs audit trail entries.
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

  const identityChanged =
    (updates.title !== undefined && updates.title !== incident.title) ||
    (updates.service !== undefined && updates.service !== incident.service);

  if (updates.title !== undefined) incident.title = updates.title;
  if (updates.description !== undefined) incident.description = updates.description;
  if (updates.service !== undefined) incident.service = updates.service;
  if (updates.environment !== undefined) incident.environment = updates.environment;
  if (updates.tags !== undefined) incident.tags = updates.tags;

  if (identityChanged) {
    incident.fingerprint = buildFingerprint({
      service: incident.service,
      title: incident.title,
      alertKey: incident.alertKey,
    });
  }

  try {
    await incident.save();
  } catch (err) {
    if (err.code === 11000) {
      throw new ApiError(
        409,
        "DUPLICATE_FINGERPRINT",
        "Another active incident already exists with the same service and title."
      );
    }
    throw err;
  }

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
      // Measure MTTA from the start of the current SLA window (createdAt or last reopen time)
      const windowStart = new Date(
        incident.slaDueAt.getTime() - incident.slaTargetMinutes * 60000
      );
      incident.mttaMinutes = minutesBetween(windowStart, now);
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
      const windowStart = new Date(
        incident.slaDueAt.getTime() - incident.slaTargetMinutes * 60000
      );
      incident.mttaMinutes = minutesBetween(windowStart, now);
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
    // Reopen flow from resolved: reset ack/resolve timestamps and start a fresh SLA window
    incident.status = "open";
    incident.acknowledgedAt = null;
    incident.mttaMinutes = null;
    incident.resolvedAt = null;
    incident.mttrMinutes = null;
    const { slaTargetMinutes, slaDueAt } = getSlaDueDate(incident.severity, now);
    incident.slaTargetMinutes = slaTargetMinutes;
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

  try {
    await incident.save();
  } catch (err) {
    if (err.code === 11000) {
      throw new ApiError(
        409,
        "DUPLICATE_FINGERPRINT",
        "Cannot move this incident to active status because another active incident already shares the same fingerprint."
      );
    }
    throw err;
  }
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

  try {
    await incident.save();
  } catch (err) {
    if (err.code === 11000) {
      throw new ApiError(
        409,
        "DUPLICATE_FINGERPRINT",
        "Cannot move this incident to active status because another active incident already shares the same fingerprint."
      );
    }
    throw err;
  }
  return incident;
}
