import { APP_IDENTITY } from '../../../../shared/constants';

function jsonContent(schema: Record<string, unknown>, example?: unknown) {
  return {
    'application/json': {
      schema,
      ...(example !== undefined ? { example } : {}),
    },
  };
}

function bearerSecurity() {
  return [{ bearerAuth: [] }];
}

const errorResponses = {
  '400': {
    description: 'Validation error or malformed request payload',
    content: jsonContent({ $ref: '#/components/schemas/ErrorEnvelope' }, {
      statusCode: 400,
      error: 'Bad Request',
      message: 'Invalid request payload.',
      requestId: 'req_8d3f2c90-1b42-4c6e-9f2a',
      timestamp: '2026-12-13T10:00:00.000Z',
    }),
  },
  '401': {
    description: 'Missing, expired, or invalid Bearer token',
    content: jsonContent({ $ref: '#/components/schemas/ErrorEnvelope' }, {
      statusCode: 401,
      error: 'Unauthorized',
      message: 'Authentication required.',
      requestId: 'req_8d3f2c90-1b42-4c6e-9f2a',
      timestamp: '2026-12-13T10:00:00.000Z',
    }),
  },
  '403': {
    description: 'Cross-tenant access denied or insufficient RBAC role',
    content: jsonContent({ $ref: '#/components/schemas/ErrorEnvelope' }, {
      statusCode: 403,
      error: 'Forbidden',
      message: 'Store access denied for current tenant/role.',
      requestId: 'req_8d3f2c90-1b42-4c6e-9f2a',
      timestamp: '2026-12-13T10:00:00.000Z',
    }),
  },
};

const storeIdParam = {
  name: 'storeId',
  in: 'path',
  required: true,
  schema: { type: 'string', example: 'store_alder' },
  description: 'Unique identifier of the tenant-scoped store.',
};

const slugParam = {
  name: 'slug',
  in: 'path',
  required: true,
  schema: { type: 'string', example: 'alder-loom' },
  description: 'Public URL slug of the storefront.',
};

const providerParam = {
  name: 'provider',
  in: 'path',
  required: true,
  schema: {
    type: 'string',
    enum: [
      'amazon', 'flipkart', 'snapdeal', 'myntra', 'nykaa', 'nykaa_fashion',
      'indiamart', 'ebay', 'meesho', 'jiomart', 'walmart', 'etsy',
      'shiprocket', 'delhivery', 'dhl', 'bluedart', 'fedex', 'xpressbees',
      'shadowfax', 'india_post', 'dtdc', 'ecom_express',
    ],
    example: 'amazon',
  },
  description: 'Native marketplace or logistics provider identifier.',
};

export function buildOpenApiSpec() {
  const spec: any = {
    openapi: APP_IDENTITY.OPENAPI_VERSION,
    info: {
      title: `${APP_IDENTITY.NAME} Headless & Merchant REST API`,
      version: APP_IDENTITY.VERSION,
      license: { name: APP_IDENTITY.LICENSE, url: 'https://opensource.org/licenses/MIT' },
      description:
        'Complete multi-tenant open-source e-commerce REST API powering 91 storefront themes, 9 switchable storefront UI component libraries (Bootstrap, Ant Design, Material UI, Chakra UI, DaisyUI, shadcn/ui, HeroUI, Mantine, StoreVize Native), INR/GST & PhonePe/Paytm/Razorpay/Stripe/PayPal checkout, POS, B2B wholesale, multi-warehouse ATP inventory, 22 native marketplace & logistics connectors, GDPR privacy workflows, and Prometheus observability.',
    },
    servers: [{ url: APP_IDENTITY.API_BASE_PATH, description: 'StoreVize API v1' }],
    tags: [
      { name: 'Platform & Observability', description: 'Health probes, Prometheus metrics, OpenAPI spec, feature flags, and background job queues' },
      { name: 'Authentication & Stores', description: 'Merchant registration, scrypt login, HMAC-SHA256 sessions, multi-store creation, and team RBAC' },
      { name: 'Catalog & Categories', description: 'Physical, digital, downloadable, service, bundle & subscription products, variants, custom options, volume tiers, and CSV import' },
      { name: 'Commerce, Orders & POS', description: 'Order lifecycle state machine, refunds, RMA returns, and Point of Sale (POS) register sessions' },
      { name: 'Operations, Inventory, B2B & GDPR', description: 'Multi-warehouse ATP inventory, supplier purchase orders, unified customers & inbox, B2B quotes, subscriptions, and GDPR export/erasure' },
      { name: 'Growth, Themes, Payments & AI', description: 'Analytics, 91 storefront themes + 9 UI component libraries, discounts, gift cards, CMS pages, payment gateways, shipping, tax, webhooks, automations, currencies, and Gemini AI assist' },
      { name: 'Domains & Custom DNS', description: 'Custom domain connection, cryptographic TXT ownership verification, live DNS checks, TLS/HSTS routing, custom DNS zone records (A/AAAA/CNAME/TXT/MX/CAA/SRV), and BIND/Nginx/Caddy export' },
      { name: 'Connectors (22 Marketplaces & Logistics)', description: '12 e-commerce marketplaces (Amazon, Flipkart, Snapdeal, Myntra, Nykaa, IndiaMART, eBay, etc.) and 10 logistics carriers (Shiprocket, Delhivery, DHL, Blue Dart, FedEx, India Post, etc.)' },
      { name: 'Public Storefront & Payments', description: 'Cached ETag storefront catalog, idempotent atomic checkout, cryptographic payment initiation/verification, reviews, order lookup, and B2B quotes' },
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'HMAC-SHA256',
          description: 'Obtain a token via POST /auth/login or POST /auth/demo and click Authorize.',
        },
      },
      parameters: {
        IdempotencyKey: {
          name: 'Idempotency-Key',
          in: 'header',
          required: false,
          schema: { type: 'string', maxLength: 128, example: 'idem_checkout_2026_001' },
          description: 'Guarantees at-most-once execution for checkout, payment verify, POS, shipment booking, and refund mutations.',
        },
      },
      schemas: {
        ErrorEnvelope: {
          type: 'object',
          properties: {
            statusCode: { type: 'integer', example: 400 },
            error: { type: 'string', example: 'Bad Request' },
            message: { type: 'string', example: 'Validation failed.' },
            requestId: { type: 'string', example: 'req_12345678' },
            timestamp: { type: 'string', format: 'date-time' },
          },
        },
        AuthResponse: {
          type: 'object',
          properties: {
            token: { type: 'string', example: 'eyJ1c2VySWQiOiJ1c3JfbWF5YSJ9.a1b2c3d4...' },
            user: {
              type: 'object',
              properties: {
                id: { type: 'string', example: 'usr_maya' },
                tenantId: { type: 'string', example: 'tenant_alder' },
                email: { type: 'string', example: 'johndoe@example.com' },
                name: { type: 'string', example: 'John Doe' },
                platformRole: { type: 'string', enum: ['merchant', 'super_admin'] },
                storeRoles: { type: 'object', additionalProperties: { type: 'string' } },
              },
            },
            stores: { type: 'array', items: { $ref: '#/components/schemas/Store' } },
          },
        },
        Store: {
          type: 'object',
          properties: {
            id: { type: 'string', example: 'store_alder' },
            tenantId: { type: 'string', example: 'tenant_alder' },
            name: { type: 'string', example: 'Alder & Loom' },
            slug: { type: 'string', example: 'alder-loom' },
            tagline: { type: 'string', example: 'Architectural objects & living goods' },
            activeThemeId: { type: 'string', example: 'minimal-luxury' },
            defaultCurrency: { type: 'string', example: 'INR' },
            defaultLocale: { type: 'string', example: 'en-US' },
          },
        },
        Product: {
          type: 'object',
          properties: {
            id: { type: 'string', example: 'prod_lamp_01' },
            storeId: { type: 'string', example: 'store_alder' },
            title: { type: 'string', example: 'Travertine & Brass Table Lamp' },
            slug: { type: 'string', example: 'travertine-table-lamp' },
            type: { type: 'string', enum: ['physical', 'digital', 'downloadable', 'service', 'bundle', 'subscription'] },
            status: { type: 'string', enum: ['active', 'draft', 'archived'] },
            price: { type: 'number', example: 4500 },
            compareAtPrice: { type: 'number', example: 5200 },
            sku: { type: 'string', example: 'LAMP-TRV-01' },
            stock: { type: 'integer', example: 24 },
            variants: { type: 'array', items: { type: 'object' } },
            customOptions: { type: 'array', items: { type: 'object' } },
            volumeTiers: { type: 'array', items: { type: 'object' } },
          },
        },
        Order: {
          type: 'object',
          properties: {
            id: { type: 'string', example: 'ord_9182' },
            orderNumber: { type: 'string', example: 'ECB-2026-1042' },
            status: { type: 'string', enum: ['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled', 'refunded'] },
            paymentStatus: { type: 'string', enum: ['unpaid', 'authorized', 'paid', 'partially_refunded', 'refunded', 'failed'] },
            fulfillmentStatus: { type: 'string', enum: ['unfulfilled', 'partial', 'fulfilled', 'returned'] },
            currency: { type: 'string', example: 'INR' },
            subtotal: { type: 'number', example: 10000 },
            taxTotal: { type: 'number', example: 1620 },
            shippingTotal: { type: 'number', example: 0 },
            discountTotal: { type: 'number', example: 1000 },
            total: { type: 'number', example: 10620 },
          },
        },
        ThemeConfig: {
          type: 'object',
          properties: {
            storeId: { type: 'string', example: 'store_alder' },
            themeId: { type: 'string', example: 'minimal-luxury' },
            uiLibrary: {
              type: 'string',
              enum: ['native', 'antd', 'bootstrap', 'chakra', 'daisyui', 'heroui', 'mantine', 'mui', 'shadcn'],
              example: 'shadcn',
            },
            primaryColor: { type: 'string', example: '#1C1917' },
            accentColor: { type: 'string', example: '#A16207' },
            buttonRadius: { type: 'string', enum: ['none', 'sm', 'md', 'full'] },
            cardStyle: { type: 'string', enum: ['gallery', 'bordered', 'editorial', 'technical'] },
            headerStyle: { type: 'string', enum: ['centered', 'split', 'compact'] },
            showAnnouncement: { type: 'boolean', example: true },
            announcementText: { type: 'string' },
            sections: { type: 'array', items: { type: 'object' } },
          },
        },
      },
    },
    paths: {
      // ==================== 1. PLATFORM & OBSERVABILITY ====================
      '/platform/health': {
        get: {
          tags: ['Platform & Observability'],
          summary: 'Composite service & database health check',
          responses: {
            '200': {
              description: 'Service health payload',
              content: jsonContent({ type: 'object' }, {
                status: 'ok',
                service: 'storevize-api',
                databaseDriver: 'postgresql',
                databaseLatencyMs: 1.4,
                uptimeSeconds: 3640,
                timestamp: '2026-12-13T10:00:00.000Z',
              }),
            },
          },
        },
      },
      '/platform/health/live': {
        get: {
          tags: ['Platform & Observability'],
          summary: 'Kubernetes / ECS liveness probe',
          responses: {
            '200': {
              description: 'Process is alive',
              content: jsonContent({ type: 'object' }, { status: 'alive', service: 'storevize-nestjs', uptimeSeconds: 3640, timestamp: '2026-12-17T00:00:00.000Z' }),
            },
          },
        },
      },
      '/platform/health/ready': {
        get: {
          tags: ['Platform & Observability'],
          summary: 'Kubernetes / ECS readiness probe (verifies database)',
          responses: {
            '200': {
              description: 'Service and database are ready',
              content: jsonContent({ type: 'object' }, { status: 'ready', databaseDriver: 'postgresql', databaseLatencyMs: 1.2, stateVersion: 42, timestamp: '2026-12-17T00:00:00.000Z' }),
            },
            '503': { description: 'Database dependency unavailable' },
          },
        },
      },
      '/platform/metrics': {
        get: {
          tags: ['Platform & Observability'],
          summary: 'Prometheus exposition text metrics',
          responses: {
            '200': {
              description: 'Prometheus text/plain v0.0.4 metrics',
              content: { 'text/plain': { schema: { type: 'string' }, example: 'storevize_http_requests_total{method="GET",route_group="storefront_read",status="200"} 1240\n' } },
            },
          },
        },
      },
      '/platform/openapi': {
        get: {
          tags: ['Platform & Observability'],
          summary: 'Download OpenAPI 3.1 JSON specification',
          responses: { '200': { description: 'OpenAPI 3.1 JSON document', content: jsonContent({ type: 'object' }, { openapi: '3.1.0', info: { title: 'StoreVize Headless & Merchant REST API', version: '1.0.0' }, paths: {} }) } },
        },
      },
      '/platform/overview': {
        get: {
          tags: ['Platform & Observability'],
          summary: 'Super-admin multi-tenant platform overview & metrics',
          security: bearerSecurity(),
          responses: {
            '200': {
              description: 'Tenants, stores, feature flags, background jobs, and audit logs',
              content: jsonContent({ type: 'object' }, { databaseDriver: 'postgresql', uptimeSeconds: 3640, memoryMb: 128, tenants: [], stores: [], featureFlags: [] }),
            },
            ...errorResponses,
          },
        },
      },
      '/platform/feature-flags/{key}': {
        patch: {
          tags: ['Platform & Observability'],
          summary: 'Toggle a global platform feature flag (super_admin)',
          security: bearerSecurity(),
          parameters: [{ name: 'key', in: 'path', required: true, schema: { type: 'string', example: 'b2b_portal' } }],
          requestBody: { required: true, content: jsonContent({ type: 'object', required: ['enabled'], properties: { enabled: { type: 'boolean' } } }, { enabled: true }) },
          responses: { '200': { description: 'Updated feature flag', content: jsonContent({ type: 'object' }, { flag: { key: 'b2b_portal', enabled: true } }) }, ...errorResponses },
        },
      },
      '/platform/jobs/process': {
        post: {
          tags: ['Platform & Observability'],
          summary: 'Trigger immediate processing of queued background jobs (super_admin)',
          security: bearerSecurity(),
          responses: { '200': { description: 'Processed job count', content: jsonContent({ type: 'object' }, { processed: 4 }) }, ...errorResponses },
        },
      },

      // ==================== 2. AUTHENTICATION & STORES ====================
      '/auth/register': {
        post: {
          tags: ['Authentication & Stores'],
          summary: 'Register new merchant tenant, owner account & initial store',
          requestBody: {
            required: true,
            content: jsonContent({
              type: 'object',
              required: ['name', 'email', 'password', 'businessName'],
              properties: {
                name: { type: 'string', description: 'Merchant owner full name.' },
                email: { type: 'string', format: 'email', description: 'Unique merchant login email address.' },
                password: { type: 'string', minLength: 8, description: 'Account password (min 8 chars, must include a letter and number).' },
                businessName: { type: 'string', description: 'Legal or brand name of the business/tenant.' },
              },
            }, { name: 'John Doe', email: 'johndoe@example.com', password: 'Test@12345', businessName: 'Jaipur Looms' }),
          },
          responses: { '201': { description: 'Merchant created & signed in', content: jsonContent({ $ref: '#/components/schemas/AuthResponse' }) }, ...errorResponses },
        },
      },
      '/auth/login': {
        post: {
          tags: ['Authentication & Stores'],
          summary: 'Authenticate merchant user and issue HMAC-SHA256 Bearer token',
          requestBody: {
            required: true,
            content: jsonContent({
              type: 'object',
              required: ['email', 'password'],
              properties: { email: { type: 'string', format: 'email' }, password: { type: 'string' } },
            }, { email: 'johndoe@example.com', password: 'Test@12345' }),
          },
          responses: { '200': { description: 'Authenticated session', content: jsonContent({ $ref: '#/components/schemas/AuthResponse' }) }, ...errorResponses },
        },
      },
      '/auth/password-reset': {
        post: {
          tags: ['Authentication & Stores'],
          summary: 'Request password reset token dispatch',
          requestBody: { required: true, content: jsonContent({ type: 'object', required: ['email'], properties: { email: { type: 'string', format: 'email' } } }, { email: 'johndoe@example.com' }) },
          responses: { '200': { description: 'Reset queued', content: jsonContent({ type: 'object' }, { ok: true, message: 'If an account matches that email, a password reset link has been queued.' }) } },
        },
      },
      '/auth/logout': {
        post: {
          tags: ['Authentication & Stores'],
          summary: 'Revoke active Bearer session token',
          security: bearerSecurity(),
          responses: { '200': { description: 'Token revoked', content: jsonContent({ type: 'object' }, { ok: true }) }, ...errorResponses },
        },
      },
      '/auth/me': {
        get: {
          tags: ['Authentication & Stores'],
          summary: 'Fetch authenticated user profile, tenant stores & currencies',
          security: bearerSecurity(),
          responses: {
            '200': {
              description: 'Current session context',
              content: jsonContent(
                { type: 'object', properties: { user: { $ref: '#/components/schemas/User' }, stores: { type: 'array', items: { $ref: '#/components/schemas/Store' } }, team: { type: 'array', items: { type: 'object' } }, currencies: { type: 'array', items: { type: 'object' } } } },
                { user: { id: 'usr_1', tenantId: 'ten_1', email: 'johndoe@example.com', name: 'John Doe', platformRole: 'merchant', storeRoles: { store_alder: 'owner' } }, stores: [{ id: 'store_alder', name: 'Alder & Loom', slug: 'alder-loom', defaultCurrency: 'INR' }], team: [], currencies: [{ code: 'INR', symbol: '₹', rate: 1 }] },
              ),
            },
            ...errorResponses,
          },
        },
      },
      '/auth/stores': {
        post: {
          tags: ['Authentication & Stores'],
          summary: 'Create an additional store inside the authenticated tenant',
          security: bearerSecurity(),
          requestBody: {
            required: true,
            content: jsonContent({
              type: 'object',
              required: ['name'],
              properties: { name: { type: 'string' }, slug: { type: 'string' }, defaultCurrency: { type: 'string' }, activeThemeId: { type: 'string' } },
            }, { name: 'Alder India Flagship', slug: 'alder-india', defaultCurrency: 'INR', activeThemeId: 'jaipur-heritage' }),
          },
          responses: { '201': { description: 'Store created', content: jsonContent({ type: 'object', properties: { store: { $ref: '#/components/schemas/Store' } } }) }, ...errorResponses },
        },
      },
      '/auth/stores/{storeId}': {
        patch: {
          tags: ['Authentication & Stores'],
          summary: 'Update store profile, currency, locale, or tax settings',
          security: bearerSecurity(),
          parameters: [storeIdParam],
          requestBody: { required: true, content: jsonContent({ type: 'object' }, { name: 'Alder & Loom Studio', defaultCurrency: 'INR', tagline: 'Handcrafted lighting & living' }) },
          responses: { '200': { description: 'Updated store', content: jsonContent({ type: 'object', properties: { store: { $ref: '#/components/schemas/Store' } } }) }, ...errorResponses },
        },
      },
      '/auth/stores/{storeId}/invite': {
        post: {
          tags: ['Authentication & Stores'],
          summary: 'Invite a team member with store-scoped RBAC role',
          security: bearerSecurity(),
          parameters: [storeIdParam],
          requestBody: {
            required: true,
            content: jsonContent({
              type: 'object',
              required: ['email', 'name', 'role'],
              properties: { email: { type: 'string' }, name: { type: 'string' }, role: { type: 'string', enum: ['owner', 'admin', 'manager', 'staff', 'pos_cashier'] } },
            }, { email: 'johndoe@example.com', name: 'John Doe', role: 'manager' }),
          },
          responses: { '201': { description: 'Team member invited', content: jsonContent({ type: 'object' }, { member: { id: 'usr_2', email: 'johndoe@example.com', name: 'John Doe', storeRoles: { store_alder: 'manager' } } }) }, ...errorResponses },
        },
      },

      // ==================== 3. CATALOG & CATEGORIES ====================
      '/stores/{storeId}/catalog/products': {
        get: {
          tags: ['Catalog & Categories'],
          summary: 'List store products with search, category, status, type, and pagination',
          security: bearerSecurity(),
          parameters: [
            storeIdParam,
            { name: 'search', in: 'query', schema: { type: 'string' } },
            { name: 'status', in: 'query', schema: { type: 'string', enum: ['active', 'draft', 'archived'] } },
            { name: 'categoryId', in: 'query', schema: { type: 'string' } },
            { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
            { name: 'limit', in: 'query', schema: { type: 'integer', default: 50 } },
          ],
          responses: {
            '200': {
              description: 'Paginated products and categories',
              content: jsonContent({ type: 'object', properties: { products: { type: 'array', items: { $ref: '#/components/schemas/Product' } }, total: { type: 'integer' } } }),
            },
            ...errorResponses,
          },
        },
        post: {
          tags: ['Catalog & Categories'],
          summary: 'Create product with variants, custom option modifiers, and volume tiers',
          security: bearerSecurity(),
          parameters: [storeIdParam],
          requestBody: {
            required: true,
            content: jsonContent({ $ref: '#/components/schemas/Product' }, {
              title: 'Travertine & Brass Table Lamp',
              type: 'physical',
              status: 'active',
              price: 4500,
              sku: 'LAMP-TRV-01',
              stock: 25,
              customOptions: [{ id: 'opt-engrave', name: 'Monogram Engraving', type: 'text', required: false, priceDelta: 350 }],
              volumeTiers: [{ minQty: 5, discountPercent: 8 }, { minQty: 10, discountPercent: 15 }],
            }),
          },
          responses: { '201': { description: 'Product created', content: jsonContent({ type: 'object', properties: { product: { $ref: '#/components/schemas/Product' } } }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/catalog/products/{productId}': {
        patch: {
          tags: ['Catalog & Categories'],
          summary: 'Update an existing product',
          security: bearerSecurity(),
          parameters: [storeIdParam, { name: 'productId', in: 'path', required: true, schema: { type: 'string' } }],
          requestBody: { required: true, content: jsonContent({ type: 'object' }, { price: 4900, status: 'active' }) },
          responses: { '200': { description: 'Product updated', content: jsonContent({ type: 'object', properties: { product: { $ref: '#/components/schemas/Product' } } }) }, ...errorResponses },
        },
        delete: {
          tags: ['Catalog & Categories'],
          summary: 'Delete a product from the store catalog',
          security: bearerSecurity(),
          parameters: [storeIdParam, { name: 'productId', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'Product deleted', content: jsonContent({ type: 'object' }, { ok: true }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/catalog/products/{productId}/duplicate': {
        post: {
          tags: ['Catalog & Categories'],
          summary: 'Clone a product including its variants and custom options',
          security: bearerSecurity(),
          parameters: [storeIdParam, { name: 'productId', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '201': { description: 'Duplicated product', content: jsonContent({ type: 'object', properties: { product: { $ref: '#/components/schemas/Product' } } }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/catalog/products/bulk': {
        post: {
          tags: ['Catalog & Categories'],
          summary: 'Run bulk actions (publish, archive, price adjust, delete) on selected product IDs',
          security: bearerSecurity(),
          parameters: [storeIdParam],
          requestBody: {
            required: true,
            content: jsonContent({ type: 'object', required: ['ids', 'action'] }, { ids: ['prod_1', 'prod_2'], action: 'set_status', status: 'active' }),
          },
          responses: { '200': { description: 'Bulk action applied', content: jsonContent({ type: 'object' }, { updated: 2 }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/catalog/products/import-csv': {
        post: {
          tags: ['Catalog & Categories'],
          summary: 'Bulk import products from CSV payload with formula-injection neutralization',
          security: bearerSecurity(),
          parameters: [storeIdParam],
          requestBody: {
            required: true,
            content: jsonContent({ type: 'object', required: ['csv'], properties: { csv: { type: 'string' } } }, { csv: 'title,sku,price,stock\nBrass Sconce,BRS-01,3200,15' }),
          },
          responses: { '201': { description: 'Imported summary', content: jsonContent({ type: 'object' }, { imported: 1, products: [] }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/catalog/categories': {
        post: {
          tags: ['Catalog & Categories'],
          summary: 'Create a catalog category',
          security: bearerSecurity(),
          parameters: [storeIdParam],
          requestBody: { required: true, content: jsonContent({ type: 'object', required: ['name'] }, { name: 'Lighting', slug: 'lighting', description: 'Architectural lamps' }) },
          responses: { '201': { description: 'Category created', content: jsonContent({ type: 'object' }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/catalog/categories/{categoryId}': {
        patch: {
          tags: ['Catalog & Categories'],
          summary: 'Update a catalog category',
          security: bearerSecurity(),
          parameters: [storeIdParam, { name: 'categoryId', in: 'path', required: true, schema: { type: 'string' } }],
          requestBody: { required: true, content: jsonContent({ type: 'object' }, { name: 'Architectural Lighting' }) },
          responses: { '200': { description: 'Category updated', content: jsonContent({ type: 'object' }) }, ...errorResponses },
        },
        delete: {
          tags: ['Catalog & Categories'],
          summary: 'Delete a catalog category',
          security: bearerSecurity(),
          parameters: [storeIdParam, { name: 'categoryId', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'Category deleted', content: jsonContent({ type: 'object' }, { ok: true }) }, ...errorResponses },
        },
      },

      // ==================== 4. COMMERCE, ORDERS, RETURNS & POS ====================
      '/stores/{storeId}/commerce/orders': {
        get: {
          tags: ['Commerce, Orders & POS'],
          summary: 'List store orders and RMA returns with pagination',
          security: bearerSecurity(),
          parameters: [storeIdParam, { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } }, { name: 'limit', in: 'query', schema: { type: 'integer', default: 50 } }],
          responses: { '200': { description: 'Orders and returns', content: jsonContent({ type: 'object', properties: { orders: { type: 'array', items: { $ref: '#/components/schemas/Order' } }, returns: { type: 'array', items: { type: 'object' } } } }) }, ...errorResponses },
        },
        post: {
          tags: ['Commerce, Orders & POS'],
          summary: 'Create manual merchant order with atomic stock validation',
          security: bearerSecurity(),
          parameters: [storeIdParam, { $ref: '#/components/parameters/IdempotencyKey' }],
          requestBody: {
            required: true,
            content: jsonContent({ type: 'object' }, { customerName: 'John Doe', customerEmail: 'johndoe@example.com', items: [{ productId: 'prod_lamp_01', quantity: 2 }], currency: 'INR' }),
          },
          responses: { '201': { description: 'Order created', content: jsonContent({ type: 'object', properties: { order: { $ref: '#/components/schemas/Order' } } }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/commerce/orders/{orderId}': {
        patch: {
          tags: ['Commerce, Orders & POS'],
          summary: 'Advance order lifecycle status or update tracking number (enforces state machine)',
          security: bearerSecurity(),
          parameters: [storeIdParam, { name: 'orderId', in: 'path', required: true, schema: { type: 'string' } }],
          requestBody: { required: true, content: jsonContent({ type: 'object' }, { status: 'shipped', trackingNumber: 'DEL1234567890' }) },
          responses: { '200': { description: 'Order updated', content: jsonContent({ type: 'object', properties: { order: { $ref: '#/components/schemas/Order' } } }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/commerce/orders/{orderId}/refund': {
        post: {
          tags: ['Commerce, Orders & POS'],
          summary: 'Process idempotent partial or full order refund with optional restock',
          security: bearerSecurity(),
          parameters: [storeIdParam, { name: 'orderId', in: 'path', required: true, schema: { type: 'string' } }, { $ref: '#/components/parameters/IdempotencyKey' }],
          requestBody: { required: true, content: jsonContent({ type: 'object' }, { amount: 4500, reason: 'Damaged in transit', restock: true }) },
          responses: { '200': { description: 'Refund recorded', content: jsonContent({ type: 'object', properties: { order: { $ref: '#/components/schemas/Order' } } }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/commerce/returns': {
        post: {
          tags: ['Commerce, Orders & POS'],
          summary: 'Create a customer Return (RMA) request',
          security: bearerSecurity(),
          parameters: [storeIdParam],
          requestBody: { required: true, content: jsonContent({ type: 'object' }, { orderId: 'ord_1', reason: 'Size exchange', type: 'refund', restockItems: true }) },
          responses: { '201': { description: 'RMA created', content: jsonContent({ type: 'object' }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/commerce/returns/{rmaId}': {
        patch: {
          tags: ['Commerce, Orders & POS'],
          summary: 'Approve, receive, complete, or reject an RMA return',
          security: bearerSecurity(),
          parameters: [storeIdParam, { name: 'rmaId', in: 'path', required: true, schema: { type: 'string' } }],
          requestBody: { required: true, content: jsonContent({ type: 'object' }, { status: 'approved', restockItems: true }) },
          responses: { '200': { description: 'RMA updated', content: jsonContent({ type: 'object' }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/commerce/pos/state': {
        get: {
          tags: ['Commerce, Orders & POS'],
          summary: 'Fetch active POS register sessions and walk-in product list',
          security: bearerSecurity(),
          parameters: [storeIdParam],
          responses: { '200': { description: 'POS workspace state', content: jsonContent({ type: 'object' }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/commerce/pos/sessions': {
        post: {
          tags: ['Commerce, Orders & POS'],
          summary: 'Open or close a POS cash register session',
          security: bearerSecurity(),
          parameters: [storeIdParam],
          requestBody: { required: true, content: jsonContent({ type: 'object' }, { action: 'open', openingFloat: 5000, registerName: 'Flagship Counter 1' }) },
          responses: { '201': { description: 'Register session updated', content: jsonContent({ type: 'object' }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/commerce/pos/checkout': {
        post: {
          tags: ['Commerce, Orders & POS'],
          summary: 'Complete in-person POS sale (Cash, Card, Split, UPI QR) with live stock deduction',
          security: bearerSecurity(),
          parameters: [storeIdParam, { $ref: '#/components/parameters/IdempotencyKey' }],
          requestBody: {
            required: true,
            content: jsonContent({ type: 'object' }, { items: [{ productId: 'prod_lamp_01', quantity: 1 }], paymentMethod: 'upi', currency: 'INR' }),
          },
          responses: { '201': { description: 'POS receipt & order created', content: jsonContent({ type: 'object', properties: { order: { $ref: '#/components/schemas/Order' } } }) }, ...errorResponses },
        },
      },

      // ==================== 5. OPERATIONS, INVENTORY, B2B & GDPR ====================
      '/stores/{storeId}/operations/inventory': {
        get: {
          tags: ['Operations, Inventory, B2B & GDPR'],
          summary: 'Get multi-warehouse ATP inventory, suppliers, and purchase orders',
          security: bearerSecurity(),
          parameters: [storeIdParam],
          responses: { '200': { description: 'Warehouses, inventory ledger, suppliers, and POs', content: jsonContent({ type: 'object' }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/operations/inventory/adjust': {
        post: {
          tags: ['Operations, Inventory, B2B & GDPR'],
          summary: 'Adjust or transfer warehouse stock with audit trail',
          security: bearerSecurity(),
          parameters: [storeIdParam],
          requestBody: { required: true, content: jsonContent({ type: 'object' }, { productId: 'prod_lamp_01', warehouseId: 'wh_main', delta: 15, reason: 'Cycle count adjustment' }) },
          responses: { '200': { description: 'Inventory adjusted', content: jsonContent({ type: 'object' }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/operations/purchase-orders': {
        post: {
          tags: ['Operations, Inventory, B2B & GDPR'],
          summary: 'Create a supplier Purchase Order (PO)',
          security: bearerSecurity(),
          parameters: [storeIdParam],
          requestBody: { required: true, content: jsonContent({ type: 'object' }, { supplierId: 'sup_1', warehouseId: 'wh_main', items: [{ productId: 'prod_lamp_01', quantity: 50, unitCost: 1800 }] }) },
          responses: { '201': { description: 'Purchase order created', content: jsonContent({ type: 'object' }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/operations/purchase-orders/{poId}/receive': {
        post: {
          tags: ['Operations, Inventory, B2B & GDPR'],
          summary: 'Receive a Purchase Order and increment warehouse ATP stock atomically',
          security: bearerSecurity(),
          parameters: [storeIdParam, { name: 'poId', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'PO received & stock incremented', content: jsonContent({ type: 'object' }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/operations/customers': {
        get: {
          tags: ['Operations, Inventory, B2B & GDPR'],
          summary: 'List store customers and support inbox tickets',
          security: bearerSecurity(),
          parameters: [storeIdParam],
          responses: { '200': { description: 'Customers and support tickets', content: jsonContent({ type: 'object' }) }, ...errorResponses },
        },
        post: {
          tags: ['Operations, Inventory, B2B & GDPR'],
          summary: 'Create a customer profile',
          security: bearerSecurity(),
          parameters: [storeIdParam],
          requestBody: { required: true, content: jsonContent({ type: 'object' }, { name: 'John Doe', email: 'johndoe@example.com', group: 'vip' }) },
          responses: { '201': { description: 'Customer created', content: jsonContent({ type: 'object' }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/operations/customers/{customerId}': {
        patch: {
          tags: ['Operations, Inventory, B2B & GDPR'],
          summary: 'Update customer group, tags, or notes',
          security: bearerSecurity(),
          parameters: [storeIdParam, { name: 'customerId', in: 'path', required: true, schema: { type: 'string' } }],
          requestBody: { required: true, content: jsonContent({ type: 'object' }, { group: 'wholesale', tags: ['vip', 'repeat'] }) },
          responses: { '200': { description: 'Customer updated', content: jsonContent({ type: 'object' }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/operations/customers/{customerId}/export': {
        get: {
          tags: ['Operations, Inventory, B2B & GDPR'],
          summary: 'GDPR customer personal data portability JSON export',
          security: bearerSecurity(),
          parameters: [storeIdParam, { name: 'customerId', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'Complete customer data export package', content: jsonContent({ type: 'object' }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/operations/customers/{customerId}/erase': {
        delete: {
          tags: ['Operations, Inventory, B2B & GDPR'],
          summary: 'GDPR right-to-erasure anonymization preserving financial ledger integrity',
          security: bearerSecurity(),
          parameters: [storeIdParam, { name: 'customerId', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'Customer PII anonymized', content: jsonContent({ type: 'object' }, { erased: true }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/operations/support/{ticketId}/reply': {
        post: {
          tags: ['Operations, Inventory, B2B & GDPR'],
          summary: 'Post a staff reply to a customer support inbox ticket',
          security: bearerSecurity(),
          parameters: [storeIdParam, { name: 'ticketId', in: 'path', required: true, schema: { type: 'string' } }],
          requestBody: { required: true, content: jsonContent({ type: 'object' }, { message: 'Your replacement lamp has been dispatched via Blue Dart.', status: 'resolved' }) },
          responses: { '200': { description: 'Reply recorded', content: jsonContent({ type: 'object' }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/operations/b2b-subscriptions': {
        get: {
          tags: ['Operations, Inventory, B2B & GDPR'],
          summary: 'List B2B wholesale companies, quotes, and active subscriptions',
          security: bearerSecurity(),
          parameters: [storeIdParam],
          responses: { '200': { description: 'B2B accounts, quotes & subscriptions', content: jsonContent({ type: 'object' }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/operations/b2b/quotes/{quoteId}/convert': {
        post: {
          tags: ['Operations, Inventory, B2B & GDPR'],
          summary: 'Convert an approved B2B wholesale quote into an active order',
          security: bearerSecurity(),
          parameters: [storeIdParam, { name: 'quoteId', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'Quote converted to order', content: jsonContent({ type: 'object' }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/operations/subscriptions/{subId}': {
        patch: {
          tags: ['Operations, Inventory, B2B & GDPR'],
          summary: 'Pause, resume, or cancel a recurring customer subscription',
          security: bearerSecurity(),
          parameters: [storeIdParam, { name: 'subId', in: 'path', required: true, schema: { type: 'string' } }],
          requestBody: { required: true, content: jsonContent({ type: 'object' }, { status: 'paused' }) },
          responses: { '200': { description: 'Subscription updated', content: jsonContent({ type: 'object' }) }, ...errorResponses },
        },
      },

      // ==================== 6. GROWTH, THEMES, PAYMENTS & AI ====================
      '/stores/{storeId}/growth/analytics': {
        get: {
          tags: ['Growth, Themes, Payments & AI'],
          summary: 'Compute real-time revenue, AOV, repeat buyer rate, and channel attribution',
          security: bearerSecurity(),
          parameters: [storeIdParam],
          responses: { '200': { description: 'Analytics metrics & daily revenue series', content: jsonContent({ type: 'object' }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/growth/theme': {
        get: {
          tags: ['Growth, Themes, Payments & AI'],
          summary: 'Fetch active storefront theme config, UI component library, and snapshots',
          security: bearerSecurity(),
          parameters: [storeIdParam],
          responses: { '200': { description: 'Active theme configuration', content: jsonContent({ type: 'object', properties: { themeConfig: { $ref: '#/components/schemas/ThemeConfig' } } }) }, ...errorResponses },
        },
        patch: {
          tags: ['Growth, Themes, Payments & AI'],
          summary: 'Update storefront theme tokens, UI component library (Bootstrap/AntD/MUI/Chakra/DaisyUI/shadcn/HeroUI/Mantine), and page sections',
          security: bearerSecurity(),
          parameters: [storeIdParam],
          requestBody: {
            required: true,
            content: jsonContent({ $ref: '#/components/schemas/ThemeConfig' }, { uiLibrary: 'mui', primaryColor: '#1875F0', buttonRadius: 'md', showAnnouncement: true, announcementText: 'Free Express Shipping' }),
          },
          responses: { '200': { description: 'Theme published & storefront cache invalidated', content: jsonContent({ type: 'object', properties: { themeConfig: { $ref: '#/components/schemas/ThemeConfig' } } }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/growth/theme/switch': {
        post: {
          tags: ['Growth, Themes, Payments & AI'],
          summary: 'Switch between all 91 storefront themes without altering commerce data',
          security: bearerSecurity(),
          parameters: [storeIdParam],
          requestBody: { required: true, content: jsonContent({ type: 'object', required: ['themeId'], properties: { themeId: { type: 'string' }, uiLibrary: { type: 'string' } } }, { themeId: 'jaipur-heritage', uiLibrary: 'shadcn' }) },
          responses: { '200': { description: 'Switched theme config', content: jsonContent({ type: 'object', properties: { themeConfig: { $ref: '#/components/schemas/ThemeConfig' } } }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/growth/theme/restore': {
        post: {
          tags: ['Growth, Themes, Payments & AI'],
          summary: 'Restore a previous theme configuration snapshot',
          security: bearerSecurity(),
          parameters: [storeIdParam],
          requestBody: { required: false, content: jsonContent({ type: 'object', properties: { index: { type: 'integer', default: 0 } } }, { index: 0 }) },
          responses: { '200': { description: 'Snapshot restored', content: jsonContent({ type: 'object', properties: { themeConfig: { $ref: '#/components/schemas/ThemeConfig' } } }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/growth/marketing': {
        get: {
          tags: ['Growth, Themes, Payments & AI'],
          summary: 'List discounts, gift cards, and CMS pages',
          security: bearerSecurity(),
          parameters: [storeIdParam],
          responses: { '200': { description: 'Marketing assets', content: jsonContent({ type: 'object' }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/growth/discounts': {
        post: {
          tags: ['Growth, Themes, Payments & AI'],
          summary: 'Create a percentage, fixed, free-shipping, or BOGO discount coupon',
          security: bearerSecurity(),
          parameters: [storeIdParam],
          requestBody: { required: true, content: jsonContent({ type: 'object' }, { code: 'FESTIVE15', title: 'Festive 15% Off', type: 'percentage', value: 15, minOrderValue: 2000 }) },
          responses: { '201': { description: 'Discount created', content: jsonContent({ type: 'object' }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/growth/discounts/{discountId}': {
        patch: {
          tags: ['Growth, Themes, Payments & AI'],
          summary: 'Enable or pause a discount code',
          security: bearerSecurity(),
          parameters: [storeIdParam, { name: 'discountId', in: 'path', required: true, schema: { type: 'string' } }],
          requestBody: { required: true, content: jsonContent({ type: 'object' }, { active: false }) },
          responses: { '200': { description: 'Discount toggled', content: jsonContent({ type: 'object' }) }, ...errorResponses },
        },
        delete: {
          tags: ['Growth, Themes, Payments & AI'],
          summary: 'Delete a discount code',
          security: bearerSecurity(),
          parameters: [storeIdParam, { name: 'discountId', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'Discount deleted', content: jsonContent({ type: 'object' }, { ok: true }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/growth/gift-cards': {
        post: {
          tags: ['Growth, Themes, Payments & AI'],
          summary: 'Issue a digital gift card with tracked balance ledger',
          security: bearerSecurity(),
          parameters: [storeIdParam],
          requestBody: { required: true, content: jsonContent({ type: 'object' }, { recipientEmail: 'gift@example.in', amount: 2500 }) },
          responses: { '201': { description: 'Gift card issued', content: jsonContent({ type: 'object' }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/growth/cms': {
        post: {
          tags: ['Growth, Themes, Payments & AI'],
          summary: 'Create or update a storefront CMS page or blog article',
          security: bearerSecurity(),
          parameters: [storeIdParam],
          requestBody: { required: true, content: jsonContent({ type: 'object' }, { title: 'Shipping & Returns Policy', slug: 'shipping-returns', kind: 'page', status: 'published', content: 'Pan-India express dispatch within 24 hours.' }) },
          responses: { '201': { description: 'CMS page saved', content: jsonContent({ type: 'object' }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/growth/cms/{pageId}': {
        delete: {
          tags: ['Growth, Themes, Payments & AI'],
          summary: 'Delete a CMS page',
          security: bearerSecurity(),
          parameters: [storeIdParam, { name: 'pageId', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'CMS page deleted', content: jsonContent({ type: 'object' }, { ok: true }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/growth/integrations': {
        get: {
          tags: ['Growth, Themes, Payments & AI'],
          summary: 'Fetch payment gateways, shipping zones, tax rules, API keys, webhooks, automations & currencies',
          security: bearerSecurity(),
          parameters: [storeIdParam],
          responses: { '200': { description: 'Store integrations & configuration', content: jsonContent({ type: 'object' }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/growth/payments/{gatewayId}': {
        patch: {
          tags: ['Growth, Themes, Payments & AI'],
          summary: 'Enable/disable a payment gateway (PhonePe, Paytm, Razorpay, Stripe, PayPal, COD) and set sandbox/live mode',
          security: bearerSecurity(),
          parameters: [storeIdParam, { name: 'gatewayId', in: 'path', required: true, schema: { type: 'string' } }],
          requestBody: { required: true, content: jsonContent({ type: 'object' }, { enabled: true, mode: 'sandbox' }) },
          responses: { '200': { description: 'Gateway updated', content: jsonContent({ type: 'object' }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/growth/shipping-zones': {
        post: {
          tags: ['Growth, Themes, Payments & AI'],
          summary: 'Create a regional shipping zone and rate method',
          security: bearerSecurity(),
          parameters: [storeIdParam],
          requestBody: { required: true, content: jsonContent({ type: 'object' }, { name: 'Pan-India Express', countries: ['IN'], methodName: 'Air Express', methodType: 'flat', rate: 150, freeOver: 5000, estimatedDays: '2-4 business days' }) },
          responses: { '201': { description: 'Shipping zone created', content: jsonContent({ type: 'object' }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/growth/shipping-zones/{zoneId}': {
        delete: {
          tags: ['Growth, Themes, Payments & AI'],
          summary: 'Delete a shipping zone',
          security: bearerSecurity(),
          parameters: [storeIdParam, { name: 'zoneId', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'Shipping zone deleted', content: jsonContent({ type: 'object' }, { ok: true }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/growth/tax-rules': {
        post: {
          tags: ['Growth, Themes, Payments & AI'],
          summary: 'Create a tax / Indian GST rule',
          security: bearerSecurity(),
          parameters: [storeIdParam],
          requestBody: { required: true, content: jsonContent({ type: 'object' }, { name: 'India GST 18%', country: 'IN', region: '*', ratePercent: 18, appliesToShipping: false }) },
          responses: { '201': { description: 'Tax rule created', content: jsonContent({ type: 'object' }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/growth/tax-rules/{taxId}': {
        patch: {
          tags: ['Growth, Themes, Payments & AI'],
          summary: 'Update tax rate or active toggle',
          security: bearerSecurity(),
          parameters: [storeIdParam, { name: 'taxId', in: 'path', required: true, schema: { type: 'string' } }],
          requestBody: { required: true, content: jsonContent({ type: 'object' }, { active: true, ratePercent: 12 }) },
          responses: { '200': { description: 'Tax rule updated', content: jsonContent({ type: 'object' }) }, ...errorResponses },
        },
        delete: {
          tags: ['Growth, Themes, Payments & AI'],
          summary: 'Delete a tax rule',
          security: bearerSecurity(),
          parameters: [storeIdParam, { name: 'taxId', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'Tax rule deleted', content: jsonContent({ type: 'object' }, { ok: true }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/growth/api-keys': {
        post: {
          tags: ['Growth, Themes, Payments & AI'],
          summary: 'Generate a scoped headless store API key',
          security: bearerSecurity(),
          parameters: [storeIdParam],
          requestBody: { required: true, content: jsonContent({ type: 'object' }, { name: 'ERP Sync Key', scopes: ['catalog:read', 'orders:write'] }) },
          responses: { '201': { description: 'API key issued', content: jsonContent({ type: 'object' }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/growth/api-keys/{keyId}': {
        delete: {
          tags: ['Growth, Themes, Payments & AI'],
          summary: 'Revoke a store API key',
          security: bearerSecurity(),
          parameters: [storeIdParam, { name: 'keyId', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'API key revoked', content: jsonContent({ type: 'object' }, { ok: true }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/growth/webhooks': {
        post: {
          tags: ['Growth, Themes, Payments & AI'],
          summary: 'Register an SSRF-protected outbound webhook endpoint',
          security: bearerSecurity(),
          parameters: [storeIdParam],
          requestBody: { required: true, content: jsonContent({ type: 'object' }, { url: 'https://hooks.example.com/storevize', events: ['order.created', 'order.paid'] }) },
          responses: { '201': { description: 'Webhook registered', content: jsonContent({ type: 'object' }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/growth/automations': {
        post: {
          tags: ['Growth, Themes, Payments & AI'],
          summary: 'Create an event-driven automation workflow rule',
          security: bearerSecurity(),
          parameters: [storeIdParam],
          requestBody: { required: true, content: jsonContent({ type: 'object' }, { name: 'Tag VIP Buyers', trigger: 'order.created', conditionField: 'total', conditionOperator: 'gte', conditionValue: '10000', actionType: 'tag_customer', actionPayload: 'vip' }) },
          responses: { '201': { description: 'Automation created', content: jsonContent({ type: 'object' }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/growth/automations/{ruleId}/test': {
        post: {
          tags: ['Growth, Themes, Payments & AI'],
          summary: 'Dry-run evaluate an automation rule against sample event data',
          security: bearerSecurity(),
          parameters: [storeIdParam, { name: 'ruleId', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'Evaluation result', content: jsonContent({ type: 'object' }, { matched: true }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/growth/currencies': {
        post: {
          tags: ['Growth, Themes, Payments & AI'],
          summary: 'Add a custom store currency & exchange rate',
          security: bearerSecurity(),
          parameters: [storeIdParam],
          requestBody: { required: true, content: jsonContent({ type: 'object' }, { code: 'AED', symbol: 'د.إ', name: 'UAE Dirham', rateFromBase: 3.67 }) },
          responses: { '201': { description: 'Currency added', content: jsonContent({ type: 'object' }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/growth/currencies/{code}': {
        patch: {
          tags: ['Growth, Themes, Payments & AI'],
          summary: 'Update exchange rate for an existing currency',
          security: bearerSecurity(),
          parameters: [storeIdParam, { name: 'code', in: 'path', required: true, schema: { type: 'string', example: 'INR' } }],
          requestBody: { required: true, content: jsonContent({ type: 'object' }, { rateFromBase: 84.75 }) },
          responses: { '200': { description: 'Exchange rate updated', content: jsonContent({ type: 'object' }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/growth/ai-assist': {
        post: {
          tags: ['Growth, Themes, Payments & AI'],
          summary: 'Generate product description, SEO metadata, or translation via server-side Gemini API',
          security: bearerSecurity(),
          parameters: [storeIdParam],
          requestBody: { required: true, content: jsonContent({ type: 'object', required: ['task', 'productTitle'] }, { task: 'description', productTitle: 'Travertine Table Lamp', notes: 'Hand-carved solid stone, brass dimmer' }) },
          responses: { '200': { description: 'Generated copy', content: jsonContent({ type: 'object' }, { result: 'Hand-carved Roman travertine meets solid brushed brass...' }) }, ...errorResponses },
        },
      },

      // ==================== 7. CONNECTORS (22 MARKETPLACES & LOGISTICS) ====================
      '/stores/{storeId}/connectors': {
        get: {
          tags: ['Connectors (22 Marketplaces & Logistics)'],
          summary: 'List all 22 connectors (12 marketplaces + 10 logistics carriers), SKU mappings, AWBs, manifests, COD ledger & sync logs',
          security: bearerSecurity(),
          parameters: [storeIdParam],
          responses: { '200': { description: 'Complete connectors workspace payload', content: jsonContent({ type: 'object' }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/connectors/{provider}': {
        patch: {
          tags: ['Connectors (22 Marketplaces & Logistics)'],
          summary: 'Configure connector enablement, mode (sandbox/live), safety buffer, markup %, fulfillment model & pickup pincode',
          security: bearerSecurity(),
          parameters: [storeIdParam, providerParam],
          requestBody: { required: true, content: jsonContent({ type: 'object' }, { enabled: true, mode: 'sandbox', inventoryBuffer: 2, priceMarkupPercent: 5, fulfillmentModel: 'Easy Ship', pickupPincode: '400001' }) },
          responses: { '200': { description: 'Connector configuration updated', content: jsonContent({ type: 'object' }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/connectors/{provider}/health': {
        post: {
          tags: ['Connectors (22 Marketplaces & Logistics)'],
          summary: 'Run connectivity & credential health check for a marketplace or courier connector',
          security: bearerSecurity(),
          parameters: [storeIdParam, providerParam],
          responses: { '200': { description: 'Health check result', content: jsonContent({ type: 'object' }, { ok: true, latencyMs: 42, mode: 'sandbox' }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/connectors/marketplaces/{provider}/push-catalog': {
        post: {
          tags: ['Connectors (22 Marketplaces & Logistics)'],
          summary: 'Push store SKUs to a marketplace (Amazon, Flipkart, Snapdeal, Myntra, Nykaa, IndiaMART, eBay, etc.)',
          security: bearerSecurity(),
          parameters: [storeIdParam, providerParam],
          responses: { '200': { description: 'Catalog pushed & listings mapped', content: jsonContent({ type: 'object' }, { pushedCount: 10 }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/connectors/marketplaces/{provider}/sync-inventory': {
        post: {
          tags: ['Connectors (22 Marketplaces & Logistics)'],
          summary: 'Push ATP minus safety-buffer stock quantities to marketplace listings',
          security: bearerSecurity(),
          parameters: [storeIdParam, providerParam],
          responses: { '200': { description: 'Inventory synchronized', content: jsonContent({ type: 'object' }, { syncedCount: 10 }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/connectors/marketplaces/{provider}/mappings': {
        put: {
          tags: ['Connectors (22 Marketplaces & Logistics)'],
          summary: 'Bind internal SKU to external marketplace ID (ASIN / FSN / SUPC)',
          security: bearerSecurity(),
          parameters: [storeIdParam, providerParam],
          requestBody: { required: true, content: jsonContent({ type: 'object' }, { productId: 'prod_lamp_01', externalId: 'B09STOREVIZE01', channelPrice: 4725 }) },
          responses: { '200': { description: 'SKU mapping saved', content: jsonContent({ type: 'object' }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/connectors/marketplaces/{provider}/pull-orders': {
        post: {
          tags: ['Connectors (22 Marketplaces & Logistics)'],
          summary: 'Idempotently import marketplace orders or IndiaMART B2B BuyLeads with atomic stock deduction',
          security: bearerSecurity(),
          parameters: [storeIdParam, providerParam],
          responses: { '200': { description: 'Orders imported & settlement calculated', content: jsonContent({ type: 'object' }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/connectors/marketplaces/{provider}/feed': {
        get: {
          tags: ['Connectors (22 Marketplaces & Logistics)'],
          summary: 'Download formula-safe marketplace CSV catalog feed',
          security: bearerSecurity(),
          parameters: [storeIdParam, providerParam],
          responses: { '200': { description: 'CSV catalog feed', content: { 'text/csv': { schema: { type: 'string' } } } }, ...errorResponses },
        },
      },
      '/stores/{storeId}/connectors/logistics/rates': {
        post: {
          tags: ['Connectors (22 Marketplaces & Logistics)'],
          summary: 'Compare live volumetric weight, zone, ETA, and rate quotes across all 10 delivery carriers',
          security: bearerSecurity(),
          parameters: [storeIdParam],
          requestBody: {
            required: true,
            content: jsonContent({ type: 'object' }, { originPincode: '400001', destinationPincode: '110001', weightKg: 1.2, lengthCm: 30, widthCm: 20, heightCm: 15, paymentMode: 'cod', declaredValue: 4500 }),
          },
          responses: { '200': { description: 'Sorted multi-carrier quotes', content: jsonContent({ type: 'object' }, { input: { originPincode: '400001', destinationPincode: '110001', weightKg: 1.2, lengthCm: 30, widthCm: 20, heightCm: 15, paymentMode: 'cod', declaredValue: 4500 }, volumetricWeightKg: 1.8, quotes: [] }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/connectors/logistics/shipments': {
        post: {
          tags: ['Connectors (22 Marketplaces & Logistics)'],
          summary: 'Idempotently book an AWB shipment, generate shipping label & create COD remittance entry',
          security: bearerSecurity(),
          parameters: [storeIdParam, { $ref: '#/components/parameters/IdempotencyKey' }],
          requestBody: {
            required: true,
            content: jsonContent({ type: 'object' }, { provider: 'delhivery', orderId: 'ord_1', originPincode: '400001', destinationPincode: '110001', weightKg: 1.2, paymentMode: 'prepaid' }),
          },
          responses: { '201': { description: 'Shipment booked with carrier-formatted AWB', content: jsonContent({ type: 'object' }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/connectors/logistics/shipments/{shipmentId}/schedule-pickup': {
        post: {
          tags: ['Connectors (22 Marketplaces & Logistics)'],
          summary: 'Schedule courier pickup slot for a manifested shipment',
          security: bearerSecurity(),
          parameters: [storeIdParam, { name: 'shipmentId', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'Pickup scheduled', content: jsonContent({ type: 'object' }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/connectors/logistics/shipments/{shipmentId}/track': {
        post: {
          tags: ['Connectors (22 Marketplaces & Logistics)'],
          summary: 'Fetch/advance carrier tracking milestone (manifested -> picked_up -> in_transit -> out_for_delivery -> delivered)',
          security: bearerSecurity(),
          parameters: [storeIdParam, { name: 'shipmentId', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'Updated shipment tracking timeline', content: jsonContent({ type: 'object' }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/connectors/logistics/shipments/{shipmentId}/ndr': {
        post: {
          tags: ['Connectors (22 Marketplaces & Logistics)'],
          summary: 'Record NDR action (reattempt delivery or initiate RTO)',
          security: bearerSecurity(),
          parameters: [storeIdParam, { name: 'shipmentId', in: 'path', required: true, schema: { type: 'string' } }],
          requestBody: { required: true, content: jsonContent({ type: 'object' }, { action: 'reattempt', remarks: 'Customer confirmed availability tomorrow morning' }) },
          responses: { '200': { description: 'NDR action recorded', content: jsonContent({ type: 'object' }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/connectors/logistics/shipments/{shipmentId}/cancel': {
        post: {
          tags: ['Connectors (22 Marketplaces & Logistics)'],
          summary: 'Cancel a booked AWB shipment prior to dispatch',
          security: bearerSecurity(),
          parameters: [storeIdParam, { name: 'shipmentId', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'Shipment cancelled', content: jsonContent({ type: 'object' }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/connectors/logistics/manifests': {
        post: {
          tags: ['Connectors (22 Marketplaces & Logistics)'],
          summary: 'Generate a carrier handover manifest grouping booked shipments',
          security: bearerSecurity(),
          parameters: [storeIdParam],
          requestBody: { required: true, content: jsonContent({ type: 'object' }, { provider: 'delhivery', shipmentIds: ['shp_1'] }) },
          responses: { '201': { description: 'Manifest created', content: jsonContent({ type: 'object' }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/connectors/logistics/cod/{remittanceId}/settle': {
        post: {
          tags: ['Connectors (22 Marketplaces & Logistics)'],
          summary: 'Reconcile and settle a COD remittance entry with bank UTR number',
          security: bearerSecurity(),
          parameters: [storeIdParam, { name: 'remittanceId', in: 'path', required: true, schema: { type: 'string' } }],
          requestBody: { required: true, content: jsonContent({ type: 'object' }, { utrNumber: 'HDFCR52026121300492' }) },
          responses: { '200': { description: 'COD remittance marked settled', content: jsonContent({ type: 'object' }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/connectors/webhooks/simulate': {
        post: {
          tags: ['Connectors (22 Marketplaces & Logistics)'],
          summary: 'Sign and test an inbound connector webhook payload locally',
          security: bearerSecurity(),
          parameters: [storeIdParam],
          requestBody: { required: true, content: jsonContent({ type: 'object' }, { provider: 'delhivery', eventType: 'shipment.delivered' }) },
          responses: { '200': { description: 'Webhook verification preview', content: jsonContent({ type: 'object' }) }, ...errorResponses },
        },
      },
      '/webhooks/connectors/{storeSlug}/{provider}': {
        post: {
          tags: ['Connectors (22 Marketplaces & Logistics)'],
          summary: 'Public HMAC-SHA256 verified inbound webhook receiver for marketplaces & carriers',
          parameters: [
            { name: 'storeSlug', in: 'path', required: true, schema: { type: 'string', example: 'alder-loom' } },
            providerParam,
            { name: 'X-StoreVize-Signature', in: 'header', required: true, schema: { type: 'string' }, description: 'Hex HMAC-SHA256 of "${storeSlug}:${provider}:${rawJsonBody}"' },
          ],
          requestBody: { required: true, content: jsonContent({ type: 'object' }, { eventId: 'evt_2026_991', eventType: 'shipment.in_transit', awb: 'DEL902310023' }) },
          responses: { '200': { description: 'Webhook accepted & deduplicated', content: jsonContent({ type: 'object' }, { accepted: true, duplicate: false }) }, '401': errorResponses['401'] },
        },
      },

      // ==================== 8. PUBLIC STOREFRONT & PAYMENTS ====================
      '/storefront': {
        get: {
          tags: ['Public Storefront & Payments'],
          summary: 'List all public demo/active storefronts',
          responses: { '200': { description: 'Public storefront directory', content: jsonContent({ type: 'object', properties: { stores: { type: 'array', items: { $ref: '#/components/schemas/Store' } } } }) } },
        },
      },
      '/storefront/{slug}': {
        get: {
          tags: ['Public Storefront & Payments'],
          summary: 'Fetch cached, ETag-enabled public storefront payload (theme, UI library, products, categories, currencies)',
          parameters: [slugParam, { name: 'locale', in: 'query', schema: { type: 'string', example: 'en-US' } }],
          responses: {
            '200': { description: 'Complete storefront render payload (includes X-Cache & ETag headers)', content: jsonContent({ type: 'object' }) },
            '304': { description: 'Not Modified (ETag matched)' },
          },
        },
      },
      '/storefront/{slug}/quote': {
        post: {
          tags: ['Public Storefront & Payments'],
          summary: 'Compute live checkout quote (volume tiers, option modifiers, coupons, shipping, GST/tax, gift card)',
          parameters: [slugParam],
          requestBody: {
            required: true,
            content: jsonContent({ type: 'object' }, { items: [{ productId: 'prod_lamp_01', quantity: 2 }], currency: 'INR', country: 'IN', couponCode: 'WELCOME15' }),
          },
          responses: { '200': { description: 'Computed checkout totals', content: jsonContent({ type: 'object' }, { quote: { subtotal: 9000, discountTotal: 1350, shippingTotal: 0, taxTotal: 1377, total: 9027, currency: 'INR' } }) }, ...errorResponses },
        },
      },
      '/storefront/{slug}/checkout': {
        post: {
          tags: ['Public Storefront & Payments'],
          summary: 'Place storefront order with atomic ATP stock lock and Idempotency-Key deduplication',
          parameters: [slugParam, { $ref: '#/components/parameters/IdempotencyKey' }],
          requestBody: {
            required: true,
            content: jsonContent({ type: 'object' }, {
              customerName: 'John Doe',
              customerEmail: 'johndoe@example.com',
              currency: 'INR',
              paymentProvider: 'phonepe',
              items: [{ productId: 'prod_lamp_01', quantity: 1 }],
              shippingAddress: { line1: '42 Indiranagar 100ft Rd', city: 'Bengaluru', region: 'KA', postalCode: '560038', country: 'IN' },
            }),
          },
          responses: {
            '201': { description: 'Order placed (sets X-Idempotent-Replay: true on retries)', content: jsonContent({ type: 'object', properties: { order: { $ref: '#/components/schemas/Order' } } }) },
            '409': { description: 'Insufficient inventory (prevents overselling)' },
            ...errorResponses,
          },
        },
      },
      '/storefront/{slug}/payments/initiate': {
        post: {
          tags: ['Public Storefront & Payments'],
          summary: 'Initiate signed PhonePe (X-VERIFY), Paytm (HMAC-SHA256), Razorpay, or Stripe payment session',
          parameters: [slugParam],
          requestBody: { required: true, content: jsonContent({ type: 'object', required: ['orderId', 'provider'] }, { orderId: 'ord_9182', provider: 'phonepe' }) },
          responses: { '200': { description: 'Signed payment session payload', content: jsonContent({ type: 'object' }) }, ...errorResponses },
        },
      },
      '/storefront/{slug}/payments/verify': {
        post: {
          tags: ['Public Storefront & Payments'],
          summary: 'Cryptographically verify payment token/checksum with anti-replay guard before marking order paid',
          parameters: [slugParam, { $ref: '#/components/parameters/IdempotencyKey' }],
          requestBody: { required: true, content: jsonContent({ type: 'object', required: ['orderId', 'provider', 'verificationToken'] }, { orderId: 'ord_9182', provider: 'phonepe', merchantTransactionId: 'TXN_9182', verificationToken: 'signed-token' }) },
          responses: { '200': { description: 'Payment verified & order marked paid', content: jsonContent({ type: 'object', properties: { order: { $ref: '#/components/schemas/Order' } } }) }, ...errorResponses },
        },
      },
      '/storefront/{slug}/customer-orders': {
        get: {
          tags: ['Public Storefront & Payments'],
          summary: 'Shopper self-service order lookup by email or order number',
          parameters: [slugParam, { name: 'email', in: 'query', schema: { type: 'string' } }, { name: 'orderNumber', in: 'query', schema: { type: 'string' } }],
          responses: { '200': { description: 'Matching customer orders', content: jsonContent({ type: 'object' }) } },
        },
      },
      '/storefront/{slug}/reviews': {
        post: {
          tags: ['Public Storefront & Payments'],
          summary: 'Submit a storefront product review',
          parameters: [slugParam],
          requestBody: { required: true, content: jsonContent({ type: 'object' }, { productId: 'prod_lamp_01', authorName: 'Meera K.', rating: 5, comment: 'Substantial travertine base and warm brass finish.' }) },
          responses: { '201': { description: 'Review published', content: jsonContent({ type: 'object' }) }, ...errorResponses },
        },
      },
      '/storefront/{slug}/b2b-quote': {
        post: {
          tags: ['Public Storefront & Payments'],
          summary: 'Submit a B2B wholesale quote request from the storefront',
          parameters: [slugParam],
          requestBody: { required: true, content: jsonContent({ type: 'object' }, { companyName: 'Studio Habitat', contactEmail: 'procurement@habitat.in', productId: 'prod_lamp_01', quantity: 25, notes: 'Hospitality project Q3' }) },
          responses: { '201': { description: 'B2B quote submitted', content: jsonContent({ type: 'object' }) }, ...errorResponses },
        },
      },
      '/storefront/{slug}/cart': {
        get: {
          tags: ['Public Storefront & Payments'],
          summary: 'Fetch persisted shopper cart from PostgreSQL by sessionId',
          parameters: [slugParam, { name: 'sessionId', in: 'query', schema: { type: 'string' } }],
          responses: { '200': { description: 'Cart items and currency', content: jsonContent({ type: 'object' }) } },
        },
        post: {
          tags: ['Public Storefront & Payments'],
          summary: 'Persist shopper cart items to PostgreSQL carts & cart_items',
          parameters: [slugParam],
          requestBody: { required: true, content: jsonContent({ type: 'object' }, { sessionId: 'sess_abc', items: [] }) },
          responses: { '201': { description: 'Cart saved', content: jsonContent({ type: 'object' }) } },
        },
      },
      '/storefront/{slug}/wishlist': {
        get: {
          tags: ['Public Storefront & Payments'],
          summary: 'Fetch persisted shopper wishlist from PostgreSQL',
          parameters: [slugParam, { name: 'sessionId', in: 'query', schema: { type: 'string' } }],
          responses: { '200': { description: 'Wishlist product IDs', content: jsonContent({ type: 'object' }) } },
        },
        post: {
          tags: ['Public Storefront & Payments'],
          summary: 'Persist shopper wishlist product IDs to PostgreSQL',
          parameters: [slugParam],
          requestBody: { required: true, content: jsonContent({ type: 'object' }, { sessionId: 'sess_abc', productIds: [] }) },
          responses: { '201': { description: 'Wishlist saved', content: jsonContent({ type: 'object' }) } },
        },
      },
      '/storefront/{slug}/products/search': {
        get: {
          tags: ['Public Storefront & Payments'],
          summary: 'Faceted storefront product search with currency-aware price filtering',
          parameters: [
            slugParam,
            { name: 'q', in: 'query', schema: { type: 'string' } },
            { name: 'categoryId', in: 'query', schema: { type: 'string' } },
            { name: 'minPrice', in: 'query', schema: { type: 'number' } },
            { name: 'maxPrice', in: 'query', schema: { type: 'number' } },
            { name: 'inStock', in: 'query', schema: { type: 'boolean' } },
            { name: 'currencyCode', in: 'query', schema: { type: 'string' } },
          ],
          responses: { '200': { description: 'Matching products and facet counts', content: jsonContent({ type: 'object' }) } },
        },
      },
      '/storefront/{slug}/account/register': {
        post: {
          tags: ['Public Storefront & Payments'],
          summary: 'Register a store-scoped shopper account',
          parameters: [slugParam],
          requestBody: { required: true, content: jsonContent({ type: 'object' }, { name: 'Aarav Mehta', email: 'aarav@example.com', password: 'password123' }) },
          responses: { '201': { description: 'Shopper token and profile', content: jsonContent({ type: 'object' }) }, ...errorResponses },
        },
      },
      '/storefront/{slug}/account/login': {
        post: {
          tags: ['Public Storefront & Payments'],
          summary: 'Sign in to a store-scoped shopper account',
          parameters: [slugParam],
          requestBody: { required: true, content: jsonContent({ type: 'object' }, { email: 'aarav@example.com', password: 'password123' }) },
          responses: { '201': { description: 'Shopper token and profile', content: jsonContent({ type: 'object' }) }, ...errorResponses },
        },
      },
      '/storefront/{slug}/account/me': {
        get: {
          tags: ['Public Storefront & Payments'],
          security: [{ bearerAuth: [] }],
          summary: 'Get authenticated shopper profile, orders, returns, and subscriptions',
          parameters: [slugParam],
          responses: { '200': { description: 'Shopper account portal payload', content: jsonContent({ type: 'object' }) }, ...errorResponses },
        },
      },
      '/storefront/{slug}/account/addresses': {
        put: {
          tags: ['Public Storefront & Payments'],
          security: [{ bearerAuth: [] }],
          summary: 'Update saved shipping addresses for the authenticated shopper',
          parameters: [slugParam],
          requestBody: { required: true, content: jsonContent({ type: 'object' }, { addresses: [] }) },
          responses: { '200': { description: 'Updated addresses', content: jsonContent({ type: 'object' }) }, ...errorResponses },
        },
      },
      '/storefront/{slug}/account/returns': {
        post: {
          tags: ['Public Storefront & Payments'],
          security: [{ bearerAuth: [] }],
          summary: 'Submit a self-serve RMA return request for a shopper order',
          parameters: [slugParam],
          requestBody: { required: true, content: jsonContent({ type: 'object' }, { orderId: 'ord_1', reason: 'Size exchange' }) },
          responses: { '201': { description: 'Return RMA created', content: jsonContent({ type: 'object' }) }, ...errorResponses },
        },
      },
      '/storefront/{slug}/auth/{provider}/start': {
        get: {
          tags: ['Public Storefront & Payments'],
          summary: 'Initiate OAuth 2.0 social login (google, facebook, instagram, x, apple) for a store',
          parameters: [slugParam, { name: 'provider', in: 'path', required: true, schema: { type: 'string', enum: ['google', 'facebook', 'instagram', 'x', 'apple'] } }],
          responses: { '302': { description: 'Redirect to OAuth provider consent screen' } },
        },
      },
      '/storefront/{slug}/auth/{provider}/callback': {
        get: {
          tags: ['Public Storefront & Payments'],
          summary: 'OAuth 2.0 callback for Google, Facebook, Instagram, and X social logins',
          parameters: [slugParam, { name: 'provider', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '302': { description: 'Redirect back to storefront account with shopperToken' } },
        },
      },
      '/auth/currencies': {
        patch: {
          tags: ['Auth & Merchant Stores'],
          security: [{ bearerAuth: [] }],
          summary: 'Update store currency exchange rates (normalized to USD)',
          requestBody: { required: true, content: jsonContent({ type: 'object' }, { rates: [{ code: 'INR', rateFromBase: 83.5 }] }) },
          responses: { '200': { description: 'Updated currency list', content: jsonContent({ type: 'object' }) }, ...errorResponses },
        },
      },
      '/storefront/resolve-host': {
        get: {
          tags: ['Public Storefront & Payments'],
          summary: 'Resolve a custom domain hostname to its published storefront slug and canonical TLS redirect rules',
          parameters: [{ name: 'host', in: 'query', schema: { type: 'string', example: 'shop.alderandloom.com' } }],
          responses: { '200': { description: 'Host resolution result', content: jsonContent({ type: 'object' }) } },
        },
      },
      '/stores/{storeId}/domains': {
        get: {
          tags: ['Domains & Custom DNS'],
          security: [{ bearerAuth: [] }],
          summary: 'List custom domains, edge routing targets, and registrar setup guides for a store',
          parameters: [storeIdParam],
          responses: { '200': { description: 'Custom domain list and edge config', content: jsonContent({ type: 'object' }) }, ...errorResponses },
        },
        post: {
          tags: ['Domains & Custom DNS'],
          security: [{ bearerAuth: [] }],
          summary: 'Connect a new apex or subdomain custom domain and generate required DNS records',
          parameters: [storeIdParam],
          requestBody: {
            required: true,
            content: jsonContent(
              { type: 'object', required: ['hostname'], properties: { hostname: { type: 'string' }, isPrimary: { type: 'boolean' }, redirectMode: { type: 'string' }, sslProvider: { type: 'string' }, emailAuthEnabled: { type: 'boolean' } } },
              { hostname: 'shop.mybrand.com', isPrimary: true, redirectMode: 'none', sslProvider: 'letsencrypt_auto', emailAuthEnabled: true },
            ),
          },
          responses: { '201': { description: 'Domain connected with DNS verification instructions', content: jsonContent({ type: 'object' }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/domains/{domainId}/verify': {
        post: {
          tags: ['Domains & Custom DNS'],
          security: [{ bearerAuth: [] }],
          summary: 'Verify live DNS routing & TXT ownership records and issue/activate TLS certificate',
          parameters: [storeIdParam, { name: 'domainId', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'DNS verification result', content: jsonContent({ type: 'object' }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/domains/{domainId}': {
        patch: {
          tags: ['Domains & Custom DNS'],
          security: [{ bearerAuth: [] }],
          summary: 'Update domain primary status, Force HTTPS, HSTS, redirect mode, SSL provider, or email auth',
          parameters: [storeIdParam, { name: 'domainId', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'Domain updated', content: jsonContent({ type: 'object' }) }, ...errorResponses },
        },
        delete: {
          tags: ['Domains & Custom DNS'],
          security: [{ bearerAuth: [] }],
          summary: 'Disconnect a custom domain from the store',
          parameters: [storeIdParam, { name: 'domainId', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'Domain disconnected', content: jsonContent({ type: 'object' }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/domains/{domainId}/dns-records': {
        post: {
          tags: ['Domains & Custom DNS'],
          security: [{ bearerAuth: [] }],
          summary: 'Add a custom DNS zone record (A, AAAA, CNAME, TXT, MX, CAA, SRV)',
          parameters: [storeIdParam, { name: 'domainId', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '201': { description: 'DNS record created', content: jsonContent({ type: 'object' }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/domains/{domainId}/dns-records/{recordId}': {
        patch: {
          tags: ['Domains & Custom DNS'],
          security: [{ bearerAuth: [] }],
          summary: 'Update a custom DNS zone record',
          parameters: [storeIdParam, { name: 'domainId', in: 'path', required: true, schema: { type: 'string' } }, { name: 'recordId', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'DNS record updated', content: jsonContent({ type: 'object' }) }, ...errorResponses },
        },
        delete: {
          tags: ['Domains & Custom DNS'],
          security: [{ bearerAuth: [] }],
          summary: 'Delete a custom DNS zone record',
          parameters: [storeIdParam, { name: 'domainId', in: 'path', required: true, schema: { type: 'string' } }, { name: 'recordId', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'DNS record deleted', content: jsonContent({ type: 'object' }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/domains/{domainId}/export': {
        get: {
          tags: ['Domains & Custom DNS'],
          security: [{ bearerAuth: [] }],
          summary: 'Export BIND zone file, Nginx vhost, or Caddyfile for the custom domain',
          parameters: [storeIdParam, { name: 'domainId', in: 'path', required: true, schema: { type: 'string' } }, { name: 'format', in: 'query', schema: { type: 'string', enum: ['bind', 'nginx', 'caddy'] }, description: 'Export format: bind, nginx, or caddy.' }],
          responses: { '200': { description: 'Exported configuration file', content: jsonContent({ type: 'object' }, { format: 'nginx', filename: 'shop.example.com.conf', content: 'server { listen 443 ssl; server_name shop.example.com; }' }) }, ...errorResponses },
        },
      },

      // ==================== 10. ADDITIONAL AUTH, MEDIA, VAULT & TEST ENDPOINTS ====================
      '/auth/mode': {
        get: {
          tags: ['Authentication & Stores'],
          summary: 'Get active runtime environment mode (sandbox or production) and demo login availability',
          responses: {
            '200': { description: 'Runtime environment mode', content: jsonContent({ type: 'object', properties: { mode: { type: 'string', description: 'Active environment mode (sandbox or production).' }, demoLoginEnabled: { type: 'boolean', description: 'Whether one-click demo login is enabled.' } } }, { mode: 'sandbox', demoLoginEnabled: true }) },
          },
        },
      },
      '/auth/password-reset/confirm': {
        post: {
          tags: ['Authentication & Stores'],
          summary: 'Confirm password reset using a one-time reset token and set a new password',
          requestBody: {
            required: true,
            content: jsonContent({
              type: 'object',
              required: ['token', 'newPassword'],
              properties: {
                token: { type: 'string', description: 'One-time password reset token from POST /auth/password-reset.' },
                newPassword: { type: 'string', description: 'New password (minimum 8 characters).' },
              },
            }, { token: 'rst_demo_token_123', newPassword: 'Test@12345' }),
          },
          responses: { '200': { description: 'Password updated successfully', content: jsonContent({ type: 'object' }, { ok: true, message: 'Password updated.' }) }, ...errorResponses },
        },
      },
      '/auth/verify-email': {
        post: {
          tags: ['Authentication & Stores'],
          summary: 'Verify a merchant user email address with a verification token',
          requestBody: {
            required: true,
            content: jsonContent({
              type: 'object',
              required: ['token'],
              properties: { token: { type: 'string', description: 'Email verification token issued at registration.' } },
            }, { token: 'vrf_demo_token_123' }),
          },
          responses: { '200': { description: 'Email verified', content: jsonContent({ type: 'object' }, { ok: true, verified: true }) }, ...errorResponses },
        },
      },
      '/auth/stores/{storeId}/environment': {
        patch: {
          tags: ['Authentication & Stores'],
          security: bearerSecurity(),
          summary: 'Switch a store between sandbox and production mode',
          parameters: [storeIdParam],
          requestBody: {
            required: true,
            content: jsonContent({
              type: 'object',
              required: ['mode'],
              properties: { mode: { type: 'string', enum: ['sandbox', 'production'], description: 'Target environment mode for the store.' } },
            }, { mode: 'sandbox' }),
          },
          responses: { '200': { description: 'Store environment updated', content: jsonContent({ type: 'object' }, { store: { id: 'store_alder', environmentMode: 'sandbox' }, mode: 'sandbox' }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/catalog/media': {
        post: {
          tags: ['Catalog & Categories'],
          security: bearerSecurity(),
          summary: 'Upload a base64-encoded product image or media asset to S3/Silo storage',
          parameters: [storeIdParam],
          requestBody: {
            required: true,
            content: jsonContent({
              type: 'object',
              required: ['filename', 'dataBase64'],
              properties: {
                filename: { type: 'string', description: 'Target filename with extension (e.g. lamp.png).' },
                contentType: { type: 'string', description: 'MIME content type (e.g. image/png, image/jpeg, image/webp).' },
                dataBase64: { type: 'string', description: 'Base64-encoded binary image payload.' },
              },
            }, { filename: 'lamp.png', contentType: 'image/png', dataBase64: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==' }),
          },
          responses: { '201': { description: 'Media asset uploaded', content: jsonContent({ type: 'object' }, { url: '/api/v1/media/ten_1/store_alder/lamp.png', contentType: 'image/png', size: 68 }) }, ...errorResponses },
        },
      },
      '/media/{tenantId}/{storeId}/{filename}': {
        get: {
          tags: ['Platform & Observability'],
          summary: 'Serve an immutable cached media asset uploaded via catalog media',
          parameters: [
            { name: 'tenantId', in: 'path', required: true, schema: { type: 'string', example: 'ten_1' }, description: 'Tenant identifier owning the media asset.' },
            storeIdParam,
            { name: 'filename', in: 'path', required: true, schema: { type: 'string', example: 'lamp.png' }, description: 'Uploaded asset filename.' },
          ],
          responses: {
            '200': { description: 'Binary image stream with immutable cache headers' },
            '404': { description: 'Media asset not found' },
          },
        },
      },
      '/stores/{storeId}/vault/status': {
        get: {
          tags: ['Platform & Observability'],
          security: bearerSecurity(),
          summary: 'Get HashiCorp Vault / encrypted secret store health and masked integration key previews',
          parameters: [storeIdParam],
          responses: { '200': { description: 'Vault health and masked secret metadata', content: jsonContent({ type: 'object' }, { enabled: false, connected: false, kvMount: 'secret', tenantId: 'ten_1', storeId: 'store_alder', thirdPartyIntegrations: [] }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/vault/secrets/{category}/{provider}': {
        get: {
          tags: ['Platform & Observability'],
          security: bearerSecurity(),
          summary: 'Read masked secret key metadata for a payment, connector, or integration provider',
          parameters: [
            storeIdParam,
            { name: 'category', in: 'path', required: true, schema: { type: 'string', enum: ['payments', 'connectors', 'integrations'], example: 'payments' }, description: 'Secret category: payments, connectors, or integrations.' },
            { name: 'provider', in: 'path', required: true, schema: { type: 'string', example: 'razorpay' }, description: 'Provider identifier (e.g. razorpay, stripe, shiprocket).' },
          ],
          responses: { '200': { description: 'Masked secret key metadata', content: jsonContent({ type: 'object' }, { enabled: true, category: 'payments', provider: 'razorpay', configuredKeys: ['keyId'], maskedPreviews: { keyId: 'rzp_****9a' } }) }, ...errorResponses },
        },
        put: {
          tags: ['Platform & Observability'],
          security: bearerSecurity(),
          summary: 'Write or rotate encrypted provider credentials in the store Vault',
          parameters: [
            storeIdParam,
            { name: 'category', in: 'path', required: true, schema: { type: 'string', enum: ['payments', 'connectors', 'integrations'], example: 'payments' }, description: 'Secret category: payments, connectors, or integrations.' },
            { name: 'provider', in: 'path', required: true, schema: { type: 'string', example: 'razorpay' }, description: 'Provider identifier.' },
          ],
          requestBody: {
            required: true,
            content: jsonContent({
              type: 'object',
              required: ['secrets'],
              properties: { secrets: { type: 'object', description: 'Key-value map of provider secret keys to store.' } },
            }, { secrets: { keyId: 'rzp_test_123456', keySecret: 'secret_abcdef' } }),
          },
          responses: { '200': { description: 'Secrets stored and audited', content: jsonContent({ type: 'object' }, { enabled: true, category: 'payments', provider: 'razorpay', configuredKeys: ['keyId', 'keySecret'] }) }, ...errorResponses },
        },
        delete: {
          tags: ['Platform & Observability'],
          security: bearerSecurity(),
          summary: 'Delete stored credentials for a provider from the store Vault',
          parameters: [
            storeIdParam,
            { name: 'category', in: 'path', required: true, schema: { type: 'string', enum: ['payments', 'connectors', 'integrations'], example: 'payments' }, description: 'Secret category.' },
            { name: 'provider', in: 'path', required: true, schema: { type: 'string', example: 'razorpay' }, description: 'Provider identifier.' },
          ],
          responses: { '200': { description: 'Secrets deleted', content: jsonContent({ type: 'object' }, { deleted: true }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/growth/gateways/{gatewayId}/test': {
        post: {
          tags: ['Growth, Themes, Payments & AI'],
          security: bearerSecurity(),
          summary: 'Test configured payment gateway credentials and connectivity',
          parameters: [
            storeIdParam,
            { name: 'gatewayId', in: 'path', required: true, schema: { type: 'string', example: 'razorpay' }, description: 'Payment gateway identifier (e.g. phonepe, paytm, razorpay, stripe).' },
          ],
          responses: { '200': { description: 'Gateway credential test result', content: jsonContent({ type: 'object' }, { ok: true, gatewayId: 'razorpay', mode: 'sandbox', latencyMs: 12 }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/growth/integrations/{provider}/test': {
        post: {
          tags: ['Growth, Themes, Payments & AI'],
          security: bearerSecurity(),
          summary: 'Test third-party integration credentials (e.g. Klaviyo, Mailchimp, GA4, Sentry)',
          parameters: [
            storeIdParam,
            { name: 'provider', in: 'path', required: true, schema: { type: 'string', example: 'klaviyo' }, description: 'Third-party integration provider identifier.' },
          ],
          responses: { '200': { description: 'Integration connectivity test result', content: jsonContent({ type: 'object' }, { ok: true, provider: 'klaviyo', status: 'connected' }) }, ...errorResponses },
        },
      },
      '/stores/{storeId}/growth/webhooks/{webhookId}/test': {
        post: {
          tags: ['Growth, Themes, Payments & AI'],
          security: bearerSecurity(),
          summary: 'Send a signed test event payload to a registered outbound webhook endpoint',
          parameters: [
            storeIdParam,
            { name: 'webhookId', in: 'path', required: true, schema: { type: 'string', example: 'wh_1' }, description: 'Registered outbound webhook identifier.' },
          ],
          responses: { '200': { description: 'Test webhook delivery status', content: jsonContent({ type: 'object' }, { delivered: true, statusCode: 200, webhookId: 'wh_1' }) }, ...errorResponses },
        },
      },
      '/storefront/tls-ask': {
        get: {
          tags: ['Public Storefront & Payments'],
          summary: 'Caddy on-demand TLS domain allowlist check for custom storefront domains',
          parameters: [
            { name: 'domain', in: 'query', required: true, schema: { type: 'string', example: 'shop.alderloom.com' }, description: 'Hostname requesting an on-demand TLS certificate.' },
          ],
          responses: {
            '200': { description: 'Domain is verified and allowed for TLS issuance', content: jsonContent({ type: 'object' }, { allow: true, storeSlug: 'alder-loom' }) },
            '403': { description: 'Domain is not registered or verified' },
          },
        },
      },
    },
  };

  const LIVE_RESPONSE_EXAMPLES: Record<string, unknown> = {
    'POST /auth/stores': { store: { id: 'store_india', tenantId: 'ten_1', name: 'Alder India Flagship', slug: 'alder-india', defaultCurrency: 'INR', activeThemeId: 'jaipur-heritage', published: true } },
    'PATCH /auth/stores/{storeId}': { store: { id: 'store_alder', name: 'Alder & Loom Studio', slug: 'alder-loom', defaultCurrency: 'INR', tagline: 'Handcrafted lighting & living' } },
    'GET /stores/{storeId}/catalog/products': { products: [{ id: 'prod_lamp_01', storeId: 'store_alder', title: 'Handcrafted Brass Lamp', type: 'physical', status: 'active', price: 4500, sku: 'AL-LAMP-01', stock: 24 }], categories: [{ id: 'cat_lighting', name: 'Lighting', slug: 'lighting' }], pagination: { page: 1, limit: 50, total: 1, totalPages: 1 } },
    'POST /stores/{storeId}/catalog/products': { product: { id: 'prod_lamp_01', storeId: 'store_alder', title: 'Handcrafted Brass Lamp', type: 'physical', status: 'active', price: 4500, sku: 'AL-LAMP-01', stock: 24 } },
    'PATCH /stores/{storeId}/catalog/products/{productId}': { product: { id: 'prod_lamp_01', storeId: 'store_alder', title: 'Handcrafted Brass Lamp', price: 4800, status: 'active' } },
    'POST /stores/{storeId}/catalog/products/{productId}/duplicate': { product: { id: 'prod_lamp_02', storeId: 'store_alder', title: 'Handcrafted Brass Lamp (Copy)', status: 'draft', price: 4500 } },
    'POST /stores/{storeId}/catalog/categories': { category: { id: 'cat_lighting', storeId: 'store_alder', name: 'Lighting', slug: 'lighting' } },
    'PATCH /stores/{storeId}/catalog/categories/{categoryId}': { category: { id: 'cat_lighting', storeId: 'store_alder', name: 'Lighting & Decor', slug: 'lighting' } },
    'GET /stores/{storeId}/commerce/orders': { orders: [{ id: 'ord_9182', orderNumber: 'SV-1001', storeId: 'store_alder', customerName: 'John Doe', customerEmail: 'johndoe@example.com', status: 'confirmed', paymentStatus: 'paid', currency: 'INR', total: 4500, items: [{ productId: 'prod_lamp_01', title: 'Handcrafted Brass Lamp', quantity: 1, unitPrice: 4500 }] }], returns: [], pagination: { page: 1, limit: 50, total: 1, totalPages: 1 } },
    'POST /stores/{storeId}/commerce/orders': { order: { id: 'ord_9182', orderNumber: 'SV-1001', storeId: 'store_alder', customerName: 'John Doe', customerEmail: 'johndoe@example.com', status: 'pending', paymentStatus: 'pending', currency: 'INR', total: 9000 } },
    'PATCH /stores/{storeId}/commerce/orders/{orderId}': { order: { id: 'ord_9182', orderNumber: 'SV-1001', status: 'shipped', trackingNumber: 'DEL902310023' } },
    'POST /stores/{storeId}/commerce/orders/{orderId}/refund': { order: { id: 'ord_9182', status: 'refunded', paymentStatus: 'refunded', refundedAmount: 4500 } },
    'POST /stores/{storeId}/commerce/returns': { rma: { id: 'rma_1', orderId: 'ord_9182', status: 'requested', reason: 'Damaged in transit' } },
    'PATCH /stores/{storeId}/commerce/returns/{rmaId}': { rma: { id: 'rma_1', orderId: 'ord_9182', status: 'approved' } },
    'GET /stores/{storeId}/commerce/pos/state': { sessions: [], posLocations: [{ id: 'loc_1', name: 'Main Counter' }], products: [], recentPosOrders: [] },
    'POST /stores/{storeId}/commerce/pos/sessions': { session: { id: 'pos_1', storeId: 'store_alder', registerName: 'Main Counter', openingFloat: 5000, status: 'open', openedAt: '2026-12-17T00:00:00.000Z' } },
    'POST /stores/{storeId}/commerce/pos/checkout': { order: { id: 'ord_pos_1', orderNumber: 'POS-1001', channel: 'pos', status: 'delivered', paymentStatus: 'paid', total: 4500 } },
    'GET /stores/{storeId}/operations/inventory': { warehouses: [{ id: 'wh_1', name: 'Mumbai Hub', code: 'MUM-01' }], warehouseStocks: [{ warehouseId: 'wh_1', productId: 'prod_lamp_01', available: 24, reserved: 0 }], movements: [], suppliers: [], purchaseOrders: [], products: [] },
    'POST /stores/{storeId}/operations/inventory/adjust': { stock: { warehouseId: 'wh_1', productId: 'prod_lamp_01', available: 34 }, movement: { id: 'mov_1', delta: 10, reason: 'Restock' } },
    'POST /stores/{storeId}/operations/purchase-orders': { purchaseOrder: { id: 'po_1', supplierId: 'sup_1', warehouseId: 'wh_1', status: 'ordered', totalCost: 15000 } },
    'POST /stores/{storeId}/operations/purchase-orders/{poId}/receive': { purchaseOrder: { id: 'po_1', status: 'received', receivedAt: '2026-12-17T00:00:00.000Z' } },
    'GET /stores/{storeId}/operations/customers': { customers: [{ id: 'cust_1', name: 'John Doe', email: 'johndoe@example.com', group: 'vip', totalSpent: 9000 }], wishlists: [], supportTickets: [], pagination: { page: 1, limit: 50, total: 1, totalPages: 1 } },
    'POST /stores/{storeId}/operations/customers': { customer: { id: 'cust_1', storeId: 'store_alder', name: 'John Doe', email: 'johndoe@example.com', group: 'vip' } },
    'PATCH /stores/{storeId}/operations/customers/{customerId}': { customer: { id: 'cust_1', name: 'John Doe', email: 'johndoe@example.com', group: 'wholesale' } },
    'GET /stores/{storeId}/operations/customers/{customerId}/export': { exportedAt: '2026-12-17T00:00:00.000Z', dataSubject: { id: 'cust_1', name: 'John Doe', email: 'johndoe@example.com' }, orders: [], supportTickets: [] },
    'POST /stores/{storeId}/operations/support/{ticketId}/reply': { ticket: { id: 'ticket_1', status: 'replied', replies: [{ body: 'Replacement shipped.', at: '2026-12-17T00:00:00.000Z' }] } },
    'GET /stores/{storeId}/operations/b2b-subscriptions': { companies: [], quotes: [], subscriptions: [] },
    'POST /stores/{storeId}/operations/b2b/quotes/{quoteId}/convert': { quote: { id: 'q_1', status: 'converted' }, order: { id: 'ord_b2b_1', orderNumber: 'B2B-1001', total: 45000 } },
    'PATCH /stores/{storeId}/operations/subscriptions/{subId}': { subscription: { id: 'sub_1', status: 'paused' } },
    'GET /stores/{storeId}/growth/analytics': { totalRevenue: 0, netRevenue: 0, refundedTotal: 0, orderCount: 0, averageOrderValue: 0, taxCollected: 0, discountGiven: 0, uniqueCustomers: 0, returningCustomers: 0, repeatPurchaseRate: 0, lowStockCount: 0, salesByChannel: {}, salesByCategory: [], topProducts: [], dailyTrend: [] },
    'GET /stores/{storeId}/growth/theme': { themeConfig: { storeId: 'store_alder', themeId: 'minimal-luxury', uiLibrary: 'shadcn', primaryColor: '#0f172a', accentColor: '#2563eb' } },
    'PATCH /stores/{storeId}/growth/theme': { themeConfig: { storeId: 'store_alder', themeId: 'minimal-luxury', uiLibrary: 'shadcn', primaryColor: '#2563eb' } },
    'POST /stores/{storeId}/growth/theme/switch': { themeConfig: { storeId: 'store_alder', themeId: 'jaipur-heritage', uiLibrary: 'antd' }, snapshotId: 'snap_1' },
    'POST /stores/{storeId}/growth/theme/restore': { themeConfig: { storeId: 'store_alder', themeId: 'minimal-luxury', uiLibrary: 'shadcn' } },
    'GET /stores/{storeId}/growth/marketing': { discounts: [], giftCards: [], cmsPages: [] },
    'POST /stores/{storeId}/growth/discounts': { discount: { id: 'disc_1', code: 'FESTIVE15', type: 'percent', value: 15, active: true } },
    'PATCH /stores/{storeId}/growth/discounts/{discountId}': { discount: { id: 'disc_1', code: 'FESTIVE15', active: false } },
    'POST /stores/{storeId}/growth/gift-cards': { giftCard: { id: 'gc_1', code: 'GIFT-2026-ABCD', balance: 2500, currency: 'INR' } },
    'POST /stores/{storeId}/growth/cms': { page: { id: 'page_1', title: 'About Us', slug: 'about-us', published: true } },
    'GET /stores/{storeId}/growth/integrations': { paymentGateways: [], shippingZones: [], taxRules: [], salesChannels: [], apiKeys: [], webhooks: [], automationRules: [], automationLogs: [], currencies: [], vaultEnabled: false, gatewayGuides: {} },
    'PATCH /stores/{storeId}/growth/payments/{gatewayId}': { gateway: { id: 'gw_1', provider: 'phonepe', enabled: true, mode: 'sandbox' } },
    'POST /stores/{storeId}/growth/shipping-zones': { zone: { id: 'zone_1', name: 'India Domestic', countries: ['IN'], flatRate: 99 } },
    'POST /stores/{storeId}/growth/tax-rules': { taxRule: { id: 'tax_1', country: 'IN', ratePercent: 18, name: 'GST 18%' } },
    'PATCH /stores/{storeId}/growth/tax-rules/{taxId}': { taxRule: { id: 'tax_1', ratePercent: 12, name: 'GST 12%' } },
    'POST /stores/{storeId}/growth/api-keys': { apiKey: { id: 'key_1', name: 'Storefront Key', scopes: ['catalog:read'], prefix: 'sv_live_' }, plainKeyOnce: 'sv_live_demo_key_once' },
    'POST /stores/{storeId}/growth/webhooks': { webhook: { id: 'wh_1', url: 'https://hooks.example.com/storevize', events: ['order.created', 'order.paid'], active: true } },
    'POST /stores/{storeId}/growth/automations': { rule: { id: 'rule_1', name: 'High-Value Order Alert', trigger: 'order.created', active: true } },
    'POST /stores/{storeId}/growth/currencies': { currency: { code: 'EUR', symbol: '€', rate: 0.011, enabled: true } },
    'PATCH /stores/{storeId}/growth/currencies/{code}': { currency: { code: 'INR', symbol: '₹', rate: 1, enabled: true } },
    'GET /stores/{storeId}/connectors': { vaultEnabled: false, connectors: [], summary: { total: 22, enabled: 0 }, listings: [], shipments: [], manifests: [], codRemittances: [], syncLogs: [], settlements: [], warehouses: [], shippableOrders: [] },
    'PATCH /stores/{storeId}/connectors/{provider}': { connector: { provider: 'amazon', enabled: true, mode: 'sandbox' } },
    'PUT /stores/{storeId}/connectors/marketplaces/{provider}/mappings': { mapping: { provider: 'amazon', productId: 'prod_lamp_01', externalSku: 'AMZ-LAMP-01' } },
    'POST /stores/{storeId}/connectors/marketplaces/{provider}/pull-orders': { importedCount: 2, skippedCount: 0, orders: [] },
    'POST /stores/{storeId}/connectors/logistics/shipments': { shipment: { id: 'shp_1', provider: 'delhivery', awb: 'DEL902310023', status: 'booked', labelUrl: 'https://labels.example.com/DEL902310023.pdf' } },
    'POST /stores/{storeId}/connectors/logistics/shipments/{shipmentId}/schedule-pickup': { shipment: { id: 'shp_1', status: 'pickup_scheduled', pickupDate: '2026-12-18' } },
    'POST /stores/{storeId}/connectors/logistics/shipments/{shipmentId}/track': { shipment: { id: 'shp_1', awb: 'DEL902310023', status: 'in_transit', checkpoints: [] } },
    'POST /stores/{storeId}/connectors/logistics/shipments/{shipmentId}/ndr': { shipment: { id: 'shp_1', ndrAction: 'reattempt', status: 'in_transit' } },
    'POST /stores/{storeId}/connectors/logistics/shipments/{shipmentId}/cancel': { shipment: { id: 'shp_1', status: 'cancelled' } },
    'POST /stores/{storeId}/connectors/logistics/manifests': { manifest: { id: 'man_1', provider: 'delhivery', shipmentCount: 1 } },
    'POST /stores/{storeId}/connectors/logistics/cod/{remittanceId}/settle': { remittance: { id: 'cod_1', status: 'settled', amount: 4500 } },
    'POST /stores/{storeId}/connectors/webhooks/simulate': { accepted: true, duplicate: false, eventId: 'evt_sim_1' },
    'GET /storefront': { stores: [{ id: 'store_alder', name: 'Alder & Loom', slug: 'alder-loom', defaultCurrency: 'INR', activeThemeId: 'minimal-luxury' }] },
    'GET /storefront/{slug}': { store: { id: 'store_alder', name: 'Alder & Loom', slug: 'alder-loom', defaultCurrency: 'INR' }, themeConfig: { themeId: 'minimal-luxury', uiLibrary: 'shadcn' }, categories: [], products: [], reviews: [], cmsPages: [], shippingZones: [], paymentGateways: [], currencies: [] },
    'POST /storefront/{slug}/checkout': { order: { id: 'ord_9182', orderNumber: 'SV-1001', customerName: 'John Doe', customerEmail: 'johndoe@example.com', status: 'pending', paymentStatus: 'pending', currency: 'INR', total: 4500 } },
    'POST /storefront/{slug}/payments/initiate': { session: { provider: 'phonepe', orderId: 'ord_9182', merchantTransactionId: 'TXN_9182', redirectUrl: 'https://mercury-uat.phonepe.com/transact/demo' } },
    'POST /storefront/{slug}/payments/verify': { order: { id: 'ord_9182', orderNumber: 'SV-1001', paymentStatus: 'paid', status: 'confirmed' } },
    'GET /storefront/{slug}/customer-orders': { orders: [{ id: 'ord_9182', orderNumber: 'SV-1001', status: 'confirmed', total: 4500 }] },
    'POST /storefront/{slug}/reviews': { review: { id: 'rev_1', productId: 'prod_lamp_01', rating: 5, author: 'John Doe', comment: 'Great build quality.' } },
    'POST /storefront/{slug}/b2b-quote': { quote: { id: 'q_1', companyName: 'Doe Enterprises', status: 'submitted', items: [] } },
    'GET /storefront/{slug}/cart': { items: [], currency: 'INR' },
    'POST /storefront/{slug}/cart': { ok: true, count: 1 },
    'GET /storefront/{slug}/wishlist': { productIds: [] },
    'POST /storefront/{slug}/wishlist': { ok: true, productIds: [] },
    'GET /storefront/{slug}/products/search': { products: [], total: 0, currency: 'INR', exchangeRate: 1, facets: { categories: {}, inStockCount: 0, minPrice: 0, maxPrice: 0 } },
    'POST /storefront/{slug}/account/register': { token: 'shopper_tok', customer: { id: 'cust_1', email: 'aarav@example.com', name: 'Aarav Mehta' } },
    'POST /storefront/{slug}/account/login': { token: 'shopper_tok', customer: { id: 'cust_1', email: 'aarav@example.com', name: 'Aarav Mehta' } },
    'GET /storefront/{slug}/account/me': { customer: { id: 'cust_1', name: 'Aarav Mehta' }, orders: [], returns: [], subscriptions: [] },
    'PUT /storefront/{slug}/account/addresses': { customer: { id: 'cust_1', addresses: [] } },
    'POST /storefront/{slug}/account/returns': { returnRequest: { id: 'rma_1', status: 'requested' } },
    'PATCH /auth/currencies': { currencies: [{ code: 'INR', rateFromBase: 83.5 }] },
    'GET /storefront/resolve-host': { resolved: false, host: 'localhost' },
    'GET /stores/{storeId}/domains': { domains: [], storeSlug: 'alder-loom', defaultStorefrontUrl: 'http://localhost:3100/s/alder-loom', primaryDomain: null, edgeConfig: {}, sandboxVerificationAllowed: false, registrarGuides: {} },
    'POST /stores/{storeId}/domains': { domain: { id: 'dom_1', hostname: 'shop.mybrand.com', verified: false, txtRecord: '_storevize-verify.shop.mybrand.com' } },
    'POST /stores/{storeId}/domains/{domainId}/verify': { domain: { id: 'dom_1', hostname: 'shop.mybrand.com', verified: true, sslStatus: 'active' } },
    'PATCH /stores/{storeId}/domains/{domainId}': { domain: { id: 'dom_1', hostname: 'shop.mybrand.com', isPrimary: true, forceHttps: true } },
    'DELETE /stores/{storeId}/domains/{domainId}': { deleted: true, domainId: 'dom_1' },
    'POST /stores/{storeId}/domains/{domainId}/dns-records': { record: { id: 'dns_1', type: 'CNAME', name: 'www', value: 'shop.mybrand.com', ttl: 3600 } },
    'PATCH /stores/{storeId}/domains/{domainId}/dns-records/{recordId}': { record: { id: 'dns_1', type: 'CNAME', name: 'www', ttl: 600 } },
    'DELETE /stores/{storeId}/domains/{domainId}/dns-records/{recordId}': { deleted: true, recordId: 'dns_1' },
  };

  for (const [p, methods] of Object.entries(spec.paths)) {
    for (const [m, op] of Object.entries(methods as Record<string, any>)) {
      const ex = LIVE_RESPONSE_EXAMPLES[m.toUpperCase() + ' ' + p];
      if (!ex) continue;
      const ok = op.responses?.['200'] || op.responses?.['201'];
      const json = ok?.content?.['application/json'];
      if (json && json.example === undefined) {
        json.example = ex;
      }
    }
  }

  return spec;
}
