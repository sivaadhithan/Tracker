# Decisions log

Newest last. One line each; add to it whenever something is decided.

| Date | Decision |
| --- | --- |
| Oct 2026 | Excel tracker (v1–v6) used first; engineers log per-engineer sheets, Final Data built by formulas. Week labels Monday-based ("Oct 4th week", "Nov 1st week"). |
| Nov 2026 | Move to a web app. Engineers have no Claude accounts → self-hosted Node app on an internal VM, no external requests. |
| Nov 2026 | Local logins with scrypt hashes; admin account created on first run with a temporary password; new accounts must change password at first sign-in. |
| Nov 2026 | VM had an old Node (`||=` syntax error); server kept to Node 10.12/12-compatible syntax for now. Upgrade to Node 22.13+ planned (Phase 2). |
| Nov 2026 | Dashboard order: project progress (%, actual numbers) first, then a compact engineer productivity section. |
| Nov 2026 | New Project Lead role: creates projects with scope quantities, hours per unit, best/avg/worst working days, plan start/end, team with hours/week and from/to dates. |
| Nov 2026 | Scope covers the full lifecycle in phases: Planning & vendor/client · Preparation (KT, learning, test bed setup, backup) · Test cases · Execution & documentation · Closure (external review, audit, PPA). Counted lines have qty + hours/unit; effort lines have planned hours + "complete" tick. |
| Nov 2026 | Test Case Execution and Test Case Documentation are separate activities (both counted in TCs), each with its own estimate. |
| Nov 2026 | RBAC: admin assigns roles; roles are editable permission sets; people see only the tabs their roles allow; dashboard visible to all. Default roles: Engineer, Project Lead, Lab Manager, Admin (locked). |
| Nov 2026 | Engineer productivity is interactive: pick engineer / project / whole project or one week; weekly plan vs actual chart (hours, TCs, clauses); compare engineers by TCs, hours, hours per TC vs estimate, plan achieved. |
| 20 Nov 2026 | Carry-over is subtracted when presenting: new plan = planned − yesterday's shortfall for the same engineer/project/activity, never below 0. Carried-over shown separately. Engineers keep planning as before. |
| 20 Nov 2026 | Commercial tools reviewed (Jira+Xray, Azure DevOps Server, SpiraTest, Redmine, TestRail, Polarion, Kiwi TCMS, Power BI). Decision: continue with our own tracker. |
| 20 Nov 2026 | Completion must reflect review quality: clause statuses Created → Under IR → Addressing IR comments → IR completed → Under ER → Addressing ER comments → ER completed. Approach to be confirmed with the project sheet (import first, then clause register in the app). |
| 1 Dec 2026 | Work moves to Claude Code with this hand-off. Plan: docs/PLAN.md (5 phases, usable on test VM by 11 Dec, Excels read-only on 8 Jan). |
| 1 Dec 2026 | Code lives in a private GitHub repository (github.com/sivaadhithan/tracker), branch `main`. `data/` never committed. |
| 1 Dec 2026 | New look: Apple-style "glass" (frosted panels, soft colour background, sliding tab highlight, count-up numbers, phone bottom tab bar). Built first as `reference/glass-preview.html` (+ `glass-layer.css`, `glass-fx.js`) on top of the approved demo; Phase 2 uses the same layer once Siva approves. |
| 1 Dec 2026 | Remote access through the company VPN only; the app is not opened to the internet. Request for IT: docs/REMOTE-ACCESS.md. |

## Open questions (ask Siva)

- VM OS, `node --version`, internet access from the VM.
- Where the code lives: GitHub, company Git server, or laptop only.
- VTD project sheet + one other category's sheet (needed before Phase 4).
- Who records IR results; how ER comments arrive.
- Is a TC the same item as a clause, or does a clause have several TCs?
- Do customers/auditors receive the project Excel (export must keep its layout)?
- Reminder time and channel (e-mail or Teams); HTTPS certificate from IT.
