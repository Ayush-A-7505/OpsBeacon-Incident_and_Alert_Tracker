import { Incident } from "../models/Incident.js";
import {
  addIncidentComment,
  ingestAlert,
  transitionIncidentStatus,
  updateIncidentMetadata,
} from "../services/incidentService.js";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export const listIncidents = asyncHandler(async (req, res) => {
  const { search, status, severity, service, environment, sla, sort, page, limit } =
    req.validatedQuery;

  const filter = {};

  if (status === "active") {
    filter.status = { $in: ["open", "acknowledged"] };
  } else if (status) {
    filter.status = status;
  }

  if (severity) filter.severity = severity;
  if (service) filter.service = service;
  if (environment) filter.environment = environment;

  if (sla === "breached") {
    filter.status = "open";
    filter.slaDueAt = { $lt: new Date() };
  }

  if (search) {
    const regex = new RegExp(escapeRegex(search), "i");
    filter.$or = [
      { title: regex },
      { description: regex },
      { service: regex },
      { assignee: regex },
      { alertKey: regex },
    ];
  }

  const skip = (page - 1) * limit;

  // Custom sort for severity uses aggregation so critical > high > medium > low accurately
  let data;
  let total;

  if (sort === "severity") {
    const pipeline = [
      { $match: filter },
      {
        $addFields: {
          severityRank: {
            $switch: {
              branches: [
                { case: { $eq: ["$severity", "critical"] }, then: 4 },
                { case: { $eq: ["$severity", "high"] }, then: 3 },
                { case: { $eq: ["$severity", "medium"] }, then: 2 },
                { case: { $eq: ["$severity", "low"] }, then: 1 },
              ],
              default: 0,
            },
          },
        },
      },
      { $sort: { severityRank: -1, createdAt: -1 } },
      { $skip: skip },
      { $limit: limit },
      { $project: { severityRank: 0 } },
    ];
    [data, total] = await Promise.all([
      Incident.aggregate(pipeline),
      Incident.countDocuments(filter),
    ]);
  } else {
    const sortMap = {
      newest: { createdAt: -1 },
      oldest: { createdAt: 1 },
      occurrences: { occurrenceCount: -1, lastSeenAt: -1 },
      lastSeen: { lastSeenAt: -1 },
    };

    [data, total] = await Promise.all([
      Incident.find(filter)
        .sort(sortMap[sort] || { createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Incident.countDocuments(filter),
    ]);
  }

  const services = await Incident.distinct("service");
  services.sort((a, b) => a.localeCompare(b));

  res.status(200).json({
    data,
    meta: {
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
    services,
  });
});

export const getIncidentById = asyncHandler(async (req, res) => {
  const incident = await Incident.findById(req.params.id).lean();
  if (!incident) {
    throw new ApiError(404, "INCIDENT_NOT_FOUND", "Incident not found.");
  }
  res.status(200).json({ data: incident });
});

export const createIncident = asyncHandler(async (req, res) => {
  const { incident, deduplicated } = await ingestAlert(req.body, "manual");
  res.status(deduplicated ? 200 : 201).json({
    deduplicated,
    message: deduplicated
      ? `Alert grouped into existing active incident (occurrence #${incident.occurrenceCount}).`
      : "Incident created successfully.",
    data: incident,
  });
});

export const receiveWebhookAlert = asyncHandler(async (req, res) => {
  const { incident, deduplicated } = await ingestAlert(req.body, "webhook");
  res.status(deduplicated ? 200 : 201).json({
    deduplicated,
    message: deduplicated
      ? `Alert grouped into existing active incident (occurrence #${incident.occurrenceCount}).`
      : "New incident created from webhook alert.",
    data: incident,
  });
});

export const updateIncident = asyncHandler(async (req, res) => {
  const incident = await updateIncidentMetadata(req.params.id, req.body);
  res.status(200).json({
    message: "Incident updated successfully.",
    data: incident,
  });
});

export const updateIncidentStatus = asyncHandler(async (req, res) => {
  const incident = await transitionIncidentStatus(req.params.id, req.body);
  res.status(200).json({
    message: `Incident moved to '${incident.status}'.`,
    data: incident,
  });
});

export const createComment = asyncHandler(async (req, res) => {
  const incident = await addIncidentComment(req.params.id, req.body);
  res.status(201).json({
    message: "Investigation note added.",
    data: incident,
  });
});

export const deleteIncident = asyncHandler(async (req, res) => {
  const deleted = await Incident.findByIdAndDelete(req.params.id);
  if (!deleted) {
    throw new ApiError(404, "INCIDENT_NOT_FOUND", "Incident not found.");
  }
  res.status(200).json({
    message: "Incident deleted successfully.",
    data: { _id: deleted._id },
  });
});
