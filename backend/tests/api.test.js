import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import mongoose from "mongoose";
import request from "supertest";
import app from "../src/app.js";
import { Incident } from "../src/models/Incident.js";

const TEST_MONGODB_URI =
  process.env.TEST_MONGODB_URI || "mongodb://127.0.0.1:27017/opsbeacon_test";

describe("OpsBeacon API Integration Tests", () => {
  before(async () => {
    process.env.NODE_ENV = "test";
    delete process.env.WEBHOOK_SECRET;
    await mongoose.connect(TEST_MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
  });

  beforeEach(async () => {
    await Incident.deleteMany({});
  });

  after(async () => {
    await Incident.deleteMany({});
    await mongoose.disconnect();
  });

  it("GET /api/health returns connected status", async () => {
    const res = await request(app).get("/api/health");
    assert.equal(res.status, 200);
    assert.equal(res.body.status, "ok");
    assert.equal(res.body.database, "connected");
  });

  it("creates an incident and deduplicates repeated active webhook alerts", async () => {
    const createRes = await request(app).post("/api/incidents").send({
      title: "High 5xx error rate",
      description: "Checkout endpoint failing with 502/503 responses.",
      service: "payments-svc",
      severity: "high",
      reporter: "Ayush",
    });

    assert.equal(createRes.status, 201);
    assert.equal(createRes.body.deduplicated, false);
    assert.equal(createRes.body.data.occurrenceCount, 1);

    // Same service + title (different case/spacing) with higher severity
    const dupRes = await request(app).post("/api/alerts/webhook").send({
      title: "  high 5xx   error rate ",
      description: "Spike worsening across eu-west pods.",
      service: "Payments-Svc",
      severity: "critical",
      reporter: "prometheus",
    });

    assert.equal(dupRes.status, 200);
    assert.equal(dupRes.body.deduplicated, true);
    assert.equal(dupRes.body.data._id, createRes.body.data._id);
    assert.equal(dupRes.body.data.occurrenceCount, 2);
    assert.equal(dupRes.body.data.severity, "critical"); // Auto-escalated
    assert.ok(
      dupRes.body.data.timeline.some((e) => e.type === "severity_changed")
    );
    assert.ok(
      dupRes.body.data.timeline.some((e) => e.type === "deduplicated")
    );
  });

  it("returns 400 on invalid input payloads", async () => {
    const res = await request(app).post("/api/incidents").send({
      title: "Hi",
      description: "No",
      service: "",
      severity: "urgent",
    });

    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, "VALIDATION_ERROR");
    assert.ok(Array.isArray(res.body.error.details));
    assert.ok(res.body.error.details.length >= 3);
  });

  it("enforces lifecycle transitions and requires post-mortem on resolve", async () => {
    const created = await request(app).post("/api/incidents").send({
      title: "Redis replica lag",
      description: "Replica lag climbed above 45 seconds.",
      service: "auth-api",
      severity: "medium",
    });
    const id = created.body.data._id;

    // Acknowledge
    const ackRes = await request(app)
      .patch(`/api/incidents/${id}/status`)
      .send({ status: "acknowledged", actor: "Ayush" });
    assert.equal(ackRes.status, 200);
    assert.equal(ackRes.body.data.status, "acknowledged");
    assert.equal(typeof ackRes.body.data.mttaMinutes, "number");

    // Attempt resolve without rootCause/resolutionSummary -> 400
    const badResolve = await request(app)
      .patch(`/api/incidents/${id}/status`)
      .send({ status: "resolved", actor: "Ayush" });
    assert.equal(badResolve.status, 400);
    assert.equal(badResolve.body.error.code, "VALIDATION_ERROR");

    // Valid resolve
    const resolveRes = await request(app)
      .patch(`/api/incidents/${id}/status`)
      .send({
        status: "resolved",
        actor: "Ayush",
        rootCause: "Network saturation during bulk cache sync.",
        resolutionSummary: "Throttled sync batch size and cleared lag.",
      });
    assert.equal(resolveRes.status, 200);
    assert.equal(resolveRes.body.data.status, "resolved");
    assert.equal(typeof resolveRes.body.data.mttrMinutes, "number");

    // Duplicate transition resolved -> resolved -> 400
    const invalidRes = await request(app)
      .patch(`/api/incidents/${id}/status`)
      .send({
        status: "resolved",
        rootCause: "Again",
        resolutionSummary: "Again",
      });
    assert.equal(invalidRes.status, 400);
    assert.equal(invalidRes.body.error.code, "INVALID_TRANSITION");

    // Alert arriving AFTER resolution creates a fresh incident (201)
    const afterResolveRes = await request(app).post("/api/alerts/webhook").send({
      title: "Redis replica lag",
      description: "Lag returned after maintenance window.",
      service: "auth-api",
      severity: "high",
    });
    assert.equal(afterResolveRes.status, 201);
    assert.equal(afterResolveRes.body.deduplicated, false);
    assert.notEqual(afterResolveRes.body.data._id, id);

    // Reopen resolved incident
    const reopenRes = await request(app)
      .patch(`/api/incidents/${id}/status`)
      .send({ status: "open", actor: "Ayush", note: "Lag resurfaced." });
    assert.equal(reopenRes.status, 200);
    assert.equal(reopenRes.body.data.status, "open");
    assert.equal(reopenRes.body.data.resolvedAt, null);
  });

  it("handles invalid IDs (400), missing IDs (404), comments, stats, and delete", async () => {
    const badId = await request(app).get("/api/incidents/not-an-id");
    assert.equal(badId.status, 400);
    assert.equal(badId.body.error.code, "INVALID_ID");

    const missingId = await request(app).get(
      `/api/incidents/${new mongoose.Types.ObjectId()}`
    );
    assert.equal(missingId.status, 404);

    const created = await request(app).post("/api/incidents").send({
      title: "Disk space warning",
      description: "Volume /var/log crossed 85% utilization.",
      service: "analytics-db",
      severity: "low",
    });
    const id = created.body.data._id;

    // Duplicate hit to test duplicatesSuppressed stat
    await request(app).post("/api/alerts/webhook").send({
      title: "Disk space warning",
      description: "Still above 85%.",
      service: "analytics-db",
      severity: "low",
    });

    const commentRes = await request(app)
      .post(`/api/incidents/${id}/comments`)
      .send({ actor: "Ayush", message: "Rotated old logs, monitoring trend." });
    assert.equal(commentRes.status, 201);
    assert.ok(commentRes.body.data.timeline.some((e) => e.type === "comment"));

    const statsRes = await request(app).get("/api/stats/summary");
    assert.equal(statsRes.status, 200);
    assert.equal(statsRes.body.kpis.totalIncidents, 1);
    assert.equal(statsRes.body.kpis.duplicatesSuppressed, 1);

    const delRes = await request(app).delete(`/api/incidents/${id}`);
    assert.equal(delRes.status, 200);

    const verifyGone = await request(app).get(`/api/incidents/${id}`);
    assert.equal(verifyGone.status, 404);
  });
});
