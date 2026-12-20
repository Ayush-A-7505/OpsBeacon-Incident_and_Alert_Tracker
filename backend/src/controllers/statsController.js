import { SEVERITIES, STATUSES } from "../constants/incident.js";
import { Incident } from "../models/Incident.js";
import { asyncHandler } from "../utils/asyncHandler.js";

function roundOneDecimal(num) {
  if (typeof num !== "number" || Number.isNaN(num)) return null;
  return Math.round(num * 10) / 10;
}

export const getStatsSummary = asyncHandler(async (_req, res) => {
  const now = new Date();

  const [kpiRows, bySeverityRows, byServiceRows, byStatusRows, urgentQueue] =
    await Promise.all([
      Incident.aggregate([
        {
          $group: {
            _id: null,
            totalIncidents: { $sum: 1 },
            openCount: {
              $sum: { $cond: [{ $eq: ["$status", "open"] }, 1, 0] },
            },
            acknowledgedCount: {
              $sum: { $cond: [{ $eq: ["$status", "acknowledged"] }, 1, 0] },
            },
            resolvedCount: {
              $sum: { $cond: [{ $eq: ["$status", "resolved"] }, 1, 0] },
            },
            criticalActiveCount: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $eq: ["$severity", "critical"] },
                      { $in: ["$status", ["open", "acknowledged"]] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
            slaBreachedCount: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $eq: ["$status", "open"] },
                      { $lt: ["$slaDueAt", now] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
            duplicatesSuppressed: {
              $sum: { $subtract: ["$occurrenceCount", 1] },
            },
            avgMttaMinutes: { $avg: "$mttaMinutes" },
            avgMttrMinutes: { $avg: "$mttrMinutes" },
          },
        },
      ]),
      Incident.aggregate([
        { $group: { _id: "$severity", count: { $sum: 1 } } },
      ]),
      Incident.aggregate([
        {
          $group: {
            _id: "$service",
            total: { $sum: 1 },
            active: {
              $sum: {
                $cond: [{ $in: ["$status", ["open", "acknowledged"]] }, 1, 0],
              },
            },
          },
        },
        { $sort: { active: -1, total: -1 } },
        { $limit: 8 },
      ]),
      Incident.aggregate([
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ]),
      Incident.find({
        status: { $in: ["open", "acknowledged"] },
        $or: [{ severity: "critical" }, { status: "open", slaDueAt: { $lt: now } }],
      })
        .sort({ slaDueAt: 1, createdAt: -1 })
        .limit(5)
        .select("title service environment severity status slaDueAt slaTargetMinutes occurrenceCount assignee createdAt acknowledgedAt")
        .lean(),
    ]);

  const rawKpi = kpiRows[0] || {
    totalIncidents: 0,
    openCount: 0,
    acknowledgedCount: 0,
    resolvedCount: 0,
    criticalActiveCount: 0,
    slaBreachedCount: 0,
    duplicatesSuppressed: 0,
    avgMttaMinutes: null,
    avgMttrMinutes: null,
  };

  const severityMap = Object.fromEntries(bySeverityRows.map((r) => [r._id, r.count]));
  const statusMap = Object.fromEntries(byStatusRows.map((r) => [r._id, r.count]));

  res.status(200).json({
    kpis: {
      totalIncidents: rawKpi.totalIncidents,
      openCount: rawKpi.openCount,
      acknowledgedCount: rawKpi.acknowledgedCount,
      resolvedCount: rawKpi.resolvedCount,
      criticalActiveCount: rawKpi.criticalActiveCount,
      slaBreachedCount: rawKpi.slaBreachedCount,
      duplicatesSuppressed: rawKpi.duplicatesSuppressed,
      avgMttaMinutes: roundOneDecimal(rawKpi.avgMttaMinutes),
      avgMttrMinutes: roundOneDecimal(rawKpi.avgMttrMinutes),
    },
    bySeverity: SEVERITIES.map((severity) => ({
      severity,
      count: severityMap[severity] || 0,
    })),
    byStatus: STATUSES.map((status) => ({
      status,
      count: statusMap[status] || 0,
    })),
    byService: byServiceRows.map((row) => ({
      service: row._id,
      total: row.total,
      active: row.active,
    })),
    urgentQueue,
  });
});
