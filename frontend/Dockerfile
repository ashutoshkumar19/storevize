# ==============================================================================
# StoreVize Frontend SPA — Production Multi-Stage Dockerfile (Vite + Non-Root Nginx)
# Build context: repository root (docker build -f frontend/Dockerfile .)
# ==============================================================================
FROM node:22-alpine AS builder
WORKDIR /app

COPY frontend/package.json ./frontend/package.json
RUN cd frontend && npm install --no-audit --no-fund

COPY frontend/index.html ./frontend/index.html
COPY frontend/vite.config.ts ./frontend/vite.config.ts
COPY frontend/tsconfig.json ./frontend/tsconfig.json
COPY frontend/src ./frontend/src
COPY shared ./shared

ARG VITE_API_BASE_URL=/api/v1
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}

RUN cd frontend && npm run build

FROM nginxinc/nginx-unprivileged:1.27-alpine AS runner

ENV BACKEND_URL=http://backend:3000

COPY frontend/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=builder /app/frontend/dist /usr/share/nginx/html

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1
