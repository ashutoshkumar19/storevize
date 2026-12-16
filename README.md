<div align="center">

<img src="frontend/src/assets/storevize-logo.png" alt="StoreVize logo" width="180" />

# StoreVize

**Your Store. Your Rules. No Lock-In.**

### Free, open-source, self-hostable e-commerce — multi-store SaaS, 100+ themes, POS, B2B wholesale, inventory, payments and integrations, powered by a modern headless API.

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![NestJS](https://img.shields.io/badge/NestJS-12-E0234E?logo=nestjs&logoColor=white)](#architecture)
[![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)](#architecture)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](#architecture)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-336791?logo=postgresql&logoColor=white)](#architecture)
[![Redis](https://img.shields.io/badge/Redis-7-DC382D?logo=redis&logoColor=white)](#architecture)
[![Silo](https://img.shields.io/badge/Silo-S3_Storage-569A31)](#architecture)
[![Docker](https://img.shields.io/badge/Docker-Ready-2496ED?logo=docker&logoColor=white)](#quick-start)

**100+ Themes** &nbsp;•&nbsp; **Multi-Store SaaS** &nbsp;•&nbsp; **Headless API** &nbsp;•&nbsp; **POS + B2B Wholesale** &nbsp;•&nbsp; **22 Marketplace & Logistics Connectors** &nbsp;•&nbsp; **GST-Ready Payments**

[![Quick Start](https://img.shields.io/badge/Quick_Start-Get_Started-2ea44f?style=for-the-badge)](#quick-start)
[![Documentation](https://img.shields.io/badge/Read_the_Docs-Customer_Guide-0969da?style=for-the-badge)](docs/CUSTOMER_GUIDE.md)
[![Highlights](https://img.shields.io/badge/View_Highlights-Features-8250df?style=for-the-badge)](#highlights)

</div>

StoreVize is a free, open-source, self-hostable e-commerce platform that gives businesses full control over their online store. Sell everywhere with multi-store management, 100+ themes, POS, B2B wholesale, inventory, payments and integrations, all powered by a modern headless API and built with NestJS, PostgreSQL and React.

Read the complete customer & cloud deployment manual in **[`docs/CUSTOMER_GUIDE.md`](docs/CUSTOMER_GUIDE.md)** or click **Docs** inside the running web app for an interactive, searchable documentation portal.

---

## Architecture

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/architecture-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="docs/architecture-light.svg" />
    <img src="docs/architecture-light.svg" alt="StoreVize system architecture diagram" width="100%" />
  </picture>
</p>

<p align="center"><em>StoreVize system architecture (adapts to light/dark mode) — vector sources: <a href="docs/architecture-light.svg">light</a> · <a href="docs/architecture-dark.svg">dark</a></em></p>

| Layer | Technology | Responsibility |
| --- | --- | --- |
| **Database & Persistence** | PostgreSQL 16 (`pg.Pool` + FORCE RLS) via Global `BaseRepository` + `IDatabaseAdapter` | Required PostgreSQL persistence (`backend/src/core/repositories/base.repository.ts`) with automatic startup migrations (`backend/database/migrations/`), normalized multi-tenant schema, transactional delta sync, and `idempotency_keys` / `dead_letter_jobs`. Supports local Docker Compose Postgres or any cloud-hosted Postgres (`DATABASE_URL` / `PG*` + SSL). |
| **Backend API (`backend/`)** | NestJS 12 + Express 5 (`backend/src/main.ts`) | 8 enterprise domain modules (`auth`, `catalog`, `commerce`, `operations`, `growth`, `connectors`, `storefront`, `platform`), each cleanly split into Controllers, Services, and Repositories. |
| **Worker (`backend/`)** | Node.js Worker (`backend/src/worker.ts`) | Distributed background queue processor for email receipts, signed webhooks, inventory syncs, and dead-letter retries. |
| **Frontend (`frontend/`)** | React 19 + Vite 8 + Tailwind CSS 4 + Zustand | Public landing site, interactive Documentation Portal, Onboarding Wizard, 12-module Merchant Control Panel (light/dark), 100-theme Storefront Engine (port `:3100`), and Platform Admin Console. |
| **Infrastructure** | Separate `backend/` & `frontend/` Dockerfiles & Compose + All-in-One Root Compose + Silo (`pgsty/silo`) + Nginx + Prometheus | Deploy everything at once or scale frontend and backend independently locally or on AWS, GCP (GCS), and Azure. |

---

## Highlights

- **100+ Switchable Storefront Themes & 9 UI Toolkits** across 16 hero layouts and 12 card styles (Traditional, Aesthetic, Modern, Indic, Continental & Automotive designs), decoupled from commerce data with zero-data-loss live switching and SSR SEO/OpenGraph + JSON-LD meta injection.
- **Global Markets, All 22 Indian Languages & Exchange Rates**: Unified Country / Language / Currency selector (theme & UI-toolkit aware), admin **Markets & Localization** control panel, base-currency product & tax anchoring with live FX conversion, and **INR (₹) + Indian GST** alongside PhonePe (`X-VERIFY`), Paytm (HMAC-SHA256), Razorpay, Stripe, PayPal, and COD.
- **Storefront Shopper Accounts & Social Logins**: Store-scoped customer registration/login, saved addresses, loyalty points, one-click reorder, self-serve RMA returns, and per-store configurable OAuth 2.0 social logins (**Google, Facebook, Instagram, X, Apple**).
- **22 Native Marketplace & Logistics Connectors**: 12 Marketplaces (Amazon, Flipkart, Snapdeal, Myntra, Nykaa, Nykaa Fashion, IndiaMART, eBay, Meesho, JioMart, Walmart, Etsy) and 10 Logistics Carriers (Shiprocket, Delhivery, DHL, Blue Dart, FedEx, Xpressbees, Shadowfax, India Post, DTDC, Ecom Express).
- **Full Omnichannel Suite & PostgreSQL-First Scale**: Normalized multi-tenant PostgreSQL 16 schema with `FORCE RLS`, cursor-paginated queries, faceted search, persisted storefront carts/wishlists, POS register sessions, multi-warehouse ATP, B2B wholesale, subscriptions, and OpenAPI 3.1.

---

## API Documentation

StoreVize exposes a full headless REST API under `/api/v1`. Build your own storefront and merchant dashboard by consuming these endpoints:

| Documentation | URL | Description |
|---|---|---|
| **Developer Documentation** | `http://localhost:3000/api/developers/reference` | Interactive three-column Developer Hub covering all **127 endpoints** across 9 domain modules, with one-line descriptions for header/path/query/body fields, cURL/JavaScript/Python/Java/Kotlin/PHP/Go/Rust/Scala/C# snippets, Postman-style JSON highlighting, response examples, `⌘K` search, and an in-browser **Try It!** console. |
| **Interactive Swagger UI** | `http://localhost:3000/api/docs` | OpenAPI 3.1 interactive Swagger UI for testing authenticated and public endpoints directly in the browser. |
| **OpenAPI 3.1 JSON** | `http://localhost:3000/api/v1/platform/openapi` | Machine-readable OpenAPI spec for generating typed client SDKs. |
| **Root Health** | `http://localhost:3000/` | Landing page (when `SERVE_FRONTEND=true`) or `{"message": "API is running"}` with HTTP 200. |

App URL routes on the default port (`:3000`): `/` (Landing), `/login`, `/register`, `/create-store`, `/admin` (and `/admin/:section`), `/docs` (and `/docs/:chapterId`), `/platform`. Dedicated storefront port (`STOREFRONT_PORT`, default `:3100` / `:3001`): `/s/:slug`.

Production base URL: `https://developers.storevize.com` (developer docs) and `https://api.storevize.com` (API). All merchant endpoints are Bearer-token + `storeId` scoped; public storefront endpoints are `slug` scoped and need no token.

See [`docs/CUSTOMER_GUIDE.md`](docs/CUSTOMER_GUIDE.md) for the complete customer & cloud deployment manual.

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

### Local Development (PostgreSQL Required)
```bash
docker compose -f docker-compose.dev.yml up -d
cp .env.example .env
# Set DATABASE_URL (local Docker Postgres or any cloud Postgres with ?sslmode=require) and SESSION_SECRET
npm install
npm run test       # Unit tests (commerce engine, markets, 100+ themes, 22 connectors, BaseRepository)
npm run dev        # Starts NestJS API (:3000) + Dedicated Storefront (:3100)
npm run test:nfr   # Full NFR suite (auth, RBAC, concurrency, 100+ themes, 22 connectors)
```

---

## Cloud Deployment Guides

Step-by-step instructions with CLI commands for **AWS (ECS Fargate / EC2 + RDS + ElastiCache + S3)**, **Google Cloud (Cloud Run + Cloud SQL + Memorystore + GCS)**, and **Microsoft Azure (Container Apps + PostgreSQL Flexible Server + Azure Redis)** are documented in **[`docs/CUSTOMER_GUIDE.md`](docs/CUSTOMER_GUIDE.md)** and inside the in-app **Docs** portal (`?docs=cloud-aws`, `?docs=cloud-gcp`, `?docs=cloud-azure`).

---

## Author

**[Ashutosh Kumar](https://github.com/ashutoshkumar19)**

---

## License

Licensed under the **MIT License**. See [`LICENSE`](LICENSE) for full terms.
