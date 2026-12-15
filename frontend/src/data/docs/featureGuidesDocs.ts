import type { DocChapter } from './types';

export const FEATURE_GUIDE_CHAPTERS: DocChapter[] = [
  {
    id: 'accounts-rbac',
    categoryId: 'storefront-catalog',
    chapterNumber: '06',
    title: 'Multi-Store Accounts, Onboarding & RBAC',
    summary:
      'Create isolated multi-tenant organizations, launch multiple regional storefronts under one login, and enforce role-based access control across staff and super-admins.',
    readMinutes: 5,
    audience: 'Store Owners & Team Admins',
    keywords: ['multi-store', 'multi-tenant', 'onboarding', 'rbac', 'roles', 'team', 'permissions', 'platform admin'],
    quickAction: { label: 'Open Settings & Team', target: { type: 'admin', section: 'settings' } },
    subsections: [
      {
        id: 'multi-store-management',
        title: 'Multi-Store & Multi-Tenant Architecture',
        paragraphs: [
          'Every merchant organization operates inside its own isolated tenant boundary (tenantId) enforced by both API authorization guards and PostgreSQL Row-Level Security. Within one organization, you can manage multiple independent storefronts — each with its own currency, domain slug, catalog, tax rules, payment gateways, and theme.',
        ],
        example: {
          title: 'Example: Running an India D2C Store & a Global Wholesale Store',
          scenario: 'A lighting brand wants an INR ₹ retail storefront for Indian buyers and a USD $ store for North American interior designers under one login.',
          walkthrough: [
            'Sign in to the Merchant Control Panel and open the My Store selector in the dark sidebar.',
            'Click the + icon to launch the Store Creation Onboarding Wizard.',
            'Configure Store Name ("Alder India"), Slug ("alder-india"), Default Currency ("INR"), and select the "Jaipur Heritage" theme.',
            'Switch between "Alder & Loom (USD)" and "Alder India (INR)" instantly from the sidebar dropdown with zero re-authentication.',
          ],
          outcome: 'Both stores share one merchant login while maintaining independent catalogs, INR/USD accounting, GST/Sales Tax rules, and distinct visual storefronts.',
        },
      },
      {
        id: 'rbac-matrix',
        title: 'Role-Based Access Control (RBAC)',
        paragraphs: [
          'Invite team members under Control Panel → Settings & Team and assign least-privilege store roles:',
        ],
        table: {
          caption: 'Store & Platform Permission Matrix',
          headers: ['Role', 'Scope', 'Allowed Capabilities'],
          rows: [
            ['owner', 'Store', 'Full control including payments, API keys, webhooks, team invitations, and store settings.'],
            ['admin', 'Store', 'Manage catalog, orders, themes, connectors, settings, and invite staff members.'],
            ['manager', 'Store', 'Operate catalog, orders, inventory, suppliers, marketing, and marketplace syncs.'],
            ['staff', 'Store', 'Process order fulfillment, update inventory, and reply to Customer Inbox threads.'],
            ['pos_cashier', 'Store', 'Open/close Point of Sale (POS) register sessions and process walk-in checkout.'],
            ['super_admin', 'Platform', 'Platform Admin Console access (alongside standard merchant role) for tenant oversight & feature flags.'],
          ],
        },
      },
    ],
  },
  {
    id: 'catalog-products',
    categoryId: 'storefront-catalog',
    chapterNumber: '07',
    title: 'Catalog, Variants, Custom Options & Volume Tiers',
    summary:
      'Sell physical goods, digital downloads, services, multi-SKU bundles, and subscriptions with flexible variants, custom option price modifiers, volume discounts, and CSV import/export.',
    readMinutes: 7,
    audience: 'Merchandisers & Catalog Managers',
    keywords: ['catalog', 'products', 'variants', 'options', 'modifiers', 'bundles', 'digital', 'volume pricing', 'csv', 'sku'],
    quickAction: { label: 'Open Catalog & Products', target: { type: 'admin', section: 'catalog' } },
    subsections: [
      {
        id: 'product-types',
        title: 'Supported Product Types & Flexible Attributes',
        paragraphs: [
          'StoreVize goes far beyond simple flat products. Every catalog item supports rich descriptions, SEO meta title/description, compare-at pricing, tags, barcodes, weight/dimensions (used by courier volumetric calculators), and six specialized product models:',
        ],
        bullets: [
          'Physical Products: Tracked across multiple warehouses with variant SKUs and shipping dimensions.',
          'Digital & Downloadable Products: Instant digital goods or downloadable file/license delivery with zero shipping charge.',
          'Services & Bookings: Custom appointment or installation add-ons with configurable lead times.',
          'Product Bundles: Combine multiple child SKUs; StoreVize automatically calculates bundle stock from the lowest component ATP.',
          'Subscriptions: Recurring weekly, monthly, quarterly, or annual replenishment products.',
        ],
      },
      {
        id: 'options-and-tiers',
        title: 'Variants, Custom Option Modifiers & Volume Tier Pricing',
        paragraphs: [
          'Use Variants for inventory-tracked combinations (Size × Color) and Custom Options for made-to-order customizations (dropdowns, radio buttons, checkboxes, text engraving, or gift wrap) that add fixed or percentage price deltas at checkout. Pair with Volume Tiers to reward bulk and B2B buyers automatically.',
        ],
        example: {
          title: 'Worked Example: Custom Engraved Brass Lamp with Bulk Discounts',
          scenario: 'A boutique sells a Travertine Lamp with finish variants, optional custom engraving, and wholesale quantity tiers.',
          walkthrough: [
            'Set Base Price to ₹4,500 and add Variant "Brushed Brass / Large" at ₹5,000 (SKU: LAMP-BRASS-L).',
            'Add Custom Option "Monogram Engraving" (type: text input, max 24 chars, price modifier: +₹350).',
            'Add Volume Tiers: 5–9 units → 8% discount; 10+ units → 15% discount.',
            'When a corporate buyer orders 10 engraved units, StoreVize applies the 15% tier discount to the variant (₹5,000 × 0.85 = ₹4,250) plus the engraving modifier (+₹350) = ₹4,600/unit.',
          ],
          outcome: 'Total line subtotal is ₹46,000 with exact engraving text attached to the order and fulfillment slip.',
          payload: {
            title: 'Sample Product Payload (POST /api/v1/stores/:storeId/catalog/products)',
            language: 'json',
            code: `{
  "title": "Travertine & Brass Architectural Lamp",
  "type": "physical",
  "price": 4500,
  "sku": "LAMP-BASE",
  "options": [
    {
      "id": "opt-engrave",
      "name": "Monogram Engraving",
      "type": "text",
      "required": false,
      "priceDelta": 350
    }
  ],
  "volumeTiers": [
    { "minQty": 5, "discountPercent": 8 },
    { "minQty": 10, "discountPercent": 15 }
  ]
}`,
          },
        },
      },
      {
        id: 'csv-catalog',
        title: 'Formula-Safe Bulk CSV Import & Export',
        paragraphs: [
          'Export your entire catalog for spreadsheet auditing or import new products in bulk. StoreVize automatically sanitizes cell values beginning with =, +, -, or @ to neutralize spreadsheet CSV formula-injection attacks.',
        ],
      },
    ],
  },
  {
    id: 'themes-instant-site',
    categoryId: 'storefront-catalog',
    chapterNumber: '08',
    title: '100 Storefront Themes & Instant Site Builder',
    summary:
      'Switch between 100 distinct WCAG AA-verified storefront themes (Traditional, Aesthetic, Modern, Indic, Continental & Automotive) across 16 hero layouts and 12 card styles, with full visual controls and dedicated storefront port (:3100).',
    readMinutes: 6,
    audience: 'Store Designers & Merchants',
    keywords: ['themes', '100+ themes', 'instant site', 'page builder', 'automobile', 'automotive', 'indian heritage', 'continental', 'layout', 'wcag'],
    quickAction: { label: 'Open Website (Instant Site)', target: { type: 'admin', section: 'themes' } },
    subsections: [
      {
        id: 'theme-architecture',
        title: '100 Curated Themes Across Every Industry',
        paragraphs: [
          'Every StoreVize theme defines its own typography pairing, color palette, hero layout (16 architectural variations), and product card system (12 distinct card designs). Themes are strictly decoupled from your database records: switching themes preserves 100% of products, orders, SEO URLs, and customer accounts while automatically purging storefront caches and issuing fresh ETags.',
        ],
        table: {
          caption: 'Theme Library Coverage Highlights',
          headers: ['Collection', 'Examples', 'Design Characteristics'],
          rows: [
            ['Flagship & Luxury', 'Minimal Luxury, Jaipur Heritage, Maison Atelier', 'Editorial serifs, framed arch/gallery heroes, high-whitespace luxury grids.'],
            ['Fashion & Lifestyle', 'Modern Fashion, Botanical Stone, Nordic Craft', 'Asymmetric 3:4 portrait lookbooks, quick-size selectors, warm editorial rhythm.'],
            ['Tech & High-Velocity Retail', 'Electronics & Tech, General Commerce, HyperMart', 'Dense spec comparison cards, ratings, compare-at badges, fast quick-add.'],
            ['Automobile & Accessories (10)', 'VoltDrive EV, Apex Carbon, TrailRig 4x4, AutoParts Direct, Obsidian Gloss, Redline Moto (+ Torque Garage)', 'High-contrast performance layouts, fitment/spec callouts, bold dark & metallic palettes.'],
          ],
        },
      },
      {
        id: 'visual-builder',
        title: 'Visual Page Section Builder, Rollback & Live Preview',
        paragraphs: [
          'Inside Control Panel → Website (Instant Site), customize your storefront without writing code, or restore a previous theme snapshot at any time via POST /api/v1/stores/:storeId/growth/theme/restore:',
        ],
        steps: [
          {
            title: 'Filter & preview any of the 100+ themes (sorted A–Z) & 9 UI Component Libraries',
            detail: 'Filter alphabetically sorted themes by industry, hero layout, or color mood, then switch the UI Component Library tab between Ant Design 5.24, Bootstrap 5.3, Chakra UI 3.15, DaisyUI 5.0, StoreVize Native, HeroUI 2.7, Mantine 7.17, Material UI 6.4 (M3), or shadcn/ui so every storefront button, card, input, drawer, and modal renders in your chosen design system.',
          },
          {
            title: 'Customize colors, typography, layout placement & page sections',
            detail: 'Configure all 5 palette colors (primary, accent, background, surface, text), heading/body fonts, container width, header logo/visibility, footer style, and drag-and-drop page sections with per-section alignment, image placement, padding, and color overrides.',
          },
          {
            title: 'Publish & open on dedicated storefront port (:3100)',
            detail: 'Click Publish Changes — the storefront API cache invalidates immediately, and View Storefront opens your live store in a new tab at port 3100 (or your verified custom domain).',
          },
        ],
        example: {
          title: 'Example: Launching an Auto Accessories Store in 3 Minutes',
          scenario: 'An automotive aftermarket retailer wants a bold dark motorsport storefront in INR ₹.',
          walkthrough: [
            'Open Website (Instant Site) and search "Auto" or "EV" to reveal the dedicated automotive themes (VoltDrive EV, Apex Carbon, TrailRig 4x4, AutoParts Direct, Torque Garage).',
            'Select "Apex Carbon" or "VoltDrive EV" and click Apply Theme.',
            'Update the Announcement Bar to "Pan-India Express Dispatch · PhonePe & Paytm UPI Accepted".',
            'Click View Storefront in the top bar to inspect live desktop and mobile responsiveness.',
          ],
          outcome: 'A production automotive storefront live with WCAG AA contrast, INR ₹ pricing, and instant cart drawer.',
        },
      },
    ],
  },
  {
    id: 'checkout-tax-shipping',
    categoryId: 'payments-orders',
    chapterNumber: '09',
    title: 'Cart, Checkout, INR / GST Tax & Shipping Zones',
    summary:
      'Configure multi-currency INR ₹ & global pricing, Indian GST / VAT tax rules, regional shipping zones, coupons, gift cards, and concurrency-safe idempotent checkout.',
    readMinutes: 6,
    audience: 'Merchants & Finance Teams',
    keywords: ['checkout', 'cart', 'inr', 'rupee', 'gst', 'tax', 'shipping', 'coupons', 'gift cards', 'idempotency'],
    quickAction: { label: 'Configure Checkout & Taxes', target: { type: 'admin', section: 'integrations' } },
    subsections: [
      {
        id: 'multi-currency-gst',
        title: 'INR (₹) Support, Global Currencies & Tax Engine',
        paragraphs: [
          'StoreVize ships with 5 pre-configured currencies — INR (₹ with Indian numbering ₹1,24,500.00), USD ($), EUR (€), GBP (£), and JPY (¥) — and lets merchants add any custom currency or adjust exchange rates via Control Panel or POST /api/v1/stores/:storeId/growth/currencies. Configure region-aware tax rules under Settings & Team (such as 18% India GST, 12% Apparel GST, 5% Essentials GST, or EU VAT) and shipping zones (flat rate, weight-based, or free shipping above a cart threshold).',
        ],
        example: {
          title: 'Worked Example: Complete India INR ₹ Checkout Math',
          scenario: 'A shopper in Bengaluru buys ₹10,000 of home goods, applies coupon FESTIVE10, and redeems a ₹500 gift card.',
          walkthrough: [
            'Cart Subtotal: ₹10,000.00',
            'Coupon FESTIVE10 (10% off): -₹1,000.00 → Taxable Subtotal: ₹9,000.00',
            'Shipping (Pan-India Express — free above ₹5,000): ₹0.00',
            'India GST (18% on ₹9,000.00): +₹1,620.00',
            'Gift Card Balance Applied: -₹500.00',
          ],
          outcome: 'Final Payable Total = ₹10,120.00. Stock is reserved atomically and duplicate retries with the same Idempotency-Key safely return the original order.',
        },
      },
      {
        id: 'idempotent-checkout',
        title: 'Oversell Protection & Idempotency',
        paragraphs: [
          'Every checkout executes inside a serialized database transaction checking Available-to-Promise (ATP) stock. Even if 12 buyers click Pay simultaneously for the last 3 units in stock, exactly 3 orders succeed and 9 receive a clean 409 Conflict out-of-stock response — zero overselling. Supplying an Idempotency-Key HTTP header guarantees network retries never create duplicate orders or charges.',
        ],
      },
    ],
  },
  {
    id: 'payments-gateways',
    categoryId: 'payments-orders',
    chapterNumber: '10',
    title: 'Payment Gateways: PhonePe, Paytm, Razorpay, Stripe & PayPal',
    summary:
      'Step-by-step activation and security guide for PhonePe (X-VERIFY), Paytm (HMAC-SHA256), Razorpay, Stripe, PayPal, and Cash on Delivery (COD).',
    readMinutes: 8,
    audience: 'Merchants & Backend Engineers',
    keywords: ['payment', 'phonepe', 'paytm', 'razorpay', 'stripe', 'paypal', 'cod', 'upi', 'x-verify', 'checksum', 'webhook'],
    quickAction: { label: 'Open Payment, API & Flows', target: { type: 'admin', section: 'integrations' } },
    subsections: [
      {
        id: 'enable-phonepe',
        title: 'How to Enable PhonePe Payment Gateway (India UPI, Cards & Wallets)',
        paragraphs: [
          'StoreVize includes native server-side PhonePe Standard Checkout integration with SHA-256 X-VERIFY signature generation, callback verification, and replay protection.',
        ],
        steps: [
          {
            title: 'Obtain PhonePe Merchant Credentials',
            detail: 'Sign in to the PhonePe Business Developer Dashboard to collect your Merchant ID, Salt Key, and Salt Index (start in UAT sandbox before switching to PROD).',
          },
          {
            title: 'Add server-side secrets to .env (or Cloud Secret Manager)',
            detail: 'Never expose Salt Key to the browser. Configure these environment variables on your backend container and restart it.',
            code: {
              title: '.env — PhonePe Configuration',
              language: 'env',
              code: `PHONEPE_MERCHANT_ID="PGTESTPAYUAT"
PHONEPE_SALT_KEY="your-phonepe-salt-key"
PHONEPE_SALT_INDEX="1"
PHONEPE_ENV="UAT"   # Change to "PROD" after PhonePe production approval`,
            },
          },
          {
            title: 'Enable PhonePe in Control Panel & verify server-side',
            detail: 'Open Control Panel → Payment, API & Flows → Payment Gateways and toggle PhonePe ON. Storefront checkout initiates via POST /api/v1/storefront/:slug/payments/initiate and validates server-side at POST /api/v1/storefront/:slug/payments/verify.',
          },
        ],
        callout: {
          tone: 'security',
          title: 'Cryptographic Server-Side Verification',
          body: 'StoreVize rejects forged or unsigned frontend payment confirmations. Orders transition to paid only after the backend validates SHA256(base64Payload + "/pg/v1/pay" + saltKey) + "###" + saltIndex and confirms the transaction ID has not been replayed.',
        },
      },
      {
        id: 'enable-paytm',
        title: 'How to Enable Paytm All-in-One Payment Gateway',
        paragraphs: [
          'Accept Paytm UPI, Paytm Wallet, Debit/Credit Cards, and NetBanking with server-side HMAC-SHA256 checksum verification.',
        ],
        steps: [
          {
            title: 'Collect Paytm MID & Merchant Key',
            detail: 'Log into dashboard.paytm.com → Developer Settings → API Keys to retrieve your Staging or Production MID and Merchant Key.',
          },
          {
            title: 'Configure backend environment variables',
            detail: 'Add Paytm variables to .env and restart the backend service.',
            code: {
              title: '.env — Paytm Configuration',
              language: 'env',
              code: `PAYTM_MID="your-paytm-mid"
PAYTM_MERCHANT_KEY="your-paytm-merchant-key"
PAYTM_WEBSITE="WEBSTAGING"   # Set to "DEFAULT" in production
PAYTM_ENV="STAGING"          # Set to "PRODUCTION" when going live`,
            },
          },
          {
            title: 'Activate Paytm in Payment Settings',
            detail: 'Toggle Paytm ON under Control Panel → Payment, API & Flows. Checkout automatically displays Paytm UPI & Wallet for INR stores and verifies HMAC-SHA256 checksums at POST /api/v1/storefront/:slug/payments/verify.',
          },
        ],
      },
      {
        id: 'enable-other-gateways',
        title: 'Enabling Razorpay, Stripe, PayPal & Cash on Delivery (COD)',
        paragraphs: [
          'StoreVize supports all major Indian and global payment rails side-by-side so multi-currency stores can show region-appropriate checkout options.',
        ],
        table: {
          caption: 'Payment Gateway Environment Variables & Capabilities',
          headers: ['Gateway', 'Required .env Variables', 'Supported Currencies & Verification'],
          rows: [
            ['PhonePe', 'PHONEPE_MERCHANT_ID, PHONEPE_SALT_KEY, PHONEPE_SALT_INDEX, PHONEPE_ENV', 'INR (UPI, Cards, Wallets) · X-VERIFY SHA-256 server-side verify'],
            ['Paytm', 'PAYTM_MID, PAYTM_MERCHANT_KEY, PAYTM_WEBSITE, PAYTM_ENV', 'INR (UPI, Wallet, NetBanking) · HMAC-SHA256 checksum verify'],
            ['Razorpay', 'RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET', 'INR & International · HMAC-SHA256 order signature'],
            ['Stripe', 'STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET', 'USD, EUR, GBP, INR & global · Server-side signature verify'],
            ['PayPal', 'PAYPAL_CLIENT_ID, PAYPAL_CLIENT_SECRET', 'Global currencies · Server-side capture verification'],
            ['Cash on Delivery', 'None (toggle in Control Panel)', 'Links directly to courier COD booking & COD Remittance UTR ledger'],
          ],
        },
      },
    ],
  },
  {
    id: 'orders-inventory-pos',
    categoryId: 'payments-orders',
    chapterNumber: '11',
    title: 'Orders, Multi-Warehouse Inventory, Suppliers & POS',
    summary:
      'Master the order lifecycle state machine, RMA returns & refunds, multi-warehouse ATP inventory, Supplier Purchase Orders, and unified in-person Point of Sale (POS).',
    readMinutes: 7,
    audience: 'Operations, Warehouse & Retail Staff',
    keywords: ['orders', 'fulfillment', 'returns', 'rma', 'refunds', 'inventory', 'warehouse', 'atp', 'suppliers', 'purchase orders', 'pos'],
    quickAction: { label: 'Open My Sales & Orders', target: { type: 'admin', section: 'orders' } },
    subsections: [
      {
        id: 'order-lifecycle',
        title: 'Order Lifecycle State Machine, Invoices & Returns (RMA)',
        paragraphs: [
          'StoreVize enforces a strict 7-state order lifecycle machine so fulfillment staff cannot accidentally skip steps or ship cancelled orders: pending → confirmed → processing → shipped → delivered (with valid branches to cancelled and refunded).',
        ],
        bullets: [
          'Order Invoices: Generate itemized tax/GST invoices with store registration details and line-item taxes.',
          'Returns (RMA): Approve or decline customer return requests with reason codes, optional automated inventory restocking, and full/partial refund recording.',
        ],
      },
      {
        id: 'inventory-suppliers',
        title: 'Multi-Warehouse ATP & Supplier Purchase Orders',
        paragraphs: [
          'Navigate to Control Panel → Inventory & Suppliers to manage stock across multiple physical locations (e.g., Mumbai West Hub, Bengaluru Hub, Portland Warehouse). Available-to-Promise (ATP = onHand - reserved) syncs across Storefront, POS, and all 12 Marketplaces.',
        ],
        example: {
          title: 'Example: Low-Stock Alert to Purchase Order Receiving',
          scenario: 'Ceramic Vessels drop to 4 units at Mumbai Hub (below the reorder threshold of 10).',
          walkthrough: [
            'The Dashboard displays a Low-Stock Alert card; click into Inventory & Suppliers.',
            'Select supplier "Jaipur Clay Works" and click Create Purchase Order for 50 units at ₹480/unit.',
            'When the shipment arrives at the warehouse, click Receive PO.',
          ],
          outcome: 'Mumbai Hub on-hand stock increments from 4 to 54 atomically and automatically clears the low-stock alert.',
        },
      },
      {
        id: 'pos-register',
        title: 'Point of Sale (POS) for Brick-and-Mortar & Pop-Ups',
        paragraphs: [
          'Navigate to Control Panel → Point of Sale (POS) to sell in person from any tablet or desktop browser.',
        ],
        steps: [
          {
            title: 'Open a POS Register Session',
            detail: 'Enter your opening cash drawer float (e.g., ₹5,000) and select the warehouse/store location fulfilling walk-in sales.',
          },
          {
            title: 'Scan barcodes or tap catalog items',
            detail: 'Add products to the walk-in basket, optionally attach an existing customer profile for loyalty history, and apply an in-store discount.',
          },
          {
            title: 'Collect tender & reconcile shift',
            detail: 'Complete checkout via Cash, Card, or UPI QR — live stock deducts immediately. At end of day, close the register session to record counted cash vs expected drawer total.',
          },
        ],
      },
    ],
  },
  {
    id: 'connectors-hub',
    categoryId: 'omnichannel-growth',
    chapterNumber: '12',
    title: '22 Marketplace & Logistics Connectors Hub',
    summary:
      'Connect 12 global & Indian marketplaces (Amazon, Flipkart, Myntra, Nykaa, IndiaMART, eBay, etc.) and 10 delivery aggregators/couriers (Shiprocket, Delhivery, Blue Dart, DHL, FedEx, India Post, etc.).',
    readMinutes: 9,
    audience: 'Omnichannel & Logistics Managers',
    keywords: ['connectors', 'amazon', 'flipkart', 'snapdeal', 'myntra', 'nykaa', 'indiamart', 'ebay', 'meesho', 'jiomart', 'walmart', 'etsy', 'shiprocket', 'delhivery', 'dhl', 'bluedart', 'fedex', 'xpressbees', 'shadowfax', 'india post', 'dtdc', 'ecom express', 'awb', 'ndr', 'cod'],
    quickAction: { label: 'Open Marketplaces & Logistics', target: { type: 'admin', section: 'connectors' } },
    subsections: [
      {
        id: 'marketplaces-12',
        title: '12 Native E-Commerce Marketplace Connectors',
        paragraphs: [
          'Every marketplace connector supports instant Sandbox testing (zero API keys required) and one-click Live production switching once you configure server-side credentials in .env.',
        ],
        table: {
          caption: '12 Baked-In Marketplace Integrations',
          headers: ['Marketplace', 'Region', 'Key Supported Workflows'],
          rows: [
            ['Amazon Seller Central (SP-API)', 'India & Global', 'LWA OAuth2, ASIN SKU mapping, JSON_LISTINGS_FEED catalog push, FBA/Easy Ship/MFN stock sync, order pull.'],
            ['Flipkart Seller Hub v3', 'India', 'FSN listing push, Flipkart Assured (FBF) & Seller Flex inventory sync, SLA order import, 1% TCS settlement.'],
            ['Snapdeal (SD+)', 'India', 'SUPC catalog & price push, inventory buffer sync, order import & dispatch.'],
            ['Myntra Partner Portal (PPMP)', 'India', 'Size-grid fashion listings, Omni inventory sync, marketplace order pull.'],
            ['Nykaa & Nykaa Fashion', 'India', 'Beauty/apparel SKU catalog sync, batch/stock updates, order pull & payout reconciliation.'],
            ['IndiaMART (B2B CRM)', 'India', 'B2B BuyLead pull into StoreVize pipeline, catalog push & wholesale inquiry conversion.'],
            ['Meesho & JioMart', 'India', 'Zero-commission supplier catalog push, pincode inventory sync, order pull & COD reconciliation.'],
            ['eBay, Walmart & Etsy', 'Global', 'International catalog feeds, multi-currency markup pricing, stock sync, and order import.'],
          ],
        },
        example: {
          title: 'Worked Example: Syncing Inventory & Importing Orders from Flipkart & Amazon',
          scenario: 'You want to sell across Amazon & Flipkart while reserving 2 units exclusively for your own Instant Site and adding a 5% marketplace price markup.',
          walkthrough: [
            'Open Control Panel → Marketplaces & Logistics → Marketplaces (12) tab.',
            'Click Configure on Amazon Seller Central (or Flipkart), set Inventory Buffer = 2, Price Markup = 5%, and Fulfillment Model = Easy Ship / FBF.',
            'Click Push Catalog to map and publish SKUs, Sync Stock to push (ATP - 2) stock counts, and Pull Order to import buyer orders idempotently.',
            'Review Marketplace GMV & Net Payout (after marketplace commission and 1% Indian TCS) in the summary bar or click CSV Feed to download a formula-safe feed.',
          ],
          outcome: 'Unified multi-channel selling without double-selling inventory, complete with net settlement visibility.',
        },
      },
      {
        id: 'logistics-10',
        title: '10 Native Delivery Aggregators & Courier Connectors',
        paragraphs: [
          'Compare real-time shipping rates across Shiprocket (aggregator), Delhivery, DHL Express, Blue Dart, FedEx, Xpressbees, Shadowfax, India Post, DTDC, and Ecom Express — then book AWBs, generate handover manifests, manage NDR/RTO, and reconcile COD remittances from one screen.',
        ],
        steps: [
          {
            title: 'Compare multi-carrier rates (Rate & Book AWB tab)',
            detail: 'Enter Origin Pincode (e.g., 400001), Destination Pincode (e.g., 110001), dead weight (1.2 kg), dimensions (30×20×15 cm), and Prepaid/COD mode. StoreVize computes volumetric weight ((L×W×H)/5000), zone (Local/Regional/Metro/National/Remote), and returns side-by-side courier quotes with ETAs.',
          },
          {
            title: 'Idempotent AWB booking, pickups & manifests',
            detail: 'Click Book AWB on your preferred carrier to generate a provider-formatted AWB and shipping label. Schedule pickups and group booked shipments into a Handover Manifest.',
          },
          {
            title: 'Track milestones, resolve NDR/RTO & reconcile COD UTRs',
            detail: 'Switch to Shipments and NDR & COD Ledger to track live status (Manifested → Picked Up → In Transit → Out for Delivery → Delivered), request NDR re-attempts or RTO returns, and verify settled COD UTR payouts.',
          },
        ],
        codeBlocks: [
          {
            title: 'Inbound Courier & Marketplace Webhook Endpoint (HMAC-SHA256 Signed)',
            language: 'bash',
            code: `# Configure your courier/marketplace portal to POST signed events to:
POST https://yourdomain.com/api/v1/webhooks/connectors/alder-loom/delhivery

# Required verification header (validated with CONNECTOR_WEBHOOK_SECRET):
#   X-StoreVize-Signature: <hex HMAC-SHA256 of "\${storeSlug}:\${provider}:\${rawJsonBody}">
# Include a unique "eventId" field in the JSON body for replay deduplication.`,
          },
        ],
      },
    ],
  },
  {
    id: 'b2b-growth-gdpr',
    categoryId: 'omnichannel-growth',
    chapterNumber: '13',
    title: 'B2B Wholesale, Subscriptions, CMS, AI Assist & GDPR',
    summary:
      'Run B2B wholesale accounts with credit limits and Net terms, recurring subscriptions, promotional campaigns, CMS pages, optional Gemini AI copy assist, automation workflows, and GDPR export/erasure.',
    readMinutes: 6,
    audience: 'Growth, Sales & Compliance Teams',
    keywords: ['b2b', 'wholesale', 'net-30', 'subscriptions', 'marketing', 'cms', 'ai assist', 'gemini', 'coupons', 'gift cards', 'automations', 'gdpr', 'inbox'],
    quickAction: { label: 'Open B2B & Subscriptions', target: { type: 'admin', section: 'b2b' } },
    subsections: [
      {
        id: 'b2b-subscriptions',
        title: 'B2B Wholesale Portal & Recurring Subscriptions',
        paragraphs: [
          'Under Control Panel → B2B & Subscriptions, onboard wholesale buyers with company profiles, GSTIN/Tax IDs, approved credit limits (e.g., ₹5,00,000), payment terms (Net-15, Net-30, Net-60), quote-to-order conversion, and dedicated wholesale price lists. In the Subscriptions tab, manage active recurring buyer plans with pause, resume, skip-cycle, and cancellation controls.',
        ],
      },
      {
        id: 'marketing-automations',
        title: 'Coupons, Gift Cards, CMS Pages, AI Assist & Automation Flows',
        paragraphs: [
          'Create percentage, fixed-amount, or free-shipping discount codes, issue digital gift cards, and publish custom storefront CMS pages (About, Care Guides, Policies) under Marketing & Gift Cards. When GEMINI_API_KEY is configured server-side, merchants can also invoke AI-assisted product & marketing copy via POST /api/v1/stores/:storeId/growth/ai-assist. Automate repetitive operations under Payment, API & Flows → Automations.',
        ],
        example: {
          title: 'Example: Automated VIP Tagging & Fulfillment Alert Rule',
          scenario: 'Whenever an order totals ₹10,000 or more, tag the customer as VIP and notify your warehouse Slack/webhook endpoint.',
          walkthrough: [
            'Navigate to Payment, API & Flows → Automations and click Create Automation Rule.',
            'Set Trigger = order.created, Condition = order.total >= 10000.',
            'Add Actions: Tag Customer ("VIP") + Dispatch Signed Outbound Webhook.',
          ],
          outcome: 'Every high-value order automatically triggers VIP workflows asynchronously through the background worker with exponential-backoff retries.',
        },
      },
      {
        id: 'gdpr-privacy',
        title: 'Customer Inbox & GDPR Data Protection',
        paragraphs: [
          'Manage customer conversations inside Customers & Inbox. For GDPR / DPDP privacy compliance, use the built-in one-click Customer Data Export (GET /api/v1/stores/:storeId/operations/customers/:customerId/export) and Right-to-Erasure anonymization (DELETE /api/v1/stores/:storeId/operations/customers/:customerId/erase), scrubbing PII while preserving financial accounting ledger integrity.',
        ],
      },
    ],
  },
  {
    id: 'api-security-ops',
    categoryId: 'developers-ops',
    chapterNumber: '14',
    title: 'Headless API, Security, Monitoring & Swapping Databases',
    summary:
      'Integrate headless storefronts via OpenAPI 3.1, monitor Prometheus metrics and Kubernetes/ECS health probes, automate PostgreSQL backups, and swap databases via BaseRepository.',
    readMinutes: 8,
    audience: 'Backend Engineers & SREs',
    keywords: ['api', 'openapi', 'rest', 'webhooks', 'ssrf', 'prometheus', 'metrics', 'health', 'backup', 'restore', 'base repository', 'database'],
    quickAction: { label: 'Inspect OpenAPI 3.1 Spec', target: { type: 'openapi' } },
    subsections: [
      {
        id: 'headless-api',
        title: 'Headless REST API & OpenAPI 3.1 Specification',
        paragraphs: [
          'Every capability in StoreVize’s UI is powered by versioned REST endpoints under /api/v1. Open the self-hosted interactive Swagger UI at GET /api/docs (or /api/v1/docs) to browse all 8 endpoint groups, inspect example request & response schemas, authenticate with a Bearer token, and test live calls right from your browser. Fetch the raw OpenAPI 3.1 JSON schema at GET /api/v1/platform/openapi to generate TypeScript, Go, Python, or mobile SDK clients.',
        ],
        codeBlocks: [
          {
            title: 'cURL — Authenticate, Fetch Storefront with ETag & Query Products',
            language: 'bash',
            code: `# 1. Sign in and obtain HMAC-SHA256 Bearer token (demo account: maya@alderandloom.com / kestrel-demo-pass)
TOKEN=$(curl -s -X POST http://localhost:3000/api/v1/auth/login \\
  -H "Content-Type: application/json" \\
  -d '{"email":"maya@alderandloom.com","password":"kestrel-demo-pass"}' | jq -r .token)

# 2. Fetch public storefront (returns X-Cache & ETag headers)
curl -i http://localhost:3000/api/v1/storefront/alder-loom

# 3. Query authenticated catalog products
curl -H "Authorization: Bearer \${TOKEN}" \\
  http://localhost:3000/api/v1/stores/store_alder/catalog/products`,
          },
        ],
      },
      {
        id: 'observability-health',
        title: 'Observability, Health Probes & Security Hardening',
        paragraphs: [
          'StoreVize ships production SRE primitives out of the box:',
        ],
        table: {
          caption: 'Operational, Swagger UI & Observability Endpoints',
          headers: ['Endpoint', 'Purpose', 'Target Use'],
          rows: [
            ['GET /api/docs', 'Self-hosted Interactive Swagger UI (also at /api/v1/docs)', 'Interactive API explorer with Try-It-Out & schemas'],
            ['GET /api/v1/platform/openapi', 'Live OpenAPI 3.1 JSON schema (60+ paths, 8 groups)', 'Swagger UI backing spec & SDK codegen'],
            ['GET /api/v1/platform/health/live', 'Process liveness check', 'Kubernetes / ECS livenessProbe'],
            ['GET /api/v1/platform/health/ready', 'Database & dependency readiness', 'ALB / Cloud Run / Nginx readinessProbe'],
            ['GET /api/v1/platform/metrics', 'Prometheus text exposition metrics', 'Prometheus + Grafana latency/error/heap dashboards'],
          ],
        },
        bullets: [
          'Security Headers: Helmet CSP, HSTS, X-Frame-Options, X-Content-Type-Options, correlation X-Request-Id, and zero X-Powered-By leakage.',
          'SSRF Protection: Outbound webhooks and connector requests strictly block localhost, 127.0.0.1, ::1, RFC-1918 private IPs, and cloud metadata endpoints (169.254.169.254).',
          'Rate Limiting: Built-in sliding-window rate limiters returning 429 Too Many Requests with Retry-After headers on auth and checkout routes.',
        ],
      },
      {
        id: 'backup-and-db-swap',
        title: 'PostgreSQL Backup/Restore & Swapping Databases via BaseRepository',
        paragraphs: [
          'Run automated daily pg_dump backups to S3/GCS with tested restoration procedures. If your organization ever standardizes on another database engine (e.g., MySQL, CockroachDB, or MongoDB), implement IDatabaseAdapter and update the binding in backend/src/core/core.module.ts without touching any business module.',
        ],
        codeBlocks: [
          {
            title: 'PostgreSQL Backup & Verified Restore',
            language: 'bash',
            code: `# Daily compressed logical backup
docker compose exec -T postgres pg_dump -U storevize storevize | gzip > storevize_$(date +%F).sql.gz

# Restore to a clean database instance
gunzip -c storevize_2026-12-13.sql.gz | docker compose exec -T postgres psql -U storevize storevize`,
          },
          {
            title: 'Swapping the Database Driver (backend/src/core/core.module.ts)',
            language: 'typescript',
            code: `// Implement IDatabaseAdapter (readState, mutateState, runIdempotent, checkHealth, ...)
// Then bind your custom adapter once in CoreModule:
{
  provide: DATABASE_ADAPTER_TOKEN,
  useClass: CustomCockroachOrMysqlAdapter, // replaces DatabaseService globally
}`,
          },
        ],
      },
    ],
  },
];
