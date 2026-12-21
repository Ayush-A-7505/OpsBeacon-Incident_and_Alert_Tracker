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
    await Incident.syncIndexes();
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

    // Reopening while the newer active incident shares the same fingerprint -> 409
    const blockedReopen = await request(app)
      .patch(`/api/incidents/${id}/status`)
      .send({ status: "open", actor: "Ayush", note: "Lag resurfaced." });
    assert.equal(blockedReopen.status, 409);
    assert.equal(blockedReopen.body.error.code, "DUPLICATE_FINGERPRINT");

    // Once the newer duplicate incident is removed, reopening succeeds
    await request(app).delete(`/api/incidents/${afterResolveRes.body.data._id}`);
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

  it("deduplicates 20 concurrent identical alerts into one active incident", async () => {
    const payload = {
      title: "Concurrent 5xx storm",
      description: "Burst of 20 identical alerts arriving simultaneously.",
      service: "payments-svc",
      severity: "high",
      reporter: "prometheus",
    };

    const responses = await Promise.all(
      Array.from({ length: 20 }, () =>
        request(app).post("/api/alerts/webhook").send(payload)
      )
    );

    const createdCount = responses.filter((r) => r.status === 201).length;
    const dedupCount = responses.filter((r) => r.status === 200).length;
    assert.equal(createdCount, 1);
    assert.equal(dedupCount, 19);

    const docs = await Incident.find({ service: "payments-svc" });
    assert.equal(docs.length, 1);
    assert.equal(docs[0].occurrenceCount, 20);
  });

  it("never loses occurrence counts across 20 concurrent duplicates on an existing incident", async () => {
    const seedRes = await request(app).post("/api/alerts/webhook").send({
      title: "Burst latency alert",
      description: "Initial alert before duplicate burst.",
      service: "auth-api",
      severity: "medium",
      reporter: "datadog",
    });
    assert.equal(seedRes.status, 201);

    const responses = await Promise.all(
      Array.from({ length: 20 }, () =>
        request(app).post("/api/alerts/webhook").send({
          title: "Burst latency alert",
          description: "Concurrent duplicate alert.",
          service: "auth-api",
          severity: "medium",
          reporter: "datadog",
        })
      )
    );

    assert.ok(responses.every((r) => r.status === 200 && r.body.deduplicated));

    const updated = await Incident.findById(seedRes.body.data._id);
    assert.equal(updated.occurrenceCount, 21);
  });

  it("resets SLA and acknowledgement fields on reopen and recomputes MTTA on second ack", async () => {
    const created = await request(app).post("/api/incidents").send({
      title: "Worker queue stalled",
      description: "Jobs stopped draining from queue.",
      service: "notifications-worker",
      severity: "high",
    });
    const id = created.body.data._id;

    // Backdate createdAt so first MTTA is noticeably > 0
    await Incident.findByIdAndUpdate(id, {
      $set: {
        createdAt: new Date(Date.now() - 10 * 60000),
        slaDueAt: new Date(Date.now() + 20 * 60000),
      },
    });

    const firstAck = await request(app)
      .patch(`/api/incidents/${id}/status`)
      .send({ status: "acknowledged", actor: "Priya" });
    assert.equal(firstAck.status, 200);
    assert.ok(firstAck.body.data.mttaMinutes >= 9);

    const resolved = await request(app)
      .patch(`/api/incidents/${id}/status`)
      .send({
        status: "resolved",
        actor: "Priya",
        rootCause: "Stuck worker lock after restart.",
        resolutionSummary: "Cleared stale lock and restarted worker.",
      });
    assert.equal(resolved.status, 200);

    const reopened = await request(app)
      .patch(`/api/incidents/${id}/status`)
      .send({ status: "open", actor: "Rohan", note: "Queue stalled again." });
    assert.equal(reopened.status, 200);
    assert.equal(reopened.body.data.status, "open");
    assert.equal(reopened.body.data.acknowledgedAt, null);
    assert.equal(reopened.body.data.mttaMinutes, null);
    assert.equal(reopened.body.data.resolvedAt, null);
    assert.equal(reopened.body.data.mttrMinutes, null);
    assert.equal(reopened.body.data.slaBreached, false);

    // Second acknowledgment should compute a fresh MTTA near 0 (not reuse ~10 min)
    const secondAck = await request(app)
      .patch(`/api/incidents/${id}/status`)
      .send({ status: "acknowledged", actor: "Rohan" });
    assert.equal(secondAck.status, 200);
    assert.ok(secondAck.body.data.mttaMinutes < 1);
    assert.ok(
      secondAck.body.data.timeline.some(
        (e) => e.type === "status_changed" && e.actor === "Rohan"
      )
    );
  });

  it("keeps the reopen time when an edit and a duplicate alert raise severity", async () => {
    const alert = {
      title: "Checkout queue stalled",
      description: "No orders have been processed.",
      service: "checkout",
      severity: "low",
    };
    const created = await request(app).post("/api/incidents").send(alert).expect(201);
    const id = created.body.data._id;
    const path = `/api/incidents/${id}`;
    const resolution = {
      status: "resolved",
      rootCause: "The worker stopped.",
      resolutionSummary: "Restarted the worker.",
    };
    await request(app).patch(`${path}/status`).send(resolution).expect(200);
    // Make the original creation time an hour older than the new SLA window.
    await Incident.collection.updateOne(
      { _id: new mongoose.Types.ObjectId(id) },
      { $set: { createdAt: new Date(Date.now() - 60 * 60000) } }
    );
    const reopened = await request(app).patch(`${path}/status`).send({ status: "open" }).expect(200);
    const start = Date.parse(reopened.body.data.timeline.at(-1).createdAt);
    const edited = await request(app).patch(path).send({ severity: "high" }).expect(200);
    assert.equal(Date.parse(edited.body.data.slaDueAt), start + 30 * 60000);

    const escalated = await request(app).post("/api/alerts/webhook")
      .send({ ...alert, severity: "critical" }).expect(200);
    assert.equal(escalated.body.data._id, id);
    assert.equal(Date.parse(escalated.body.data.slaDueAt), start + 15 * 60000);
    const resolved = await request(app).patch(`${path}/status`).send(resolution).expect(200);
    assert.equal(resolved.body.data.slaBreached, false);
    assert.ok(resolved.body.data.mttaMinutes < 1);
    assert.ok(resolved.body.data.mttrMinutes < 1);
  });

  it("stores a full 1,000-character root cause and rejects longer input", async () => {
    const created = await request(app).post("/api/incidents").send({
      title: "Queue backlog",
      description: "The queue stopped draining.",
      service: "worker",
      severity: "medium",
    }).expect(201);
    const path = `/api/incidents/${created.body.data._id}/status`;
    const payload = {
      status: "resolved",
      rootCause: "x".repeat(1000),
      resolutionSummary: "Restarted the queue.",
    };
    await request(app).patch(path).send({ ...payload, rootCause: payload.rootCause + "x" }).expect(400);
    await request(app).patch(path).send(payload).expect(200);
    const saved = await Incident.findById(created.body.data._id);
    assert.equal(saved.rootCause, payload.rootCause);
    assert.ok(saved.timeline.at(-1).message.endsWith(payload.rootCause));
  });

  it("recomputes fingerprint on title/service edit and returns 409 on conflict", async () => {
    const first = await request(app).post("/api/incidents").send({
      title: "Cache miss spike",
      description: "Miss ratio climbed above 40%.",
      service: "auth-api",
      severity: "medium",
    });
    const second = await request(app).post("/api/incidents").send({
      title: "CPU spike on auth",
      description: "CPU crossed 85%.",
      service: "auth-api",
      severity: "high",
    });

    // Editing title updates fingerprint so future alerts match the new title
    const renamed = await request(app)
      .patch(`/api/incidents/${first.body.data._id}`)
      .send({ title: "Redis cache miss spike", actor: "Neha" });
    assert.equal(renamed.status, 200);
    assert.equal(renamed.body.data.fingerprint, "auth-api::redis cache miss spike");

    // Subsequent webhook with the new title groups into the renamed incident
    const grouped = await request(app).post("/api/alerts/webhook").send({
      title: "Redis cache miss spike",
      description: "Still elevated.",
      service: "auth-api",
      severity: "medium",
    });
    assert.equal(grouped.status, 200);
    assert.equal(grouped.body.deduplicated, true);
    assert.equal(grouped.body.data._id, first.body.data._id);

    // Renaming second incident to collide with first returns 409 Conflict
    const conflict = await request(app)
      .patch(`/api/incidents/${second.body.data._id}`)
      .send({ title: "Redis cache miss spike", actor: "Neha" });
    assert.equal(conflict.status, 409);
    assert.equal(conflict.body.error.code, "DUPLICATE_FINGERPRINT");
  });
});
