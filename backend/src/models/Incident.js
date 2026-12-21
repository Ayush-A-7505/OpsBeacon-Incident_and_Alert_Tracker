import mongoose from "mongoose";
import {
  ENVIRONMENTS,
  SEVERITIES,
  SOURCES,
  STATUSES,
  TIMELINE_TYPES,
} from "../constants/incident.js";

// Embedded subdocument for chronological audit events and manual notes
const timelineEntrySchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: TIMELINE_TYPES,
      required: true,
    },
    message: {
      type: String,
      required: true,
      trim: true,
      // A 1,000-character note or root cause can include a generated event prefix.
      maxlength: 1200,
    },
    actor: {
      type: String,
      trim: true,
      default: "System",
      maxlength: 80,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: true }
);

const incidentSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 140,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2000,
    },
    service: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    environment: {
      type: String,
      enum: ENVIRONMENTS,
      default: "production",
    },
    severity: {
      type: String,
      enum: SEVERITIES,
      required: true,
    },
    status: {
      type: String,
      enum: STATUSES,
      default: "open",
    },
    source: {
      type: String,
      enum: SOURCES,
      default: "manual",
    },
    reporter: {
      type: String,
      trim: true,
      default: "System",
      maxlength: 80,
    },
    assignee: {
      type: String,
      trim: true,
      default: "",
      maxlength: 80,
    },
    alertKey: {
      type: String,
      trim: true,
      default: "",
      maxlength: 120,
    },
    // Deterministic key used to group repeated active alerts
    fingerprint: {
      type: String,
      required: true,
      trim: true,
    },
    occurrenceCount: {
      type: Number,
      default: 1,
      min: 1,
    },
    firstSeenAt: {
      type: Date,
      default: Date.now,
    },
    lastSeenAt: {
      type: Date,
      default: Date.now,
    },
    // SLA tracking fields
    slaTargetMinutes: {
      type: Number,
      required: true,
      min: 1,
    },
    slaDueAt: {
      type: Date,
      required: true,
    },
    slaBreached: {
      type: Boolean,
      default: false,
    },
    // Lifecycle timing & metrics
    acknowledgedAt: {
      type: Date,
      default: null,
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
    mttaMinutes: {
      type: Number,
      default: null,
    },
    mttrMinutes: {
      type: Number,
      default: null,
    },
    // Post-mortem fields captured on resolve
    rootCause: {
      type: String,
      trim: true,
      default: "",
      maxlength: 1000,
    },
    resolutionSummary: {
      type: String,
      trim: true,
      default: "",
      maxlength: 1500,
    },
    tags: {
      type: [String],
      default: [],
      validate: {
        validator: (arr) => arr.length <= 8,
        message: "A maximum of 8 tags is allowed.",
      },
    },
    timeline: {
      type: [timelineEntrySchema],
      default: [],
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// Indexes for fast deduplication, filtering, and dashboard queries
// Partial unique index guarantees at most one active incident per fingerprint
incidentSchema.index(
  { fingerprint: 1 },
  {
    unique: true,
    partialFilterExpression: { status: { $in: ["open", "acknowledged"] } },
  }
);
incidentSchema.index({ status: 1, severity: 1, createdAt: -1 });
incidentSchema.index({ service: 1 });

export const Incident = mongoose.model("Incident", incidentSchema);
