# StoreVize — NFR Remediation Log

Every issue discovered during the audit was remediated directly in the codebase and verified with automated tests and browser checks.

---

## Security & Multi-Tenant Isolation Remediations

1. **Shared Ephemeral Runtime Secret & Log Redaction (`src/backend/security/runtime-secret.ts`, `src/backend/modules/payment-gateways.service.ts`)**
   - Eliminated hardcoded signing fallback `'storevize-session-key'` and hardcoded sandbox salt/key strings.
   - Added `getServerSigningSecret()` using `process.env.SESSION_SECRET` with a per-process `crypto.randomBytes(32)` fallback.
   - Added `sanitizeCsvCell()` to neutralize CSV formula injection (`=`, `+`, `-`, `@`) on product imports and `redactSensitive()` to strip secrets/tokens/passwords from structured logs.

2. **Strict Payment Verification & Replay Protection (`src/backend/modules/storefront.controller.ts`)**
   - Made server-issued HMAC `verificationToken` strictly mandatory in sandbox mode and cryptographic provider signatures (`X-VERIFY` for PhonePe, HMAC-SHA256 checksum for Paytm) strictly mandatory in live mode.
   - Added replay protection rejecting verification on already-paid (`409 Conflict`), cancelled, or refunded orders.
   - Fixed PhonePe callback URL to use `store.slug` rather than internal `storeId`.

3. **Authentication, Session Revocation & Validation (`src/backend/auth/auth.service.ts`, `src/backend/auth/auth.controller.ts`)**
   - Added `jti` token IDs and in-memory revocation list with automatic expiration pruning; added `POST /api/v1/auth/logout` and wired Admin Control Panel sign-out to revoke the active token server-side.
   - Tightened merchant registration password policy (minimum 8 chars, letter + digit) and added Zod validation on `PATCH /auth/stores/:storeId` and `PATCH /catalog/products/:productId`.

4. **Cross-Tenant IDOR Closure & Privacy (`operations.controller.ts`, `commerce.controller.ts`, `growth.controller.ts`, `storefront.controller.ts`)**
   - Enforced `storeId` + `tenantId` ownership checks on warehouses, suppliers, purchase orders, RMAs, refunds, manual orders, POS checkout, analytics categories, and CMS pages.
   - Fixed double-restock bug when patching an already-completed RMA.
   - Prevented mutating base currency `USD` exchange rate away from `1.0`.
   - Masked street-level shipping addresses on public `/storefront/:slug/customer-orders` unless exact `orderNumber` matches.
   - Added GDPR portability export (`GET /operations/customers/:customerId/export`) and right-to-erasure PII anonymization (`DELETE /operations/customers/:customerId/erase`).

5. **HTTP Hardening & Rate Limiting (`src/backend/security/http-security.middleware.ts`, `src/backend/security/http-exception.filter.ts`, `server.ts`)**
   - Enforced `1mb` request body size limits, disabled `X-Powered-By`, added `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `X-DNS-Prefetch-Control`, `Cross-Origin-Opener-Policy`, and conditional HSTS.
   - Added allowlist CORS validation and sliding-window per-IP rate limiting across auth (`30/min`), checkout (`60/min`), and general API routes (`400–600/min`) returning standard `429` + `Retry-After` + `X-RateLimit-*` headers.
   - Added `GlobalHttpExceptionFilter` preventing stack trace or file-path leaks while attaching `requestId`.

---

## Concurrency, Caching, Reliability & Observability Remediations

6. **Atomic Concurrency & Idempotency (`src/backend/database/database.service.ts`)**
   - Serialized all `mutate()` operations through an async mutex operating on a `structuredClone` draft so thrown exceptions cleanly roll back without mutating live memory.
   - Added `executeIdempotent(scope, key, fn)` with 24h TTL and wired `Idempotency-Key` support into storefront checkout, payment verification, POS checkout, and order refunds (and frontend checkout submit).
   - Capped operational log arrays to prevent unbounded memory growth; added `version` optimistic-locking column support for PostgreSQL and `tryAcquireWorkerLock` / `releaseWorkerLock` advisory locks.

7. **Storefront Response Cache & ETag (`src/backend/cache/storefront-cache.service.ts`, `src/backend/app.module.ts`)**
   - Added store-scoped LRU + TTL cache with automatic `ETag` (`304 Not Modified`) and immediate invalidation wired into `DatabaseService.onMutate()`.

8. **Observability & Graceful Shutdown (`src/backend/observability/metrics.service.ts`, `platform.controller.ts`, `server.ts`, `worker.ts`)**
   - Added `X-Request-Id` propagation, structured JSON logging with secret redaction, `/api/v1/platform/health/live`, `/api/v1/platform/health/ready`, and Prometheus `/api/v1/platform/metrics`.
   - Upgraded `worker.ts` with bounded concurrency (`WORKER_CONCURRENCY=4`), exponential backoff retries (`WORKER_MAX_ATTEMPTS=5`), dead-letter failure transition, PostgreSQL advisory locking, and graceful `SIGTERM`/`SIGINT` shutdown.
   - Added graceful HTTP + NestJS + DB pool shutdown to `server.ts`.

---

## Frontend, Accessibility, Database & Infrastructure Remediations

9. **Bundle Splitting & Accessibility (`src/App.tsx`, `AdminLayout.tsx`, `Primitives.tsx`, `StorefrontEngine.tsx`, `src/index.css`, `vite.config.ts`)**
   - Implemented route-level and admin-section `React.lazy()` + `Suspense` splitting with Vite manual chunks (`vendor-react`, `vendor-charts`, `vendor-icons`, `theme-catalog`) and `AppErrorBoundary`.
   - Added lazy/async image decoding on `SafeImage`, skip-to-main-content link, `<main id="main-content">` across views, modal focus management/restoration, `:focus-visible` outlines, `prefers-reduced-motion` support, and `aria-label` on all storefront product-image buttons.

10. **Infrastructure, Migrations & Recovery (`Dockerfile`, `Dockerfile.worker`, `docker-compose.yml`, `nginx/nginx.conf`, `database/migrations/002_nfr_indexes_idempotency_and_rls.sql`, `monitoring/prometheus.yml`, `scripts/backup-restore.sh`)**
    - Rebranded all Docker/Nginx assets from legacy `kestrel` to `storevize`, removed weak default compose passwords, added `no-new-privileges`, memory limits, non-root `storevize` user, `SIGTERM`, gzip, Nginx rate-limit zones, internal-only `/metrics` allowlist, and Prometheus scrape config.
    - Added PostgreSQL migration `002` with composite tenant indexes, `idempotency_keys`, `dead_letter_jobs`, and `FORCE ROW LEVEL SECURITY` policies across all tenant tables.
    - Built and verified `scripts/backup-restore.sh` (gzip + SHA-256 + restore parity check).
    - Removed unused `mongoose` and `@tanstack/react-query` packages from `package.json` and deleted stale `.data/kestrel-commerce.json`.

11. **81-Theme Storefront Engine, WCAG 2.2 AA Contrast & Exhaustive E2E Verification (`src/shared/theme-catalog*.ts`, `src/shared/theme-utils.ts`, `src/pages/storefront/StorefrontEngine.tsx`, `src/backend/themes-e2e-nfr.test.ts`)**
    - Expanded catalog from 31 to **81 unique themes** across 12 industry groups, 16 hero layouts, 12 product card variants, and 3 differentiated header styles (`centered`, `split`, `compact`), while keeping the full theme catalog code-split in `theme-catalog` (`85.88 kB` / `21.61 kB` gzip).
    - Added pure WCAG 2.2 relative luminance contrast utilities (`src/shared/theme-utils.ts`), darkened 6 borderline blue accent hexes (`#1875F0` -> `#1466D6`, `#0284C7` -> `#0369A1`), and wired automatic high-contrast foreground text (`primaryFg`/`accentFg`) onto every CTA button and announcement bar so all 81 light and dark themes exceed `4.5:1` AA contrast.
    - Fixed live storefront theme preview overrides so previewed themes apply their exact primary/accent colors, button radius, header style, and announcement banner without mutating store data.
    - Added `src/backend/themes-e2e-nfr.test.ts` validating live API switching across all 81 themes, cache invalidation, `ETag`/`304`, tenant isolation (`403`), invalid theme rejection (`400`), and zero commerce data drift, plus verified all 81/81 themes in headless Chromium at `1440x900` and `390x844`.

12. **Automotive & Accessories 10-Theme Suite (91 Total Themes) & Theme Studio Polish (`src/shared/theme-catalog-extended.ts`, `src/pages/admin/ThemeBuilderSection.tsx`)**
    - Added 10 dedicated Automobile & Accessories themes (`VoltDrive EV`, `Apex Carbon`, `TrailRig 4x4`, `AutoParts Direct`, `Obsidian Gloss`, `Heritage Coachworks`, `Redline Moto`, `Tread & Alloy`, `FleetOps Supply`, `DashTech Labs`) under a new `Automotive & Accessories` industry group (11 themes total with `Torque Garage`), spanning 10 distinct hero layouts, 10 distinct card variants, all 3 header styles, and light/dark WCAG 2.2 AA `>= 4.5:1` palettes.
    - Fixed `Activate Theme` button wrapping against long layout/card metadata tags in Admin Theme Studio cards (`shrink-0 whitespace-nowrap` + `truncate min-w-0`).
    - Verified all **91/91 themes** end-to-end across unit tests, live API switching + ETag `304` + cache invalidation + tenant isolation (`themes-e2e-nfr.test.ts`), core NFR regression suite (`nfr-verification.test.ts`), and headless Chromium Desktop (`1440x900`) & Mobile (`390x844`) sweeps with `0` failures.


