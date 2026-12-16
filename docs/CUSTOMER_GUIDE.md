# StoreVize — Complete Customer & Self-Hosting Documentation

**StoreVize** is an open-source, multi-tenant, self-hostable e-commerce platform (MIT) built as an enterprise monorepo with **NestJS 12 (TypeScript)**, **React 19 + Vite 8 + Tailwind CSS 4**, **PostgreSQL 16 (with Row-Level Security)**, **Redis 7**, and **Silo (`pgsty/silo`)** S3-compatible object storage.

This guide covers everything you need to deploy StoreVize locally or on **AWS**, **Google Cloud Platform (GCP / GCS)**, and **Microsoft Azure**, followed by step-by-step walkthroughs and worked examples for every platform feature.

---

## Table of Contents

1. [Platform Architecture & Monorepo Layout](#1-platform-architecture--monorepo-layout)
2. [Local Setup & Running Locally](#2-local-setup--running-locally)
3. [Environment Variables Reference](#3-environment-variables-reference)
4. [Cloud Deployment: Amazon Web Services (AWS)](#4-cloud-deployment-amazon-web-services-aws)
5. [Cloud Deployment: Google Cloud Platform (GCP & GCS)](#5-cloud-deployment-google-cloud-platform-gcp--gcs)
6. [Cloud Deployment: Microsoft Azure](#6-cloud-deployment-microsoft-azure)
7. [Feature Guide: Accounts, Multi-Store & RBAC](#7-feature-guide-accounts-multi-store--rbac)
8. [Feature Guide: Catalog, Variants, Options & Volume Pricing](#8-feature-guide-catalog-variants-options--volume-pricing)
9. [Feature Guide: 91 Storefront Themes & Instant Site Builder](#9-feature-guide-91-storefront-themes--instant-site-builder)
10. [Feature Guide: Cart, Checkout, INR / GST Tax & Shipping](#10-feature-guide-cart-checkout-inr--gst-tax--shipping)
11. [Feature Guide: Payment Gateways (PhonePe, Paytm, Razorpay, Stripe, PayPal, COD)](#11-feature-guide-payment-gateways-phonepe-paytm-razorpay-stripe-paypal-cod)
12. [Feature Guide: Orders, Fulfillment, Returns (RMA) & Refunds](#12-feature-guide-orders-fulfillment-returns-rma--refunds)
13. [Feature Guide: Multi-Warehouse Inventory, ATP & Suppliers](#13-feature-guide-multi-warehouse-inventory-atp--suppliers)
14. [Feature Guide: Point of Sale (POS)](#14-feature-guide-point-of-sale-pos)
15. [Feature Guide: 22 Marketplace & Logistics Connectors](#15-feature-guide-22-marketplace--logistics-connectors)
16. [Feature Guide: B2B Wholesale & Subscriptions](#16-feature-guide-b2b-wholesale--subscriptions)
17. [Feature Guide: Customers, Inbox, Marketing, Automations & GDPR](#17-feature-guide-customers-inbox-marketing-automations--gdpr)
18. [Headless REST API, Security, Observability & Database Swapping](#18-headless-rest-api-security-observability--database-swapping)

---

## 1. Platform Architecture & Monorepo Layout

StoreVize is structured as an enterprise monorepo with strict separation of concerns:

```text
storevize/
├── backend/
│   ├── Dockerfile                 # Multi-stage non-root NestJS API image
│   ├── Dockerfile.worker          # Background queue worker image
│   ├── docker-compose.yml         # Standalone Backend + Postgres + Redis + Silo stack
│   ├── database/migrations/       # PostgreSQL 16 schema, indexes, idempotency & RLS policies
│   └── src/
│       ├── core/
│       │   ├── database/          # IDatabaseAdapter interface + PostgreSQL/disk adapter
│       │   ├── repositories/      # Global BaseRepository (single point of DB communication)
│       │   ├── cache/             # Tenant-aware storefront response cache & ETag support
│       │   ├── observability/     # Prometheus metrics, structured logging, request IDs
│       │   └── security/          # Helmet headers, rate limiters, SSRF/CSV guards
│       ├── modules/               # 8 domain modules (each split into controller, service, repository)
│       │   ├── auth/              # Login, register, scrypt hashing, HMAC sessions, RBAC
│       │   ├── catalog/           # Products, variants, options, collections, categories
│       │   ├── commerce/          # Orders, POS sessions, returns, refunds, invoices
│       │   ├── operations/        # Multi-warehouse inventory, ATP, suppliers, POs
│       │   ├── growth/            # Customers, inbox, coupons, gift cards, B2B, subscriptions, automations
│       │   ├── connectors/        # 12 marketplaces + 10 delivery aggregators/couriers + webhooks
│       │   ├── storefront/        # Public catalog API, idempotent checkout, payment verification
│       │   └── platform/          # Super-admin tenant console, health probes, OpenAPI, Prometheus
│       ├── main.ts                # API server entrypoint
│       └── worker.ts              # Distributed background worker entrypoint
├── frontend/
│   ├── Dockerfile                 # Multi-stage Vite build -> Nginx SPA image
│   ├── docker-compose.yml         # Standalone Frontend container stack
│   ├── nginx.conf.template        # Reverse proxy /api -> BACKEND_URL + SPA fallback
│   └── src/
│       ├── pages/                 # Landing, Docs Portal, Auth, Onboarding, Admin, Storefront, Platform
│       ├── components/            # Reusable accessible UI primitives
│       └── store/                 # Zustand state & cart persistence
├── shared/                        # Pure TypeScript types, commerce math engine, 91 themes, 22 connectors
├── nginx/nginx.conf               # Edge reverse proxy configuration
├── monitoring/prometheus.yml      # Prometheus scrape configuration
├── docker-compose.yml             # All-in-one full-stack production deployment
└── docker-compose.dev.yml         # Local Postgres 16 + Redis 7 + Silo dependencies
```

### Layered Backend Pattern
Every backend domain module strictly enforces:
`Controller (HTTP routing & validation)` → `Service (business logic)` → `Module Repository (domain queries)` → `Global BaseRepository (DB abstraction)` → `IDatabaseAdapter (PostgreSQL 16 / swappable engine)`.

---

## 2. Local Setup & Running Locally

### Prerequisites
- **Node.js 22+** and **npm 10+**
- **Docker Engine 24+** and **Docker Compose v2** (for containerized setup or PostgreSQL/Redis/Silo)
- **Git**

### Option A: Local Developer Mode (Docker Compose PostgreSQL + Local API/Vite)
PostgreSQL 16 is **required** to run StoreVize (either via `docker-compose.dev.yml` locally or by supplying a cloud-hosted PostgreSQL `DATABASE_URL` / `PG*` credentials in `.env`). Migrations in `backend/database/migrations/` are applied automatically on startup.

```bash
# 1. Clone the repository
git clone https://github.com/your-org/storevize.git
cd storevize

# 2. Install dependencies
npm install

# 3. Start local PostgreSQL (+ Redis & Silo) via Docker Compose
docker compose -f docker-compose.dev.yml up -d

# 4. Copy environment template & point to local or cloud PostgreSQL
cp .env.example .env
echo 'DATABASE_URL="postgres://storevize:storevize_dev_password@localhost:5432/storevize_dev"' >> .env

# 5. Generate a 64-character session secret and enable local demo sign-in
echo "SESSION_SECRET=$(openssl rand -hex 32)" >> .env
echo "ALLOW_DEMO_LOGIN=true" >> .env

# 6. Start the full-stack dev server (NestJS API + Vite frontend on port 3000)
npm run dev
```

Open **http://localhost:3000** in your browser.

### Option B: Local Dev with PostgreSQL 16, Redis 7 & Silo (S3)
```bash
# 1. Start local Postgres 16, Redis 7, and Silo S3 containers
docker compose -f docker-compose.dev.yml up -d

# 2. Configure .env to point to local Postgres & Silo (matching docker-compose.dev.yml)
cat << 'EOF' >> .env
DATABASE_URL=postgres://storevize:storevize_dev_password@localhost:5432/storevize_dev
REDIS_URL=redis://localhost:6379
S3_ENDPOINT=http://localhost:9000
S3_BUCKET=storevize-media
S3_ACCESS_KEY=storevize_dev_s3
S3_SECRET_KEY=storevize_dev_s3_password
EOF

# 3. Start the API + Frontend and (in a second terminal) the background worker
npm run dev
npm run worker
```

### Option C: Full All-in-One Production Stack Locally (Docker Compose)
Deploys all 7 containers (`postgres`, `redis`, `silo`, `backend`, `worker`, `frontend`, `nginx`) and optional `prometheus`:

```bash
cp .env.example .env
# Edit .env and set strong values for:
# POSTGRES_PASSWORD, SESSION_SECRET, S3_ACCESS_KEY, S3_SECRET_KEY

docker compose up -d --build

# Optional: include Prometheus monitoring on http://127.0.0.1:9090
docker compose --profile monitoring up -d --build

# Verify health probes
curl http://localhost/api/v1/platform/health
curl http://localhost/api/v1/platform/health/ready
```

### Option D: Separate Backend & Frontend Docker Compose Deployments
Deploy the API tier and SPA tier independently on different servers or clusters:

```bash
# Server 1 — Backend API + Worker + PostgreSQL + Redis + Silo
docker compose -f backend/docker-compose.yml up -d --build

# Server 2 — Frontend SPA pointing at Backend API URL
BACKEND_URL=https://api.yourdomain.com docker compose -f frontend/docker-compose.yml up -d --build
```

### Verification Commands
```bash
npm run test       # Run unit tests (commerce engine, 22 connectors, BaseRepository)
npm run test:nfr   # Run full NFR suite against running server (auth, RBAC, concurrency, 91 themes, 22 connectors)
npm run lint       # Strict TypeScript type-check across backend, frontend, and shared
npm run build      # Production Vite frontend build
```

---

## 3. Environment Variables Reference

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `NODE_ENV` | Prod | `development` | Set to `production` to enforce strict security defaults. |
| `PORT` | No | `3000` | HTTP listen port for the NestJS backend. |
| `APP_URL` | Prod | `http://localhost:3000` | Public canonical URL used for payment callbacks and links. |
| `SESSION_SECRET` | **Yes** | — | 64-char hex secret (`openssl rand -hex 32`) signing HMAC-SHA256 session tokens. |
| `ALLOW_DEMO_LOGIN` | No | `false` | Must remain `false` in production; `true` enables one-click demo login. |
| `CORS_ORIGINS` | Prod | `""` | Comma-separated allowed origins (e.g. `https://shop.example.com,https://admin.example.com`). |
| `DATABASE_URL` | Prod | `""` | PostgreSQL 16 connection URI (`postgres://user:pass@host:5432/storevize`). |
| `PG_POOL_MAX` | No | `20` | Max PostgreSQL connection pool size per backend instance. |
| `REDIS_URL` | Prod | `redis://redis:6379` | Redis connection URL for caching, rate limiting, and worker coordination. |
| `S3_ENDPOINT` | Prod | `http://silo:9000` | S3-compatible endpoint (Silo locally, AWS S3, or `https://storage.googleapis.com` on GCP). |
| `S3_BUCKET` | Prod | `storevize-media` | Bucket name for product images, invoices, and exports. |
| `S3_ACCESS_KEY` / `S3_SECRET_KEY` | Prod | — | S3 / Silo / GCS HMAC access credentials. |
| `SERVE_FRONTEND` | No | `true` | Set `false` when deploying `frontend/Dockerfile` separately behind Nginx/CDN. |
| `BACKEND_URL` | Frontend | `http://backend:3000` | Upstream backend URL proxied by `frontend/nginx.conf.template`. |
| `PHONEPE_MERCHANT_ID` / `PHONEPE_SALT_KEY` / `PHONEPE_SALT_INDEX` / `PHONEPE_ENV` | Optional | `UAT` | Server-side PhonePe UPI/Cards gateway credentials (`UAT` or `PROD`). |
| `PAYTM_MID` / `PAYTM_MERCHANT_KEY` / `PAYTM_WEBSITE` / `PAYTM_ENV` | Optional | `STAGING` | Server-side Paytm All-in-One gateway credentials (`STAGING` or `PRODUCTION`). |
| `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` | Optional | — | Razorpay India gateway keys. |
| `STRIPE_SECRET_KEY` / `STRIPE_WEBHOOK_SECRET` | Optional | — | Stripe global payment & signed webhook keys. |
| `PAYPAL_CLIENT_ID` / `PAYPAL_CLIENT_SECRET` | Optional | — | PayPal REST API keys. |
| `CONNECTOR_WEBHOOK_SECRET` | Optional | — | Shared HMAC-SHA256 secret verifying inbound marketplace & courier webhooks (`X-StoreVize-Signature`). |
| `RATE_LIMIT_AUTH_MAX` / `RATE_LIMIT_CHECKOUT_MAX` / `RATE_LIMIT_API_MAX` | Optional | `30` / `60` | Per-window rate limits for auth, checkout, API, storefront (`RATE_LIMIT_STOREFRONT_MAX`), and webhooks (`RATE_LIMIT_WEBHOOK_MAX`). |
| `WORKER_CONCURRENCY` / `WORKER_MAX_ATTEMPTS` / `WORKER_POLL_MS` | Optional | `4` / `5` | Background queue worker parallelism, retry attempts, and polling interval. |
| `GEMINI_API_KEY` | Optional | — | Server-side Gemini API key powering `POST /api/v1/stores/:storeId/growth/ai-assist`. |

---

## 4. Cloud Deployment: Amazon Web Services (AWS)

### Architecture Blueprint (Enterprise Production)
- **Compute**: Amazon ECS on **AWS Fargate** running 3 services (`storevize-backend`, `storevize-frontend`, `storevize-worker`) behind an Application Load Balancer (ALB) with AWS Certificate Manager (ACM) TLS.
- **Database**: **Amazon RDS for PostgreSQL 16** (Multi-AZ, automated snapshots, encrypted GP3 storage).
- **Cache**: **Amazon ElastiCache for Redis 7** (cluster/replication group in private subnets).
- **Object Storage**: **Amazon S3** bucket (`storevize-media`) + CloudFront CDN (replaces local Silo container natively).
- **Secrets**: **AWS Secrets Manager** injected into ECS task definitions.

### Step-by-Step AWS Deployment

#### Step 1: Build & Push Images to Amazon ECR
```bash
export AWS_REGION=ap-south-1
export AWS_ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)
export ECR_URI="${AWS_ACCOUNT_ID}.dkr.ecr.${AWS_REGION}.amazonaws.com"

# Create ECR repositories
for repo in storevize-backend storevize-worker storevize-frontend; do
  aws ecr create-repository --repository-name "$repo" --region "$AWS_REGION" || true
done

# Authenticate Docker with ECR
aws ecr get-login-password --region "$AWS_REGION" | \
  docker login --username AWS --password-stdin "$ECR_URI"

# Build and push all 3 production images from monorepo root
docker build -f backend/Dockerfile -t "${ECR_URI}/storevize-backend:latest" .
docker build -f backend/Dockerfile.worker -t "${ECR_URI}/storevize-worker:latest" .
docker build -f frontend/Dockerfile --build-arg VITE_API_BASE_URL=/api/v1 -t "${ECR_URI}/storevize-frontend:latest" .

docker push "${ECR_URI}/storevize-backend:latest"
docker push "${ECR_URI}/storevize-worker:latest"
docker push "${ECR_URI}/storevize-frontend:latest"
```

#### Step 2: Provision Managed PostgreSQL (RDS), Redis & S3
```bash
# 1. Create Amazon RDS PostgreSQL 16 instance (Multi-AZ)
aws rds create-db-instance \
  --db-instance-identifier storevize-prod-pg \
  --db-instance-class db.t4g.medium \
  --engine postgres \
  --engine-version 16.4 \
  --master-username storevize \
  --master-user-password "$POSTGRES_PASSWORD" \
  --db-name storevize \
  --allocated-storage 50 \
  --multi-az \
  --storage-encrypted \
  --backup-retention-period 14 \
  --region "$AWS_REGION"

# 2. Apply StoreVize SQL migrations (schema, indexes, idempotency, RLS)
psql "postgres://storevize:${POSTGRES_PASSWORD}@<RDS_ENDPOINT>:5432/storevize?sslmode=require" \
  -f backend/database/migrations/001_initial_schema.sql
psql "postgres://storevize:${POSTGRES_PASSWORD}@<RDS_ENDPOINT>:5432/storevize?sslmode=require" \
  -f backend/database/migrations/002_nfr_indexes_idempotency_and_rls.sql

# 3. Create Amazon S3 bucket for media assets
aws s3api create-bucket \
  --bucket "storevize-media-${AWS_ACCOUNT_ID}" \
  --region "$AWS_REGION" \
  --create-bucket-configuration LocationConstraint="$AWS_REGION"
```

#### Step 3: Store Secrets & Deploy on ECS Fargate (or Quick EC2)
1. Store `DATABASE_URL`, `SESSION_SECRET`, `REDIS_URL`, and payment gateway credentials in **AWS Secrets Manager**.
2. Create an ECS Fargate Service for `storevize-backend` (port `3000`, health check `GET /api/v1/platform/health/ready`, `SERVE_FRONTEND=false`), `storevize-worker` (desired count `1+`), and `storevize-frontend` (port `8080`, `BACKEND_URL=http://backend.storevize.local:3000`).
3. Configure ALB Path Rules: `/api/*` → `storevize-backend` target group; `/*` → `storevize-frontend` target group. Attach your ACM SSL certificate on port `443`.

**Fast Single-VM Option on AWS EC2 (Ubuntu 24.04):**
```bash
# SSH into EC2 instance (t3.medium+, ports 80/443 open in Security Group)
curl -fsSL https://get.docker.com | sh
git clone https://github.com/your-org/storevize.git && cd storevize
cp .env.example .env && nano .env
docker compose up -d --build
```

---

## 5. Cloud Deployment: Google Cloud Platform (GCP & GCS)

### Architecture Blueprint (Serverless & Managed)
- **Compute**: **Google Cloud Run** for `storevize-backend` (auto-scaling stateless API) and `storevize-frontend` (Nginx SPA), plus a Cloud Run Service (min-instances `1`) or GKE Deployment for `storevize-worker`.
- **Database**: **Cloud SQL for PostgreSQL 16** with Private Services Access (VPC connector).
- **Cache**: **Memorystore for Redis 7**.
- **Object Storage**: **Google Cloud Storage (GCS)** accessed via native S3 Interoperability HMAC keys (`S3_ENDPOINT=https://storage.googleapis.com`).
- **Secrets & Edge**: **Secret Manager** + Global External HTTPS Load Balancer with Cloud Armor WAF.

### Step-by-Step GCP & GCS Deployment

#### Step 1: Enable APIs & Push Images to Artifact Registry
```bash
export PROJECT_ID="your-gcp-project-id"
export REGION="asia-south1"
export AR_REPO="${REGION}-docker.pkg.dev/${PROJECT_ID}/storevize"

gcloud config set project "$PROJECT_ID"
gcloud services enable run.googleapis.com sqladmin.googleapis.com redis.googleapis.com \
  artifactregistry.googleapis.com secretmanager.googleapis.com storage.googleapis.com

gcloud artifacts repositories create storevize \
  --repository-format=docker --location="$REGION"

gcloud auth configure-docker "${REGION}-docker.pkg.dev"

docker build -f backend/Dockerfile -t "${AR_REPO}/backend:latest" .
docker build -f backend/Dockerfile.worker -t "${AR_REPO}/worker:latest" .
docker build -f frontend/Dockerfile --build-arg VITE_API_BASE_URL=/api/v1 -t "${AR_REPO}/frontend:latest" .

docker push "${AR_REPO}/backend:latest"
docker push "${AR_REPO}/worker:latest"
docker push "${AR_REPO}/frontend:latest"
```

#### Step 2: Provision Cloud SQL (PostgreSQL 16), Memorystore Redis & GCS Bucket
```bash
# 1. Create Cloud SQL PostgreSQL 16 instance
gcloud sql instances create storevize-pg \
  --database-version=POSTGRES_16 \
  --tier=db-custom-2-7680 \
  --region="$REGION" \
  --availability-type=REGIONAL \
  --backup-start-time=02:00

gcloud sql databases create storevize --instance=storevize-pg
gcloud sql users create storevize --instance=storevize-pg --password="$POSTGRES_PASSWORD"

# 2. Run SQL migrations via Cloud SQL Auth Proxy
psql "postgres://storevize:${POSTGRES_PASSWORD}@127.0.0.1:5432/storevize" \
  -f backend/database/migrations/001_initial_schema.sql
psql "postgres://storevize:${POSTGRES_PASSWORD}@127.0.0.1:5432/storevize" \
  -f backend/database/migrations/002_nfr_indexes_idempotency_and_rls.sql

# 3. Create Google Cloud Storage (GCS) bucket + HMAC key for S3 compatibility
gcloud storage buckets create "gs://${PROJECT_ID}-storevize-media" --location="$REGION" --uniform-bucket-level-access
gcloud storage hmac create "storevize-storage@${PROJECT_ID}.iam.gserviceaccount.com"
# Set S3_ENDPOINT=https://storage.googleapis.com and S3_BUCKET=${PROJECT_ID}-storevize-media

# 4. Create Memorystore Redis 7 instance
gcloud redis instances create storevize-redis --size=1 --region="$REGION" --redis-version=redis_7_0
```

#### Step 3: Deploy Backend & Frontend to Cloud Run
```bash
# Deploy Backend API (connected to VPC for Cloud SQL + Memorystore)
gcloud run deploy storevize-backend \
  --image="${AR_REPO}/backend:latest" \
  --region="$REGION" \
  --port=3000 \
  --memory=1Gi --cpu=1 \
  --min-instances=1 --max-instances=20 \
  --set-env-vars="NODE_ENV=production,SERVE_FRONTEND=false,S3_ENDPOINT=https://storage.googleapis.com,S3_BUCKET=${PROJECT_ID}-storevize-media,ALLOW_DEMO_LOGIN=false" \
  --set-secrets="DATABASE_URL=storevize-db-url:latest,SESSION_SECRET=storevize-session-secret:latest,S3_ACCESS_KEY=storevize-gcs-key:latest,S3_SECRET_KEY=storevize-gcs-secret:latest" \
  --allow-unauthenticated

BACKEND_SERVICE_URL=$(gcloud run services describe storevize-backend --region="$REGION" --format="value(status.url)")

# Deploy Frontend SPA proxying /api to Backend Cloud Run URL
gcloud run deploy storevize-frontend \
  --image="${AR_REPO}/frontend:latest" \
  --region="$REGION" \
  --port=8080 \
  --memory=512Mi \
  --set-env-vars="BACKEND_URL=${BACKEND_SERVICE_URL}" \
  --allow-unauthenticated
```

---

## 6. Cloud Deployment: Microsoft Azure

### Architecture Blueprint
- **Compute**: **Azure Container Apps (ACA)** Environment hosting `storevize-backend`, `storevize-worker`, and `storevize-frontend` with automatic HTTPS ingress and KEDA autoscaling.
- **Database**: **Azure Database for PostgreSQL Flexible Server 16** (Zone-Redundant HA).
- **Cache**: **Azure Cache for Redis**.
- **Object Storage**: **Silo (`pgsty/silo`)** backed by Azure Files/Managed Disks, or **Azure Blob Storage** via S3 gateway.
- **Secrets & Registry**: **Azure Container Registry (ACR)** + **Azure Key Vault**.

### Step-by-Step Azure Deployment

#### Step 1: Create Resource Group, ACR & Build Images
```bash
export RG="storevize-prod-rg"
export LOCATION="centralindia"
export ACR_NAME="storevizeprodacr"

az group create --name "$RG" --location "$LOCATION"
az acr create --resource-group "$RG" --name "$ACR_NAME" --sku Standard --admin-enabled true

az acr build --registry "$ACR_NAME" --image storevize-backend:latest --file backend/Dockerfile .
az acr build --registry "$ACR_NAME" --image storevize-worker:latest --file backend/Dockerfile.worker .
az acr build --registry "$ACR_NAME" --image storevize-frontend:latest --file frontend/Dockerfile .
```

#### Step 2: Provision PostgreSQL Flexible Server 16 & Redis
```bash
# 1. PostgreSQL Flexible Server 16
az postgres flexible-server create \
  --resource-group "$RG" \
  --name storevize-pg-prod \
  --location "$LOCATION" \
  --version 16 \
  --sku-name Standard_D2s_v3 \
  --storage-size 64 \
  --high-availability ZoneRedundant \
  --admin-user storevize \
  --admin-password "$POSTGRES_PASSWORD" \
  --database-name storevize

# Apply migrations
psql "postgres://storevize:${POSTGRES_PASSWORD}@storevize-pg-prod.postgres.database.azure.com:5432/storevize?sslmode=require" \
  -f backend/database/migrations/001_initial_schema.sql
psql "postgres://storevize:${POSTGRES_PASSWORD}@storevize-pg-prod.postgres.database.azure.com:5432/storevize?sslmode=require" \
  -f backend/database/migrations/002_nfr_indexes_idempotency_and_rls.sql

# 2. Azure Cache for Redis
az redis create --resource-group "$RG" --name storevize-redis-prod \
  --location "$LOCATION" --sku Standard --vm-size c1
```

#### Step 3: Deploy to Azure Container Apps
```bash
az containerapp env create --name storevize-env --resource-group "$RG" --location "$LOCATION"

# Deploy Backend API (internal or external ingress on port 3000)
az containerapp create \
  --name storevize-backend \
  --resource-group "$RG" \
  --environment storevize-env \
  --image "${ACR_NAME}.azurecr.io/storevize-backend:latest" \
  --registry-server "${ACR_NAME}.azurecr.io" \
  --target-port 3000 --ingress external \
  --min-replicas 1 --max-replicas 10 \
  --secrets "db-url=${DATABASE_URL}" "session-secret=${SESSION_SECRET}" \
  --env-vars "NODE_ENV=production" "SERVE_FRONTEND=false" "ALLOW_DEMO_LOGIN=false" \
    "DATABASE_URL=secretref:db-url" "SESSION_SECRET=secretref:session-secret"

# Deploy Background Worker (no public ingress)
az containerapp create \
  --name storevize-worker \
  --resource-group "$RG" \
  --environment storevize-env \
  --image "${ACR_NAME}.azurecr.io/storevize-worker:latest" \
  --registry-server "${ACR_NAME}.azurecr.io" \
  --min-replicas 1 --max-replicas 3 \
  --secrets "db-url=${DATABASE_URL}" \
  --env-vars "NODE_ENV=production" "DATABASE_URL=secretref:db-url"

# Deploy Frontend SPA
BACKEND_FQDN=$(az containerapp show --name storevize-backend --resource-group "$RG" --query properties.configuration.ingress.fqdn -o tsv)
az containerapp create \
  --name storevize-frontend \
  --resource-group "$RG" \
  --environment storevize-env \
  --image "${ACR_NAME}.azurecr.io/storevize-frontend:latest" \
  --registry-server "${ACR_NAME}.azurecr.io" \
  --target-port 8080 --ingress external \
  --env-vars "BACKEND_URL=https://${BACKEND_FQDN}"
```

---

## 7. Feature Guide: Accounts, Multi-Store & RBAC

- **Multi-Tenant Isolation**: Every merchant organization (`tenantId`) is strictly isolated at both the API authorization guard layer and PostgreSQL Row-Level Security (`app.current_tenant_id`).
- **Multi-Store Control**: One merchant account can create and switch between multiple storefronts (e.g., an INR India flagship store and a USD global wholesale store) using the **My Store** dropdown in the Control Panel sidebar.
- **Role-Based Access Control (RBAC)**:
  - `owner` / `admin`: Full store configuration, payments, team invitations, and store management.
  - `manager`: Catalog, orders, inventory, marketing, and connectors management.
  - `staff`: Order fulfillment, inventory updates, and customer inbox support.
  - `pos_cashier`: In-person Point of Sale (POS) register sessions and walk-in checkout.
  - `super_admin` (Platform Role alongside `merchant`): Access to the **Platform Admin Console** for tenant monitoring, feature flags, and background job execution.

**Example — Launching a Second Store:**
1. Click the `+` button next to the Store Selector in the dark sidebar.
2. Complete the Onboarding Wizard (Store Name, URL Slug, Default Currency such as `INR ₹`, and initial Theme from 91 presets).
3. Switch seamlessly between both stores without logging out.

---

## 8. Feature Guide: Catalog, Variants, Options & Volume Pricing

Navigate to **Control Panel → Catalog & Products**.

- **6 Product Types**: `physical`, `digital`, `downloadable` (file/license delivery), `service`, `bundle` (auto-computes stock from component SKUs), and `subscription`.
- **Variants**: Define multi-axis options (e.g., Size × Color/Finish) with independent SKUs, prices, compare-at prices, barcodes, and stock levels.
- **Custom Product Options (Modifiers)**: Add dropdowns, radio selectors, multi-select checkboxes, text engraving inputs, or file uploads with fixed or percentage price modifiers.
- **Volume Tier Pricing**: Incentivize larger orders with automatic quantity breaks.
- **Bulk Actions & CSV Import/Export**: Duplicate products, run bulk updates (`POST /api/v1/stores/:storeId/catalog/products/bulk`), and import/export catalogs with formula-injection neutralization (`=`, `+`, `-`, `@` prefixed safely).

**Worked Example — Custom Handcrafted Lamp with Engraving & Wholesale Tiers:**
- Base Price: `₹4,500`
- Variant: `Brushed Brass / Large` (`+₹500` → `₹5,000`)
- Custom Option: `Custom Brass Monogram Engraving` (Text input, `+₹350`)
- Volume Tiers: `5–9 units → 8% off`, `10+ units → 15% off`
- Customer buys 10 engraved lamps → Unit price `₹5,000 × 0.85 + ₹350 = ₹4,600/unit` → Subtotal `₹46,000`.

---

## 9. Feature Guide: 91 Storefront Themes & Instant Site Builder

Navigate to **Control Panel → Website (Instant Site)**.

- **91 Production Themes**: Covering luxury, fashion, electronics, home & living, Indian heritage, artisan boutiques, food & beverage, beauty, sports, B2B industrial, and **10 dedicated Automobile & Accessories themes** (`VoltDrive EV`, `Apex Carbon`, `TrailRig 4x4`, `AutoParts Direct`, `Obsidian Gloss`, `Heritage Coachworks`, `Redline Moto`, `Tread & Alloy`, `FleetOps Supply`, `DashTech Labs` — plus `Torque Garage` in the core library) across **16 hero layouts** and **12 product card styles**, all verified for WCAG AA color contrast.
- **Zero-Data-Loss Theme Switching & Restore**: Themes are strictly decoupled from catalog, orders, and customer records. Switch themes live (`POST /api/v1/stores/:storeId/growth/theme/switch`) with instant cache invalidation, or roll back to a previous configuration via `POST /api/v1/stores/:storeId/growth/theme/restore`.
- **Visual Section Builder & CMS Pages**: Reorder, enable/disable, and customize Hero Banners, Featured Collections, Brand Story blocks, Trust Strips, Announcement Bars, Testimonials, and Newsletter capture sections, plus publish custom CMS pages (About, Care Guides, Policies).

**Example — Switching to an Automotive Parts Theme:**
1. Open **Website (Instant Site)** → search `"Auto"` or `"EV"` to browse automotive themes (`VoltDrive EV`, `Apex Carbon`, `TrailRig 4x4`, `AutoParts Direct`, `Torque Garage`).
2. Click **Apply Theme** → customize your hero headline, primary accent color, and store announcement bar.
3. Click **View Storefront** in the top bar to inspect live desktop and mobile views immediately.

---

## 10. Feature Guide: Cart, Checkout, INR / GST Tax & Shipping

- **Multi-Currency & INR (₹) Formatting**: Ships with 5 pre-configured currencies — `INR ₹` (with Indian numbering `₹1,24,500.00`), `USD $`, `EUR €`, `GBP £`, and `JPY ¥` — plus support for adding unlimited custom currencies and exchange rates (`POST /api/v1/stores/:storeId/growth/currencies`).
- **Tax Rules & Indian GST**: Configure country/state tax rates (e.g., India 18% GST, 12% apparel GST, 5% essentials GST, or EU VAT).
- **Shipping Zones**: Configure flat-rate, weight-based, or free-shipping-above-threshold rules by region/postal code.
- **Storefront Self-Service**: Shoppers can submit verified product reviews (`POST /api/v1/storefront/:slug/reviews`), look up past orders (`GET /api/v1/storefront/:slug/customer-orders`), and request B2B quotes (`POST /api/v1/storefront/:slug/b2b-quote`).
- **Idempotent Concurrency-Safe Checkout**: Every checkout request (`POST /api/v1/storefront/:slug/checkout`) supports an `Idempotency-Key` header (returning `X-Idempotent-Replay: true` on safe retries) and atomic stock reservation, preventing duplicate charges and inventory overselling under parallel load.

**Worked Example — India INR Checkout Calculation:**
- Cart Subtotal: `₹10,000.00`
- Coupon `FESTIVE10` (10% off): `-₹1,000.00` → Discounted Subtotal `₹9,000.00`
- Shipping (`Pan-India Express`, free over ₹5,000): `₹0.00`
- India GST (18%): `+₹1,620.00`
- Gift Card Redeemed: `-₹500.00`
- **Final Payable Total**: **`₹10,120.00`**

---

## 11. Feature Guide: Payment Gateways (PhonePe, Paytm, Razorpay, Stripe, PayPal, COD)

Navigate to **Control Panel → Payment, API & Flows → Payment Gateways**.
StoreVize **never** trusts client-side payment status; payments initiate via `POST /api/v1/storefront/:slug/payments/initiate` and verify server-side via `POST /api/v1/storefront/:slug/payments/verify` using cryptographic signatures and replay protection.

### How to Enable PhonePe (India UPI, Cards & Wallets)
1. Register for a merchant account on the **PhonePe Business / Developer Portal** to obtain your `Merchant ID`, `Salt Key`, and `Salt Index`.
2. Add the secrets to your server `.env` (never in frontend code):
   ```bash
   PHONEPE_MERCHANT_ID="PGTESTPAYUAT"
   PHONEPE_SALT_KEY="your-phonepe-salt-key"
   PHONEPE_SALT_INDEX="1"
   PHONEPE_ENV="UAT"   # Change to "PROD" after UAT sign-off
   ```
3. Restart the backend (`docker compose restart backend`).
4. In **Control Panel → Payment, API & Flows**, enable **PhonePe**. Checkout initiates via `POST /api/v1/storefront/:slug/payments/initiate` and verifies via `POST /api/v1/storefront/:slug/payments/verify`.
5. StoreVize automatically computes and validates `X-VERIFY = SHA256(base64Payload + "/pg/v1/pay" + saltKey) + "###" + saltIndex` and blocks tampered or replayed payloads.

### How to Enable Paytm All-in-One (India UPI, Paytm Wallet & NetBanking)
1. Obtain your `MID` and `Merchant Key` from the **Paytm Business Dashboard**.
2. Set server-side environment variables:
   ```bash
   PAYTM_MID="your-paytm-mid"
   PAYTM_MERCHANT_KEY="your-paytm-merchant-key"
   PAYTM_WEBSITE="WEBSTAGING"   # Use "DEFAULT" in production
   PAYTM_ENV="STAGING"          # Change to "PRODUCTION" when live
   ```
3. Restart the backend and toggle **Paytm** on in **Control Panel → Payment, API & Flows**.
4. StoreVize generates and verifies Paytm HMAC-SHA256 checksums server-side at `POST /api/v1/storefront/:slug/payments/verify` before marking any order `paid`.

### Enabling Razorpay, Stripe, PayPal & COD
- **Razorpay**: Set `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` in `.env`, then enable in Payment settings.
- **Stripe**: Set `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` in `.env`, then enable in Payment settings.
- **PayPal**: Set `PAYPAL_CLIENT_ID` and `PAYPAL_CLIENT_SECRET`.
- **Cash on Delivery (COD)**: Toggle on directly in Payment settings with automatic integration into the Connectors COD Remittance Ledger.

---

## 12. Feature Guide: Orders, Fulfillment, Returns (RMA) & Refunds

Navigate to **Control Panel → My Sales & Orders**.

- **Order State Machine**: Enforces valid lifecycle transitions (`pending` → `confirmed` → `processing` → `shipped` → `delivered`, or `cancelled` / `refunded`). Invalid backwards jumps are rejected by the API.
- **Fulfillment & Invoices**: Generate GST/VAT-ready order invoices, attach tracking numbers (or book AWBs directly via the Logistics Connectors), and mark items fulfilled.
- **Returns (RMA) & Refunds**: Approve customer return requests, choose whether to restock returned quantities automatically into warehouse inventory, and issue partial or full refunds.

---

## 13. Feature Guide: Multi-Warehouse Inventory, ATP & Suppliers

Navigate to **Control Panel → Inventory & Suppliers**.

- **Multi-Warehouse Stock**: Track `onHand`, `reserved`, and `incoming` stock across regional fulfillment centers (e.g., *Mumbai West Hub*, *Delhi NCR Hub*, *Portland Warehouse*).
- **Available-to-Promise (ATP)**: `ATP = max(0, onHand - reserved)`. Prevents overselling across Storefront, POS, and 12 Marketplaces simultaneously.
- **Suppliers & Purchase Orders (POs)**: Create supplier records, raise Purchase Orders when low-stock alerts trigger, and click **Receive PO** to increment warehouse stock atomically.

---

## 14. Feature Guide: Point of Sale (POS)

Navigate to **Control Panel → Point of Sale (POS)**.

- **Register Sessions**: Open a shift with an opening cash drawer float, process walk-in sales, and close the register with automated cash reconciliation.
- **Fast Checkout**: Search by product name, SKU, or barcode scanner; apply custom discounts; accept Cash, Card, or UPI/QR; generate a receipt; and deduct live inventory immediately.

---

## 15. Feature Guide: 22 Marketplace & Logistics Connectors

Navigate to **Control Panel → Marketplaces & Logistics**.

### 12 Native Marketplace Connectors
**India & Global**: Amazon Seller Central (SP-API), Flipkart Seller Hub v3, Snapdeal (SD+), Myntra (PPMP/Omni), Nykaa Seller, Nykaa Fashion, IndiaMART (B2B Leads), eBay, Meesho Supplier, JioMart Seller, Walmart Marketplace, and Etsy.

**Example Workflow — Listing & Syncing on Amazon & Flipkart:**
1. Choose **Sandbox** mode to test end-to-end immediately, or add your provider API keys to `.env` and switch to **Live** mode.
2. Open **Configure** to set your **Inventory Safety Buffer** (e.g., keep 2 units reserved for your own storefront), **Price Markup %** (e.g., `+5%`), and **Fulfillment Model** (FBM / FBA / Easy Ship / FBF).
3. Click **Push Catalog** to publish SKUs, **SKU Map** to bind marketplace ASIN/FSN identifiers, **Sync Stock** to push ATP minus buffer, and **Pull Order** to import marketplace orders (idempotently deduplicated).
4. Review **Marketplace GMV & Net Payout** (after commission & 1% Indian TCS deduction) and export formula-safe **CSV Feeds**.

### 10 Native Delivery Aggregators & Courier Connectors
Shiprocket (Aggregator), Delhivery, DHL Express, Blue Dart, FedEx, Xpressbees, Shadowfax, India Post, DTDC, and Ecom Express.

**Example Workflow — Comparing Rates, Booking AWB & Tracking COD:**
1. Open the **Rate & Book AWB** tab, enter origin pincode (`400001`), destination pincode (`110001`), package weight (`1.2 kg`), dimensions (`30×20×15 cm`), and payment mode (`Prepaid` or `COD`).
2. Click **Compare Rates** to evaluate volumetric weight, zone classification, ETA, and shipping charges across all connected couriers.
3. Click **Book AWB** on the best carrier (idempotent booking generates a carrier-formatted AWB number and shipping label).
4. Group booked shipments into a **Handover Manifest**, schedule courier pickup, track real-time milestones (`Manifested → Picked Up → In Transit → Out for Delivery → Delivered`), handle **NDR/RTO** re-attempts, and reconcile **COD Remittance UTR** payouts in the **NDR & COD Ledger** tab.
5. Configure inbound carrier webhook URL: `POST /api/v1/webhooks/connectors/:storeSlug/:provider` signed with `X-StoreVize-Signature: <hex-hmac-sha256("${storeSlug}:${provider}:${rawJsonBody}")>` (and optional `eventId` in payload for replay deduplication).

---

## 16. Feature Guide: B2B Wholesale & Subscriptions

Navigate to **Control Panel → B2B & Subscriptions**.

- **B2B Wholesale Accounts**: Approve wholesale company buyers, assign credit limits (e.g., `₹5,00,000`), configure payment terms (`Net-15`, `Net-30`, `Net-60`), convert B2B quotes (`POST /api/v1/stores/:storeId/operations/b2b/quotes/:quoteId/convert`), and grant custom wholesale tier pricing.
- **Subscriptions**: Offer recurring replenishments or memberships (weekly, monthly, quarterly, annual) with pause, skip, and cancel controls.

---

## 17. Feature Guide: Customers, Inbox, Marketing, CMS, AI Assist & GDPR

- **Customers & Inbox**: View unified buyer profiles across Storefront, POS, and Marketplaces; manage customer support threads directly from the Control Panel.
- **Marketing, Gift Cards & CMS Pages**: Create percentage, fixed-amount, free-shipping, or minimum-spend coupons, track issued/redeemed digital gift cards, and publish storefront CMS pages (About, Care Guides, Policies).
- **AI-Assisted Commerce (Optional)**: When `GEMINI_API_KEY` is set server-side, call `POST /api/v1/stores/:storeId/growth/ai-assist` to generate product descriptions, SEO copy, and marketing drafts.
- **Automation Flows (`Payment, API & Flows`)**: Build trigger-condition-action rules (e.g., *When Order Created AND Total ≥ ₹10,000 → Add Customer Tag `VIP` and Trigger Webhook*).
- **GDPR Compliance**: Export a customer's complete JSON data package (`GET /api/v1/stores/:storeId/operations/customers/:customerId/export`) or execute Right-to-Erasure anonymization (`DELETE /api/v1/stores/:storeId/operations/customers/:customerId/erase`) while preserving financial ledger integrity.

---

## 18. Headless REST API, Security, Observability & Database Swapping

### Key Endpoints
- **OpenAPI 3.1 Specification**: `GET /api/v1/platform/openapi`
- **Liveness / Readiness Probes**: `GET /api/v1/platform/health/live` & `GET /api/v1/platform/health/ready`
- **Prometheus Metrics**: `GET /api/v1/platform/metrics`
- **Storefront Public API**: `GET /api/v1/storefront/:slug` (returns `X-Cache` & `ETag` supporting `304 Not Modified`)

### Backup & Disaster Recovery (PostgreSQL)
```bash
# Automated daily backup
docker compose exec -T postgres pg_dump -U storevize storevize | gzip > storevize_$(date +%F).sql.gz

# Restore from backup
gunzip -c storevize_2026-12-13.sql.gz | docker compose exec -T postgres psql -U storevize storevize
```

### Swapping the Database Engine via `BaseRepository`
All backend modules talk exclusively to `backend/src/core/repositories/base.repository.ts`, which delegates to `IDatabaseAdapter` (`backend/src/core/database/database-adapter.interface.ts`). To migrate from PostgreSQL to another database (such as MySQL, CockroachDB, or MongoDB), implement `IDatabaseAdapter` in a new adapter class and bind `DATABASE_ADAPTER_TOKEN` in `backend/src/core/core.module.ts` — zero changes are required in any controller, service, or domain repository.
