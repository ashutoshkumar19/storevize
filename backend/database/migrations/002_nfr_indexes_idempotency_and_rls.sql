-- =============================================================================
-- StoreVize Migration 002 — Performance Indexes, Idempotency Keys, DLQ & Strict RLS
-- =============================================================================

-- 1. Optimistic locking version column for distributed state blob writes
ALTER TABLE platform_state_blobs
  ADD COLUMN IF NOT EXISTS version BIGINT NOT NULL DEFAULT 1;

-- 2. Distributed Idempotency Key table (prevents duplicate checkouts, payments, refunds)
CREATE TABLE IF NOT EXISTS idempotency_keys (
  id BIGSERIAL PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  store_id TEXT NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  scope TEXT NOT NULL,
  idempotency_key TEXT NOT NULL,
  response_status INTEGER NOT NULL DEFAULT 200,
  response_body JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '24 hours'),
  UNIQUE (store_id, scope, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_idempotency_expires_at ON idempotency_keys (expires_at);

-- 3. Dead-Letter Queue (DLQ) for failed background jobs & webhook deliveries
CREATE TABLE IF NOT EXISTS dead_letter_jobs (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  queue TEXT NOT NULL,
  payload JSONB NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT NOT NULL,
  failed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_dlq_tenant_queue ON dead_letter_jobs (tenant_id, queue, failed_at DESC);

-- 4. High-selectivity composite tenant/store indexes for large catalogs & order tables
CREATE INDEX IF NOT EXISTS idx_products_tenant_store_status
  ON products (tenant_id, store_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_products_tenant_store_category
  ON products (tenant_id, store_id, category_id)
  WHERE status = 'active';

CREATE INDEX IF NOT EXISTS idx_orders_tenant_store_status_created
  ON orders (tenant_id, store_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_orders_tenant_store_email
  ON orders (tenant_id, store_id, lower(customer_email));

CREATE INDEX IF NOT EXISTS idx_customers_tenant_store_group
  ON customers (tenant_id, store_id, customer_group);

CREATE INDEX IF NOT EXISTS idx_stock_movements_tenant_store_created
  ON stock_movements (tenant_id, store_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_purchase_orders_tenant_store_status
  ON purchase_orders (tenant_id, store_id, status);

-- 5. Complete & Enforce Row-Level Security (FORCE RLS) across ALL tenant tables
ALTER TABLE stores FORCE ROW LEVEL SECURITY;
ALTER TABLE categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE categories FORCE ROW LEVEL SECURITY;
ALTER TABLE products FORCE ROW LEVEL SECURITY;
ALTER TABLE warehouses ENABLE ROW LEVEL SECURITY;
ALTER TABLE warehouses FORCE ROW LEVEL SECURITY;
ALTER TABLE stock_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE stock_movements FORCE ROW LEVEL SECURITY;
ALTER TABLE suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE suppliers FORCE ROW LEVEL SECURITY;
ALTER TABLE purchase_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE purchase_orders FORCE ROW LEVEL SECURITY;
ALTER TABLE customers FORCE ROW LEVEL SECURITY;
ALTER TABLE orders FORCE ROW LEVEL SECURITY;
ALTER TABLE idempotency_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE idempotency_keys FORCE ROW LEVEL SECURITY;
ALTER TABLE dead_letter_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE dead_letter_jobs FORCE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'tenant_isolation_categories') THEN
    CREATE POLICY tenant_isolation_categories ON categories
      USING (tenant_id = current_setting('app.current_tenant_id', true))
      WITH CHECK (tenant_id = current_setting('app.current_tenant_id', true));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'tenant_isolation_warehouses') THEN
    CREATE POLICY tenant_isolation_warehouses ON warehouses
      USING (tenant_id = current_setting('app.current_tenant_id', true))
      WITH CHECK (tenant_id = current_setting('app.current_tenant_id', true));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'tenant_isolation_stock_movements') THEN
    CREATE POLICY tenant_isolation_stock_movements ON stock_movements
      USING (tenant_id = current_setting('app.current_tenant_id', true))
      WITH CHECK (tenant_id = current_setting('app.current_tenant_id', true));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'tenant_isolation_suppliers') THEN
    CREATE POLICY tenant_isolation_suppliers ON suppliers
      USING (tenant_id = current_setting('app.current_tenant_id', true))
      WITH CHECK (tenant_id = current_setting('app.current_tenant_id', true));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'tenant_isolation_purchase_orders') THEN
    CREATE POLICY tenant_isolation_purchase_orders ON purchase_orders
      USING (tenant_id = current_setting('app.current_tenant_id', true))
      WITH CHECK (tenant_id = current_setting('app.current_tenant_id', true));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'tenant_isolation_idempotency_keys') THEN
    CREATE POLICY tenant_isolation_idempotency_keys ON idempotency_keys
      USING (tenant_id = current_setting('app.current_tenant_id', true))
      WITH CHECK (tenant_id = current_setting('app.current_tenant_id', true));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'tenant_isolation_dlq') THEN
    CREATE POLICY tenant_isolation_dlq ON dead_letter_jobs
      USING (tenant_id = current_setting('app.current_tenant_id', true))
      WITH CHECK (tenant_id = current_setting('app.current_tenant_id', true));
  END IF;
END $$;
