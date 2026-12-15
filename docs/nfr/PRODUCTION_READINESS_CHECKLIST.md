# StoreVize — Production Readiness Checklist

**Assessment Date:** 2026-12-13  
**Current Readiness Status:** **READY FOR STAGING**

---

## 1. Application & Codebase Readiness (Verified in This Environment)

- [x] **TypeScript & Production Build**: `tsc --noEmit` exits `0`; `vite build` succeeds in `1.04s` with `0` chunks > 500 kB (`ConnectorsHubSection` lazy-loaded at `103.01 kB` / `16.83 kB` gzip; `theme-catalog` at `96.86 kB`).
- [x] **Unit & Domain Logic Tests**: `src/shared/commerce-engine.test.ts` + `src/shared/connectors.test.ts` — **16/16 passing** (91 themes, INR/GST/PhonePe/Paytm, all 22 connectors, allowlisted outbound host validation, volumetric rate engine, CSV formula safety, settlement TCS math, tracking state machine).
- [x] **91-Theme E2E & NFR Suite**: `src/backend/themes-e2e-nfr.test.ts` — **2/2 passing** (all 91 themes live-switched via API with `18.88 ms` p95 switch, `6.56 ms` p95 cached read, ETag `304`, `403` tenant isolation, `400` validation).
- [x] **22 Marketplace & Logistics Connectors E2E & NFR Suite**: `src/backend/connectors-e2e-nfr.test.ts` — **5/5 passing** (all 12 marketplaces + all 10 aggregators/carriers, `403` tenant isolation, `400` live-without-env & COD/reverse-QC guards, idempotent AWB booking, IndiaMART B2B BuyLeads, COD UTR settlement, NDR/RTO, `401` forged webhook rejection + replay deduplication, `< 150 ms` p95 rate latency).
- [x] **Security, Isolation, Concurrency & Load Suite**: `src/backend/nfr-verification.test.ts` — **10/10 passing** (`125.70 ms` p95 under 100 concurrent cached storefront requests after pre-serialized Buffer & snapshot stripping).
- [x] **Dependency Vulnerabilities**: `bun audit` — **0 vulnerabilities across 363 packages**; unused packages removed.
- [x] **Multi-Tenant Isolation**: Verified `403 Forbidden` across all cross-tenant store & connector routes + PostgreSQL `FORCE ROW LEVEL SECURITY` migration `002`.
- [x] **Payment & Webhook Integrity**: Unsigned/forged payment verification blocked (`400`); duplicate verification blocked (`409`); PhonePe `X-VERIFY`, Paytm HMAC, and Connector `X-StoreVize-Signature` HMAC-SHA256 verified with replay protection.
- [x] **Inventory Concurrency & Idempotency**: Zero overselling under 12 parallel checkouts; `Idempotency-Key` prevents duplicate order creation, duplicate stock deduction, and duplicate AWB generation.
- [x] **Observability & Probes**: `/api/v1/platform/health/live`, `/health/ready`, Prometheus `/metrics`, `X-Request-Id`, and redacted structured JSON logs verified.
- [x] **Accessibility & Mobile Responsiveness**: Playwright CLI verified both `1440x900` and `390x844` across 91 themes and the Marketplaces & Logistics Hub (`0` console errors, `0` failed requests, `0` horizontal overflow).
- [x] **Backup & Restore Verification**: `scripts/backup-restore.sh` tested end-to-end (`backup` -> SHA-256 `verify` -> `restore` -> record parity confirmed).
- [x] **Graceful Shutdown & Container Hardening**: Non-root multi-stage Dockerfiles, `SIGTERM`/`SIGINT` drain handlers in `server.ts` and `worker.ts`, Nginx gzip/rate-limits/timeouts.

---

## 2. External Infrastructure Gates Required Before Production Go-Live

These items require target cloud/self-hosted infrastructure outside the single-container preview environment:

- [ ] **Managed PostgreSQL 16**: Provision primary + replica DB, set `DATABASE_URL`, apply migrations `001` and `002`, and verify `EXPLAIN ANALYZE` under staging dataset volume.
- [ ] **Shared Redis 7 Cluster**: Wire `REDIS_URL` for distributed rate-limiting, cache invalidation, and JWT revocation if running >1 API replica behind a load balancer.
- [ ] **Production Secrets**: Generate a 64-char `SESSION_SECRET`, set `ALLOW_DEMO_LOGIN=false`, configure `CORS_ORIGINS` to production domains, and set live PhonePe / Paytm / Stripe / Razorpay credentials in your secrets manager.
- [ ] **TLS / HTTPS Termination**: Configure ACM / Let's Encrypt certificates on Nginx or cloud load balancer and enforce HTTPS redirects.
- [ ] **Automated Scheduled Backups & Alerting**: Schedule `scripts/backup-restore.sh backup` via cron/K8s CronJob to encrypted off-site S3 storage, and connect Prometheus (`monitoring/prometheus.yml`) to Alertmanager/PagerDuty for 5xx spike, DB readiness, and dead-letter job alerts.
