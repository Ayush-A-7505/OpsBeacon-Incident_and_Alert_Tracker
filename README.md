# OpsBeacon

OpsBeacon is a small incident and alert tracker I built with the MERN stack for the Frigga Cloud internship assignment.

## Why I built it

I wanted to make something related to cloud operations. When a service has a problem, the same alert can arrive many times. It can become hard to tell which issues are still open, who is working on them, and whether the team responded in time. OpsBeacon puts those details in one place.

## What the app can do

- **Create and manage incidents:** Add a title, description, service, environment, severity, assignee, and tags. You can edit an incident later.
- **Group repeated alerts:** If the same alert arrives again while an incident is active, OpsBeacon adds it to that incident and increases its occurrence count. A more serious repeat alert can raise the severity.
- **Simulate a webhook:** The app has sample alerts you can send from the UI. Sending the same sample twice is an easy way to see grouping work.
- **Track the response:** Incidents can be open, acknowledged, or resolved. You can reopen a resolved incident if the problem returns.
- **Show SLA and timing:** Each severity has a response target: critical 15 minutes, high 30 minutes, medium 2 hours, and low 24 hours. The app shows the SLA state and calculates response and resolution times.
- **Keep notes and a timeline:** Operators can add investigation notes. The timeline also records changes such as acknowledgment, severity updates, resolution, and reopening.
- **See the bigger picture:** The dashboard shows incident counts, critical issues, SLA breaches, duplicates grouped, and charts by severity and service. The incident list supports search, filters, sorting, and pages.

## How to try it

1. Enter your name in **Acting as** so your actions appear with the right name in the timeline.
2. Create an incident from **New Incident**, or open **Simulate Alert** and send a sample alert twice.
3. Open the incident to see its details, grouped alert count, SLA, and timeline.
4. Acknowledge it, add a note, then resolve it with a root cause and a short summary of the fix.
5. Reopen it if the problem comes back. The response and resolution timers start again when you reopen it. If you change the severity, the new deadline still counts from when you reopened it.

## Tech stack

| Part | What I used |
| --- | --- |
| Frontend | React.js, Vite, React Router, Axios, Recharts, CSS |
| Backend | Node.js, Express.js, Zod for request validation |
| Database | MongoDB with Mongoose |
| Tests | Node's test runner and Supertest |

The React app calls the Express API. The API validates requests, handles incident rules, and saves the data in MongoDB. The main folders are:

```text
backend/
  src/
    routes/       API endpoints
    controllers/  Request handling and dashboard data
    services/     Alert grouping, status changes, and SLA logic
    models/       MongoDB incident model
    validators/   Request validation
  tests/          API tests
frontend/
  src/
    pages/        Dashboard, incident list, and detail page
    components/   Forms, badges, timeline, and layout
    services/     API calls
```

## Run it locally

You need Node.js 20 or newer, npm, and a running MongoDB server. I tested the app with Node.js 24 and MongoDB 8.2. The default MongoDB address is `mongodb://127.0.0.1:27017`.

From the project root, install both sets of dependencies:

```bash
npm --prefix backend install
npm --prefix frontend install
```

Copy the example environment files. In PowerShell:

```powershell
Copy-Item backend/.env.example backend/.env
Copy-Item frontend/.env.example frontend/.env
```

On macOS or Linux, use `cp` instead of `Copy-Item`. The example files are set up for a local MongoDB server. If yours uses a different address, change `MONGODB_URI` in `backend/.env`.

Start MongoDB first. Then open two terminals in the project root:

```bash
# Terminal 1: API
npm --prefix backend run dev

# Terminal 2: React app
npm --prefix frontend run dev
```

Open [http://localhost:5173](http://localhost:5173). You can check the API at [http://localhost:5000/api/health](http://localhost:5000/api/health). It should say the database is connected.

The app works with an empty database. If you want example incidents, run `npm --prefix backend run seed` once while MongoDB is running. This command skips seeding if incidents already exist. You can also create your own incidents or use **Simulate Alert**.

## Testing

I tested the main workflow in the browser: creating and editing an incident, checking validation messages, adding a note, acknowledging, resolving, reopening, sending duplicate alerts, and using the dashboard and list filters.

The backend has **11 API tests**. They cover cases like 20 identical alerts arriving together, severity changes after reopening, and saving a 1,000-character root cause.

Run these commands from the project root to test the API and build the frontend.

```bash
npm --prefix backend test
npm --prefix frontend run build
```

The tests clear the incidents in a separate database called `opsbeacon_test` before each test. All 11 tests and the frontend build passed locally.

## Screenshots and demo

These screenshots are from the app running locally with example incidents I used for testing.

**Dashboard:** incident counts, SLA status, and charts.

![OpsBeacon dashboard](docs/screenshots/dashboard.jpg)

**Incident list:** search, filters, status, and grouped alert counts.

![OpsBeacon incident list](docs/screenshots/incidents.jpg)

**Alert simulator:** sample webhook payloads you can send from the app.

![OpsBeacon alert simulator](docs/screenshots/alert-simulator.jpg)

**Incident detail:** response actions, SLA, notes, and the timeline.

![OpsBeacon incident detail](docs/screenshots/incident-detail.jpg)

For a quick demo, open **Simulate Alert** and send **Payments 5xx** twice. Both alerts should appear under the same incident. If you start with an empty database, the count goes from 1 to 2. If you just loaded the sample data, the incident already has 6 alerts, so the count goes from 6 to 7 to 8.

## How I used Code0

I built the first version with Antigravity. I then used the **Code0 VS Code extension** to understand the code across the frontend, API, and database and work through issues found during testing. I checked the results myself with the browser, API tests, and a frontend build. Here are five specific activities:

1. **Repeated alerts arriving together.** Code0 helped me follow the alert handling code and the MongoDB index. I checked the issue by sending 20 alerts at once, then verified that they became one incident and that none of the occurrences were lost.
2. **Reopening an incident.** Code0 helped me trace why an open incident still showed the old SLA result. I checked the updated flow by resolving, reopening, and acknowledging again. The reopened incident now starts a fresh SLA countdown and gets a new response time.
3. **Editing an incident title or service.** Code0 helped me find where the alert grouping key was made. I verified that editing the title updates that key, and that an alert with the new title joins the edited incident.
4. **Names in the timeline.** Code0 helped me find places where an operator name had been fixed in the UI. I added the **Acting as** field and checked that notes and status changes show the selected name.
5. **Mobile layout.** Code0 helped me review the incident status tabs and their CSS. I checked the page at a narrow phone width and confirmed that it no longer makes the whole page scroll sideways.

## Current limits

- This is a single-team demo. There is no sign-in or role-based access yet; **Acting as** is just a name field.
- The dashboard refreshes after actions in this browser or when you press **Refresh**. It does not push updates live from another browser.
- The app does not send Slack or email notifications.
- Alerts with the same service and title in different environments can currently be grouped together. For monitoring tools, use distinct alert keys for each environment.
