import { APP_IDENTITY, ID_PREFIXES } from '../../../shared/constants';
import type { PaymentGatewayConfig } from '../../../shared/types';

/**
 * Single source of truth for backend server, persistence, caching, security,
 * worker, observability, connector runtime, and payment gateway configuration.
 *
 * NOTE: Never place secrets or credentials here — only non-secret defaults,
 * env variable key names, limits, and static provider metadata.
 */

export const SERVER_CONFIG = {
  DEFAULT_PORT: 3000,
  BIND_HOST: '0.0.0.0',
  BODY_LIMIT: '35mb',
  STATIC_MAX_AGE: '1y',
  SHUTDOWN_FORCE_EXIT_MS: 10_000,
  DEFAULT_APP_URL: 'http://localhost:3000',
  DIST_DIR_NAME: 'dist',
  INDEX_HTML_NAME: 'index.html',
  PUBLIC_STATIC_ROUTES: ['/manifest.json', '/favicon.ico', '/robots.txt'] as const,
} as const;

export const DATABASE_CONFIG = {
  DATA_DIR_NAME: '.data',
  DATA_FILE_NAME: 'storevize.json',
  STATE_BLOB_KEY: 'primary_state',
  DEFAULT_PG_PORT: 5432,
  DEFAULT_PG_USER: 'storevize',
  DEFAULT_PG_DATABASE: 'storevize',
  DEFAULT_PG_POOL_MAX: 20,
  PG_IDLE_TIMEOUT_MS: 30_000,
  PG_CONNECT_TIMEOUT_MS: 4_000,
  MAX_IDEMPOTENCY_KEYS: 2000,
  IDEMPOTENCY_TTL_MS: 24 * 60 * 60 * 1000,
  MAX_IDEMPOTENCY_KEY_LENGTH: 128,
  LOG_CAPS: {
    auditLogs: 1500,
    automationLogs: 1000,
    stockMovements: 2000,
    backgroundJobs: 1500,
    connectorSyncLogs: 400,
  },
} as const;

export const CACHE_CONFIG = {
  DEFAULT_TTL_MS: 30_000,
  MAX_ENTRIES: 500,
  PUBLIC_LIST_SENTINEL: '__public_list__',
  STOREFRONT_CACHE_CONTROL: 'public, max-age=15, stale-while-revalidate=30',
} as const;

export const AUTH_CONFIG = {
  TOKEN_TTL_MS: 7 * 24 * 60 * 60 * 1000,
  MIN_PASSWORD_LENGTH: 8,
  MAX_PASSWORD_LENGTH: 128,
  BEARER_PREFIX: 'Bearer ',
  DEMO_TENANT_EMAILS: {
    alder: 'maya@alderandloom.com',
    solstice: 'claire@solsticeatelier.co',
  },
  DEFAULT_STORE_ADMIN_ROLE: 'owner',
} as const;

export const SECURITY_CONFIG = {
  CONTENT_SECURITY_POLICY: [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob: https:",
    "connect-src 'self' https: wss: ws:",
    "frame-ancestors 'self' https://*.google.com https://*.aistudio.google.com https://*.googleusercontent.com",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; '),
  HEADERS: {
    X_CONTENT_TYPE_OPTIONS: 'nosniff',
    REFERRER_POLICY: 'strict-origin-when-cross-origin',
    PERMISSIONS_POLICY: 'camera=(), microphone=(), geolocation=(), payment=(self)',
    X_DNS_PREFETCH_CONTROL: 'off',
    CROSS_ORIGIN_OPENER_POLICY: 'same-origin-allow-popups',
    HSTS_VALUE: 'max-age=31536000; includeSubDomains',
  },
  CORS: {
    ALLOWED_METHODS: 'GET, POST, PATCH, PUT, DELETE, OPTIONS',
    ALLOWED_HEADERS: 'Authorization, Content-Type, Idempotency-Key, X-Request-Id, X-StoreVize-Signature',
    MAX_AGE_SECONDS: '600',
  },
  RATE_LIMIT: {
    CLEANUP_INTERVAL_MS: 60_000,
    WINDOW_MS: 60_000,
    DEFAULTS: {
      auth: 30,
      checkout: 60,
      webhooks: 120,
      platform: 600,
      storefront: 600,
      api: 400,
    },
  },
} as const;

export const METRICS_CONFIG = {
  SERVICE_NAME: 'storevize-nestjs',
  LOG_SERVICE_NAME: 'storevize-api',
  METRIC_PREFIX: 'storevize',
  HISTOGRAM_BUCKETS_MS: [10, 25, 50, 100, 250, 500, 1000, 2500] as readonly number[],
  MAX_LATENCY_SAMPLES: 2000,
} as const;

export const WORKER_CONFIG = {
  SERVICE_NAME: 'storevize-worker',
  ADVISORY_LOCK_ID: 94827163,
  DEFAULT_CONCURRENCY: 4,
  MAX_CONCURRENCY: 20,
  DEFAULT_MAX_ATTEMPTS: 5,
  MAX_ATTEMPTS_CAP: 10,
  DEFAULT_POLL_MS: 10_000,
  MIN_POLL_MS: 2_000,
  SHUTDOWN_DRAIN_MS: 8_000,
  BACKOFF_BASE_MS: 1_000,
  BACKOFF_MAX_EXP: 6,
  BACKOFF_JITTER_MS: 500,
} as const;

export const CONNECTOR_RUNTIME_CONFIG = {
  CB_FAILURE_THRESHOLD: 5,
  CB_COOLDOWN_MS: 30_000,
  LIVE_HTTP_TIMEOUT_MS: 8_000,
  LIVE_HTTP_MAX_RETRIES: 2,
  RETRY_BASE_DELAY_MS: 150,
  USER_AGENT: `${APP_IDENTITY.NAME}-Commerce-Connector/1.0`,
  DEFAULT_ENABLED_CONNECTORS: [
    'amazon',
    'flipkart',
    'myntra',
    'nykaa',
    'indiamart',
    'ebay',
    'shiprocket',
    'delhivery',
    'bluedart',
    'dhl',
    'fedex',
    'xpressbees',
    'shadowfax',
    'india_post',
  ] as readonly string[],
  DEFAULT_LIVE_CHECK_ENDPOINTS: {
    amazon: 'https://sellingpartnerapi-eu.amazon.com/sellers/v1/marketplaceParticipations',
    flipkart: 'https://api.flipkart.net/sellers/v3/orders/search',
    ebay: 'https://api.ebay.com/sell/inventory/v1/inventory_item?limit=1',
    shiprocket: 'https://apiv2.shiprocket.in/v1/external/settings/company/pickup',
    delhivery: 'https://track.delhivery.com/c/api/pin-codes/json/?filter_codes=560001',
  } as Record<string, string>,
  DEFAULT_SHIPPING_ADDRESSES: {
    IN: {
      line1: 'Plot 18, Indiranagar 100 Feet Road',
      city: 'Bengaluru',
      region: 'KA',
      postalCode: '560038',
      country: 'IN',
    },
    US: {
      line1: '420 Market Street, Suite 400',
      city: 'San Francisco',
      region: 'CA',
      postalCode: '94105',
      country: 'US',
    },
  },
  DEFAULT_B2B_COMPANY: {
    TAX_ID: '29AABCE1234F1Z5',
    NET_TERMS_DAYS: 30,
    CREDIT_LIMIT: 50_000,
    WHOLESALE_DISCOUNT_PERCENT: 15,
    MIN_ORDER_QTY: 10,
  },
} as const;

export const PAYMENT_GATEWAY_CONFIG = {
  PHONEPE: {
    DEFAULT_SANDBOX_MID: 'PGTESTPAYUAT',
    DEFAULT_SALT_INDEX: '1',
    PAY_ENDPOINT: '/pg/v1/pay',
    PROD_BASE_HOST: 'https://api.phonepe.com/apis/hermes',
    SANDBOX_BASE_HOST: 'https://api-preprod.phonepe.com/apis/pg-sandbox',
    DOCS_URL: 'https://developer.phonepe.com/v1/docs/payment-gateway',
    UPI_HANDLE_SUFFIX: '@ybl',
    REQUIRED_ENV_VARS: ['PHONEPE_MERCHANT_ID', 'PHONEPE_SALT_KEY', 'PHONEPE_SALT_INDEX', 'PHONEPE_ENV'],
  },
  PAYTM: {
    DEFAULT_SANDBOX_MID: 'PAYTM_STAGING_MID',
    DEFAULT_SANDBOX_WEBSITE: 'WEBSTAGING',
    INITIATE_TXN_PATH: '/theia/api/v1/initiateTransaction',
    PROD_BASE_HOST: 'https://securegw.paytm.in',
    SANDBOX_BASE_HOST: 'https://securegw-stage.paytm.in',
    DOCS_URL: 'https://business.paytm.com/docs/api/initiate-transaction-api/',
    UPI_HANDLE_SUFFIX: '@paytm',
    REQUIRED_ENV_VARS: ['PAYTM_MID', 'PAYTM_MERCHANT_KEY', 'PAYTM_WEBSITE', 'PAYTM_ENV'],
  },
  RAZORPAY: {
    DOCS_URL: 'https://razorpay.com/docs/payments/payment-gateway/web-integration/',
    REQUIRED_ENV_VARS: ['RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET'],
  },
  STRIPE: {
    DOCS_URL: 'https://stripe.com/docs/payments',
    REQUIRED_ENV_VARS: ['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET'],
  },
  PAYPAL: {
    DOCS_URL: 'https://developer.paypal.com/docs/api/overview/',
    REQUIRED_ENV_VARS: ['PAYPAL_CLIENT_ID', 'PAYPAL_CLIENT_SECRET'],
  },
  VERIFICATION_TOKEN_LENGTH: 32,
  SAFE_VPA_FALLBACK: 'storevize',
  SAFE_VPA_MAX_LENGTH: 14,
} as const;

/**
 * Single source of truth for default payment gateways provisioned for every newly created store.
 */
export function createDefaultPaymentGateways(
  storeId: string,
  checkEnv: (provider: PaymentGatewayConfig['provider']) => boolean,
): PaymentGatewayConfig[] {
  return [
    {
      id: `${ID_PREFIXES.PAYMENT_GATEWAY}${storeId}_phonepe`,
      storeId,
      provider: 'phonepe',
      label: 'PhonePe (UPI, Cards & Wallets)',
      enabled: true,
      mode: 'sandbox',
      credentialsConfigured: checkEnv('phonepe'),
      requiredEnvVars: [...PAYMENT_GATEWAY_CONFIG.PHONEPE.REQUIRED_ENV_VARS],
      supportedCurrencies: ['INR'],
    },
    {
      id: `${ID_PREFIXES.PAYMENT_GATEWAY}${storeId}_paytm`,
      storeId,
      provider: 'paytm',
      label: 'Paytm All-in-One (UPI, Wallet & NetBanking)',
      enabled: true,
      mode: 'sandbox',
      credentialsConfigured: checkEnv('paytm'),
      requiredEnvVars: [...PAYMENT_GATEWAY_CONFIG.PAYTM.REQUIRED_ENV_VARS],
      supportedCurrencies: ['INR'],
    },
    {
      id: `${ID_PREFIXES.PAYMENT_GATEWAY}${storeId}_razorpay`,
      storeId,
      provider: 'razorpay',
      label: 'Razorpay (India & Global)',
      enabled: false,
      mode: 'sandbox',
      credentialsConfigured: checkEnv('razorpay'),
      requiredEnvVars: [...PAYMENT_GATEWAY_CONFIG.RAZORPAY.REQUIRED_ENV_VARS],
      supportedCurrencies: ['INR', 'USD'],
    },
    {
      id: `${ID_PREFIXES.PAYMENT_GATEWAY}${storeId}_stripe`,
      storeId,
      provider: 'stripe',
      label: 'Stripe Checkout & Cards',
      enabled: true,
      mode: 'sandbox',
      credentialsConfigured: checkEnv('stripe'),
      requiredEnvVars: [...PAYMENT_GATEWAY_CONFIG.STRIPE.REQUIRED_ENV_VARS],
      supportedCurrencies: ['USD', 'EUR', 'GBP', 'INR'],
    },
    {
      id: `${ID_PREFIXES.PAYMENT_GATEWAY}${storeId}_cod`,
      storeId,
      provider: 'cod',
      label: 'Cash on Delivery (COD)',
      enabled: true,
      mode: 'live',
      credentialsConfigured: true,
      requiredEnvVars: [],
      supportedCurrencies: ['INR', 'USD', 'EUR', 'GBP'],
    },
  ];
}

export const COMMERCE_DEFAULTS = {
  DEFAULT_PO_LEAD_DAYS: 14,
  DEFAULT_POS_OPENING_FLOAT: 200,
  MAX_POS_DISCOUNT_PERCENT: 50,
  MIN_GIFT_CARD_AMOUNT: 5,
  MAX_GIFT_CARD_AMOUNT: 5000,
  MAX_TAX_RATE_PERCENT: 60,
  MAX_CSV_IMPORT_ROWS: 50,
  MAX_THEME_SNAPSHOTS: 5,
  DEFAULT_LOYALTY_DIVISOR: 10,
  DEFAULT_WAREHOUSE_CODE: 'MAIN-01',
  DEFAULT_WAREHOUSE_NAME: 'Primary Warehouse',
  DEFAULT_SHIPPING_ZONE_NAME: 'Domestic Standard',
  DEFAULT_SHIPPING_METHOD_NAME: 'Standard Shipping',
  DEFAULT_SHIPPING_RATE: 10,
  DEFAULT_FREE_SHIPPING_OVER: 100,
  DEFAULT_SHIPPING_ETA: '3-5 business days',
  AI_MODEL: 'gemini-4-hydrogen',
} as const;
