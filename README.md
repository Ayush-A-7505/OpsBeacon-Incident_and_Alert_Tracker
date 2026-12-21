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

> **TODO (before submitting):** Summarize how you installed and used **CodeZero (`frigga.code0`)** inside VS Code (e.g., repository indexing, Code Graph exploration, Planned mode, debugging, and how you independently verified every suggestion).

---

## 9. Specific Tasks Completed Using Code0

> **TODO (before submitting):** Document **3–5 real tasks** you ran inside Code0 while building/reviewing this repo. For each, include:
> 1. **Task / Goal**
> 2. **How Code0 Helped**
> 3. **What I Independently Verified**
> 4. **Final Outcome**

Suggested tasks to run and capture in Code0:
1. **Schema & Index Review:** Review `backend/src/models/Incident.js` and verify compound index alignment (`fingerprint + status`).
2. **Deduplication & State Machine Review:** Trace `ingestAlert` and `transitionIncidentStatus` in `backend/src/services/incidentService.js` for edge cases (severity escalation, duplicate after resolution).
3. **Validation & Error Handling Check:** Audit `incidentValidator.js` and `errorHandler.js` for invalid IDs, missing post-mortem fields, and malformed JSON.
4. **Frontend SLA & Refresh Flow Trace:** Trace how `SimulateAlertModal` updates `DashboardPage` KPIs and `SlaBadge` status across API calls.
5. **Test Coverage Audit:** Ask Code0 for untested edge cases in `backend/tests/api.test.js`, implement any missing checks, and run `npm test`.

---

## Known Limitations & Future Improvements

- **No authentication / RBAC yet:** Operator names (`reporter`, `assignee`, `actor`) are entered directly to keep the focus on incident workflows. Adding JWT auth and team roles is the next planned step.
- **Manual refresh instead of real-time push:** Dashboard uses an explicit Refresh button and refreshes automatically after in-app actions; WebSockets/SSE would add live multi-user updates.
- **Simulated webhook & notifications:** Outbound Slack/email/Telegram escalation dispatch is not yet wired up.
- **Single workspace:** Designed for one team/environment set rather than multi-tenant organizations.
