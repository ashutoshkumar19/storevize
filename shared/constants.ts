import type { CurrencyRate, ProductType, StoreRole } from './types';

/**
 * Single source of truth for application-wide constants shared across
 * backend APIs, shared engines, and frontend components.
 */

export const APP_IDENTITY = {
  NAME: 'StoreVize',
  DISPLAY_NAME: 'StoreVize Commerce',
  VERSION: '1.1.0',
  OPENAPI_VERSION: '3.1.0',
  LICENSE: 'MIT',
  API_PREFIX: 'api/v1',
  API_BASE_PATH: '/api/v1',
  SUPPORT_EMAIL_DOMAIN: 'storevize.app',
} as const;

export const STORAGE_KEYS = {
  CART: 'storevize_cart_v1',
  WISHLIST: 'storevize_wishlist_v1',
} as const;

export const UI_DEFAULTS = {
  TOAST_DURATION_MS: 3800,
  MAX_VISIBLE_TOASTS: 4,
} as const;

export const HTTP_HEADERS = {
  AUTHORIZATION: 'authorization',
  CONTENT_TYPE: 'content-type',
  IDEMPOTENCY_KEY: 'idempotency-key',
  REQUEST_ID: 'x-request-id',
  CONNECTOR_SIGNATURE: 'x-storevize-signature',
  RATE_LIMIT_TEST_KEY: 'x-ratelimit-test-key',
  CACHE_STATUS: 'X-Cache',
  IDEMPOTENT_REPLAY: 'X-Idempotent-Replay',
  RETRY_AFTER: 'Retry-After',
} as const;

export const CURRENCY_DEFAULTS = {
  BASE_CURRENCY: 'USD',
  INR_CODE: 'INR',
  DEFAULT_INR_RATE: 84.5,
  DEFAULT_EUR_RATE: 0.92,
  DEFAULT_GBP_RATE: 0.79,
  DEFAULT_CAD_RATE: 1.38,
  DEFAULT_AUD_RATE: 1.52,
  DEFAULT_JPY_RATE: 149.5,
  DEFAULT_SUPPORTED_CURRENCIES: ['USD', 'INR', 'EUR', 'GBP'] as string[],
  DEFAULT_LOCALES: ['en-US', 'en-IN', 'hi-IN', 'fr-FR', 'de-DE'] as string[],
  DEFAULT_LOCALE: 'en-US',
  DEFAULT_TIMEZONE: 'UTC',
  DEFAULT_COUNTRY: 'US',
  DEFAULT_THEME_ID: 'minimal-luxury',
} as const;

export const DEFAULT_CURRENCIES: CurrencyRate[] = [
  {
    code: 'INR',
    symbol: '₹',
    name: 'Indian Rupee',
    rateFromBase: CURRENCY_DEFAULTS.DEFAULT_INR_RATE,
    updatedAt: '',
    source: 'ecb-feed',
  },
  {
    code: 'USD',
    symbol: '$',
    name: 'US Dollar',
    rateFromBase: 1,
    updatedAt: '',
    source: 'manual',
  },
  {
    code: 'EUR',
    symbol: '€',
    name: 'Euro',
    rateFromBase: CURRENCY_DEFAULTS.DEFAULT_EUR_RATE,
    updatedAt: '',
    source: 'ecb-feed',
  },
  {
    code: 'GBP',
    symbol: '£',
    name: 'British Pound',
    rateFromBase: CURRENCY_DEFAULTS.DEFAULT_GBP_RATE,
    updatedAt: '',
    source: 'ecb-feed',
  },
  {
    code: 'JPY',
    symbol: '¥',
    name: 'Japanese Yen',
    rateFromBase: CURRENCY_DEFAULTS.DEFAULT_JPY_RATE,
    updatedAt: '',
    source: 'ecb-feed',
  },
];

export const LOGISTICS_DEFAULTS = {
  VOLUMETRIC_DIVISOR: 5000,
  ORIGIN_PINCODE: '560001',
  DESTINATION_PINCODE: '400001',
  COUNTRY_IN: 'IN',
  COUNTRY_US: 'US',
  DEFAULT_PICKUP_SLOT: '11:00 AM – 02:00 PM',
  DEFAULT_RECIPIENT_PHONE: '+91-9876543210',
  DEFAULT_HSN_CODE: '940520',
  INDIA_GST_RATE: 0.18,
  GLOBAL_TAX_RATE: 0.08,
  MARKETPLACE_TCS_RATE: 0.01,
  DEFAULT_MARKUP_PERCENT: 5,
  DEFAULT_INVENTORY_BUFFER: 2,
  DEFAULT_WEIGHT_KG: 0.8,
  DEFAULT_DIMS_CM: { length: 24, breadth: 18, height: 12 },
  DEFAULT_DIMENSIONS_STR: '20x15x10',
} as const;

export const ID_PREFIXES = {
  TENANT: 'tenant_',
  STORE: 'store_',
  USER: 'usr_',
  PRODUCT: 'prod_',
  CATEGORY: 'cat_',
  ORDER: 'ord_',
  ORDER_NUMBER: 'ECB-',
  MANUAL_ORDER_NUMBER: 'MAN-',
  POS_ORDER_NUMBER: 'POS-',
  B2B_ORDER_NUMBER: 'B2B-',
  MARKETPLACE_ORDER_NUMBER: 'MKT-',
  RMA: 'rma_',
  RMA_NUMBER: 'RMA-',
  WAREHOUSE: 'wh_',
  SHIPPING_ZONE: 'zone_',
  SHIPPING_METHOD: 'ship_',
  PAYMENT_GATEWAY: 'pg_',
  DISCOUNT: 'disc_',
  GIFT_CARD: 'gc_',
  GIFT_CARD_CODE: 'ECB-GC-',
  CMS: 'cms_',
  TAX: 'tax_',
  API_KEY: 'key_',
  API_KEY_SECRET: 'ecb_live_',
  WEBHOOK: 'whk_',
  WEBHOOK_SECRET: 'whsec_',
  AUTOMATION: 'auto_',
  AUTOMATION_LOG: 'alog_',
  JOB: 'job_',
  AUDIT: 'aud_',
  MOVEMENT: 'mov_',
  PO: 'po_',
  CUSTOMER: 'cust_',
  REVIEW: 'rev_',
  QUOTE: 'q_',
  POS_SESSION: 'pos_',
  SHIPMENT: 'shp_',
  MANIFEST: 'mnf_',
  MANIFEST_NUMBER: 'MNF-',
  COD: 'cod_',
  UTR: 'UTR',
  LISTING: 'ml_',
  SYNC_LOG: 'clog_',
  CONNECTOR_CONFIG: 'conn_',
  B2B_COMPANY: 'b2b_',
  DELIVERY: 'del_',
  SKU: 'SKU-',
  CUSTOM_DOMAIN: 'dom_',
  DNS_RECORD: 'dns_',
  INDUSTRY_BLUEPRINT: 'ind_',
  STORE_CONFIG: 'scfg_',
  POS_HELD_CART: 'phc_',
  POS_SERVICE_ORDER: 'srv_',
  POS_SERVICE_NUMBER: 'SRV-',
  COMPATIBILITY: 'cmp_',
  INVENTORY_UNIT: 'iunit_',
} as const;

export const DOMAIN_DEFAULTS = {
  EDGE_IPV4: '76.76.21.21',
  EDGE_IPV6: '2606:4700:3033::6815:1515',
  CNAME_TARGET: 'shops.storevize.store',
  VERIFICATION_TXT_PREFIX: '_storevize-verify',
  VERIFICATION_TXT_KEY: 'storevize-verify',
  CAA_ISSUER: 'letsencrypt.org',
  DEFAULT_TTL: 3600,
  MIN_TTL: 60,
  MAX_TTL: 86400,
  DNS_LOOKUP_TIMEOUT_MS: 3500,
  MAX_DOMAINS_PER_STORE: 20,
  MAX_CUSTOM_DNS_RECORDS_PER_DOMAIN: 100,
  SPF_INCLUDE: 'include:_spf.storevize.store',
  DKIM_SELECTOR: 'storevize._domainkey',
  DKIM_TARGET: 'dkim.storevize.store',
} as const;

export const PAGINATION_DEFAULTS = {
  DEFAULT_PAGE: 1,
  DEFAULT_LIMIT: 50,
  MAX_LIMIT: 200,
} as const;

export const VALID_PRODUCT_TYPES: readonly ProductType[] = [
  'physical',
  'digital',
  'downloadable',
  'service',
  'bundle',
  'subscription',
] as const;

export const RBAC_ROLES = {
  STORE_ADMINS: ['owner', 'admin'] as StoreRole[],
  STORE_MANAGERS: ['owner', 'admin', 'manager'] as StoreRole[],
  STORE_STAFF: ['owner', 'admin', 'manager', 'staff'] as StoreRole[],
  POS_OPERATORS: ['owner', 'admin', 'manager', 'pos_cashier'] as StoreRole[],
  INVITABLE_ROLES: ['admin', 'manager', 'staff', 'pos_cashier'] as StoreRole[],
} as const;
