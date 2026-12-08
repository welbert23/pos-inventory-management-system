# Point of Sales & Inventory Management System

MySQL-backed POS and inventory system for a small food operation. The browser app is static; all business data lives in a local MySQL database. There is no cloud database and no Firebase.

## Repositories

| Repository | Contents |
|---|---|
| This public repo | Static frontend (`app/`), generated GitHub Pages site (`docs/`), and the Pages build script. No PHP, credentials, tunnel URLs, or customer data. |
| Private server repo | `api.php`, private config, database schema, PowerShell launchers, logs, and backups. Never publish its config or generated URL files. |

## How the system works

The functional flow has five stages: entry, delivery, frontend, API/server, and database. The same `api.php` and the same MySQL database are used in both local and live mode.

![POS inventory system architecture](docs/diagrams/pos-architecture.png)

*Editable source: [`pos-architecture.html`](docs/diagrams/pos-architecture.html) · vector: [`pos-architecture.svg`](docs/diagrams/pos-architecture.svg).*

Local mode serves both the frontend and the API through XAMPP. Live mode publishes only the static frontend to GitHub Pages; the browser reaches the private API through a short-lived Cloudflare tunnel. The public build has no embedded API URL.

`start-live` starts 3 tunnels by default (configurable up to 5), saves the URL list in the private server folder, rebuilds the public site with an empty API config, and generates a seed URL. The seed URL carries a comma-separated API URL list. The browser saves that list once, cleans the address back to the short URL, and automatically tries the next tunnel if one stops responding.

### What each stage does

| Stage | Detail |
|---|---|
| Entry | A signed-in user performs an action from a browser. The role decides which buttons are visible. |
| Delivery | Local mode uses the XAMPP URL. Live mode uses the GitHub Pages build plus the tunnel pool. The seed URL is only needed once per device to store the API URL list. |
| Frontend | `00-api-url.js` and `00-core.js` resolve the API URL, attach the token, and call `apiFetch(action, payload)`. `99-init.js` runs `boot()`: show login without a token, otherwise call `bootstrap` and render the role-aware menu. |
| Server | Private launchers start/repair MySQL and Apache. `api.php` loads the private config, verifies the HMAC token and role, then runs one SQL action. |
| Database | MySQL is the source of truth. Bootstrap returns small reference data; major record lists use server-side pages of 200 rows, while dashboard and reports use server-side summary endpoints. The page size limits each request, not the amount of data MySQL can store. |

Inventory, Ingredients, Customers, Sales History, Users, Activity Log, and Security use server-side pagination. On pages that offer CSV export, the export is generated independently of the current page.

### API actions

| Action | Allowed role / scope | Result |
|---|---|---|
| `login` | Anyone with valid credentials | Rate-limited check; returns a signed 12-hour token. |
| `logout` | Signed-in user | Revokes the current token. |
| `bootstrap` | Signed-in user | Returns user and category reference data; large record sets are fetched separately. |
| `records` | Role-scoped | Search and paginate items, ingredients, customers, users, and transactions. |
| `records-save` | Superadmin, Client, Inventory (per table) | Applies bounded record upserts/deletions without replacing rows outside the submitted page. |
| `stock-adjust` | Superadmin, Client, Inventory | Adds stock atomically so concurrent sales cannot be overwritten by stale list data. |
| `records-export` / `sales-export` | Role-scoped | Streams complete CSV exports from MySQL, independent of the current page. |
| `cashier_sale` | Superadmin, Client, Cashier | Atomic sale with FEFO ingredient deduction, transaction rows, and audit row. |
| `save` | Legacy compatibility; full replacement is Superadmin-only | Normal app edits use `records-save`; destructive replacement requires an explicit import flag. |
| `audit` | Signed-in user | Writes one before/after activity row. |
| `logs` | Superadmin, Client | Reads recent activity history. |
| `security-login-attempts` | Superadmin | Reads recent failed-login counters, active lockouts, and IP blocks; never returns passwords. |
| `security-block-ip` / `security-unblock-ip` | Superadmin | Permanently blocks an IP from all POS API actions until a Superadmin removes the block. |
| `schedules` / `schedule-save` | Read: signed-in user. Save: Superadmin, Client | Reads or writes the two-week schedule; only Cashier and Inventory users can be scheduled. |
| `attendance` / `punch` | Signed-in user | Reads role-scoped attendance or records the caller's own time in/out. |
| `roles` | Superadmin | Lists roles and saves/deletes custom role definitions with permission grants. |
| `archive-preview` / `archive-create` | `archive.export` | Counts and snapshots selected date-range records for archival. |
| `archive-export` | `archive.export` | Downloads manifest-verified CSV files, split into Excel-compatible parts. |
| `archive-export-ack` / `archive-purge` | `archive.export` + `archive.purge` / `archive.purge` | Confirms exact export counts and required CSV parts before resumable deletion. |

### Two common flows

1. **Opening the app:** browser loads the static page → API URL list and token are resolved → `bootstrap` returns small reference data → the router renders the Dashboard and fetches page-sized lists or server aggregates as needed. Visited menu screens are cached in memory for the current tab: returning to one shows its last view immediately while fresh API data loads, so the display may be briefly stale. This cache is not persisted and is not the source of truth.
2. **Making a sale:** cart is confirmed → `cashier_sale` is posted → the API checks ingredient batches by nearest expiry, deducts stock, inserts the transaction and items, writes an audit row, and commits → the receipt and updated stock return to the browser.

If the API is unreachable, supported record edits are queued as per-record deltas in `localStorage` and the status chip shows `DB offline — queued`. On the next app load or manual **↻ Reload DB**, `pushQueued()` replays those deltas and then a fresh `bootstrap` reloads reference data. Paginated caches are not safe for a full-table import.

## Access

- Local frontend: XAMPP URL for `pos-inventory-management-system`
- Live frontend: <https://welbert23.github.io/pos-inventory-management-system/>
- API: private `api.php`, reached from localhost or a tunnel
- Database: MySQL database `pos_inventory`

Start/repair is handled by the private server launchers (`start-pos.bat`, `start-live.bat`, `stop-pos.bat`). Live access requires `cloudflared`.

## Roles

| Role | Access |
|---|---|
| Superadmin | Everything, including Users/Roles, DB tools, full audit history, failed-login events, and IP blocks |
| Client | Editable broad business access; no Users or DB tools |
| Cashier | POS checkout, permitted sales/customer history, attendance, and read-only catalog views |
| Inventory | Add/edit items and ingredients, stock adjustments, recipes, and permitted attendance; no delete and no POS |

Superadmin can edit the built-in role grants and create custom roles by permission category from Users → Manage Roles or directly through `+ Add Role` in the Add User role dropdown. Custom roles start with no permissions; user/role administration remains Superadmin-only, and Superadmin access cannot be removed. The API checks each permission server-side; frontend controls are only a matching UX layer.

## Historical data archive

The Archive page can prepare CSV exports for sales (including sale items), activity, attendance, and security history over a selected date range. Each job records the exact selected rows and hashes; changed or missing records invalidate export/purge. Exports are split into parts of up to 100,000 rows. The user must download every part, confirm the displayed exact counts, and have both export and purge permission before deletion can begin. Purges run in resumable batches; sales and their line items are handled together. This is a manual archive workflow, not an automatic retention policy or a guarantee of physical disk-space reclamation.

## Main menu

These are the buttons shown in the sidebar:

- Dashboard
- Point of Sale
- Inventory
- Ingredients
- Sales History
- Customers
- Time In/Out
- Reports
- Users
- Activity Log
- Security (permission-gated failed-login monitoring and IP blocking)
- Archive (permission-gated historical export and purge)

## Frontend modules

| File | Purpose |
|---|---|
| `00-api-url.js` | Runtime API config; empty in the public Pages build |
| `00-core.js` | API URL resolution/fallback, category management, MySQL sync, audit, token and migration helpers |
| `10-router-auth.js` | Navigation, in-memory menu view cache, login/logout |
| `20-dashboard.js` | Dashboard |
| `30-pos.js` | POS, cart, checkout, receipts |
| `40-inventory.js` | Inventory CRUD and stock |
| `45-recipes.js` | Item recipes / bill of materials |
| `50-ingredients.js` | Ingredients, expiry batches |
| `60-sales.js` | Sales history, void, CSV export |
| `70-customers.js` | Customers |
| `80-attendance.js` | Time in/out, schedules, and audited Superadmin attendance corrections |
| `85-logs.js` | Activity Log |
| `86-security.js` | Superadmin failed-login monitor and permanent IP blocking |
| `90-reports.js` | Current-calendar-month sales report with daily chart, totals, and best sellers |
| `95-users.js` | User and role management |
| `96-modal.js` | Modal helpers |
| `97-archive.js` | Historical CSV export and acknowledged, resumable purge |
| `99-init.js` | Bootstrap, loaded last |

`docs/` is generated from `app/` by `tools/build-pages.ps1`. Do not edit `docs/` by hand.

## Data and security

- Database: `pos_inventory` in local MySQL.
- Main tables: users, roles, role_permissions, categories, meta, items, item_recipes, ingredients, customers, transactions, transaction_items, attendance, schedules, audit_log, login_attempts, login_attempt_history, ip_blocks, revoked_tokens, archive_jobs, archive_job_rows.
- Superadmins manage business data through the UI. Category renames update linked records and used categories cannot be deleted; schedules can be removed without deleting attendance history. Attendance corrections require a reason and are audited; attendance rows cannot be deleted. Sales remain POS-created and can be voided, not edited or deleted. Internal/security tables are not exposed as generic editable tables.
- Login is rate-limited. Superadmins can review up to 10,000 failed-login counters from the last 24 hours in Security, paginated 200 per page; successful login clears the matching counter. Superadmins can permanently block an IP from all API actions; access returns only after a Superadmin unblocks it. The current administrator IP cannot be blocked. This application-level block does not stop requests reaching the Cloudflare tunnel. Log out revokes the token server-side; password resets bump `token_epoch` to sign out other sessions.
- `config.local.php`, `api-url.txt`, `api-urls.txt`, and logs stay in the private server; `live-url.txt` and `seed-url.txt` are generated under `POS-System\app\runtime` (gitignored); backups live in `POS-Backups`.
- `file://` requests are rejected by default. If `allow_file_origin` is explicitly enabled, only the app's allowlisted actions are accepted; keep it disabled for normal operation.

## Glossary

Beginner and program terms used in this README and in the code:

| Term | Meaning |
|---|---|
| `HTML` | Markup language that structures the page: buttons, inputs, tables, and modals. |
| `CSS` | Stylesheet language that controls layout, colors, spacing, and responsive behavior. |
| `JavaScript` / `JS` | Browser programming language. All POS behavior lives in the numbered JS files. |
| `PHP` | Server-side language. `api.php` is the only PHP entry point. |
| `SQL` | Language for reading and changing database rows with `SELECT`, `INSERT`, `UPDATE`, and `DELETE`. |
| `MySQL` | Database engine that stores `pos_inventory`. It is the source of truth. |
| `HTTP` / `HTTPS` | Web request/response protocol; HTTPS adds encryption. |
| `JSON` | Text format used to exchange data between the browser and `api.php`. |
| `API` | Defined way for the frontend to call the backend. Here it is `api.php?action=...`. |
| `GET` / `POST` | HTTP methods: GET reads, POST sends data such as a login or sale payload. |
| `DOM` | Browser object representation of the HTML that JavaScript updates. |
| `frontend` / `backend` | Browser side / server side of the system. |
| `database` / `table` / `row` | Organized data store / collection of records / one record. |
| `app/` | Source frontend folder. `docs/` is the generated GitHub Pages copy. |
| `api.php` | The single private PHP endpoint and router for all API actions. |
| `apiFetch()` | Frontend helper that calls `api.php?action=...` and attaches the token. |
| `bootstrap` | Action that returns user/category reference data; large collections are loaded through paginated endpoints. |
| `records-save` | Action that applies bounded upserts/deletes for changed records. |
| `save` | Legacy full-database import action; destructive replacement requires an explicit Superadmin import. |
| `cashier_sale` | Atomic sale action with FEFO ingredient deduction and audit write. |
| `FEFO` | First-expiring, first-out: ingredient batches are consumed by nearest expiry first. |
| `token` / `X-POS-Token` | Signed 12-hour credential sent with each request. |
| `bcrypt` / `HMAC-SHA256` | Password hashing and token signing used by the private API. |
| `token_epoch` | Per-user counter bumped on password reset to invalidate older sessions. |
| `role gate` | Server-side `requireRole()` check; frontend buttons are hidden to match. |
| `localStorage` | Browser storage for token, URL list, a bounded offline cache, and queued record deltas. |
| `offline queue` | Record-level changes saved locally when the API is unreachable, then replayed by `pushQueued()` after bootstrap. |
| `seed URL` | One-time link carrying a comma-separated API URL list. |
| `tunnel pool` | 3 short-lived Cloudflare HTTPS tunnels by default (configurable up to 5), with automatic fallback. |
| `build-pages.ps1` | Script that copies `app/` to `docs/` and blanks the API config before publishing. |

## Troubleshooting

| Symptom | What to do |
|---|---|
| Stale UI after an update | Hard refresh, or run the local launcher again |
| `DB offline - queued` (bootstrap) / `DB offline — queued` (save) | Start XAMPP/MySQL again, then reload the app or click **↻ Reload DB** to sync the queue |
| `Session expired` | Sign in again |
| Live URL 404/CORS | Run `start-live` again; tunnel URLs change on restart |
| No schedule flags | Set a schedule as Superadmin/Client first |

Detailed internal documentation lives alongside the repositories in the project's `Documentation` folder.
