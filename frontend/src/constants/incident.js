export const SEVERITIES = ["critical", "high", "medium", "low"];
export const STATUSES = ["open", "acknowledged", "resolved"];
export const ENVIRONMENTS = ["production", "staging", "development"];

export const SEVERITY_LABELS = {
  critical: "Critical",
  high: "High",
  medium: "Medium",
  low: "Low",
};

export const STATUS_LABELS = {
  open: "Open",
  acknowledged: "Acknowledged",
  resolved: "Resolved",
};

export const SEVERITY_CHART_COLORS = {
  critical: "#dc2626",
  high: "#d97706",
  medium: "#2563eb",
  low: "#64748b",
};

// Ready-to-fire webhook payloads for demonstrating alert ingestion & deduplication live
export const SAMPLE_ALERT_PRESETS = [
  {
    id: "payments-5xx",
    label: "Payments 5xx (Duplicate demo)",
    payload: {
      title: "High 5xx error rate on checkout endpoint",
      description:
        "HTTP 5xx rate spiked to 8.1% over the last 3 minutes on /api/v2/checkout.",
      service: "payments-svc",
      environment: "production",
      severity: "critical",
      reporter: "prometheus",
      alertKey: "prom-payments-5xx",
      tags: ["5xx", "checkout"],
    },
  },
  {
    id: "redis-oom",
    label: "Redis Memory Warning",
    payload: {
      title: "Redis cache memory above 92%",
      description:
        "Session store replica in ap-south-1 crossed 92% memory threshold; eviction rate increasing.",
      service: "auth-api",
      environment: "production",
      severity: "high",
      reporter: "alertmanager",
      alertKey: "am-redis-mem-92",
      tags: ["redis", "memory"],
    },
  },
  {
    id: "ingress-timeout",
    label: "Ingress Upstream Timeout",
    payload: {
      title: "Elevated upstream timeouts on API gateway",
      description:
        "Nginx ingress logged 44 upstream timeout errors across reporting endpoints.",
      service: "k8s-ingress",
      environment: "production",
      severity: "medium",
      reporter: "grafana",
      alertKey: "gf-ingress-timeouts",
      tags: ["gateway", "timeout"],
    },
  },
];
