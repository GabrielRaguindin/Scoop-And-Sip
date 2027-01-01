# Scoop and Sip: Progress Log

## Project Snapshot

- **Stack:** Next.js App Router, JavaScript only (`*.js` / `*.jsx`, no TypeScript). Handwritten CSS Modules (`*.module.css`, no Tailwind).
- **Tests:** Vitest unit tests, Playwright E2E.
- **Persistence:** `localStorage` holds the active day. Downloaded PDFs are the permanent archive. No backend, database or auth.
- **Scope (V1):** POS, Purchase Orders, Petty Cash, printable A4/Letter Daily Transaction Record (DTR), JSON/CSV backup and restore, End-of-Day reset.
- **Expected Ending Cash:** `Opening Fund + Cash Sales - Cash Petty Cash - Cash POs`
  - Cash Petty Cash is cash-out minus cash-in.
  - Cash POs are all `Drawer Cash` orders, `Ordered` or `Received`.
  - Voided entries are excluded.
- **Over/Short:** `Actual Counted Cash - Expected Ending Cash`

### `localStorage` caveats

- Data exists only in one browser on one device.
- Clearing site data removes it. Incognito discards it when closed.
- Recovery copies and POS drafts share the same storage, so export files for real backups.

### Branding

| Token | Hex |
|---|---|
| Primary (brown) | `#6B4E3D` |
| Secondary (Sage Green) | `#9AA684` |
| Background (Warm Cream) | `#F9F6EA` |
| Accent | `#D97B52` |

- These are the official colors. They replace the earlier `#6B3E1E` and `#E59A6B`.
- Logo: circular emblem, kept flat, unwarped and un-recolored. The app uses `public/SnSlogo.jpg` (the context docs call it `image_b70858.jpg`).

### Menu seed

`src/lib/menuSeed.js` (PHP, from `MENU_SEED.md`): rice meals, sandwiches, waffles, pasta, snacks, milk tea, frappes, matcha series, coffee frappes, iced lattes, iced coffees, hot coffee, hot choco, floats and ice cream, add-ons.

**Board discrepancies to confirm**

- Waffles header is printed `Wafflo Waffles`.
- `CARAMEL MACHIATO` spelling, and `WHITE MACHACCINO` versus `Mochaccino`.
- `Tapioca Pearl` is ₱10 while other add-ons are ₱15.
- Fries have both Regular/Overload and 2-3 person group items.

## Phase & Triage Status

| Item | Status | Note |
|---|---|---|
| Storage, calculations, menu seed, unit tests | Done | |
| Next.js setup on Windows | Done | |
| POS, Purchase Orders, Petty Cash pages | Done | |
| DTR report, backups, reset, Playwright | Done | |
| Review and regression fixes | Done | Included again in patch 5 |
| Audited voids | Done | Confirmed by owner |
| Corrupted storage guard and warning | Done | Confirmed by owner |
| POS draft persistence | Done | Confirmed by owner |
| Cash change, menu editor, backup on reset | Done | Confirmed by owner |
| Senior/PWD discounts and BIR registration | Open | Ask accountant |
| CI workflow and Playwright hardening | In Progress | First GitHub Actions run pending |
| Staff name on voids | Open | Suggested |
| `Drawer Cash` deduction while `Ordered` | Open | Owner decision |
| Add-ons limited to drinks | Open | Owner decision |
| Menu discrepancies | Open | Owner confirmation |
| Letter and Nunito print check, browser restore test, full practice day | Open | Verification |

No items are currently Blocked.

## Changelog (newest first)
### [2026-12-31] V2 Module 4: V1 Importer and History (Status: Partial)
Files: `db/migrations/004_records.sql`, `src/lib/importV1.js`, `src/lib/server/importRecords.js`, `src/app/api/{import,history}`, `src/app/{import,history}`, `src/proxy.js`, `src/components/AppHeader.jsx`, `__tests__/{records,importV1,import-api,history-api}.test.js`, `__tests__/fixtures`, `__tests__/migrate.test.js`, `e2e/import.spec.js`, `.gitignore`
Summary: Added owner-only V1 JSON import with preview, conflict choices and no duplicates on re-import, plus a printable history of imported days.
Tests: 149 unit and 21 Playwright passed in a sandbox with stand-in V1 pages. Full suite not yet run.
Notes / Follow-ups: Run CI, migrate production and check real backups against their PDFs. Sync queue not started.

### [2026-12-24] V2 Module 3: Staff Roles and Invites (Status: Done)
Files: `db/migrations/003_invites.sql`, `src/lib/{permissions,currentUser,useCan,storage}.js`, `src/lib/server/{errors,guard,invites,staff}.js`, `src/app/api/{staff,invites,me}`, `src/app/{staff,invite}`, `src/app/{menu,report}/page.jsx`, `src/app/layout.jsx`, `src/components/{VoidButton,StorageGuard,AppHeader,AuthForm}.jsx`, `src/proxy.js`, `scripts/apply-module-3.js`, `__tests__`, `e2e/roles.spec.js`
Summary: Added single-use invite links, staff management and role limits. Voids: owner and cashier. Prices and sold-out: owner.
Tests: 154 unit and 32 E2E passed in CI; invites and role controls checked by hand.
Notes / Follow-ups: Void, price and sold-out rules are browser-side until records move to the cloud. Importer and sync queue not started.

### [2026-12-23] V2 Offline Spike: Work Pages Reload Offline (Status: Done)
Files: `public/sw.js`, `src/components/ServiceWorker.jsx`, `src/app/manifest.js`, `src/app/layout.jsx`, `e2e/offline.spec.js`
Summary: Added a service worker that keeps the five work pages and their assets available offline. API and sign-in responses are not cached.
Tests: 12 Playwright passed on a production build in a sandbox with stub pages. Full suite not yet run.
Notes / Follow-ups: Run the laptop and tablet checklist. No sync queue yet. Module 3 not started.

### [2026-12-22] V2 Module 2: Auth, Signup and Sessions (Status: Done)
Files: `db/migrations/002_auth.sql`, `src/lib/server/*`, `src/app/api/{auth,me}`, `src/app/{login,signup}`, `src/proxy.js`, `src/components/{AuthForm,AppHeader}.jsx`, `AppHeader.module.css`, `scripts/reset-password.js`, `__tests__`, `e2e/{auth.spec,global-setup}.js`, `playwright.config.js`, `package.json`, `.env.example`, `.gitignore`, `.github/workflows/ci.yml`
Summary: Added owner signup, login and logout, hashed database sessions, login rate limits and a guard on the five work pages.
Tests: 88 unit and 22 Playwright passed in CI. Live signup, login, logout and route guards checked; password reset checked on preview.
Notes / Follow-ups: Records are still in localStorage and shared by anyone who signs in on that device. Offline reload is untested; run that check next. Roles and invites not started.

### [2026-12-22] V2 Module 1: Cloud and Database Foundation (Status: Done)
Files: `src/lib/db.js`, `db/migrations/001_init.sql`, `scripts/migrate.js`, `src/app/api/health/route.js`, `.env.example`, `.gitignore`, `package.json`, `__tests__/{db,migrate,health,testDb}.test.js`, `__tests__/helpers/testDb.js`, `e2e/health.spec.js`
Summary: Added pooled Postgres access, an idempotent migration runner, the workspaces table and a health check.
Tests: 15 new unit and 1 Playwright passed in a sandbox with a stub app. V1 suite not yet run.
Notes / CI database added, pilot deployed. Module 2 not started.

### [2026-12-22] V2 Plan: Cloud, Accounts, Roles, Migration (Status: Done)
Files: `V2_PLAN.md`
Summary: Planned Vercel + Neon hosting, sign-in and roles, V1 JSON import, offline sync and cutover.
Tests: None run (planning only).
Notes / Follow-ups: Confirm the one-counter-device assumption and role table. Start with Module 1.

### [2026-12-22] CI and Playwright Hardening (Status: Partial)
Files: `.github/workflows/ci.yml`, `.gitignore`, `package.json`, `playwright.config.js`, `vitest.config.mjs`, `e2e/{helpers,pos-flow.spec,dtr-export.spec,edge-cases.spec,home.spec}.js`, `src/lib/useDay.js`, `src/app/{menu,report}/page.jsx`
Summary: Added GitHub Actions CI, HTML and JUnit reports, failure artifacts, headed and UI scripts, test tags and wider browser coverage.
Tests: 48 unit and 14 Playwright, run 5 times each against a production build in the build sandbox; lint passed.
Notes / Follow-ups: Confirm the first Actions run, then mark Done. UI mode is for local debugging only.

### [2026-12-21] Dashboard Front Page (Status: Done)
Files: `src/app/page.jsx`, `page.module.css`, `src/components/AppHeader.module.css`, `e2e/home.spec.js`
Summary: Replaced the setup check page with a daily dashboard and trimmed the logo's white corners.
Tests: 10 Playwright passed in the build sandbox.
Notes / Follow-ups: Confirmed working.

### [2026-12-21] V1 Final: Cash Change, Menu Editor, Backup on Reset (Status: Done)
Files: `src/lib/{storage,calculations}.js`, `src/app/{pos,report}/page.jsx`, `src/app/menu/page.jsx`, `menu.module.css`, `src/components/AppHeader.jsx`, `__tests__/{calculations,storage}.test.js`, `e2e/{pos-flow,dtr-export,edge-cases}.spec.js`
Summary: Added cash tendered and change, price and sold-out editing, and a timestamped JSON backup before End-of-Day reset.
Tests: 48 unit and 9 Playwright passed in the build sandbox.
Notes / Follow-ups: The menu editor has no access control. Browsers may block automatic downloads, so the last backup can be downloaded again from the report page.

### [2026-12-21] Voids, Corruption Guard, POS Draft (Status: Done)
Files: `src/lib/{storage,calculations,useDay}.js`, `src/components/{VoidButton,StorageGuard}.jsx` and their `.module.css`, `src/app/layout.jsx`, `src/app/{pos,purchase-orders,petty-cash,report}/page.jsx`, `pos.module.css`, `po.module.css`, `pettyCash.module.css`, `src/styles/globals.css`, `__tests__/{calculations,storage}.test.js`, `e2e/{pos-flow,dtr-export}.spec.js`
Summary: Added audited voids, a damaged-data warning with recovery actions, and saved POS drafts with an order note. Applied the official colors.
Tests: 38 unit and 7 Playwright passed in the build sandbox.
Notes / Follow-ups: Confirmed working. Voids do not record who made them. Reset removes voided entries but keeps an unfinished draft.

### [2026-12-21] Review and Regression Fixes (Status: Done)
Files: `src/lib/{calculations,storage}.js`, `src/app/{pos,purchase-orders,report}/page.jsx`, `__tests__/*.test.js`, `e2e/edge-cases.spec.js`
Summary: Fixed unvalidated backup imports, add-to-order over plain `http`, reset staying unlocked after new sales, and PO rounding. Also clamped negative cash, ignored blank dates and kept signatures with reconciliation.
Tests: 26 unit and 5 Playwright passed in the build sandbox.
Notes / Follow-ups: Triage items above came out of this review.

### [2026-12-21] DTR Report, Backups, Reset (Status: Done)
Files: `src/app/report/page.jsx`, `report.module.css`, `src/styles/print.css`, `src/lib/storage.js`, `src/components/AppHeader.jsx`, `__tests__/storage.test.js`, `e2e/{pos-flow,dtr-export}.spec.js`, `playwright.config.js`, `vitest.config.mjs`
Summary: Added the printable DTR, JSON/CSV export and import, and guarded End-of-Day reset.
Tests: 21 unit and 3 Playwright passed in the build sandbox. Confirmed working locally.
Notes / Follow-ups: The app cannot verify that a PDF was actually saved.

### [2026-12-21] POS, Purchase Orders, Petty Cash (Status: Done)
Files: `src/app/{pos,purchase-orders,petty-cash}/page.jsx` and modules, `src/components/AppHeader.jsx`, `AppHeader.module.css`, `src/lib/{storage,useDay}.js`, `src/app/layout.jsx`, `src/styles/globals.css`, `__tests__/storage.test.js`
Summary: Built the three daily-operation pages with a shared logo header.
Tests: 17 unit passed and production build compiled in the sandbox.
Notes / Follow-ups: `GCash` and `Maya` are separate tags.

### [2026-12-21] Foundation (Status: Done)
Files: `src/styles/globals.css`, `src/lib/{menuSeed,storage,calculations}.js`, `__tests__/{calculations,storage}.test.js`
Summary: Set up color tokens, menu seed, storage helpers and cash math.
Tests: 15 unit passed in the build sandbox.
Notes / Follow-ups: Menu discrepancies flagged in `note` fields.
