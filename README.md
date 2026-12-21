# OpsBeacon

**Smart Incident Response, Alert Deduplication & SLA Tracking** built with the MERN stack.

OpsBeacon helps small engineering teams tame noisy alerts, track response SLAs in real time, enforce a clean incident lifecycle, and capture post-mortem learnings after every outage.

---

## 1. Problem & Overview

Engineering teams often lose track of production issues when alerts arrive repeatedly across chat or spreadsheets:
- Duplicate alerts cause alert fatigue and hide critical outages.
- It is unclear who acknowledged an incident or whether response SLAs are breaching.
- Root causes and fixes are forgotten once an outage ends.

**OpsBeacon** solves this with a focused incident workspace featuring deterministic alert deduplication, a monitoring-style webhook ingestion API, enforced state transitions, automatic MTTA/MTTR metrics, and a chronological audit timeline.

---

## 2. Features & Functionality

- **Alert Deduplication (Fingerprinting):** Computes a deterministic key (`alertKey` or normalized `service + title`). Repeated alerts matching an `open` or `acknowledged` incident are grouped into the existing incident, incrementing `occurrenceCount`, updating `lastSeenAt`, escalating severity when higher, and logging a timeline event.
- **Webhook Ingestion API + Live Simulator:** Exposes `POST /api/alerts/webhook` (with optional `X-Webhook-Secret` header support) plus an in-app **Simulate Alert** modal to send preset JSON payloads and watch deduplication live.
- **Enforced Incident Lifecycle:** Backend state machine allows only valid transitions (`open` → `acknowledged` → `resolved`, plus `reopen`). Automatically calculates **MTTA** (Mean Time to Acknowledge) and **MTTR** (Mean Time to Resolve).
- **Severity-Based SLA Tracking:** Calculates acknowledge deadlines by severity (`critical`: 15 min, `high`: 30 min, `medium`: 2 hrs, `low`: 24 hrs) and displays live **Within SLA / At Risk / Breached / SLA Met / SLA Missed** badges.
- **Post-Mortem Resolution:** Resolving an incident requires a brief **Root Cause** and **Resolution Summary** (validated on both client and server).
- **Audit Timeline & Notes:** Records system events (`created`, `deduplicated`, `status_changed`, `severity_changed`, `assignee_changed`, `resolved`, `reopened`) alongside manual investigation notes.
- **Analytics Dashboard:** Uses MongoDB aggregation pipelines for KPI cards (Open, Critical Active, SLA Breached, Avg MTTA/MTTR, **Duplicates Suppressed**) and Recharts visualizations by severity and service.
- **Search, Filter, Sort & Pagination:** Debounced search, status tabs, severity/service dropdowns, custom severity sorting, and server-side pagination.

---

## 3. Technologies Used

| Layer | Technologies |
|---|---|
| **Frontend** | React 19, Vite 6, React Router 7, Axios, Recharts, Lucide Icons, custom CSS design tokens |
| **Backend** | Node.js, Express 5, Zod (request validation), Helmet, CORS, dotenv |
| **Database** | MongoDB (local or Atlas), Mongoose 8 (indexes + aggregation pipelines) |
| **Testing** | Node built-in test runner (`node:test`) + Supertest |

---

## 4. Application Architecture

```mermaid
flowchart LR
  User["User (Browser)"]
  Webhook["Monitoring Tool / Simulate Alert UI"]
  FE["React + Vite Frontend (:5173)"]
  API["Express 5 REST API (:5000)"]
  Svc["Incident Service (Dedup, SLA, State Machine)"]
  DB[("MongoDB (incidents collection)")]

  User --> FE
  FE -->|"/api proxy via Axios"| API
  Webhook -->|"POST /api/alerts/webhook"| API
  API --> Svc
  Svc -->|"Mongoose ODM"| DB
```

### Folder Structure
```text
├── backend/
│   ├── src/
│   │   ├── config/db.js              # MongoDB connection helper
│   │   ├── constants/incident.js     # Enums, SLA targets, valid transitions
│   │   ├── models/Incident.js        # Mongoose schema + embedded timeline + indexes
│   │   ├── validators/               # Zod request & query validation schemas
│   │   ├── middleware/               # Validation, ObjectId guard, webhook auth, errorHandler
│   │   ├── services/incidentService.js # Deduplication, escalation, transitions, metrics
│   │   ├── controllers/              # Route handlers & MongoDB stats aggregations
│   │   ├── routes/                   # /api/incidents, /api/alerts, /api/stats
│   │   ├── utils/                    # ApiError & asyncHandler
│   │   ├── app.js                    # Express app (exported cleanly for tests)
│   │   ├── server.js                 # Startup entrypoint
│   │   └── seed.js                   # Seeds 14 realistic DevOps incidents
│   └── tests/api.test.js             # Integration tests (node:test + supertest)
└── frontend/
    └── src/
        ├── constants/                # Labels, colors, sample webhook presets
        ├── services/api.js           # Axios client & error extractor
        ├── utils/                    # SLA & date/duration formatters
        ├── components/               # Layout, badges, modals, timeline, toasts
        └── pages/                    # Dashboard, Incidents Console, Incident Detail
```

---

## 5. Setup & Installation

### Prerequisites
- **Node.js** `v18+` (tested on `v24.15.0`)
- **MongoDB** running locally on `mongodb://127.0.0.1:27017` (or update `MONGODB_URI` to a MongoDB Atlas URI)

### 1. Clone & install dependencies
```bash
git clone <your-repo-url>
cd opsbeacon

npm --prefix backend install
npm --prefix frontend install
```

### 2. Configure environment variables
Copy the example env files (already configured for local MongoDB):
```bash
# Backend
cp backend/.env.example backend/.env

# Frontend
cp frontend/.env.example frontend/.env
```

`backend/.env` defaults:
```env
PORT=5000
NODE_ENV=development
MONGODB_URI=mongodb://127.0.0.1:27017/opsbeacon
CLIENT_ORIGIN=http://localhost:5173
WEBHOOK_SECRET=
```

### 3. Seed realistic demo data
Make sure MongoDB is running, then run:
```bash
npm --prefix backend run seed
```
*(Use `npm --prefix backend run seed:reset` to wipe and re-seed fresh data.)*

---

## 6. Running the Application & Tests

Open two terminals from the project root:

```bash
# Terminal 1 — Backend API (http://localhost:5000)
npm --prefix backend run dev

# Terminal 2 — Frontend UI (http://localhost:5173)
npm --prefix frontend run dev
```

Verify the API is healthy:
```bash
curl http://localhost:5000/api/health
```

### Send a sample webhook alert manually
```bash
curl -X POST http://localhost:5000/api/alerts/webhook \
  -H "Content-Type: application/json" \
  -d '{
    "title": "High 5xx error rate on checkout endpoint",
    "description": "HTTP 5xx rate spiked to 8.1% over the last 3 minutes.",
    "service": "payments-svc",
    "environment": "production",
    "severity": "critical",
    "reporter": "prometheus",
    "alertKey": "prom-payments-5xx"
  }'
```
Run the same command twice to see the first call return **`201 Created`** (or **`200 OK`** if seeded) and subsequent calls return **`200 OK`** with `"deduplicated": true`.

### Run automated integration tests
Tests use a separate database (`opsbeacon_test`) so your demo data is untouched:
```bash
npm --prefix backend test
```

### Build frontend for production
```bash
npm --prefix frontend run build
```

---

## 7. Screenshots / Demonstration

> **TODO (before submitting):** Add screenshots or a short GIF from your running app:
> - Dashboard with KPIs, Recharts graphs, and Attention Required queue
> - Incidents Console showing search, filters, SLA badges, and `×N` dedup badges
> - Simulate Alert modal demonstrating `200 OK Deduplicated`
> - Incident Detail view showing metrics, Post-Mortem summary, and Audit Timeline

---

## 8. AI Development Experience (Code0)

I installed **CodeZero (`frigga.code0`)** in VS Code, signed in with Frigga, and indexed the `OpsBeacon` repository locally so the workspace graph mapped the full flow from React pages through Express routes, controllers, services, and Mongoose models.

Code0 was most useful when **tracing cross-layer behavior and reviewing edge cases** rather than just generating boilerplate. After fixing an issue, every change was verified independently with automated integration tests (`npm --prefix backend test`), a production frontend build (`npm --prefix frontend run build`), and manual checks against local MongoDB.

> **Before submitting:** Double-check the descriptions below against your exact Code0 VS Code session and attach 1–2 screenshots if available.

---

## 9. Specific Tasks Completed Using Code0

### 1. Concurrent Alert Deduplication Race Condition
- **Task / Goal:** Ensure simultaneous identical webhook alerts cannot create duplicate active incidents or lose `occurrenceCount` updates under burst traffic.
- **How Code0 Helped:** Used Code0's codebase context to trace `ingestAlert()` in `backend/src/services/incidentService.js` alongside the indexes in `backend/src/models/Incident.js`, revealing a check-then-write race (`findOne` → `create` / in-memory `+= 1` → `save`).
- **What I Independently Verified:** Added a MongoDB **partial unique index** (`{ fingerprint: 1 }` where `status` is `open` or `acknowledged`), replaced in-memory increments with atomic `findOneAndUpdate` (`$inc` / `$set` / `$push`), caught `E11000` duplicate-key races to retry atomically, and added two stress tests sending **20 concurrent identical alerts** (`Promise.all`).
- **Final Outcome:** Burst alerts reliably collapse into **1 active incident** with zero lost updates (`occurrenceCount: 20` on cold burst, `21` on existing incident).

### 2. Reopen Lifecycle & SLA / MTTA Reset Bug
- **Task / Goal:** Fix reopened incidents still displaying `SLA Met` and reusing the previous acknowledgment time / MTTA.
- **How Code0 Helped:** Traced the state transition in `transitionIncidentStatus()` (`backend/src/services/incidentService.js`) together with `getSlaInfo()` (`frontend/src/utils/sla.js`), confirming that reopening cleared `resolvedAt`/`mttrMinutes` but left `acknowledgedAt` and `mttaMinutes` intact.
- **What I Independently Verified:** Reset `acknowledgedAt`, `mttaMinutes`, and `slaBreached` on reopen alongside a fresh `slaDueAt` window, computed MTTA from the start of the active SLA window, and added an automated regression test covering **resolve → reopen → second acknowledge**.
- **Final Outcome:** Reopened incidents immediately show an active `Open` SLA countdown and record a fresh MTTA when acknowledged again.

### 3. Stale Deduplication Fingerprint on Edit
- **Task / Goal:** Keep deduplication accurate when an operator renames an incident's `title` or updates its `service`.
- **How Code0 Helped:** Reviewed `updateIncidentMetadata()` in `backend/src/services/incidentService.js` and `errorHandler.js` to spot that `fingerprint` was only calculated during creation.
- **What I Independently Verified:** Recomputed `fingerprint` whenever `title` or `service` changes, mapped MongoDB `E11000` collisions to a clean **`409 Conflict`** (`DUPLICATE_FINGERPRINT`), and added an integration test verifying both renaming and conflict rejection.
- **Final Outcome:** Edited incidents match future alerts under their updated identity without risking duplicate active collisions.

### 4. Dynamic Operator Attribution (Removing Hardcoded Name)
- **Task / Goal:** Ensure Acknowledge, Reopen, Resolve, Edit, and Comment timeline events record the active operator's name instead of a hardcoded default.
- **How Code0 Helped:** Located every hardcoded actor default across `IncidentDetailPage.jsx`, `ResolveModal.jsx`, `Timeline.jsx`, and `IncidentModal.jsx`.
- **What I Independently Verified:** Added a shared `operatorName` state in `App.jsx` (persisted in `localStorage`) with an editable **Acting as** field in `Layout.jsx`, and verified actions attribute events to the configured operator name.
- **Final Outcome:** Multi-operator audit timelines accurately reflect whoever performed each action.

### 5. Mobile Responsive Polish & Regression Test Coverage
- **Task / Goal:** Prevent horizontal overflow on narrow phone viewports and lock in automated tests for the discovered edge cases.
- **How Code0 Helped:** Reviewed the `.tabs` / `.tab-btn` rules in `frontend/src/index.css` and identified untested scenarios in `backend/tests/api.test.js`.
- **What I Independently Verified:** Enabled contained horizontal scrolling on `.tabs` (`max-width: 100%; overflow-x: auto`) and verified `npm --prefix frontend run build` and `npm --prefix backend test` pass cleanly.
- **Final Outcome:** Clean mobile layout and 9 passing integration tests covering happy paths and edge cases.

---

## Known Limitations & Future Improvements

- **No authentication / RBAC yet:** Operator names (`reporter`, `assignee`, `actor`) are entered directly to keep the focus on incident workflows. Adding JWT auth and team roles is the next planned step.
- **Manual refresh instead of real-time push:** Dashboard uses an explicit Refresh button and refreshes automatically after in-app actions; WebSockets/SSE would add live multi-user updates.
- **Simulated webhook & notifications:** Outbound Slack/email/Telegram escalation dispatch is not yet wired up.
- **Single workspace:** Designed for one team/environment set rather than multi-tenant organizations.
