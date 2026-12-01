# Lab Tracker – project memory for Claude Code

Read this file, `docs/PLAN.md` and `docs/DECISIONS.md` before doing anything.
The owner is Siva (test lab lead, India, IST). He is not a developer: explain
choices in plain words, show him what changed, and ask before anything that
can't be undone.

## What this is

A self-hosted web app for an 8-engineer certification test lab. Engineers log
their day (plan vs actual hours, TC / clause counts, remarks); Project Leads
scope and plan projects; everyone sees a dashboard of project progress and
engineer productivity. Goal: **one system of record** – each fact entered once,
the per-project Excels and the daily Excel retired (see docs/PLAN.md).

Runs on one internal VM (currently `/opt/lab-tracker/lab-tracker`, Linux,
systemd). Engineers have no Claude accounts; the app must work fully offline.

## Domain glossary

- **TSTP, TSTL, NABL/TEC** – project categories (certification schemes / customer work).
  Categories: TSTP · TSTL Certification · TSTL Customer · NABL/TEC Customer · NABL/TEC Certification.
- Projects today: TSTP: VTD, SEM, SA · TSTL Certification: WiFi v1, WiFi v2, Router (TSTL), LAN Switch ·
  NABL/TEC Customer: NetAR · NABL/TEC Certification: Router (NABL/TEC), L3 Switch, UDM, UDR, CHF.
- Engineers: Priyanga, Dinesh, Raja, Hari, Siva, Raghul, Satheesh, Mithran.
- **TC** – test case. **Clause** – a requirement clause of the standard; reviews are counted in clauses.
- **IR / ER** – internal review / external review. A reviewed clause either gets comments
  (→ "Addressing IR/ER comments") or none (→ "IR completed" / "ER completed").
- Counted activities: Test Case Creation, Test Case Execution, Test Case Documentation = **TCs**;
  Test Case Review, Execution internal review, Addressing Internal/External Review Comments = **Clauses**.
  Everything else is effort-only (hours).
- Non-project groups: Quality, Meetings, Admin / Support activities, Other Technical Activities,
  Absence (Sick, Casual, Earned, Optional, LOP Leave, Company holiday).

## Where things are

- `server.js` – zero-dependency Node server (http/https, scrypt hashes, in-memory sessions,
  HttpOnly SameSite=Strict cookie `ltsid`, `X-Lab-Tracker: 1` header as CSRF guard,
  5-failure / 5-minute lockout, JSON storage `data/db.json` with atomic rename and daily backups).
- `public/index.html` – the whole client (check-in, dashboard, setup). System fonts, no external requests.
- `seed/config.json` – initial setup; `seed/excel-entries.json` – optional one-time import.
- `test/api-test.js` – 27 permission tests (run against a fresh test data folder).
- `reference/approved-demo.html` – **the approved UI and behaviour spec for Phase 2.**
  Open it in a browser; sign in as raja / siva / admin (password `demo`). Port its logic, not its fake data.
- `reference/Project_Tracker_v6_1.xlsx` – the team's Excel (253 real log rows, 29 Oct – 17 Nov).
- `reference/Activity_Type_Mind_Map.html` – the activity hierarchy the lab agreed on.
- `reference/lead-meeting-format-*.png` – the lead-meeting tables the reports must reproduce.
- `data/` – live data and passwords. **Never commit, overwrite, or delete it.** Not in Git.

## Rules that are already decided (details in docs/DECISIONS.md)

- Week labels are Monday-based: the Monday's month + ordinal of `floor((day-1)/7)+1` → "Nov 3rd week".
- Project progress = Σ earned ÷ Σ estimated hours. Counted line: earned = min(done, qty) × hours-per-unit.
  Effort line: earned = planned hours if marked complete, else min(hours logged, planned hours).
- Status from progress − time elapsed: ≥ +5% Ahead · ±5% On track · down to −15% At risk · below Behind.
- Forecast finish = remaining estimated hours × actual speed (hours logged ÷ earned) ÷ team hours per week, in working days.
- Carry-over: for each engineer + project + activity, carry = max(0, previous entry's planned − actual);
  new plan = planned − min(carry, planned). Dashboards use the new plan, and show carried-over separately.
- "Wrap up the day" requires a count on every counted activity that has hours.
- RBAC: permissions `checkin.own, checkin.others, projects.view, projects.create, projects.editOwn,
  projects.editAll, team.own, team.all, access.manage`. Roles are admin-defined sets of permissions;
  a user can hold several roles (union). Admin role is locked to all permissions; you can't remove your
  own Admin role. Dashboard is visible to everyone. Hidden tabs must ALSO be refused by the server.
- Only users with editOwn/editAll can be a project's lead; only editAll changes a lead.

## How to work here

1. Plan first (plan mode), show Siva the plan, then build.
2. Keep the server dependency-free unless Siva agrees otherwise (the VM may have no internet).
   Target Node 22.13+ so the built-in `node:sqlite` can replace the JSON file (Phase 2).
3. Every server rule gets a test. Run the tests before saying something works.
4. Commit each working step to Git with a clear message.
5. Releases: test copy first, then live. Migrations must keep existing data and be re-runnable.
6. After any new decision, add it to `docs/DECISIONS.md` (date + one line).
7. Before Phase 4 (clause register) ask Siva for the VTD project sheet and one other project sheet.

## Commands

```
node server.js                                  # start (PORT=8080 by default)
DATA_DIR=./test-data PORT=8090 node server.js   # throwaway test instance
node test/api-test.js http://localhost:8090 <admin temp password>
node server.js --create-engineer-accounts | --reset-admin | --import <file> [--overwrite]
```
