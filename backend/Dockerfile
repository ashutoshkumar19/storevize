# ==============================================================================
# StoreVize Backend API — Production Multi-Stage Dockerfile (Non-Root)
# Build context: repository root (docker build -f backend/Dockerfile .)
# ==============================================================================
FROM node:22-alpine AS deps
WORKDIR /app

COPY backend/package.json ./backend/package.json
RUN cd backend && npm install --no-audit --no-fund

FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000
ENV SERVE_FRONTEND=false
ENV NODE_PATH=/app/backend/node_modules

RUN addgroup -S storevize && adduser -S storevize -G storevize

COPY --from=deps /app/backend/node_modules ./backend/node_modules
COPY backend/package.json ./backend/package.json
COPY backend/tsconfig.json ./backend/tsconfig.json
COPY backend/src ./backend/src
COPY backend/database ./backend/database
COPY shared ./shared

RUN mkdir -p /app/.data && chown -R storevize:storevize /app/.data /app/backend /app/shared

USER storevize
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/v1/platform/health/live').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["./backend/node_modules/.bin/tsx", "--tsconfig", "backend/tsconfig.json", "backend/src/main.ts"]
