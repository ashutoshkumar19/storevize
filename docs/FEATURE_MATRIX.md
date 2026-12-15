# StoreVize — Complete Feature Matrix

| # | Module | Implementation Location | Status |
| --- | --- | --- | --- |
| 1 | Public Marketing Website | `src/pages/LandingPage.tsx` | Implemented |
| 2 | Merchant Auth, Registration, Password Reset & RBAC | `src/backend/auth/*`, `src/pages/AuthPage.tsx` | Implemented |
| 3 | Multi-Store Onboarding Wizard | `src/pages/OnboardingWizard.tsx` | Implemented |
| 4 | Multi-Tenant Data Isolation & PostgreSQL RLS | `database/migrations/001_initial_schema.sql`, `auth.service.ts` | Implemented |
| 5 | Merchant Administration Dashboard (Light & Dark) | `src/pages/admin/AdminLayout.tsx` | Implemented |
| 6 | Product Catalog (Physical/Digital/Downloadable/Service/Bundle/Subscription) | `src/backend/modules/catalog.controller.ts`, `CatalogSection.tsx` | Implemented |
| 7 | Variants, Options, SKUs, Barcodes & Volume Pricing Tiers | `src/shared/commerce-engine.ts`, `CatalogSection.tsx` | Implemented |
| 8 | CSV Product Import/Export & Bulk Operations | `catalog.controller.ts`, `CatalogSection.tsx` | Implemented |
| 9 | Six Genuinely Distinct Switchable Storefront Themes | `src/pages/storefront/theme-definitions.ts`, `StorefrontEngine.tsx` | Implemented |
| 10 | Visual Section-Based Page Builder & Snapshot Rollback | `src/pages/admin/ThemeBuilderSection.tsx`, `growth.controller.ts` | Implemented |
| 11 | Responsive Preview (Desktop / Tablet / Mobile) | `ThemeBuilderSection.tsx` | Implemented |
| 12 | Shopping Bag, Wishlist & Multi-Step Checkout | `StorefrontEngine.tsx`, `storefront.controller.ts` | Implemented |
| 13 | Order State Machine, Tracking & Partial/Full Refunds | `commerce-engine.ts`, `commerce.controller.ts`, `OrdersReturnsSection.tsx` | Implemented |
| 14 | Printable Invoices & Packing Slips | `OrdersReturnsSection.tsx` | Implemented |
| 15 | RMA Returns, Exchanges & Store Credit | `commerce.controller.ts`, `OrdersReturnsSection.tsx` | Implemented |
| 16 | Payment Gateways (Stripe/PayPal/Razorpay/COD/Bank Transfer) | `growth.controller.ts`, `IntegrationsSettingsSection.tsx` | Implemented |
| 17 | Shipping Zones, Flat/Weight/Price/Pickup & Carrier Adapters | `commerce-engine.ts`, `IntegrationsSettingsSection.tsx` | Implemented |
| 18 | Tax Engine (Inclusive/Exclusive, Regional Rules, B2B Exemptions) | `commerce-engine.ts`, `storefront.controller.ts` | Implemented |
| 19 | Customer CRM, Loyalty Points & Store Credit | `operations.controller.ts`, `CustomersSupportSection.tsx` | Implemented |
| 20 | Customer Support Inbox & Ticket Threading | `operations.controller.ts`, `CustomersSupportSection.tsx` | Implemented |
| 21 | Discounts, Automatic Promos & BOGO Engine | `commerce-engine.ts`, `MarketingContentSection.tsx` | Implemented |
| 22 | Digital Gift Cards & Partial Redemption Ledger | `commerce-engine.ts`, `growth.controller.ts`, `MarketingContentSection.tsx` | Implemented |
| 23 | CMS Pages, Blog Journal & SEO Metadata | `growth.controller.ts`, `MarketingContentSection.tsx`, `StorefrontEngine.tsx` | Implemented |
| 24 | Multi-Currency & Multilingual Translations | `storefront.controller.ts`, `StorefrontEngine.tsx`, `IntegrationsSettingsSection.tsx` | Implemented |
| 25 | Point of Sale (POS) Terminal & Register Sessions | `commerce.controller.ts`, `PosSection.tsx` | Implemented |
| 26 | Recurring Subscriptions & Lifecycle Management | `operations.controller.ts`, `B2bSubscriptionsSection.tsx` | Implemented |
| 27 | B2B Wholesale (Companies, Net Terms, Quote-to-Order) | `operations.controller.ts`, `B2bSubscriptionsSection.tsx`, `StorefrontEngine.tsx` | Implemented |
| 28 | Multi-Warehouse Inventory, ATP & Stock Transfers | `commerce-engine.ts`, `operations.controller.ts`, `InventorySuppliersSection.tsx` | Implemented |
| 29 | Suppliers & Purchase Order Receiving | `operations.controller.ts`, `InventorySuppliersSection.tsx` | Implemented |
| 30 | Sales Channels & Marketplace Adapter Framework | `IntegrationsSettingsSection.tsx`, `seed-data.ts` | Implemented |
| 31 | Headless REST API, OpenAPI 3.1 & Scoped API Keys | `platform.controller.ts`, `growth.controller.ts` | Implemented |
| 32 | Signed Webhooks with SSRF Host Guard | `commerce-engine.ts`, `growth.controller.ts` | Implemented |
| 33 | Workflow Automation Rules & Execution Logs | `commerce-engine.ts`, `growth.controller.ts`, `IntegrationsSettingsSection.tsx` | Implemented |
| 34 | Real Database-Backed Analytics & CSV Export | `commerce-engine.ts`, `OverviewSection.tsx` | Implemented |
| 35 | Optional Server-Side AI Copy/SEO Assist (`gemini-4-hydrogen`) | `growth.controller.ts`, `CatalogSection.tsx` | Implemented |
| 36 | Platform Super-Admin Console & Feature Flags | `platform.controller.ts`, `PlatformAdminPage.tsx` | Implemented |
| 37 | Background Job Queue & Standalone Worker | `worker.ts`, `platform.controller.ts` | Implemented |
| 38 | Product Reviews & Verified Ratings | `storefront.controller.ts`, `StorefrontEngine.tsx` | Implemented |
| 39 | Docker Compose Self-Hosting & Nginx Reverse Proxy | `Dockerfile`, `Dockerfile.worker`, `docker-compose.yml`, `nginx/nginx.conf` | Implemented |
