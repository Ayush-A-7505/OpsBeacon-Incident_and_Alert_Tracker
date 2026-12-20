export const SEVERITIES = ["critical", "high", "medium", "low"];

export const STATUSES = ["open", "acknowledged", "resolved"];

export const ENVIRONMENTS = ["production", "staging", "development"];

export const SOURCES = ["manual", "webhook"];

export const TIMELINE_TYPES = [
  "created",
  "deduplicated",
  "status_changed",
  "severity_changed",
  "assignee_changed",
  "comment",
  "resolved",
  "reopened",
];

// Numeric rank used to decide whether a duplicate alert should escalate severity
export const SEVERITY_RANK = {
  low: 1,
  medium: 2,
  high: 3,
  critical: 4,
};

// Target time (in minutes) to acknowledge an incident based on severity
export const SLA_MINUTES_BY_SEVERITY = {
  critical: 15,
  high: 30,
  medium: 120,
  low: 1440,
};

// Enforced lifecycle state machine: keys are current status, values are allowed next statuses
export const ALLOWED_TRANSITIONS = {
  open: ["acknowledged", "resolved"],
  acknowledged: ["resolved"],
  resolved: ["open"],
};
