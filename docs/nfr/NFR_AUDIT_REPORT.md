# StoreVize — Comprehensive Non-Functional Requirements (NFR) Audit Report

**Audit Date:** 2026-12-13  
**Platform Stack:** NestJS 12 (TypeScript), React 19, Vite 8 (Rolldown), Tailwind CSS v4, PostgreSQL 16 (`pg.Pool` + RLS + atomic local-disk fallback), Nginx, Docker  
**Final Verdict:** **READY FOR STAGING** (All application-level P0/P1/P2 findings remediated and verified; external production infrastructure prerequisites listed in `PRODUCTION_READINESS_CHECKLIST.md`.)

---

## 1. Executive Summary

A full-stack Non-Functional Requirements audit was performed across StoreVize's backend API, authentication and tenant-isolation layer, payment gateways (PhonePe, Paytm, Razorpay, Stripe, PayPal, COD), state persistence and concurrency engine, background worker, React frontend bundle and accessibility, observability stack, container/reverse-proxy configuration, and backup/recovery tooling.

### Key Outcomes (Measured Before vs. After)
| Area | Baseline (Before) | Remediated (After) | Verification Method |
| --- | --- | --- | --- |
| Initial Frontend JS Bundle | `1,461.20 kB` (`361.81 kB` gzip), 1 monolith chunk | `20.33 kB` entry (`6.60 kB` gzip) + lazy routes (~`142 kB` gzip Landing) — **60.8% smaller initial gzip** | `npx vite build` |
| Production Build Time | `1.79s` (with >500 kB chunk warning & `__dirname` warning) | `0.88s`, **0 chunks > 500 kB**, **0 warnings** | `npx vite build` |
| Payment Verification Security | Optional `verificationToken` in sandbox; skippable signature in live; hardcoded signing fallback | Mandatory HMAC verification token (sandbox) & mandatory provider signature (live); replay rejected (`409`); ephemeral runtime secret | `nfr-verification.test.ts` |
| Inventory Race / Overselling | Non-serialized in-place `mutate()` with no rollback on throw | Async serialized mutex + `structuredClone` rollback + `Idempotency-Key` deduplication; **12 concurrent checkouts for stock=2 -> strictly 2 succeed, 10 return `409`, stock=0** | `nfr-verification.test.ts` |
| Storefront Concurrent Latency | Uncached per-request payload reconstruction | Store-scoped TTL cache + `ETag`/`304` + auto-invalidation; **100 concurrent requests: `p50=85.59ms`, `p95=119.79ms`, `p99=121.88ms`** | `nfr-verification.test.ts` |
| Accessibility (WCAG 2.2 AA) | Missing skip link, modal focus restoration, focus-visible ring, 6 unlabeled storefront buttons | Skip link, `<main id="main-content">`, modal focus restore, `:focus-visible`, `prefers-reduced-motion`, **0 missing alt, 0 unlabeled buttons, 0 horizontal overflow** | Playwright CLI (Desktop `1440x900` & Mobile `390x844`) |
| Dependency Security | Unused `mongoose` & `@tanstack/react-query` in `package.json` | Unused dependencies removed; **0 vulnerabilities across 363 packages** | `bun audit` |
| Backup & Restore | No backup/restore automation | Automated `scripts/backup-restore.sh` with gzip + SHA-256 verification + tested restore parity | Live shell execution |

---

## 2. Audit Findings Matrix (Prioritized)

| ID | Severity | Domain | Finding | Status |
| --- | --- | --- | --- | --- |
| NFR-001 | **P0** | Security / Payments | `POST /storefront/:slug/payments/verify` allowed omitting `verificationToken` in sandbox and omitting `X-VERIFY`/Paytm checksum in live mode; no replay block on already-paid orders. | **FIXED & VERIFIED** |
| NFR-002 | **P0** | Security / Secrets | Hardcoded fallback signing literal `'storevize-session-key'` and sandbox keys in `payment-gateways.service.ts`. | **FIXED & VERIFIED** |
| NFR-003 | **P0** | Reliability / Concurrency | `DatabaseService.mutate()` mutated in-memory state before async persistence without mutex serialization or rollback on exception, risking race overselling and partial state corruption. | **FIXED & VERIFIED** |
| NFR-004 | **P0** | Security / Tenant Isolation | Missing `tenantId` ownership checks on warehouse/supplier references in `operations.controller.ts` and order/customer/product lookups in `commerce.controller.ts` & `growth.controller.ts`; double-restock bug on repeated RMA completion. | **FIXED & VERIFIED** |
| NFR-005 | **P1** | Security / Privacy | `GET /storefront/:slug/customer-orders` exposed street-level shipping addresses by email alone; no GDPR export or right-to-erasure workflow. | **FIXED & VERIFIED** |
| NFR-006 | **P1** | Security / HTTP | Missing rate limiting (`429`), allowlist CORS policy, `1MB` JSON payload limits, global exception filter, token revocation (`/auth/logout`), and strong password registration validation. | **FIXED & VERIFIED** |
| NFR-007 | **P1** | Performance / Frontend | Monolithic `1.46 MB` JS bundle eagerly loading Recharts (`466 kB`) and all 11 admin modules on Landing and Storefront routes. | **FIXED & VERIFIED** |
| NFR-008 | **P1** | Reliability / Worker | `worker.ts` lacked bounded concurrency, exponential backoff, dead-letter status, multi-instance PostgreSQL advisory locks, and graceful shutdown. | **FIXED & VERIFIED** |
| NFR-009 | **P1** | Observability | Missing `/health/live`, `/health/ready`, Prometheus `/metrics`, `X-Request-Id` correlation IDs, and secret-redacted structured JSON logs. | **FIXED & VERIFIED** |
| NFR-010 | **P2** | Accessibility / UX | Missing skip-to-content link, modal focus restoration, `prefers-reduced-motion`, and `aria-label` on 8 storefront product-image wrapper buttons. | **FIXED & VERIFIED** |
| NFR-011 | **P2** | Infrastructure & DB | Legacy `kestrel` naming & weak default passwords in `docker-compose.yml`; missing composite tenant indexes, `FORCE ROW LEVEL SECURITY`, `idempotency_keys`, and `dead_letter_jobs` migration; no backup/restore script. | **FIXED & VERIFIED** |
| NFR-012 | **P2** | Maintainability | Dead unused dependencies (`mongoose`, `@tanstack/react-query`) and stale `.data/kestrel-commerce.json` artifact. | **FIXED & VERIFIED** |

---

## 3. Residual Limitations & Production Prerequisites

This audit ran inside a single-container preview runtime using StoreVize's local-disk atomic persistence driver. Before live production traffic:
1. Provision managed **PostgreSQL 16** (`DATABASE_URL`) and apply both `001_initial_schema.sql` and `002_nfr_indexes_idempotency_and_rls.sql`.
2. Provision **Redis 7** (`REDIS_URL`) when scaling horizontally across >1 API replica so rate-limit buckets, revoked JWT IDs, idempotency keys, and storefront caches are shared across pods.
3. Configure strong `SESSION_SECRET`, live PhonePe/Paytm/Stripe/Razorpay secrets, TLS termination, and `ALLOW_DEMO_LOGIN=false`.
