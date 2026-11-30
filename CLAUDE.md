# IMS — context for the next session

Multi-branch **Inventory Management + POS** for **several separately registered businesses with one owner** (e.g. a grocery chain and a shoe shop: each its own PAN, catalog, invoices, reports and branches; ~10 branches in Nepal), made **Nepal IRD-compliant**. An **operator console** (`console/`, its own project; served on :8443 or `IMS_CONSOLE_DOMAIN`, or hosted elsewhere — `console/README.md`) creates businesses, branches and admin accounts and replaces most `.env` settings and CLI jobs.
Source specs: `ims-design-doc (3).md` (architecture) and `payment.md` (IRD/VAT/CBMS rules). Both are in the repo root.

**IRD compliance work is paused (2026-11-06).** The business is VAT-registered but not applying for IRD listing soon. Keep the existing VAT/invoice/append-only behaviour working, keep CBMS off, and don't start new IRD features (Annex 5/13, live CBMS, listing evidence) unless the owner asks.

**Read these before changing anything:**

| Doc | What it covers |
|---|---|
| `docs/STATUS.md` | What's built, what's left, open decisions |
| `docs/ARCHITECTURE.md` | Apps, request flow, the key flows (checkout, offline, CBMS) |
| `docs/CODE-GUIDE.md` | File-by-file tour, how to make common changes, conventions |
| `docs/DATABASE.md` | Every table, constraints, append-only triggers, ERD |
| `docs/API.md` | Every endpoint, permissions, request/response shapes |
| `docs/ird-questions.md` | Assumptions waiting on IRD/accountant answers |
| `docs/compliance-checklist.md` | payment.md item → status |

## Stack
- **backend/**: Django 5.2 + DRF, session auth + CSRF (not JWT), PostgreSQL in prod (SQLite fallback for dev). Python venv at `backend/.venv`.
- **frontend/**: React 19 + TypeScript + Vite PWA (react-router 7, idb, qrcode). Dev server proxies `/api` → `127.0.0.1:8000`.
- Apps: `tenancy, accounts, catalog, inventory, sales, purchasing, reporting, admin_extras, compliance, staff`.

## Run / test
```bash
cd backend && .venv/bin/python manage.py migrate && .venv/bin/python manage.py seed_demo   # 2 demo businesses + `operator` (refuses if data exists; `flush` first)
.venv/bin/python manage.py runserver 127.0.0.1:8000
cd frontend && npm run dev            # http://localhost:5173  (Vite binds IPv6 localhost, not 127.0.0.1)
cd console && npm install && npm run dev   # operator console on http://localhost:5174 (sign in as `operator`)
cd backend && .venv/bin/python manage.py create_platform_admin --email you@x.com   # first operator on a real install; add --reset for a forgotten operator password (hosted DB: scripts/hosted_operator.py)
# demo logins (password demo-pass-123): admin (owner, both businesses), manager, cashier, cashier_pkr, clerk, viewer, manager_brt, manager_shoes; operator (console)

cd backend && .venv/bin/python manage.py test                 # 273 tests, SQLite (4 Postgres-only skipped)
.venv/bin/python scripts/test_with_postgres.py                # same suite on embedded Postgres (pgserver) — triggers + concurrency
cd frontend && npm test && npx tsc -b && npm run build   # 177 tests; `npm run lint` (oxlint)
cd console && npx tsc -b && npm run build              # console (src/shared/ = copies from frontend/src: `npm run sync-shared`)
```
Last verified: all green on 2026-11-09 (SQLite, embedded Postgres, and a full local Docker staging run incl. backup, restore drill and point-in-time restore). CI: `.github/workflows/ci.yml` (backend on Postgres + ruff, frontend, console, image build). Backend lint: `.venv/bin/ruff check .` (`backend/ruff.toml`).
Hosted split (Vercel frontends + Render backend + Supabase DB): `docs/DEPLOYMENT.md` last section; `vercel.json` in `frontend/` and `console/`, backend guard `ims/platform_guard.py`.
**The live Render service does not migrate on deploy** (found 2026-11-22: no working `IMS_MIGRATE_DATABASE_URL`). A change with a migration needs the owner to run `backend/scripts/update_hosted_db.py` against Supabase; say so in the hand-over.
Docker: `cp .env.example .env && docker compose up -d --build` (see `docs/DEPLOYMENT.md`; not yet run on a real Docker host).

## Invariants (don't break these)
1. **Money is integer paisa** (`BigIntegerField`), never float. Rates are `Decimal`. Pricing math uses exact `Fraction`, rounded half-up only when stored.
2. **Tax = discount before tax, sum per rate, round once** (`sales/pricing.py`). `frontend/src/lib/pricing.ts` is a line-for-line port. **Change both**, then regenerate the shared vectors with `backend/scripts/gen_pricing_vectors.py`. Check old vectors still match first.
3. **Lock order**: the open `CashierShift` row (cash checkout and `close_shift`), then `InventoryItem` rows sorted by `product_id` (`inventory.services.lock_items`), then the `DocumentSequence` row. Use `select_for_update(of=("self",))` whenever you `select_related` a nullable FK (Postgres rejects FOR UPDATE on outer joins; SQLite hides this).
4. **Gapless numbering** only via `sales.numbering.allocate` (a locked row, never a DB sequence). Default series is **per branch + fiscal year** (`KTM-2083-84-000001`). Prefixes: `CN-`, `DN-`, `PR-`.
5. **Issued tax documents are append-only**: `compliance.appendonly.AppendOnlyModel` (model guard) + Postgres triggers (`compliance/migrations/0003`). After issue, only cancellation/review columns may change. Never `.update()` an issued sale; seed/backfill code must set values *before* issue (e.g. `checkout_cash(now=...)`).
6. **Every stock change writes a `StockMovement`**. `quantity_on_hand` is a cache (`manage.py reconcile_stock` verifies it).
7. **Tenant isolation, two levels.** *Business* (`Organization`): catalog, suppliers, customers, settings, roles and reports belong to one business; filter on `request.org` (`ims.api.OrgScopedMixin`, `OrgFieldsMixin` for related fields) and pass the business explicitly (`get_settings(org)`, `rules_for(org)`, `fonepay.server_settings(org)`; there is no "first org" fallback). *Branch*: `ims.api.BranchScopedMixin`. `tenancy.middleware` sets `request.branch` (`X-Branch-Id`/session) and `request.org` (the branch's business, else `X-Org-Id`/session). A business-wide role (`UserBranchRole` with `branch=NULL`) applies only inside its own business. `inventory.services.lock_items` and `price_cart` refuse another business's products. `tenancy/tests/test_multibusiness.py` is the isolation contract. **Writes that change one branch's data name it in the body** (`branch`), never just the header: views use `accounts.permissions.target_branch` / `HasTargetBranchPerm` (or `PerActionPermissionMixin.target_perms`), the UI a `BranchPicker` (locked for one-branch roles). Stock screens read `inventory.queries.branch_stock` (every product, LEFT JOIN, never-stocked = 0 / "Not stocked here"); tiles and dashboards count the same rows (`stock_counts`).
8. **BS dates** come from `compliance.bs` (nepali-datetime). Fiscal year label `2083-84`, CBMS format `2083.084`, dates `YYYY.MM.DD`. 2026-10-25 = 2083.07.08.
9. **CBMS** is an outbox (`CbmsPost`) written in the same transaction as the document; `manage.py cbms_sync` posts it. `mock://` base URL = in-process double.
10a. **Operator console** (`/api/v1/platform/…`, `admin_extras/platform.py`): `User.is_platform_admin` only, always needs an emailed code, holds no business roles. nginx returns 404 for `/api/v1/platform/` on the IMS host and serves it only on the console server block (`IMS_CONSOLE_ALLOW`).
10b. **Settings live in the database**: SMTP/sign-in rules in `admin_extras.SystemSettings` (email sent by `admin_extras.mail.DatabaseSmtpBackend`), shop rules in `tenancy.BusinessRules`, tax in `ComplianceSettings`, FonePay in `FonepaySettings`/`FonepayMerchant`. Only secrets and security guard rails stay in `.env`.
10. **The running app uses the least-privilege DB role `ims_app`** (row access only). Migrations run as the owner, followed by `manage.py ensure_db_roles`. New features must not need DDL or TRUNCATE at runtime.
11a. **Idempotency keys are per branch**: `sales.services._idempotent` returns an existing sale only to its own branch; a key seen at another branch is refused. Any customer on a sale must be the branch's or business-wide (`customer_allowed`).
11b. **Manager approval at the register shares the sign-in lockout** (`accounts.permissions.verify_approver` → `ApprovalDenied`; the failed attempt is logged by `ims.api.exception_handler` after the rollback).
11. **Client IP = `ims.net.client_ip(request)`** (trusted-proxy aware). Never read `X-Forwarded-For` directly.
12. Service functions raise `django.core.exceptions.ValidationError`; `ims.api.exception_handler` turns it into a 400.

## Gotchas learned the hard way
- **Errors the app shows**: every `/api/` error is JSON `{detail, code?, retry_after?}` (Django pages via `ims/errors.py`, nginx 429/413 via `deploy/nginx/snippets/ims-json-errors.conf`). Rate limits return `accounts.views.too_many(...)` so the UI can count down; `ApiError.code`/`.retryAfter` in `frontend/src/lib/api.ts`. Codes are listed in `docs/API.md` (Conventions).
- **Numbers people type**: backend reads raw request numbers only through `ims.api.to_int(value, field, min_value=…, max_value=…)` (caps `MAX_PAISA`/`MAX_QTY`; refuses decimals, "1,000", "1e3", bools) and model fields carry Min/Max validators; `ims/test_input_numbers.py` fires bad values at every write endpoint (a new numeric input must be added there). DRF wording is rewritten to plain sentences (`ims.api.plain_errors`). Frontend: quantities use `QtyInput`, rupees `MoneyInput` + `moneyProblem()` shown via `<Field error=…>` (never a silently disabled button); parsers in `lib/money.ts` accept "Rs 500", "500/-", "10%" and Nepali digits. Don't add `<input type="number">`. A disabled button gets `why=`; a count someone must act on links to its list (`Tile onClick`, `AttentionList to`); read-only roles get `<ViewOnly>`; submit handlers start with `setError(null)`.
- DRF reserves `?format=` → report exports use **`?export=xlsx|pdf|xml|csv`**.
- Noto Sans Devanagari has **no Latin glyphs**: PDFs use Helvetica plus `documents.mixed()` to wrap Devanagari runs.
- React StrictMode double-runs effects: anything that POSTs from an effect must be idempotent (FonePay modal keeps one idempotency key per attempt).
- `manage.py flush` also wipes the migration-seeded tax categories; `seed_demo` re-runs that seed.
- **UI style (2026-11-30: native macOS / iOS). This replaces every earlier style note (graphite + green, IBM Plex everywhere, "no gradients, no motion"); don't bring those back.** Feels like a well-made Mac app.
  - **Type & figures:** system stack (`-apple-system`, "SF Pro", Inter Variable fallback via `@fontsource-variable/inter`); money and counts in the UI face with **tabular numbers** (`.fig`, `td.num`); a mono face only for codes, SKUs and the thermal receipt. Large-title `h1` 28/700, `h2` 17/600.
  - **Layout:** 8pt spacing grid (4 for tight pairs); generous whitespace but no empty-looking pages. Radius 6/8/12/14.
  - **Colour:** one accent (system blue: `#0066cc` light, `#0a84ff` dark) for primary actions, selection, links and the main chart; status colours only for status. **Light and dark are both designed** (`html[data-theme]`, tokens at the end of `index.css`), not inverted; appearance = light/dark/system per device (`lib/theme.ts`, Account → Appearance).
  - **Surfaces:** translucent sidebar and toolbar (backdrop-filter blur); grouped inset lists like iOS Settings (`.group` / `.group-body` / `.row`); **segmented controls** instead of pill rows (`Segmented`, and `Tabs` renders as one); sheets and popovers instead of full pages (`Modal` = centred sheet on desktop, bottom sheet with grabber on phones); hairline (0.5px) separators between rows.
  - **Motion:** spring-based (`--spring`, `--bounce`), short (150–300 ms), transform/opacity only: sheet slide-up, list row insert/remove, number count-up on tiles, tab content cross-fade (`TabPanel`), button press scale. **Respect `prefers-reduced-motion`** (everything rests). No looping or decorative animation (a busy button's spinner is the one functional exception).
  - **States:** every empty state says what goes there and gives the one action to fill it (`EmptyState` / `EmptyRow`); every loading state is a static skeleton shaped like the final layout. Every control has hover, focus ring, pressed, disabled-with-reason (`why=`), loading and error states.
  - **Shared pieces (use these, don't re-invent):** `components/ui.tsx` (Button, Field, Segmented, Switch, Tabs/TabPanel, Modal, EmptyState, SearchField, Avatar, Badge, ViewOnly, Guide, skeletons), `Icon.tsx` (one outline set, 24 grid, 1.6 stroke; names say meaning: `download` = export, `upload` = choose a file, `building` = a business, `store` = a branch, `landmark` = tax/IRD only), toasts (`lib/toast.ts` + `Toaster`: outcomes, with Undo where possible; form errors stay next to fields), the notification centre (`NotificationCenter`, `lib/notices.ts`: existing endpoints only), the command palette (⌘K / Ctrl+K, `CommandPalette`), `DatePicker` (BS + AD from `lib/bs.ts`, generated by `frontend/scripts/gen-bs-calendar.py`), `BranchPicker`.
  - **Keyboard:** visible focus rings, Esc closes sheets and popovers, arrows move segmented controls, ⌘K jumps anywhere.
  - The **operator console** stays deliberately different (ink-blue `#2f4b8f`, dark graphite frame, `console/src/console.css`); its `src/shared/` copies are refreshed with `npm run sync-shared`.

## Where things are
- Checkout, returns, notes, printing: `backend/sales/services.py`. Numbering: `sales/numbering.py`. Pricing: `sales/pricing.py`.
- IRD/CBMS/reports/documents: `backend/compliance/` (`cbms.py`, `reports.py`, `documents.py`, `exports.py`, `bs.py`).
- Product photos: `backend/catalog/images.py` (content-addressed WebP in `MEDIA_ROOT`, `media` volume); POS side `frontend/src/lib/images.ts` + `public/sw.js` (cache `ims-media-v1`). POS catalog is cache-first with a `version` check (`pos/catalog/?version=`).
- Stock logic: `backend/inventory/services.py`. Purchasing + purchase VAT: `backend/purchasing/services.py`.
- POS UI and offline logic: `frontend/src/pages/Pos.tsx`, `src/lib/{offline,sync,printer,pricing}.ts`.
- Hardware (browser-only WebUSB/WebSerial, per-till settings in IndexedDB): `src/lib/devices/`, `src/lib/barcode.ts`, `components/{DeviceSettings,CameraScanner,LabelPrint}.tsx`, `pages/CustomerDisplay.tsx` (`/customer-display`, no login, same browser only). A tablet as customer display: `/display` + `backend/sales/display.py` (pairing token, no session; only ever exposes that till's customer screen).
