# Lab Tracker – Plan to Production (1 Dec 2026)

Copy of Siva's plan doc ("Lab Tracker – Plan to Production"). If the two differ, ask Siva which is current.

Goal: one system of record. Engineers and leads enter each fact once; progress, productivity,
review status and weekly reports are computed. Per-project Excels and the daily Excel are retired.

## Update once

| Who | Enters, once | Computed from it |
| --- | --- | --- |
| Project Lead | Scope lines, best/avg/worst, dates, team; clause list (imported once from the project Excel) | Progress %, forecast finish, capacity, remaining scope |
| Engineer | Daily hours, and which clauses/TCs they worked on (picked from a list, not counted by hand) | TC/clause counts, hours per TC, plan vs actual, carry-over |
| Reviewer (IR) / customer feedback (ER) | Review result per clause: comments or no comments | IR/ER status, rework rounds, first-pass rate, verified completion |
| Admin | Users, roles, leave and holidays | Who sees what, available hours |

1. Clause register replaces the project Excel. Status: Created → Under IR → Addressing IR comments → IR completed → Under ER → Addressing ER comments → ER completed.
2. Check-in picks items instead of typing counts; counts and statuses follow.
3. Plans are pre-filled from assigned, unfinished clauses; carry-over tracked automatically.
4. Reports come out of the tracker: weekly lead-meeting table (reference/lead-meeting-format-*.png), project export in the current sheet layout, CSV.
5. Reminders for anyone who hasn't wrapped up their day by an agreed time (e-mail or Teams).
6. Excels read-only after cut-over.

## Phases (proposed dates)

1. **Set up (2–3 Dec).** Git repository, Claude Code, a test copy of the VM app.
   Done when: Claude Code runs the app and its tests from the repository.
2. **Port the approved demo into the VM app (3–11 Dec).** Server-enforced RBAC, projects with lifecycle
   scope, execution/documentation split, check-in with carry-over, dashboard (project progress + interactive
   engineer productivity), Team status, Access tab. Migrate existing `db.json` data. Move storage to SQLite
   (`node:sqlite`, Node 22.13+) with an audit log.
   Done when: every flow in reference/approved-demo.html works on the test VM and permission tests pass per role.
3. **Pilot on VTD (14–18 Dec).** VTD team logs only in the tracker; Excel kept one week to compare.
4. **Clause register and IR/ER review (14–24 Dec).** Needs the project sheets. Import, statuses, check-in picks
   clauses, verified progress beside effort progress, first-pass rate, review rounds, clauses stuck in addressing.
5. **Reports and cut-over (28 Dec–8 Jan).** Lead-meeting table, project export, reminders, remaining projects
   imported, Excels read-only.

## Production-grade targets (run through all phases)

| Area | Today | Target |
| --- | --- | --- |
| Data storage | `data/db.json` | SQLite file; still one file to back up |
| Change history | Last value only | Audit log: who changed what, when (NABL / ISO 17025 record control) |
| Access | Admin / engineer | Admin-defined roles and permissions, enforced on every request, tested per role |
| Sign-in | Local accounts | Local now; AD / Microsoft sign-in later if IT allows |
| Network | HTTP :8080 | HTTPS with an internal certificate |
| Backups | Daily copy on the VM | Plus an off-VM copy; restore tested monthly |
| Releases | Copy files | Git; test VM first; version number + rollback step |
| Testing | 27 API tests | Tests for every role and calculation, run before each release |
| Feedback | Chat / mail | In-app Feedback button |

## Build loop

Plan (plan mode, Siva approves) → build + run tests → Siva tries it locally → commit →
release to test VM, then live (never touch `data/`) → record decisions in docs/DECISIONS.md.
