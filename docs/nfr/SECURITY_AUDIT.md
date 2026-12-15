# StoreVize — Security Audit & Verification Report

**Audit Date:** 2026-12-13  
**Scope:** Authentication, RBAC, Multi-Tenant Isolation, Payment Gateways (PhonePe/Paytm/Razorpay/Stripe), Webhooks/SSRF, Input Validation, HTTP Hardening, Privacy/GDPR, Dependencies

---

## 1. Security Posture Summary

| Control Category | Implementation | Automated Proof |
| --- | --- | --- |
| Password Storage | `crypto.scryptSync` per-user random salt + `crypto.timingSafeEqual` verification; strong password policy (min 8 chars, letter + number) | `nfr-verification.test.ts` (weak password -> `400`) |
| Session Tokens & Revocation | HMAC-SHA256 signed bearer tokens with `jti`, `iat`, `exp` using `SESSION_SECRET` (ephemeral 256-bit fallback, zero hardcoded literals); `POST /auth/logout` revokes active `jti` | `nfr-verification.test.ts` (tampered -> `401`, logged-out token -> `401`) |
| Multi-Tenant Isolation | Every merchant controller guards via `assertStoreAccess(user, storeId, roles)` + explicit `storeId` & `tenantId` checks across products, orders, customers, warehouses, suppliers, POs, RMAs, CMS, themes; PostgreSQL `FORCE ROW LEVEL SECURITY` in migration `002` | `nfr-verification.test.ts` (7 cross-tenant endpoints & reverse check -> `403`) |
| RBAC | Role hierarchy (`owner`, `admin`, `manager`, `staff`, `pos_cashier`) + `PlatformAdminGuard` (`super_admin`) | `nfr-verification.test.ts` (merchant -> `/platform/overview` -> `403`) |
| Payment Integrity | Server-calculated checkout totals (client never trusted for prices); mandatory HMAC `verificationToken` in sandbox; mandatory PhonePe `X-VERIFY` / Paytm HMAC checksum in live mode; replay blocked (`409`) | `nfr-verification.test.ts` (missing token -> `400`, forged token -> `400`, replay -> `409`, crypto tests pass) |
| SSRF & Injection Defenses | `isPrivateOrLocalHostname()` blocks loopback (`127.0.0.1`), RFC1918, and cloud metadata (`169.254.169.254`) on webhooks; `sanitizeUrl()` blocks `javascript:`/`data:`; `sanitizeCsvCell()` neutralizes spreadsheet formula injection; Zod schemas validate payloads; parameterized `$1..$n` SQL queries | `commerce-engine.test.ts` + `nfr-verification.test.ts` |
| HTTP Security & Abuse Prevention | Sliding-window rate limiting (`429` + `Retry-After`), allowlist CORS, `1mb` JSON limit, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`, conditional HSTS, `X-Powered-By` disabled, uniform error filter without stack leaks | `nfr-verification.test.ts` (headers verified; auth burst -> `429`) |
| Privacy & PII Protection | Public order lookup masks street address & postal code unless exact `orderNumber` matches; GDPR export (`GET .../customers/:id/export`) and erasure (`DELETE .../customers/:id/erase`) | `nfr-verification.test.ts` |
| Dependency Audit | `bun audit` across 363 packages; dead packages (`mongoose`, `@tanstack/react-query`) removed | `0 vulnerabilities found (363 packages)` |

---

## 2. Critical Vulnerabilities Discovered & Closed

1. **Payment Verification Bypass (P0 — Closed)**: Previously, `/storefront/:slug/payments/verify` only checked `verificationToken` if supplied by the caller and skipped live signature verification if signature headers were omitted, allowing an attacker to mark an unpaid order `paid`. Fixed to strictly require valid server-issued HMAC tokens (sandbox) or provider cryptographic signatures (live) and block replays with `409 Conflict`.
2. **Hardcoded Fallback Signing Key (P0 — Closed)**: Replaced static `'storevize-session-key'` and sandbox key literals in `payment-gateways.service.ts` with `getServerSigningSecret()` (`process.env.SESSION_SECRET` or ephemeral `crypto.randomBytes(32)`).
3. **Cross-Tenant Resource Reference IDOR (P0 — Closed)**: Closed missing `tenantId` ownership checks on warehouse/supplier references in inventory transfers & purchase orders, plus RMA/refund/POS lookups.
4. **Public Email-Only Street Address Exposure (P1 — Closed)**: Masked `shippingAddress.line1` and `postalCode` on unauthenticated `/customer-orders?email=...` unless verified with exact `orderNumber`.

---

## 3. Production Security Checklist Notes

- Set a 64-character random `SESSION_SECRET` via secrets manager before production launch.
- Keep `ALLOW_DEMO_LOGIN=false` in production environments.
- Restrict `/api/v1/platform/metrics` to internal monitoring networks (enforced in `nginx/nginx.conf`).
- Terminate TLS 1.2/1.3 at the edge/load balancer so HSTS and encrypted transport protect all credentials and payment callbacks.
