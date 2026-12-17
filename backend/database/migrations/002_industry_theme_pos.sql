-- =============================================================================
-- StoreVize — Migration 002: Industry Store Types, Compatibility, Inventory Units,
-- Structured Custom Pages & Industry POS Workflows
-- =============================================================================

-- 1. Stores: Industry & Mode Metadata
ALTER TABLE stores ADD COLUMN IF NOT EXISTS industry_id TEXT NOT NULL DEFAULT 'general-retail';
ALTER TABLE stores ADD COLUMN IF NOT EXISTS store_type_mode TEXT NOT NULL DEFAULT 'preset';

-- 2. Custom & Tenant-Scoped Industry Blueprints
CREATE TABLE IF NOT EXISTS industry_blueprints (
  id TEXT PRIMARY KEY,
  tenant_id TEXT REFERENCES tenants(id) ON DELETE CASCADE,
  slug TEXT NOT NULL,
  name TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  is_system BOOLEAN NOT NULL DEFAULT FALSE,
  definition JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_industry_blueprints_tenant ON industry_blueprints (tenant_id, slug);

-- 3. Per-Store Industry Configuration (Resolved & Admin-Customized)
CREATE TABLE IF NOT EXISTS store_industry_configs (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL UNIQUE,
  tenant_id TEXT NOT NULL,
  industry_id TEXT NOT NULL DEFAULT 'general-retail',
  blueprint_version INTEGER NOT NULL DEFAULT 1,
  config JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  FOREIGN KEY (tenant_id, store_id) REFERENCES stores(tenant_id, id) ON DELETE CASCADE
);

-- 4. Product Attribute GIN Indexes & Compatibility Table
CREATE INDEX IF NOT EXISTS idx_products_attributes_gin ON products USING GIN (attributes jsonb_path_ops);
CREATE INDEX IF NOT EXISTS idx_products_custom_fields_gin ON products USING GIN (custom_fields jsonb_path_ops);

CREATE TABLE IF NOT EXISTS product_compatibility (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL,
  tenant_id TEXT NOT NULL,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  dimension_type TEXT NOT NULL DEFAULT 'vehicle',
  make TEXT NOT NULL DEFAULT '',
  model TEXT NOT NULL DEFAULT '',
  year_from INTEGER,
  year_to INTEGER,
  trim TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  FOREIGN KEY (tenant_id, store_id) REFERENCES stores(tenant_id, id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_product_compatibility_lookup
  ON product_compatibility (store_id, lower(make), lower(model), year_from, year_to);

-- 5. Serialized / VIN / Batch / Expiry Inventory Units
CREATE TABLE IF NOT EXISTS inventory_units (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL,
  tenant_id TEXT NOT NULL,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  variant_id TEXT NOT NULL DEFAULT '',
  warehouse_id TEXT NOT NULL REFERENCES warehouses(id) ON DELETE CASCADE,
  serial_or_vin TEXT NOT NULL DEFAULT '',
  batch_or_isbn TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'available',
  expiry_or_warranty_end TEXT NOT NULL DEFAULT '',
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  FOREIGN KEY (tenant_id, store_id) REFERENCES stores(tenant_id, id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_inventory_units_lookup
  ON inventory_units (store_id, product_id, warehouse_id, status);

-- 6. Structured Custom Pages Extensions (cms_pages already has blocks & payload)
ALTER TABLE cms_pages ADD COLUMN IF NOT EXISTS placements JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE cms_pages ADD COLUMN IF NOT EXISTS layout_settings JSONB NOT NULL DEFAULT '{}'::jsonb;

-- 7. POS Held Carts & Service/Commission/Delivery Work Orders
CREATE TABLE IF NOT EXISTS pos_held_carts (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL,
  tenant_id TEXT NOT NULL,
  warehouse_id TEXT NOT NULL DEFAULT '',
  label TEXT NOT NULL DEFAULT '',
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  FOREIGN KEY (tenant_id, store_id) REFERENCES stores(tenant_id, id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS pos_service_orders (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL,
  tenant_id TEXT NOT NULL,
  ticket_number TEXT NOT NULL DEFAULT '',
  kind TEXT NOT NULL DEFAULT 'service_bay',
  status TEXT NOT NULL DEFAULT 'intake',
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  FOREIGN KEY (tenant_id, store_id) REFERENCES stores(tenant_id, id) ON DELETE CASCADE
);

-- 8. Row-Level Security (RLS) for All New Tenant-Scoped Tables
ALTER TABLE industry_blueprints ENABLE ROW LEVEL SECURITY;
ALTER TABLE industry_blueprints FORCE ROW LEVEL SECURITY;
ALTER TABLE store_industry_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE store_industry_configs FORCE ROW LEVEL SECURITY;
ALTER TABLE product_compatibility ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_compatibility FORCE ROW LEVEL SECURITY;
ALTER TABLE inventory_units ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory_units FORCE ROW LEVEL SECURITY;
ALTER TABLE pos_held_carts ENABLE ROW LEVEL SECURITY;
ALTER TABLE pos_held_carts FORCE ROW LEVEL SECURITY;
ALTER TABLE pos_service_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE pos_service_orders FORCE ROW LEVEL SECURITY;

DO $$
DECLARE
  tbl TEXT;
  pol TEXT;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'industry_blueprints' AND policyname = 'tenant_isolation_industry_blueprints') THEN
    CREATE POLICY tenant_isolation_industry_blueprints ON industry_blueprints
      USING (tenant_id IS NULL OR tenant_id = current_setting('app.current_tenant_id', true))
      WITH CHECK (tenant_id IS NULL OR tenant_id = current_setting('app.current_tenant_id', true));
  END IF;

  FOREACH tbl IN ARRAY ARRAY[
    'store_industry_configs', 'product_compatibility', 'inventory_units', 'pos_held_carts', 'pos_service_orders'
  ]
  LOOP
    pol := 'tenant_isolation_' || tbl;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = tbl AND policyname = pol) THEN
      EXECUTE format(
        'CREATE POLICY %I ON %I USING (tenant_id = current_setting(''app.current_tenant_id'', true)) WITH CHECK (tenant_id = current_setting(''app.current_tenant_id'', true))',
        pol, tbl
      );
    END IF;
  END LOOP;
END $$;
