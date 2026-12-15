# StoreVize

**Open-Source, Self-Hostable Multi-Tenant E-Commerce Platform (GNU GPL-3.0)**
**Author:** Ashutosh Kumar

StoreVize is a production-grade open-source alternative to Ecwid architected as an enterprise monorepo (`backend/`, `frontend/`, `shared/`) built with **PostgreSQL 16 (with Row-Level Security)**, **NestJS 12 (TypeScript)**, **React 19 + Vite 8 + Tailwind CSS 4**, **Redis 7**, and **Silo (`pgsty/silo`)** S3-compatible object storage.

Read the complete customer & cloud deployment manual in **[`docs/CUSTOMER_GUIDE.md`](docs/CUSTOMER_GUIDE.md)** or click **Docs** inside the running web app for an interactive, searchable documentation portal.

---

## Architecture

| Layer | Technology | Responsibility |
| --- | --- | --- |
| **Database & Persistence** | PostgreSQL 16 (`pg.Pool` + RLS) via Global `BaseRepository` + `IDatabaseAdapter` | Swappable persistence abstraction (`backend/src/core/repositories/base.repository.ts`), multi-tenant RLS migrations (`backend/database/migrations/`), transactional idempotency, and local disk fallback when no Postgres daemon is attached. |
| **Backend API (`backend/`)** | NestJS 12 + Express 5 (`backend/src/main.ts`) | 8 enterprise domain modules (`auth`, `catalog`, `commerce`, `operations`, `growth`, `connectors`, `storefront`, `platform`), each cleanly split into Controllers, Services, and Repositories. |
| **Worker (`backend/`)** | Node.js Worker (`backend/src/worker.ts`) | Distributed background queue processor for email receipts, signed webhooks, inventory syncs, and dead-letter retries. |
| **Frontend (`frontend/`)** | React 19 + Vite 8 + Tailwind CSS 4 + Zustand | Public landing site, interactive Documentation Portal, Onboarding Wizard, 12-module Merchant Control Panel (light/dark), 100-theme Storefront Engine (port `:3100`), and Platform Admin Console. |
| **Infrastructure** | Separate `backend/` & `frontend/` Dockerfiles & Compose + All-in-One Root Compose + Silo (`pgsty/silo`) + Nginx + Prometheus | Deploy everything at once or scale frontend and backend independently locally or on AWS, GCP (GCS), and Azure. |

---

## Highlights

- **100 Switchable Storefront Themes** across 16 hero layouts and 12 card styles (Traditional, Aesthetic, Modern, Indic, Continental & Automotive designs), decoupled from commerce data with zero-data-loss live switching.
- **INR (₹) & Global Multi-Currency + Indian GST** alongside PhonePe (`X-VERIFY`), Paytm (HMAC-SHA256), Razorpay, Stripe, PayPal, and COD.
- **22 Native Marketplace & Logistics Connectors**: 12 Marketplaces (Amazon, Flipkart, Snapdeal, Myntra, Nykaa, Nykaa Fashion, IndiaMART, eBay, Meesho, JioMart, Walmart, Etsy) and 10 Logistics Carriers (Shiprocket, Delhivery, DHL, Blue Dart, FedEx, Xpressbees, Shadowfax, India Post, DTDC, Ecom Express).
- **Full Omnichannel Suite**: Flexible product variants/options/volume tiers, POS register sessions, multi-warehouse ATP & Purchase Orders, B2B wholesale accounts, subscriptions, GDPR export/erasure, and OpenAPI 3.1.

---

## Quick Start

### All-in-One Production Stack (Docker Compose)
```bash
cp .env.example .env
# Set strong POSTGRES_PASSWORD, SESSION_SECRET, S3_ACCESS_KEY, S3_SECRET_KEY in .env

docker compose up -d --build
curl http://localhost/api/v1/platform/health
```

### Independent Backend & Frontend Stacks
```bash
# Backend + Worker + Postgres + Redis + Silo
docker compose -f backend/docker-compose.yml up -d --build

# Frontend SPA
BACKEND_URL=http://localhost:3000 docker compose -f frontend/docker-compose.yml up -d --build
```

### Local Development
```bash
npm install
npm run test       # Unit tests (commerce engine, 100 themes, 22 connectors, BaseRepository)
npm run dev        # Starts NestJS API (:3000) + Dedicated Storefront (:3100)
npm run test:nfr   # Full NFR suite (auth, RBAC, concurrency, 100 themes, 22 connectors)
```

---

## Cloud Deployment Guides

Step-by-step instructions with CLI commands for **AWS (ECS Fargate / EC2 + RDS + ElastiCache + S3)**, **Google Cloud (Cloud Run + Cloud SQL + Memorystore + GCS)**, and **Microsoft Azure (Container Apps + PostgreSQL Flexible Server + Azure Redis)** are documented in **[`docs/CUSTOMER_GUIDE.md`](docs/CUSTOMER_GUIDE.md)** and inside the in-app **Docs** portal (`?docs=cloud-aws`, `?docs=cloud-gcp`, `?docs=cloud-azure`).

---

## Author

**Ashutosh Kumar**

---

## License

Licensed under the **GNU General Public License v3.0 (GPL-3.0)**. See [`LICENSE`](LICENSE) for full terms.
