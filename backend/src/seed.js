import "dotenv/config";
import mongoose from "mongoose";
import { connectDB } from "./config/db.js";
import { SLA_MINUTES_BY_SEVERITY } from "./constants/incident.js";
import { Incident } from "./models/Incident.js";
import { buildFingerprint } from "./services/incidentService.js";

const MINUTE = 60 * 1000;
const now = Date.now();
const minsAgo = (m) => new Date(now - m * MINUTE);

function buildSeedIncident(config) {
  const createdAt = minsAgo(config.createdAgoMins);
  const slaTargetMinutes = SLA_MINUTES_BY_SEVERITY[config.severity];
  const slaDueAt = new Date(createdAt.getTime() + slaTargetMinutes * MINUTE);

  const acknowledgedAt =
    config.ackAgoMins !== undefined ? minsAgo(config.ackAgoMins) : null;
  const resolvedAt =
    config.resolvedAgoMins !== undefined ? minsAgo(config.resolvedAgoMins) : null;

  const mttaMinutes = acknowledgedAt
    ? Math.round(((acknowledgedAt - createdAt) / MINUTE) * 10) / 10
    : null;
  const mttrMinutes = resolvedAt
    ? Math.round(((resolvedAt - createdAt) / MINUTE) * 10) / 10
    : null;

  const slaBreached = acknowledgedAt ? acknowledgedAt > slaDueAt : false;
  const lastSeenAt = minsAgo(config.lastSeenAgoMins ?? config.createdAgoMins);

  return {
    title: config.title,
    description: config.description,
    service: config.service,
    environment: config.environment || "production",
    severity: config.severity,
    status: config.status,
    source: config.source || "webhook",
    reporter: config.reporter || "prometheus",
    assignee: config.assignee || "",
    alertKey: config.alertKey || "",
    fingerprint: buildFingerprint({
      service: config.service,
      title: config.title,
      alertKey: config.alertKey,
    }),
    occurrenceCount: config.occurrenceCount || 1,
    firstSeenAt: createdAt,
    lastSeenAt,
    slaTargetMinutes,
    slaDueAt,
    slaBreached,
    acknowledgedAt,
    resolvedAt,
    mttaMinutes,
    mttrMinutes,
    rootCause: config.rootCause || "",
    resolutionSummary: config.resolutionSummary || "",
    tags: config.tags || [],
    timeline: config.timeline || [
      {
        type: "created",
        message: `Incident created from ${config.source || "webhook"} alert (${config.severity}).`,
        actor: config.source === "manual" ? config.reporter : `webhook:${config.reporter || "prometheus"}`,
        createdAt,
      },
    ],
    createdAt,
    updatedAt: lastSeenAt,
  };
}

const seedData = [
  buildSeedIncident({
    title: "High 5xx error rate on checkout endpoint",
    description:
      "HTTP 5xx rate spiked to 7.4% over the last 5 minutes on /api/v2/checkout, impacting payment confirmations.",
    service: "payments-svc",
    severity: "critical",
    status: "open",
    source: "webhook",
    reporter: "prometheus",
    assignee: "Ayush Agrawal",
    alertKey: "prom-payments-5xx",
    occurrenceCount: 6,
    createdAgoMins: 28, // Breached 15m SLA
    lastSeenAgoMins: 2,
    tags: ["5xx", "checkout", "revenue"],
    timeline: [
      {
        type: "created",
        message: "Incident created from webhook alert (critical).",
        actor: "webhook:prometheus",
        createdAt: minsAgo(28),
      },
      {
        type: "deduplicated",
        message: "Duplicate webhook alert grouped (occurrence #3).",
        actor: "webhook:prometheus",
        createdAt: minsAgo(19),
      },
      {
        type: "deduplicated",
        message: "Duplicate webhook alert grouped (occurrence #6).",
        actor: "webhook:prometheus",
        createdAt: minsAgo(2),
      },
    ],
  }),
  buildSeedIncident({
    title: "Auth token validation latency above 800ms",
    description:
      "p95 latency for JWT verification climbed from 45ms to 920ms after Redis replica failover.",
    service: "auth-api",
    severity: "critical",
    status: "open",
    source: "webhook",
    reporter: "datadog",
    alertKey: "dd-auth-latency-p95",
    occurrenceCount: 3,
    createdAgoMins: 9, // Within 15m SLA (at risk soon!)
    lastSeenAgoMins: 1,
    tags: ["latency", "redis", "jwt"],
    timeline: [
      {
        type: "created",
        message: "Incident created from webhook alert (critical).",
        actor: "webhook:datadog",
        createdAt: minsAgo(9),
      },
      {
        type: "deduplicated",
        message: "Duplicate webhook alert grouped (occurrence #3).",
        actor: "webhook:datadog",
        createdAt: minsAgo(1),
      },
    ],
  }),
  buildSeedIncident({
    title: "Ingress controller memory utilization at 89%",
    description:
      "Two ingress pods on prod-ap-south-1 are nearing memory limits and risk OOMKilled restarts.",
    service: "k8s-ingress",
    severity: "high",
    status: "open",
    source: "webhook",
    reporter: "alertmanager",
    occurrenceCount: 2,
    createdAgoMins: 42, // Breached 30m SLA
    lastSeenAgoMins: 10,
    tags: ["kubernetes", "memory"],
  }),
  buildSeedIncident({
    title: "Delayed email dispatch queue backlog",
    description:
      "Transactional email queue depth exceeded 1,500 jobs due to upstream SMTP throttling.",
    service: "notifications-worker",
    severity: "medium",
    status: "open",
    source: "manual",
    reporter: "Priya Nair",
    assignee: "Priya Nair",
    occurrenceCount: 1,
    createdAgoMins: 55,
    lastSeenAgoMins: 55,
    tags: ["queue", "smtp"],
  }),
  buildSeedIncident({
    title: "Staging TLS certificate expires in 9 days",
    description:
      "Automated cert-manager renewal check flagged staging.opsbeacon.dev for manual DNS-01 verification.",
    service: "k8s-ingress",
    environment: "staging",
    severity: "low",
    status: "open",
    source: "manual",
    reporter: "Rohan Verma",
    occurrenceCount: 1,
    createdAgoMins: 180,
    lastSeenAgoMins: 180,
    tags: ["tls", "cert-manager"],
  }),
  buildSeedIncident({
    title: "Database connection pool saturation",
    description:
      "Primary analytics replica hit 98% of max pool connections during hourly ETL job.",
    service: "analytics-db",
    severity: "high",
    status: "acknowledged",
    source: "webhook",
    reporter: "prometheus",
    assignee: "Ayush Agrawal",
    alertKey: "prom-analytics-pool",
    occurrenceCount: 5,
    createdAgoMins: 75,
    ackAgoMins: 58,
    lastSeenAgoMins: 12,
    tags: ["database", "pool"],
    timeline: [
      {
        type: "created",
        message: "Incident created from webhook alert (high).",
        actor: "webhook:prometheus",
        createdAt: minsAgo(75),
      },
      {
        type: "status_changed",
        message: "Incident acknowledged (MTTA: 17 min) — Inspecting long-running queries.",
        actor: "Ayush Agrawal",
        createdAt: minsAgo(58),
      },
      {
        type: "comment",
        message: "Found unindexed aggregation scan from reporting batch #412. Preparing hotfix index.",
        actor: "Ayush Agrawal",
        createdAt: minsAgo(34),
      },
      {
        type: "deduplicated",
        message: "Duplicate webhook alert grouped (occurrence #5).",
        actor: "webhook:prometheus",
        createdAt: minsAgo(12),
      },
    ],
  }),
  buildSeedIncident({
    title: "Webhook retry spike for invoice callbacks",
    description:
      "Downstream billing partner returning intermittent 502s; retry queue growing steadily.",
    service: "payments-svc",
    severity: "medium",
    status: "acknowledged",
    source: "webhook",
    reporter: "grafana",
    assignee: "Neha Kulkarni",
    occurrenceCount: 4,
    createdAgoMins: 110,
    ackAgoMins: 82,
    lastSeenAgoMins: 22,
    tags: ["webhook", "billing"],
    timeline: [
      {
        type: "created",
        message: "Incident created from webhook alert (medium).",
        actor: "webhook:grafana",
        createdAt: minsAgo(110),
      },
      {
        type: "status_changed",
        message: "Incident acknowledged (MTTA: 28 min).",
        actor: "Neha Kulkarni",
        createdAt: minsAgo(82),
      },
    ],
  }),
  buildSeedIncident({
    title: "Slow cold starts on PDF report worker",
    description:
      "Weekly summary jobs taking 18s longer than baseline after dependency upgrade.",
    service: "notifications-worker",
    environment: "staging",
    severity: "low",
    status: "acknowledged",
    source: "manual",
    reporter: "Rohan Verma",
    assignee: "Rohan Verma",
    occurrenceCount: 1,
    createdAgoMins: 320,
    ackAgoMins: 240,
    lastSeenAgoMins: 240,
    tags: ["performance"],
  }),
  buildSeedIncident({
    title: "OAuth callback returning 400 on Google login",
    description:
      "Redirect URI mismatch after ingress path rewrite rollout caused login failures.",
    service: "auth-api",
    severity: "critical",
    status: "resolved",
    source: "webhook",
    reporter: "prometheus",
    assignee: "Ayush Agrawal",
    occurrenceCount: 4,
    createdAgoMins: 460,
    ackAgoMins: 452,
    resolvedAgoMins: 422,
    lastSeenAgoMins: 422,
    rootCause: "Ingress rewrite rule stripped the trailing /callback segment on the OAuth endpoint.",
    resolutionSummary:
      "Rolled back ingress manifest to v2.14.1, verified Google login end-to-end, and added a smoke test in CI.",
    tags: ["oauth", "rollback"],
    timeline: [
      {
        type: "created",
        message: "Incident created from webhook alert (critical).",
        actor: "webhook:prometheus",
        createdAt: minsAgo(460),
      },
      {
        type: "status_changed",
        message: "Incident acknowledged (MTTA: 8 min).",
        actor: "Ayush Agrawal",
        createdAt: minsAgo(452),
      },
      {
        type: "resolved",
        message: "Incident resolved (MTTR: 38 min). Root cause: Ingress rewrite rule stripped /callback segment.",
        actor: "Ayush Agrawal",
        createdAt: minsAgo(422),
      },
    ],
  }),
  buildSeedIncident({
    title: "Payment gateway timeout surge",
    description:
      "External card processor latency exceeded 6s causing checkout retries.",
    service: "payments-svc",
    severity: "high",
    status: "resolved",
    source: "webhook",
    reporter: "datadog",
    assignee: "Neha Kulkarni",
    occurrenceCount: 3,
    createdAgoMins: 920,
    ackAgoMins: 905,
    resolvedAgoMins: 855,
    lastSeenAgoMins: 855,
    rootCause: "Upstream gateway degraded in ap-south-1 region with elevated TCP handshake retries.",
    resolutionSummary:
      "Enabled automatic failover to secondary gateway endpoint and raised circuit-breaker visibility alerts.",
    tags: ["gateway", "timeout"],
  }),
  buildSeedIncident({
    title: "Analytics nightly snapshot skipped",
    description:
      "Scheduled backup cron exited early with insufficient disk space on worker volume.",
    service: "analytics-db",
    severity: "medium",
    status: "resolved",
    source: "webhook",
    reporter: "alertmanager",
    assignee: "Priya Nair",
    occurrenceCount: 1,
    createdAgoMins: 1500,
    ackAgoMins: 1470,
    resolvedAgoMins: 1410,
    lastSeenAgoMins: 1410,
    rootCause: "Old unrotated dump archives consumed 86% of the /backups EBS volume.",
    resolutionSummary:
      "Pruned archives older than 14 days, added S3 lifecycle policy, and re-ran the snapshot successfully.",
    tags: ["backup", "disk"],
  }),
  buildSeedIncident({
    title: "Push notification template rendering error",
    description:
      "Missing fallback value for user.firstName caused 2% of push payloads to fail serialization.",
    service: "notifications-worker",
    severity: "medium",
    status: "resolved",
    source: "manual",
    reporter: "Rohan Verma",
    assignee: "Rohan Verma",
    occurrenceCount: 2,
    createdAgoMins: 2100,
    ackAgoMins: 2055,
    resolvedAgoMins: 1990,
    lastSeenAgoMins: 1990,
    rootCause: "Template helper assumed firstName is always defined for SSO-imported users.",
    resolutionSummary:
      "Added safe fallback ('there') and deployed unit tests covering null/empty profile fields.",
    tags: ["bug", "templates"],
  }),
  buildSeedIncident({
    title: "High CPU on auth-api autoscaler group",
    description:
      "CPU averaged 84% for 12 minutes during scheduled marketing campaign traffic burst.",
    service: "auth-api",
    severity: "high",
    status: "resolved",
    source: "webhook",
    reporter: "prometheus",
    assignee: "Ayush Agrawal",
    occurrenceCount: 2,
    createdAgoMins: 2900,
    ackAgoMins: 2888,
    resolvedAgoMins: 2840,
    lastSeenAgoMins: 2840,
    rootCause: "HPA maxReplicas cap (4 pods) was too low for peak concurrent token refreshes.",
    resolutionSummary:
      "Increased maxReplicas to 10 and tuned target CPU utilization from 75% to 65%.",
    tags: ["autoscaling", "cpu"],
  }),
  buildSeedIncident({
    title: "Minor typo in status page maintenance banner",
    description:
      "Scheduled maintenance window timestamp displayed UTC instead of IST on the development status banner.",
    service: "k8s-ingress",
    environment: "development",
    severity: "low",
    status: "resolved",
    source: "manual",
    reporter: "Priya Nair",
    assignee: "Priya Nair",
    occurrenceCount: 1,
    createdAgoMins: 3500,
    ackAgoMins: 3420,
    resolvedAgoMins: 3390,
    lastSeenAgoMins: 3390,
    rootCause: "Static banner config omitted timezone offset formatting.",
    resolutionSummary: "Updated banner helper to display both IST and UTC timestamps.",
    tags: ["ui", "banner"],
  }),
];

async function seed() {
  const shouldReset = process.argv.includes("--reset");
  try {
    await connectDB(process.env.MONGODB_URI);

    if (shouldReset) {
      const deleted = await Incident.deleteMany({});
      console.log(`Cleared ${deleted.deletedCount} existing incident(s).`);
    } else {
      const existingCount = await Incident.countDocuments();
      if (existingCount > 0) {
        console.log(
          `Database already contains ${existingCount} incident(s). Use 'npm run seed:reset' to replace them.`
        );
        return;
      }
    }

    await Incident.insertMany(seedData);
    console.log(`Seeded ${seedData.length} realistic DevOps incidents into OpsBeacon.`);
  } catch (error) {
    console.error("Seed failed:", error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

seed();
