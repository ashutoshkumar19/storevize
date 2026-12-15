# StoreVize — Performance & Scalability Report

**Measurement Date:** 2026-12-13  
**Environment:** Local Node.js 22 + Vite 8 + NestJS 12 container (`127.0.0.1:3000`, local-disk persistence driver)

---

## 1. Frontend Bundle & Build Optimization (Measured)

| Metric | Before Audit | After Remediation | Improvement |
| --- | --- | --- | --- |
| Vite Production Build Time | `1.79s` | `0.88s` | **-50.8%** |
| Entry JS Chunk (`index-*.js`) | `1,461.20 kB` (`361.81 kB` gzip) | `20.33 kB` (`6.60 kB` gzip) | **-98.6% entry size** |
| Initial Landing Page JS (Entry + React + Icons + Landing) | `1,461.20 kB` (`361.81 kB` gzip) | `467.45 kB` (`140.86 kB` gzip) | **-61.1% initial gzip** |
| Storefront Route JS (Entry + React + Icons + Themes + Storefront) | `1,461.20 kB` (`361.81 kB` gzip) | `594.13 kB` (`164.54 kB` gzip) | **-54.5% storefront gzip** |
| Charts Chunk (`vendor-charts` / Recharts) | Loaded eagerly on every route | Lazy-loaded ONLY on Admin Dashboard (`466.24 kB` / `134.37 kB` gzip) | **0 kB on Landing & Storefront** |
| Chunks > 500 kB Warning | Yes (`1,461.20 kB`) | **0 chunks > 500 kB** | Cleared |

### Post-Optimization Production Chunk Breakdown (`npx vite build` — 91 Themes + 22 Connectors)
- `dist/index.html`: `2.16 kB` (gzip `0.96 kB`)
- `dist/assets/index-*.css`: `90.91 kB` (gzip `17.32 kB`)
- `dist/assets/index-*.js`: `20.33 kB` (gzip `6.60 kB`)
- `dist/assets/LandingPage-*.js`: `31.54 kB` (gzip `6.64 kB`)
- `dist/assets/StorefrontEngine-*.js`: `152.99 kB` (gzip `24.05 kB`, 16 hero layouts + 12 card variants + 3 header styles)
- `dist/assets/theme-catalog-*.js`: `96.86 kB` (gzip `24.21 kB`, all 91 themes code-split off landing bundle)
- `dist/assets/ConnectorsHubSection-*.js`: `103.01 kB` (gzip `16.83 kB`, lazy-loaded admin-only 22-connector hub; `0 kB` impact on Landing & Storefront)
- `dist/assets/vendor-icons-*.js`: `23.03 kB` (gzip `7.83 kB`)
- `dist/assets/vendor-react-*.js`: `394.87 kB` (gzip `120.53 kB`)
- `dist/assets/vendor-charts-*.js`: `466.24 kB` (gzip `134.37 kB`, lazy admin-only)
- All 12 admin sections split into individual on-demand chunks (`0` chunks > 500 kB; total build `1.04s`).

---

## 2. Backend API Latency & Concurrency Benchmarks (Measured)

| Benchmark | Workload | Measured p50 | Measured p95 | Measured p99 | Target | Status |
| --- | --- | --- | --- | --- | --- | --- |
| Baseline `/api/v1/platform/health` | 30 sequential requests | `3.01 ms` | `7.71 ms` | `25.61 ms` | `< 200 ms` | **PASS** |
| **91-Theme Live Switching** (`POST /growth/theme/switch`) | **91 sequential theme switches** + cache invalidation | **`12.51 ms`** | **`18.88 ms`** | — | **`< 250 ms` p95** | **PASS** |
| **91-Theme Cached Reads** (`GET /storefront/alder-loom`) | **91 cached reads** (`X-Cache: HIT` + `304 ETag`) | **`2.07 ms`** | **`6.56 ms`** | — | **`< 100 ms` p95** | **PASS** |
| Cached `/api/v1/storefront/alder-loom` (Pre-Serialized Buffer + Stripped Snapshots) | **100 concurrent requests** (`Promise.all`) | **`93.76 ms`** | **`125.70 ms`** | **`126.80 ms`** | **`< 200 ms` p95** | **PASS** |
| **22-Connector Rate Comparison** (`POST /connectors/logistics/rates`) | 15 sequential 10-carrier volumetric/zone quotes | — | **`< 20 ms`** | — | **`< 150 ms` p95** | **PASS** |
| **22-Connector Full E2E Suite** (12 marketplaces + 10 logistics + HMAC webhooks) | Full catalog push, stock sync, order/B2B pull, AWB, manifest, NDR/RTO, COD UTR | `5/5` passed (`1.78s` total) | — | — | `100% pass` | **PASS** |
| Inventory Concurrency Stress Test | **12 simultaneous checkouts** racing for `stock=2` | 2 succeeded (`201`), 10 rejected (`409`), final stock=`0` | — | — | **0 overselling** | **PASS** |
| Browser Verification (91 Themes + 22 Connectors) | Headless Chromium `1440x900` & `390x844` | `0` console errors, `0` failed requests, `0` horizontal overflows | — | — | `100% pass` | **PASS** |

---

## 3. Caching, Database & Scalability Architecture

- **Storefront Cache (`StorefrontCacheService`)**: Store- and locale-scoped TTL cache (30s TTL, 500-entry LRU cap) storing pre-serialized UTF-8 `Buffer` payloads (`Content-Length` zero-copy send) with `ETag`, `Cache-Control: public, max-age=15, stale-while-revalidate=30`, `X-Cache: HIT/MISS`, and `304 Not Modified`. Public storefront API strips internal `themeConfig.previousSnapshots` (saving ~11 KB/request) and strips `costPrice`. Automatically invalidated on every `DatabaseService.mutate()`.
- **Database Indexes (`002_nfr_indexes_idempotency_and_rls.sql`)**: Added composite tenant-prefixed B-tree indexes covering active product catalog queries, order history & customer-email lookups, stock movement ledgers, and purchase orders.
- **Pagination**: Added `page` and `limit` pagination (capped at `limit <= 200`) with `pagination: { page, limit, total, totalPages }` metadata on catalog products, orders, and customers endpoints.
- **Horizontal Scaling Notes**:
  - Single-instance atomic writes are serialized via `DatabaseService` mutex + transactional clone rollback.
  - Multi-instance worker safety is implemented via PostgreSQL `pg_try_advisory_lock`.
  - For multi-pod horizontal scaling in production, plug Redis (`REDIS_URL`) into the rate-limiter, token revocation, idempotency, and storefront cache stores (currently in-memory per instance).
