import type { DocChapter } from './types';

export const SETUP_AND_CLOUD_CHAPTERS: DocChapter[] = [
  {
    id: 'getting-started',
    categoryId: 'getting-started',
    chapterNumber: '01',
    title: 'Platform Overview & Architecture',
    summary:
      'Understand StoreVize’s enterprise monorepo structure, layered Controller-Service-Repository backend, swappable BaseRepository database engine, and multi-tenant isolation model.',
    readMinutes: 5,
    audience: 'Merchants, Architects & DevOps',
    keywords: ['architecture', 'monorepo', 'nestjs', 'react', 'postgres', 'silo', 'base repository', 'multi-tenant', 'rls'],
    quickAction: { label: 'Open Merchant Control Panel', target: { type: 'admin', section: 'overview' } },
    subsections: [
      {
        id: 'monorepo-layout',
        title: 'Enterprise Monorepo Structure',
        paragraphs: [
          'StoreVize is organized at the repository root into three cleanly decoupled workspaces — backend, frontend, and shared — so engineering teams can build, scale, and deploy the API tier and customer-facing SPA either together or independently.',
        ],
        codeBlocks: [
          {
            title: 'Repository Directory Map',
            language: 'text',
            code: `storevize/
├── backend/
│   ├── Dockerfile                 # Multi-stage non-root NestJS API image
│   ├── Dockerfile.worker          # Distributed background worker image
│   ├── docker-compose.yml         # Standalone Backend + Postgres + Redis + Silo
│   ├── database/migrations/       # PostgreSQL 16 schema, indexes, idempotency & RLS
│   └── src/
│       ├── core/
│       │   ├── database/          # IDatabaseAdapter interface + Postgres/disk adapter
│       │   ├── repositories/      # Global BaseRepository (single DB gateway)
│       │   ├── cache/             # Tenant-aware StorefrontCacheService + ETag
│       │   ├── observability/     # Prometheus metrics & correlation request IDs
│       │   └── security/          # Helmet, rate limiters, SSRF & CSV formula guards
│       └── modules/               # 8 modules: auth, catalog, commerce, operations,
│                                  # growth, connectors, storefront, platform
├── frontend/
│   ├── Dockerfile                 # Multi-stage Vite 8 build -> Nginx SPA image
│   ├── docker-compose.yml         # Standalone Frontend container stack
│   └── src/                       # React 19 + Tailwind CSS 4 + Zustand
├── shared/                        # Types, commerce math engine, 100+ themes, 22 connectors
├── nginx/nginx.conf               # Production edge reverse proxy
├── monitoring/prometheus.yml      # Prometheus metrics scrape config
├── docker-compose.yml             # All-in-one full-stack production compose
└── docker-compose.dev.yml         # Local PostgreSQL 16 + Redis 7 + Silo`,
          },
        ],
      },
      {
        id: 'layered-backend',
        title: 'Layered Backend & Swappable Persistence',
        paragraphs: [
          'Every one of StoreVize’s 8 backend modules separates HTTP transport from business logic and data access. Controllers never touch databases directly, Services stay focused on domain rules, and Module Repositories delegate all reads, writes, transactions, locks, and idempotent executions to the global BaseRepository.',
        ],
        table: {
          caption: 'Backend Request Lifecycle & Responsibility Matrix',
          headers: ['Layer', 'Location', 'Responsibility'],
          rows: [
            ['Controllers', 'backend/src/modules/<domain>/*.controller.ts', 'HTTP routes, Zod/DTO input validation, RBAC guards, HTTP status codes.'],
            ['Services', 'backend/src/modules/<domain>/*.service.ts', 'Pure business workflows, pricing/tax math, payment verification, state transitions.'],
            ['Domain Repositories', 'backend/src/modules/<domain>/*.repository.ts', 'Scoped domain queries using the injected global BaseRepository.'],
            ['Global BaseRepository', 'backend/src/core/repositories/base.repository.ts', 'Single global persistence gateway (CRUD, transactions, idempotency, worker locks, RLS).'],
            ['Database Adapter', 'backend/src/core/database/database-adapter.interface.ts', 'Swappable driver interface (PostgreSQL 16 default, local disk fallback, or custom DB).'],
          ],
        },
        callout: {
          tone: 'info',
          title: 'Future-Proof Database Portability',
          body: 'Because only BaseRepository communicates with IDatabaseAdapter, migrating StoreVize to another database engine only requires implementing IDatabaseAdapter and updating the provider binding in CoreModule.',
        },
      },
      {
        id: 'infrastructure-stack',
        title: 'Core Infrastructure Components',
        paragraphs: [
          'StoreVize uses battle-tested, 100% open-source infrastructure with zero proprietary vendor lock-in:',
        ],
        bullets: [
          'PostgreSQL 16 with Row-Level Security (RLS) enforcing strict tenant isolation (app.current_tenant_id) and transactional checkout locking.',
          'Redis 7 for high-throughput caching, distributed rate limiting, and worker job coordination.',
          'Silo (docker.io/pgsty/silo:latest) as the modern S3-compatible object storage replacement for deprecated MinIO images — compatible with AWS S3 and Google Cloud Storage HMAC APIs.',
          'Nginx edge proxy + Prometheus metrics endpoint (/api/v1/platform/metrics) for observability.',
        ],
      },
    ],
  },
  {
    id: 'local-setup',
    categoryId: 'getting-started',
    chapterNumber: '02',
    title: 'Local Setup & Docker Deployment',
    summary:
      'Run StoreVize locally in under 2 minutes with zero external dependencies, or spin up the complete PostgreSQL 16 + Redis 7 + Silo + Nginx production stack via Docker Compose.',
    readMinutes: 7,
    audience: 'Developers & Self-Hosters',
    keywords: ['local', 'install', 'docker', 'compose', 'silo', 'env', 'postgres', 'redis', 'npm run dev', 'quickstart'],
    subsections: [
      {
        id: 'fast-local-dev',
        title: 'Option A: Instant Local Developer Mode (No Docker Required)',
        paragraphs: [
          'Prerequisites: Node.js 22+ and npm 10+. When DATABASE_URL is left empty in development, StoreVize uses its built-in atomic disk persistence adapter (.data/storevize.json) so you can explore the full platform immediately.',
        ],
        steps: [
          {
            title: 'Clone, install, and configure environment',
            detail: 'Copy .env.example to .env, generate a 64-character HMAC session secret, register your first merchant account, and optionally seed sandbox data for that account.',
            code: {
              title: 'Terminal — Local Setup',
              language: 'bash',
              code: `git clone https://github.com/your-org/storevize.git
cd storevize
npm install
cp .env.example .env

# Generate a secure 64-character SESSION_SECRET
echo "SESSION_SECRET=$(openssl rand -hex 32)" >> .env

# Launch NestJS API (:3000) + Dedicated Storefront Port (:3100)
npm run dev

# Optional: populate sample products/orders into a specific user's Sandbox store
npm run seed:sandbox -- --email merchant@example.com`,
            },
          },
          {
            title: 'Verify unit tests and full NFR verification suite',
            detail: 'With the dev server running on port 3000, run both the unit test suite and the end-to-end NFR verification suite.',
            code: {
              title: 'Terminal — Verification',
              language: 'bash',
              code: `npm run test       # Unit tests: commerce engine, 100+ themes, 22 connectors, BaseRepository
npm run test:nfr   # Live NFR suite: security, concurrency, 100+ themes, 22 connectors
npm run lint       # TypeScript strict check across backend, frontend & shared`,
            },
          },
        ],
      },
      {
        id: 'local-docker-all-in-one',
        title: 'Option B: Full All-in-One Production Stack (Docker Compose)',
        paragraphs: [
          'Use the root docker-compose.yml to deploy PostgreSQL 16 (with automatic SQL migrations), Redis 7, Silo S3 object storage, Backend API, Background Worker, Frontend SPA, and Nginx reverse proxy in one command.',
        ],
        codeBlocks: [
          {
            title: 'All-in-One Production Docker Compose',
            language: 'bash',
            code: `cp .env.example .env

# Set mandatory production secrets in .env:
#   POSTGRES_PASSWORD=<strong-password>
#   SESSION_SECRET=<64-hex-chars from openssl rand -hex 32>
#   S3_ACCESS_KEY=<silo-access-key>
#   S3_SECRET_KEY=<silo-secret-key>

# Launch complete stack (add --profile monitoring for Prometheus on :9090)
docker compose up -d --build

# Check container health & readiness
docker compose ps
curl -s http://localhost/api/v1/platform/health/ready`,
          },
        ],
      },
      {
        id: 'separate-compose',
        title: 'Option C: Independent Frontend & Backend Compose Stacks',
        paragraphs: [
          'When deploying the API cluster and static frontend on separate hosts or scaling tiers, use the dedicated Compose files inside backend/ and frontend/.',
        ],
        codeBlocks: [
          {
            title: 'Independent Backend & Frontend Deployment',
            language: 'bash',
            code: `# Host A — Backend API, Worker, PostgreSQL 16, Redis 7 & Silo
docker compose -f backend/docker-compose.yml up -d --build

# Host B — Frontend SPA Nginx container proxying /api to Host A
BACKEND_URL=https://api.yourdomain.com docker compose -f frontend/docker-compose.yml up -d --build`,
          },
        ],
      },
      {
        id: 'env-reference',
        title: 'Essential Environment Variables Reference',
        paragraphs: [
          'All sensitive credentials are kept strictly server-side in .env or your cloud secret manager and are never exposed to the browser bundle. When using docker-compose.dev.yml locally, Postgres defaults to storevize_dev (user: storevize, password: storevize_dev_password) and Silo defaults to storevize_dev_s3 / storevize_dev_s3_password.',
        ],
        table: {
          caption: 'Core Configuration Variables (.env)',
          headers: ['Variable', 'Default', 'Description'],
          rows: [
            ['NODE_ENV', 'development', 'Set to production for strict security headers & secret validation.'],
            ['SESSION_SECRET', '(required)', '64-character hex secret signing HMAC-SHA256 bearer tokens.'],
            ['ALLOW_DEMO_LOGIN', 'false', 'Keep false in production; true enables one-click demo merchant login.'],
            ['DATABASE_URL', '(empty)', 'PostgreSQL 16 URI (postgres://user:pass@host:5432/storevize).'],
            ['REDIS_URL', 'redis://redis:6379', 'Redis 7 URL for cache coordination and rate limiting.'],
            ['S3_ENDPOINT', 'http://silo:9000', 'S3 endpoint: Silo locally, AWS S3 regional URL, or https://storage.googleapis.com.'],
            ['S3_BUCKET', 'storevize-media', 'Bucket storing product photography, digital downloads, and exports.'],
            ['SERVE_FRONTEND', 'true', 'Set false when deploying frontend/Dockerfile independently.'],
            ['BACKEND_URL', 'http://backend:3000', 'Upstream API URL used by frontend/nginx.conf.template.'],
            ['CORS_ORIGINS', '(empty)', 'Comma-separated list of allowed production storefront/admin origins.'],
            ['RATE_LIMIT_*_MAX', '30 / 60', 'Rate limits for AUTH, CHECKOUT, API, STOREFRONT, and WEBHOOK routes.'],
            ['WORKER_CONCURRENCY / MAX_ATTEMPTS', '4 / 5', 'Background worker job concurrency, retry attempts, and WORKER_POLL_MS.'],
            ['GEMINI_API_KEY', '(optional)', 'Server-side Gemini API key powering /growth/ai-assist copy generation.'],
          ],
        },
      },
    ],
  },
  {
    id: 'cloud-aws',
    categoryId: 'deployment',
    chapterNumber: '03',
    title: 'Deploy on Amazon Web Services (AWS)',
    summary:
      'Production deployment guide for AWS using ECS Fargate, Amazon RDS PostgreSQL 16, ElastiCache Redis, Amazon S3, Application Load Balancer, and ACM TLS — plus a 5-minute EC2 single-node option.',
    readMinutes: 9,
    audience: 'Cloud Engineers & DevOps',
    keywords: ['aws', 'ecs', 'fargate', 'ecr', 'rds', 'elasticache', 's3', 'ec2', 'alb', 'cloudfront', 'secrets manager'],
    subsections: [
      {
        id: 'aws-architecture',
        title: 'AWS Managed Service Mapping',
        paragraphs: [
          'StoreVize’s containerized monorepo maps directly onto AWS managed services so you never have to manually administer database backups or object storage volumes.',
        ],
        table: {
          caption: 'Local Service to AWS Production Equivalent',
          headers: ['StoreVize Component', 'AWS Managed Service', 'Recommended Sizing'],
          rows: [
            ['backend/Dockerfile', 'ECS Fargate Service (port 3000)', '1 vCPU / 2 GB RAM, min 2 tasks behind ALB'],
            ['backend/Dockerfile.worker', 'ECS Fargate Service (no ingress)', '0.5 vCPU / 1 GB RAM, 1–2 tasks'],
            ['frontend/Dockerfile', 'ECS Fargate (port 8080) or S3 + CloudFront', '0.25 vCPU / 512 MB RAM (or static CloudFront)'],
            ['PostgreSQL 16', 'Amazon RDS for PostgreSQL 16 (Multi-AZ)', 'db.t4g.medium+, GP3 encrypted, 14-day snapshots'],
            ['Redis 7', 'Amazon ElastiCache for Redis 7', 'cache.t4g.small+, replication group enabled'],
            ['Silo S3 Storage', 'Amazon S3 + CloudFront CDN', 'Native S3 SDK compatibility (no Silo needed)'],
            ['Secrets (.env)', 'AWS Secrets Manager', 'Inject via ECS task definition secrets block'],
          ],
        },
      },
      {
        id: 'aws-ecr-push',
        title: 'Step 1: Build & Push Monorepo Images to Amazon ECR',
        paragraphs: [
          'Always run docker build from the monorepo root so shared/ types and catalogs are included in both the backend and frontend builds.',
        ],
        codeBlocks: [
          {
            title: 'AWS CLI — Build & Push to ECR',
            language: 'bash',
            code: `export AWS_REGION="ap-south-1"
export AWS_ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)
export ECR_URI="\${AWS_ACCOUNT_ID}.dkr.ecr.\${AWS_REGION}.amazonaws.com"

for repo in storevize-backend storevize-worker storevize-frontend; do
  aws ecr create-repository --repository-name "$repo" --region "$AWS_REGION" || true
done

aws ecr get-login-password --region "$AWS_REGION" | \\
  docker login --username AWS --password-stdin "$ECR_URI"

docker build -f backend/Dockerfile -t "\${ECR_URI}/storevize-backend:latest" .
docker build -f backend/Dockerfile.worker -t "\${ECR_URI}/storevize-worker:latest" .
docker build -f frontend/Dockerfile --build-arg VITE_API_BASE_URL=/api/v1 \\
  -t "\${ECR_URI}/storevize-frontend:latest" .

docker push "\${ECR_URI}/storevize-backend:latest"
docker push "\${ECR_URI}/storevize-worker:latest"
docker push "\${ECR_URI}/storevize-frontend:latest"`,
          },
        ],
      },
      {
        id: 'aws-rds-s3',
        title: 'Step 2: Provision Amazon RDS PostgreSQL 16, S3 & Apply Migrations',
        paragraphs: [
          'Create an encrypted Multi-AZ RDS PostgreSQL 16 instance in private subnets, apply both StoreVize SQL migration files (schema, indexes, idempotency, and RLS policies), and create your S3 media bucket.',
        ],
        codeBlocks: [
          {
            title: 'AWS CLI — Provision RDS, Apply SQL Migrations & Create S3 Bucket',
            language: 'bash',
            code: `# 1. Provision Amazon RDS PostgreSQL 16 (Multi-AZ)
aws rds create-db-instance \\
  --db-instance-identifier storevize-prod-pg \\
  --db-instance-class db.t4g.medium \\
  --engine postgres \\
  --engine-version 16.4 \\
  --master-username storevize \\
  --master-user-password "$POSTGRES_PASSWORD" \\
  --db-name storevize \\
  --allocated-storage 50 \\
  --multi-az \\
  --storage-encrypted \\
  --backup-retention-period 14 \\
  --region "$AWS_REGION"

# 2. Apply migrations (from a bastion host or VPC runner)
psql "postgres://storevize:\${POSTGRES_PASSWORD}@<RDS_ENDPOINT>:5432/storevize?sslmode=require" \\
  -f backend/database/migrations/001_initial_schema.sql
psql "postgres://storevize:\${POSTGRES_PASSWORD}@<RDS_ENDPOINT>:5432/storevize?sslmode=require" \\
  -f backend/database/migrations/002_nfr_indexes_idempotency_and_rls.sql

# 3. Create Amazon S3 bucket for product images & invoices
aws s3api create-bucket \\
  --bucket "storevize-media-\${AWS_ACCOUNT_ID}" \\
  --region "$AWS_REGION" \\
  --create-bucket-configuration LocationConstraint="$AWS_REGION"`,
          },
        ],
      },
      {
        id: 'aws-ecs-routing',
        title: 'Step 3: ECS Fargate Services, ALB Routing & Quick EC2 Option',
        paragraphs: [
          'Configure your Application Load Balancer with an ACM HTTPS (port 443) listener, routing /api/* to the storevize-backend target group (health check: /api/v1/platform/health/ready) and /* to storevize-frontend (health check: /healthz). Inject DATABASE_URL, REDIS_URL, SESSION_SECRET, and payment gateway keys via AWS Secrets Manager.',
        ],
        codeBlocks: [
          {
            title: 'Fast Alternative — Single AWS EC2 Instance (Ubuntu 24.04 + Docker Compose)',
            language: 'bash',
            code: `# Launch a t3.medium+ EC2 instance with ports 80 and 443 open in Security Group
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker ubuntu && newgrp docker

git clone https://github.com/your-org/storevize.git && cd storevize
cp .env.example .env
# Edit .env: set POSTGRES_PASSWORD, SESSION_SECRET, S3_ACCESS_KEY, S3_SECRET_KEY, APP_URL=https://shop.yourdomain.com
docker compose up -d --build`,
          },
        ],
        callout: {
          tone: 'security',
          title: 'Production Security Checklist on AWS',
          body: 'Keep RDS and ElastiCache in private subnets with no public IP, set ALLOW_DEMO_LOGIN=false, enable AWS WAF on the ALB, and use IAM task roles for S3 access.',
        },
      },
    ],
  },
  {
    id: 'cloud-gcp',
    categoryId: 'deployment',
    chapterNumber: '04',
    title: 'Deploy on Google Cloud (GCP & GCS)',
    summary:
      'Serverless enterprise deployment on Google Cloud Run, Cloud SQL for PostgreSQL 16, Memorystore for Redis, Google Cloud Storage (GCS) via S3 interoperability HMAC keys, and Artifact Registry.',
    readMinutes: 9,
    audience: 'Cloud Engineers & DevOps',
    keywords: ['gcp', 'google cloud', 'gcs', 'cloud run', 'cloud sql', 'memorystore', 'artifact registry', 'hmac', 'gcloud'],
    subsections: [
      {
        id: 'gcp-architecture',
        title: 'GCP & Google Cloud Storage (GCS) Mapping',
        paragraphs: [
          'Google Cloud Run scales StoreVize’s stateless backend and frontend containers smoothly from 1 to dozens of instances while Google Cloud Storage (GCS) serves as a drop-in S3-compatible bucket via native GCS HMAC interoperability keys.',
        ],
        table: {
          caption: 'Local Service to Google Cloud Equivalent',
          headers: ['StoreVize Component', 'GCP Managed Service', 'Configuration Notes'],
          rows: [
            ['backend/Dockerfile', 'Cloud Run Service (port 3000)', 'SERVE_FRONTEND=false, Direct VPC Egress to Cloud SQL & Redis'],
            ['backend/Dockerfile.worker', 'Cloud Run Worker / GKE Pod', 'min-instances=1, no external HTTP ingress required'],
            ['frontend/Dockerfile', 'Cloud Run Service (port 8080)', 'BACKEND_URL set to internal/HTTPS Backend Cloud Run URL'],
            ['PostgreSQL 16', 'Cloud SQL for PostgreSQL 16', 'Regional HA, Private IP, automated 02:00 backups'],
            ['Redis 7', 'Memorystore for Redis 7', 'Standard tier HA inside the same VPC network'],
            ['Silo S3 Storage', 'Google Cloud Storage (GCS)', 'Set S3_ENDPOINT=https://storage.googleapis.com + HMAC keys'],
            ['Secrets (.env)', 'Google Secret Manager', 'Mount secrets directly via --set-secrets on Cloud Run'],
          ],
        },
      },
      {
        id: 'gcp-artifact-registry',
        title: 'Step 1: Enable GCP APIs & Push Images to Artifact Registry',
        paragraphs: [
          'Enable the required Google Cloud APIs once per project, create an Artifact Registry Docker repository, and push all three StoreVize images.',
        ],
        codeBlocks: [
          {
            title: 'gcloud CLI — Enable APIs & Push Images',
            language: 'bash',
            code: `export PROJECT_ID="your-gcp-project-id"
export REGION="asia-south1"
export AR_REPO="\${REGION}-docker.pkg.dev/\${PROJECT_ID}/storevize"

gcloud config set project "$PROJECT_ID"
gcloud services enable run.googleapis.com sqladmin.googleapis.com redis.googleapis.com \\
  artifactregistry.googleapis.com secretmanager.googleapis.com storage.googleapis.com

gcloud artifacts repositories create storevize \\
  --repository-format=docker --location="$REGION"

gcloud auth configure-docker "\${REGION}-docker.pkg.dev"

docker build -f backend/Dockerfile -t "\${AR_REPO}/backend:latest" .
docker build -f backend/Dockerfile.worker -t "\${AR_REPO}/worker:latest" .
docker build -f frontend/Dockerfile --build-arg VITE_API_BASE_URL=/api/v1 \\
  -t "\${AR_REPO}/frontend:latest" .

docker push "\${AR_REPO}/backend:latest"
docker push "\${AR_REPO}/worker:latest"
docker push "\${AR_REPO}/frontend:latest"`,
          },
        ],
      },
      {
        id: 'gcp-sql-gcs',
        title: 'Step 2: Provision Cloud SQL, Memorystore Redis & GCS Bucket',
        paragraphs: [
          'Provision Cloud SQL PostgreSQL 16, apply both migrations via Cloud SQL Auth Proxy, create a uniform-access GCS bucket, and generate GCS HMAC keys for S3 compatibility.',
        ],
        codeBlocks: [
          {
            title: 'gcloud CLI — Cloud SQL, Memorystore & GCS S3-Interoperability',
            language: 'bash',
            code: `# 1. Provision Cloud SQL for PostgreSQL 16 (Regional HA)
gcloud sql instances create storevize-pg \\
  --database-version=POSTGRES_16 \\
  --tier=db-custom-2-7680 \\
  --region="$REGION" \\
  --availability-type=REGIONAL \\
  --backup-start-time=02:00

gcloud sql databases create storevize --instance=storevize-pg
gcloud sql users create storevize --instance=storevize-pg --password="$POSTGRES_PASSWORD"

# 2. Apply SQL migrations (via Cloud SQL Auth Proxy on 127.0.0.1:5432)
psql "postgres://storevize:\${POSTGRES_PASSWORD}@127.0.0.1:5432/storevize" \\
  -f backend/database/migrations/001_initial_schema.sql
psql "postgres://storevize:\${POSTGRES_PASSWORD}@127.0.0.1:5432/storevize" \\
  -f backend/database/migrations/002_nfr_indexes_idempotency_and_rls.sql

# 3. Create Google Cloud Storage (GCS) bucket & HMAC key pair
gcloud storage buckets create "gs://\${PROJECT_ID}-storevize-media" \\
  --location="$REGION" --uniform-bucket-level-access

gcloud iam service-accounts create storevize-storage --display-name="StoreVize GCS Storage"
gcloud storage buckets add-iam-policy-binding "gs://\${PROJECT_ID}-storevize-media" \\
  --member="serviceAccount:storevize-storage@\${PROJECT_ID}.iam.gserviceaccount.com" \\
  --role="roles/storage.objectAdmin"
gcloud storage hmac create "storevize-storage@\${PROJECT_ID}.iam.gserviceaccount.com"

# 4. Provision Memorystore for Redis 7
gcloud redis instances create storevize-redis --size=1 --region="$REGION" --redis-version=redis_7_0`,
          },
        ],
      },
      {
        id: 'gcp-cloud-run',
        title: 'Step 3: Deploy Backend & Frontend to Google Cloud Run',
        paragraphs: [
          'Store DATABASE_URL, SESSION_SECRET, S3_ACCESS_KEY (GCS Access ID), and S3_SECRET_KEY (GCS Secret) in Secret Manager, then deploy both Cloud Run services.',
        ],
        codeBlocks: [
          {
            title: 'gcloud CLI — Deploy to Cloud Run',
            language: 'bash',
            code: `# Deploy Backend API
gcloud run deploy storevize-backend \\
  --image="\${AR_REPO}/backend:latest" \\
  --region="$REGION" \\
  --port=3000 --memory=1Gi --cpu=1 \\
  --min-instances=1 --max-instances=20 \\
  --set-env-vars="NODE_ENV=production,SERVE_FRONTEND=false,ALLOW_DEMO_LOGIN=false,S3_ENDPOINT=https://storage.googleapis.com,S3_BUCKET=\${PROJECT_ID}-storevize-media" \\
  --set-secrets="DATABASE_URL=storevize-db-url:latest,SESSION_SECRET=storevize-session-secret:latest,S3_ACCESS_KEY=storevize-gcs-key:latest,S3_SECRET_KEY=storevize-gcs-secret:latest" \\
  --allow-unauthenticated

BACKEND_URL=$(gcloud run services describe storevize-backend --region="$REGION" --format="value(status.url)")

# Deploy Frontend SPA proxying /api -> Backend Cloud Run
gcloud run deploy storevize-frontend \\
  --image="\${AR_REPO}/frontend:latest" \\
  --region="$REGION" \\
  --port=8080 --memory=512Mi \\
  --set-env-vars="BACKEND_URL=\${BACKEND_URL}" \\
  --allow-unauthenticated`,
          },
        ],
      },
    ],
  },
  {
    id: 'cloud-azure',
    categoryId: 'deployment',
    chapterNumber: '05',
    title: 'Deploy on Microsoft Azure',
    summary:
      'Deploy StoreVize on Azure Container Apps (ACA), Azure Container Registry (ACR), Azure Database for PostgreSQL Flexible Server 16, Azure Cache for Redis, and Azure Key Vault.',
    readMinutes: 8,
    audience: 'Cloud Engineers & DevOps',
    keywords: ['azure', 'container apps', 'aca', 'acr', 'postgresql flexible server', 'key vault', 'blob', 'az cli'],
    subsections: [
      {
        id: 'azure-architecture',
        title: 'Azure Service Mapping',
        paragraphs: [
          'Azure Container Apps provides built-in HTTPS TLS certificates, automatic KEDA scaling, and clean internal networking between StoreVize’s frontend, backend, and background worker containers.',
        ],
        table: {
          caption: 'Local Service to Microsoft Azure Equivalent',
          headers: ['StoreVize Component', 'Azure Service', 'Recommended Configuration'],
          rows: [
            ['backend/Dockerfile', 'Azure Container App (port 3000)', '1 vCPU / 2 GB RAM, min 1–10 replicas, /api/v1/platform/health/ready'],
            ['backend/Dockerfile.worker', 'Azure Container App (no ingress)', '0.5 vCPU / 1 GB RAM, min 1 replica'],
            ['frontend/Dockerfile', 'Azure Container App (port 8080)', 'External HTTPS ingress + custom domain, proxies /api to backend'],
            ['PostgreSQL 16', 'Azure Database for PostgreSQL Flexible Server 16', 'Standard_D2s_v3, Zone-Redundant HA, 14-day backup retention'],
            ['Redis 7', 'Azure Cache for Redis', 'Standard C1+ with TLS enabled'],
            ['Silo / Media Storage', 'Silo on Azure Files or Azure Blob S3 Gateway', 'Persistent volume mount or S3 gateway endpoint'],
            ['Secrets (.env)', 'Azure Key Vault + Container App Secrets', 'Managed Identity secret references'],
          ],
        },
      },
      {
        id: 'azure-acr-db',
        title: 'Step 1: Provision Resource Group, ACR & Managed Database',
        paragraphs: [
          'Use Azure ACR remote builds (az acr build) to compile all three Dockerfiles directly in Azure without needing local upload bandwidth.',
        ],
        codeBlocks: [
          {
            title: 'Azure CLI — Resource Group, ACR, PostgreSQL 16 & Redis',
            language: 'bash',
            code: `export RG="storevize-prod-rg"
export LOCATION="centralindia"
export ACR_NAME="storevizeprodacr"

az group create --name "$RG" --location "$LOCATION"
az acr create --resource-group "$RG" --name "$ACR_NAME" --sku Standard --admin-enabled true

# Build images remotely inside Azure Container Registry
az acr build --registry "$ACR_NAME" --image storevize-backend:latest --file backend/Dockerfile .
az acr build --registry "$ACR_NAME" --image storevize-worker:latest --file backend/Dockerfile.worker .
az acr build --registry "$ACR_NAME" --image storevize-frontend:latest --file frontend/Dockerfile .

# Provision PostgreSQL Flexible Server 16 (Zone-Redundant HA)
az postgres flexible-server create \\
  --resource-group "$RG" --name storevize-pg-prod --location "$LOCATION" \\
  --version 16 --sku-name Standard_D2s_v3 --storage-size 64 \\
  --high-availability ZoneRedundant \\
  --admin-user storevize --admin-password "$POSTGRES_PASSWORD" \\
  --database-name storevize

# Apply StoreVize SQL migrations
psql "postgres://storevize:\${POSTGRES_PASSWORD}@storevize-pg-prod.postgres.database.azure.com:5432/storevize?sslmode=require" \\
  -f backend/database/migrations/001_initial_schema.sql
psql "postgres://storevize:\${POSTGRES_PASSWORD}@storevize-pg-prod.postgres.database.azure.com:5432/storevize?sslmode=require" \\
  -f backend/database/migrations/002_nfr_indexes_idempotency_and_rls.sql

# Provision Azure Cache for Redis
az redis create --resource-group "$RG" --name storevize-redis-prod \\
  --location "$LOCATION" --sku Standard --vm-size c1`,
          },
        ],
      },
      {
        id: 'azure-aca-deploy',
        title: 'Step 2: Deploy Container Apps Environment (Backend, Worker & Frontend)',
        paragraphs: [
          'Create an Azure Container Apps environment and deploy all three services with managed secrets and HTTPS ingress.',
        ],
        codeBlocks: [
          {
            title: 'Azure CLI — Deploy to Azure Container Apps',
            language: 'bash',
            code: `az containerapp env create --name storevize-env --resource-group "$RG" --location "$LOCATION"

# 1. Deploy Backend API
az containerapp create \\
  --name storevize-backend --resource-group "$RG" --environment storevize-env \\
  --image "\${ACR_NAME}.azurecr.io/storevize-backend:latest" \\
  --registry-server "\${ACR_NAME}.azurecr.io" \\
  --target-port 3000 --ingress external --min-replicas 1 --max-replicas 10 \\
  --secrets "db-url=\${DATABASE_URL}" "session-secret=\${SESSION_SECRET}" \\
  --env-vars "NODE_ENV=production" "SERVE_FRONTEND=false" "ALLOW_DEMO_LOGIN=false" \\
    "DATABASE_URL=secretref:db-url" "SESSION_SECRET=secretref:session-secret"

# 2. Deploy Worker (internal background queue processor)
az containerapp create \\
  --name storevize-worker --resource-group "$RG" --environment storevize-env \\
  --image "\${ACR_NAME}.azurecr.io/storevize-worker:latest" \\
  --registry-server "\${ACR_NAME}.azurecr.io" \\
  --min-replicas 1 --max-replicas 3 \\
  --secrets "db-url=\${DATABASE_URL}" \\
  --env-vars "NODE_ENV=production" "DATABASE_URL=secretref:db-url"

# 3. Deploy Frontend SPA connected to Backend FQDN
BACKEND_FQDN=$(az containerapp show --name storevize-backend --resource-group "$RG" \\
  --query properties.configuration.ingress.fqdn -o tsv)

az containerapp create \\
  --name storevize-frontend --resource-group "$RG" --environment storevize-env \\
  --image "\${ACR_NAME}.azurecr.io/storevize-frontend:latest" \\
  --registry-server "\${ACR_NAME}.azurecr.io" \\
  --target-port 8080 --ingress external \\
  --env-vars "BACKEND_URL=https://\${BACKEND_FQDN}"`,
          },
        ],
      },
    ],
  },
];
