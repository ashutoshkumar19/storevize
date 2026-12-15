/**
 * Pure, deterministic catalog, capability matrix, payload transformers, rate calculator,
 * and feed generators for all 22 baked-in StoreVize Marketplace & Logistics connectors.
 */
import { roundMoney } from './commerce-engine';
import { CURRENCY_DEFAULTS, LOGISTICS_DEFAULTS } from './constants';
import type {
  ConnectorKind,
  ConnectorProviderId,
  LogisticsProviderId,
  LogisticsShipmentRecord,
  LogisticsShipmentStatus,
  MarketplaceProviderId,
  Order,
  Product,
} from './types';

export interface ConnectorEnvVarSpec {
  key: string;
  description: string;
  requiredForLive: boolean;
}

export interface ConnectorDefinition {
  provider: ConnectorProviderId;
  kind: ConnectorKind;
  name: string;
  shortName: string;
  monogram: string;
  accentClass: string;
  region: 'India' | 'Global' | 'India & Global';
  currency: 'INR' | 'USD';
  protocol: string;
  officialBaseUrl: string;
  allowedHosts: string[];
  docsUrl: string;
  externalIdLabel: string; // e.g., ASIN, FSN, SUPC, Style ID, AWB
  fulfillmentModels: string[];
  capabilities: string[];
  webhookEvents: string[];
  commissionRatePercent?: number; // Marketplaces
  closingFeeBase?: number;
  supportsCod?: boolean; // Logistics
  supportsReverseQc?: boolean;
  supportsInternational?: boolean;
  supportsHyperlocal?: boolean;
  awbPrefix?: string;
  envVars: ConnectorEnvVarSpec[];
  setupSteps: string[];
}

export const MARKETPLACE_CONNECTORS: readonly ConnectorDefinition[] = [
  {
    provider: 'amazon',
    kind: 'marketplace',
    name: 'Amazon Seller Central (SP-API)',
    shortName: 'Amazon',
    monogram: 'Az',
    accentClass: 'bg-[#232F3E] text-[#FF9900]',
    region: 'India & Global',
    currency: 'INR',
    protocol: 'SP-API REST v2021-08-01 · LWA OAuth2 + AWS SigV4',
    officialBaseUrl: 'https://sellingpartnerapi-eu.amazon.com',
    allowedHosts: [
      'sellingpartnerapi-eu.amazon.com',
      'sellingpartnerapi-na.amazon.com',
      'sellingpartnerapi-fe.amazon.com',
      'api.amazon.com',
    ],
    docsUrl: 'https://developer-docs.amazon.com/sp-api/',
    externalIdLabel: 'ASIN',
    fulfillmentModels: ['Easy Ship', 'FBA (Fulfilled by Amazon)', 'Self-Ship (MFN)'],
    capabilities: [
      'ASIN / JSON_LISTINGS_FEED Catalog Push',
      'Real-Time FBA & MFN Stock Sync',
      'Order Pull (Easy Ship / Self-Ship / FBA)',
      'Buy-Box & Channel Pricing Rules',
      'GST Tax Invoice & Label Upload',
      'Returns & Safe-T Claim Sync',
      'Settlement & Referral Fee Reconciliation',
      'Signed Webhook (ORDER_CHANGE)',
    ],
    webhookEvents: ['ORDER_CHANGE', 'ANY_OFFER_CHANGED', 'FEED_PROCESSING_FINISHED', 'RETURN_REQUESTED'],
    commissionRatePercent: 11.5,
    closingFeeBase: 25,
    envVars: [
      { key: 'AMAZON_LWA_CLIENT_ID', description: 'Login with Amazon (LWA) App Client ID', requiredForLive: true },
      { key: 'AMAZON_LWA_CLIENT_SECRET', description: 'LWA Client Secret (server-side only)', requiredForLive: true },
      { key: 'AMAZON_REFRESH_TOKEN', description: 'Seller SP-API Refresh Token', requiredForLive: true },
      { key: 'AMAZON_MARKETPLACE_ID', description: 'Marketplace ID (e.g. A21TJRUUN4KGV for Amazon.in, ATVPDKIKX0DER for US)', requiredForLive: false },
    ],
    setupSteps: [
      'Register a Private Developer App in Amazon Seller Central -> Apps & Services -> Develop Apps.',
      'Copy AMAZON_LWA_CLIENT_ID, AMAZON_LWA_CLIENT_SECRET, and AMAZON_REFRESH_TOKEN into server environment secrets.',
      'Optionally set AMAZON_MARKETPLACE_ID (defaults to A21TJRUUN4KGV for Amazon India).',
      'Switch connector mode to Live or test full catalog push, order pull, and settlements immediately in Sandbox.',
    ],
  },
  {
    provider: 'flipkart',
    kind: 'marketplace',
    name: 'Flipkart Seller Hub API v3',
    shortName: 'Flipkart',
    monogram: 'Fk',
    accentClass: 'bg-[#2874F0] text-[#FFE500]',
    region: 'India',
    currency: 'INR',
    protocol: 'OAuth2 Client Credentials · Seller API v3',
    officialBaseUrl: 'https://api.flipkart.net/sellers/v3',
    allowedHosts: ['api.flipkart.net', 'sandbox-api.flipkart.net'],
    docsUrl: 'https://seller.flipkart.com/api-docs/FMSAPI.html',
    externalIdLabel: 'FSN',
    fulfillmentModels: ['FBF (Flipkart Assured)', 'Seller Smart Fulfillment', 'Dropship'],
    capabilities: [
      'FSN & Variant Listing Sync',
      'Multi-Location Inventory & SLA Sync',
      'Order Pull & Ready-to-Dispatch (RTD)',
      'GST Tax Invoice & Label Manifest',
      'MRP & Selling Price Guardrails',
      'Customer Returns & SPF Claim Sync',
      'Settlement & Commission Reconciliation',
      'Signed Webhook Ingestion',
    ],
    webhookEvents: ['shipment.created', 'shipment.dispatched', 'return.created', 'inventory.updated'],
    commissionRatePercent: 12.0,
    closingFeeBase: 30,
    envVars: [
      { key: 'FLIPKART_APP_ID', description: 'Flipkart Seller API Application ID', requiredForLive: true },
      { key: 'FLIPKART_APP_SECRET', description: 'Flipkart Seller API Application Secret', requiredForLive: true },
      { key: 'FLIPKART_LOCATION_ID', description: 'Warehouse Location ID registered on Flipkart Seller Hub', requiredForLive: false },
    ],
    setupSteps: [
      'Open Flipkart Seller Hub -> Developer Portal and register an API application.',
      'Add FLIPKART_APP_ID, FLIPKART_APP_SECRET, and FLIPKART_LOCATION_ID to server environment secrets.',
      'Map StoreVize SKUs to Flipkart FSNs and enable Auto-Sync Inventory.',
    ],
  },
  {
    provider: 'snapdeal',
    kind: 'marketplace',
    name: 'Snapdeal Seller API (SD+)',
    shortName: 'Snapdeal',
    monogram: 'Sd',
    accentClass: 'bg-[#E40046] text-white',
    region: 'India',
    currency: 'INR',
    protocol: 'REST API · X-Auth-Token + ClientId',
    officialBaseUrl: 'https://apigateway.snapdeal.com/seller-api',
    allowedHosts: ['apigateway.snapdeal.com', 'sandbox-apigateway.snapdeal.com'],
    docsUrl: 'https://sellers.snapdeal.com/',
    externalIdLabel: 'SUPC',
    fulfillmentModels: ['SD+ Fulfillment', 'Dropship', 'OneShip'],
    capabilities: [
      'SUPC Catalog & Price Push',
      'Inventory & Fulfillment SLA Sync',
      'Order Pull & Pack/Manifest Flow',
      'GST Invoice & Shipping Label Sync',
      'Return & Courier Claim Reconciliation',
      'Settlement Ledger Export',
    ],
    webhookEvents: ['order.new', 'order.cancelled', 'return.initiated'],
    commissionRatePercent: 9.5,
    closingFeeBase: 20,
    envVars: [
      { key: 'SNAPDEAL_CLIENT_ID', description: 'Snapdeal Seller Client ID', requiredForLive: true },
      { key: 'SNAPDEAL_AUTH_TOKEN', description: 'Snapdeal X-Auth-Token API Key', requiredForLive: true },
    ],
    setupSteps: [
      'Request Seller API access in Snapdeal Seller Panel -> Settings -> API Integration.',
      'Set SNAPDEAL_CLIENT_ID and SNAPDEAL_AUTH_TOKEN in your server environment.',
      'Use Sandbox mode to test SUPC mapping, catalog feeds, and order imports immediately.',
    ],
  },
  {
    provider: 'myntra',
    kind: 'marketplace',
    name: 'Myntra Partner Portal (PPMP / Omni)',
    shortName: 'Myntra',
    monogram: 'My',
    accentClass: 'bg-[#FF3F6C] text-white',
    region: 'India',
    currency: 'INR',
    protocol: 'PPMP REST API v1 · HMAC Partner Token',
    officialBaseUrl: 'https://api.myntra.com/ppmp/v1',
    allowedHosts: ['api.myntra.com', 'ppmp.myntra.com'],
    docsUrl: 'https://partners.myntra.com/',
    externalIdLabel: 'Style ID',
    fulfillmentModels: ['PPMP (Dropship)', 'Myntra Omnichannel', 'SJIT (Just-In-Time)'],
    capabilities: [
      'Style & Size-Matrix Catalog Push',
      'Omnichannel Warehouse & Store Stock Sync',
      'PPMP Order Pull & Packet Barcode Generation',
      'EAN / QC Checksum Validation',
      'Invoice & Dispatch Manifest Sync',
      'RVP Return Grading & Commission Ledger',
    ],
    webhookEvents: ['ppmp.order.created', 'ppmp.order.packed', 'ppmp.return.rvp'],
    commissionRatePercent: 18.0,
    closingFeeBase: 35,
    envVars: [
      { key: 'MYNTRA_PARTNER_ID', description: 'Myntra PPMP Partner / Brand ID', requiredForLive: true },
      { key: 'MYNTRA_API_SECRET', description: 'Myntra PPMP API Secret Key', requiredForLive: true },
    ],
    setupSteps: [
      'Obtain your PPMP Partner ID and API Secret from Myntra Partner Portal.',
      'Configure MYNTRA_PARTNER_ID and MYNTRA_API_SECRET on the server.',
      'Enable Omnichannel or PPMP fulfillment mode and push your apparel catalog.',
    ],
  },
  {
    provider: 'nykaa',
    kind: 'marketplace',
    name: 'Nykaa Seller & Brand Portal',
    shortName: 'Nykaa',
    monogram: 'Ny',
    accentClass: 'bg-[#FC2779] text-white',
    region: 'India',
    currency: 'INR',
    protocol: 'REST API v1 · OAuth2 Bearer Token',
    officialBaseUrl: 'https://seller-api.nykaa.com/v1',
    allowedHosts: ['seller-api.nykaa.com', 'partner-api.nykaa.com'],
    docsUrl: 'https://www.nykaa.com/sellonnykaa',
    externalIdLabel: 'Nykaa SKU',
    fulfillmentModels: ['Nykaa Warehouse (NBF)', 'Brand Direct Dropship', 'Dark Store Express'],
    capabilities: [
      'Beauty SKU, Shade & Shelf-Life Catalog Push',
      'Batch / Expiry Metadata Validation',
      'Real-Time Stock Sync across Dark Stores',
      'Order Pull & GST Invoice Sync',
      'MRP & Promotional Discount Guardrails',
      'Returns, Damage Claims & Payout Ledger',
    ],
    webhookEvents: ['order.confirmed', 'order.cancelled', 'return.damaged'],
    commissionRatePercent: 16.5,
    closingFeeBase: 25,
    envVars: [
      { key: 'NYKAA_SELLER_ID', description: 'Nykaa Brand / Seller Account ID', requiredForLive: true },
      { key: 'NYKAA_API_TOKEN', description: 'Nykaa Partner REST API Token', requiredForLive: true },
    ],
    setupSteps: [
      'Activate API Integration inside Nykaa Brand Partner Portal.',
      'Set NYKAA_SELLER_ID and NYKAA_API_TOKEN in server environment variables.',
      'Configure batch/expiry attributes on products and run Catalog Push.',
    ],
  },
  {
    provider: 'nykaa_fashion',
    kind: 'marketplace',
    name: 'Nykaa Fashion Partner API',
    shortName: 'Nykaa Fashion',
    monogram: 'NF',
    accentClass: 'bg-[#1F1A24] text-[#F9A8D4]',
    region: 'India',
    currency: 'INR',
    protocol: 'Fashion OMS REST v1 · Bearer Auth',
    officialBaseUrl: 'https://fashion-partner-api.nykaa.com/v1',
    allowedHosts: ['fashion-partner-api.nykaa.com', 'seller-api.nykaafashion.com'],
    docsUrl: 'https://www.nykaafashion.com/',
    externalIdLabel: 'NF Style Code',
    fulfillmentModels: ['Dropship Direct', 'Nykaa Fashion Managed Warehouse', 'Boutique Made-to-Order'],
    capabilities: [
      'Lookbook & Size-Chart Catalog Sync',
      'Multi-Node Apparel Stock Sync',
      'Order Pull & Dispatch Manifest',
      'Size-Exchange & Return Reason Sync',
      'Designer MRP & Markdown Control',
      'Commission & Settlement Reconciliation',
    ],
    webhookEvents: ['fashion.order.placed', 'fashion.return.exchange', 'fashion.payout.settled'],
    commissionRatePercent: 19.0,
    closingFeeBase: 30,
    envVars: [
      { key: 'NYKAA_FASHION_PARTNER_ID', description: 'Nykaa Fashion Partner ID', requiredForLive: true },
      { key: 'NYKAA_FASHION_API_KEY', description: 'Nykaa Fashion API Key', requiredForLive: true },
    ],
    setupSteps: [
      'Retrieve your Fashion Partner credentials from Nykaa Fashion Seller Hub.',
      'Configure NYKAA_FASHION_PARTNER_ID and NYKAA_FASHION_API_KEY in server env.',
      'Map apparel size variants and push catalog listings.',
    ],
  },
  {
    provider: 'indiamart',
    kind: 'marketplace',
    name: 'IndiaMART Seller CRM & B2B Lead API',
    shortName: 'IndiaMART',
    monogram: 'IM',
    accentClass: 'bg-[#2E3192] text-white',
    region: 'India',
    currency: 'INR',
    protocol: 'IndiaMART CRM Pull API v2 · Glusr CRM Key',
    officialBaseUrl: 'https://mapi.indiamart.com/wservce/crm/crmListing/v2',
    allowedHosts: ['mapi.indiamart.com', 'seller.indiamart.com'],
    docsUrl: 'https://help.indiamart.com/knowledge-base/lms-crm-integration-v2/',
    externalIdLabel: 'IM Product ID',
    fulfillmentModels: ['B2B Wholesale Inquiry', 'Bulk Direct Dispatch', 'Ex-Works / Transport'],
    capabilities: [
      'B2B Product Catalog & MOQ Tier Push',
      'BuyLead & Buyer Inquiry Auto-Pull into B2B Quotes',
      '1-Click Lead-to-B2B-Quote Conversion',
      'Buyer GSTIN & Trade Verification Metadata',
      'Industrial HSN & Bulk Pricing Export',
      'Real-Time Lead Webhook & Poll Schedule',
    ],
    webhookEvents: ['lead.received', 'buylead.consumed', 'quote.accepted'],
    commissionRatePercent: 0,
    closingFeeBase: 0,
    envVars: [
      { key: 'INDIAMART_CRM_KEY', description: 'IndiaMART Pull API Glusr CRM Key (from Seller Panel -> Settings -> CRM API)', requiredForLive: true },
      { key: 'INDIAMART_MOBILE', description: 'Registered IndiaMART Seller Mobile Number', requiredForLive: false },
    ],
    setupSteps: [
      'Sign in to seller.indiamart.com -> Settings -> Account Settings -> CRM API -> Generate Key.',
      'Store INDIAMART_CRM_KEY in your server environment secrets.',
      'Click "Pull B2B Leads" to automatically import IndiaMART inquiries into StoreVize B2B Quotes.',
    ],
  },
  {
    provider: 'ebay',
    kind: 'marketplace',
    name: 'eBay Inventory & Fulfillment API',
    shortName: 'eBay',
    monogram: 'eB',
    accentClass: 'bg-[#0064D2] text-[#F5AF02]',
    region: 'Global',
    currency: 'USD',
    protocol: 'REST API v1 · OAuth 2.0 User Access Token',
    officialBaseUrl: 'https://api.ebay.com/sell',
    allowedHosts: ['api.ebay.com', 'api.sandbox.ebay.com'],
    docsUrl: 'https://developer.ebay.com/docs',
    externalIdLabel: 'eBay Offer ID',
    fulfillmentModels: ['Global Shipping Program (eIS)', 'Seller Direct International', 'Domestic Standard'],
    capabilities: [
      'Multi-SKU Inventory & Offer Push',
      'Category Aspects & Condition Mapping',
      'Global Order Pull & Tracking Number Push-Back',
      'FX / Currency Conversion Price Rules',
      'eBay Returns & Disputes Sync',
      'Final-Value Fee & Payout Reconciliation',
      'Marketplace Account & Order Webhooks',
    ],
    webhookEvents: ['ORDER.CREATED', 'ORDER.FULFILLED', 'RETURN.OPENED', 'MARKETPLACE_ACCOUNT_DELETION'],
    commissionRatePercent: 12.9,
    closingFeeBase: 0.3,
    envVars: [
      { key: 'EBAY_CLIENT_ID', description: 'eBay Developer App ID (Client ID)', requiredForLive: true },
      { key: 'EBAY_CLIENT_SECRET', description: 'eBay Developer Cert ID (Client Secret)', requiredForLive: true },
      { key: 'EBAY_REFRESH_TOKEN', description: 'eBay OAuth2 User Refresh Token', requiredForLive: true },
    ],
    setupSteps: [
      'Create an application at developer.ebay.com and authorize Sell Inventory + Fulfillment scopes.',
      'Set EBAY_CLIENT_ID, EBAY_CLIENT_SECRET, and EBAY_REFRESH_TOKEN in server environment variables.',
      'Sync catalog offers and pull global orders directly into StoreVize.',
    ],
  },
  {
    provider: 'meesho',
    kind: 'marketplace',
    name: 'Meesho Supplier Panel API',
    shortName: 'Meesho',
    monogram: 'Me',
    accentClass: 'bg-[#570D48] text-[#F43397]',
    region: 'India',
    currency: 'INR',
    protocol: 'Supplier REST API v1 · Bearer Token',
    officialBaseUrl: 'https://supplier-api.meesho.com/v1',
    allowedHosts: ['supplier-api.meesho.com'],
    docsUrl: 'https://supplier.meesho.com/',
    externalIdLabel: 'Catalog ID',
    fulfillmentModels: ['Meesho Logistics (Zero-Commission)', 'Next-Day Dispatch (NDD)'],
    capabilities: [
      '0% Commission Catalog & HSN Push',
      'Real-Time Stock Sync',
      'Order Pull & Thermal Label Manifest',
      'RTO & Customer Return Analytics',
      'Weekly Bank Payout Reconciliation',
    ],
    webhookEvents: ['suborder.created', 'suborder.shipped', 'suborder.rto'],
    commissionRatePercent: 0,
    closingFeeBase: 0,
    envVars: [
      { key: 'MEESHO_SUPPLIER_ID', description: 'Meesho Supplier ID', requiredForLive: true },
      { key: 'MEESHO_API_TOKEN', description: 'Meesho Supplier API Token', requiredForLive: true },
    ],
    setupSteps: [
      'Enable ERP/OMS API access in Meesho Supplier Panel -> Settings.',
      'Configure MEESHO_SUPPLIER_ID and MEESHO_API_TOKEN in server secrets.',
      'Sync catalog SKUs and import Meesho sub-orders automatically.',
    ],
  },
  {
    provider: 'jiomart',
    kind: 'marketplace',
    name: 'JioMart Seller Central API',
    shortName: 'JioMart',
    monogram: 'JM',
    accentClass: 'bg-[#0078AD] text-white',
    region: 'India',
    currency: 'INR',
    protocol: 'Seller REST API v1 · OAuth2 Partner Key',
    officialBaseUrl: 'https://seller-api.jiomart.com/v1',
    allowedHosts: ['seller-api.jiomart.com'],
    docsUrl: 'https://seller.jiomart.com/',
    externalIdLabel: 'JioCode',
    fulfillmentModels: ['JioMart Express', 'Seller Self-Ship', 'Hyperlocal Store Pickup'],
    capabilities: [
      'Pan-India & Hyperlocal Catalog Push',
      'Multi-Warehouse Inventory Sync',
      'Order Pull & GST E-Invoice Sync',
      'Return & Settlement Ledger',
    ],
    webhookEvents: ['order.placed', 'order.cancelled', 'return.created'],
    commissionRatePercent: 7.5,
    closingFeeBase: 15,
    envVars: [
      { key: 'JIOMART_SELLER_ID', description: 'JioMart Seller ID', requiredForLive: true },
      { key: 'JIOMART_API_KEY', description: 'JioMart API Key', requiredForLive: true },
    ],
    setupSteps: [
      'Generate API credentials from JioMart Seller Central -> Integrations.',
      'Add JIOMART_SELLER_ID and JIOMART_API_KEY to your server environment.',
    ],
  },
  {
    provider: 'walmart',
    kind: 'marketplace',
    name: 'Walmart Marketplace API v3',
    shortName: 'Walmart',
    monogram: 'Wm',
    accentClass: 'bg-[#0071DC] text-[#FFC220]',
    region: 'Global',
    currency: 'USD',
    protocol: 'REST API v3 · OAuth2 Client Credentials',
    officialBaseUrl: 'https://marketplace.api.walmart.com/v3',
    allowedHosts: ['marketplace.api.walmart.com', 'sandbox.walmartapis.com'],
    docsUrl: 'https://developer.walmart.com/doc/us/mp/',
    externalIdLabel: 'WPID / GTIN',
    fulfillmentModels: ['WFS (Walmart Fulfillment Services)', 'Seller Fulfilled', '2-Day Express'],
    capabilities: [
      'GTIN / Item Spec v4.8 Push',
      'WFS & Lag-Time Inventory Sync',
      'Order Pull & Acknowledgement',
      'Buy-Box Price & Promo Sync',
      'Returns & Payout Reconciliation',
    ],
    webhookEvents: ['PO_CREATED', 'PO_LINE_AUTOCANCELLED', 'RETURN_CREATED'],
    commissionRatePercent: 12.0,
    closingFeeBase: 0,
    envVars: [
      { key: 'WALMART_CLIENT_ID', description: 'Walmart Seller Center Client ID', requiredForLive: true },
      { key: 'WALMART_CLIENT_SECRET', description: 'Walmart Seller Center Client Secret', requiredForLive: true },
    ],
    setupSteps: [
      'Generate API keys inside Walmart Seller Center -> Settings -> API Key Management.',
      'Add WALMART_CLIENT_ID and WALMART_CLIENT_SECRET to server environment secrets.',
    ],
  },
  {
    provider: 'etsy',
    kind: 'marketplace',
    name: 'Etsy Open API v3',
    shortName: 'Etsy',
    monogram: 'Et',
    accentClass: 'bg-[#F1641E] text-white',
    region: 'Global',
    currency: 'USD',
    protocol: 'Open API v3 · OAuth2 PKCE + x-api-key',
    officialBaseUrl: 'https://openapi.etsy.com/v3/application',
    allowedHosts: ['openapi.etsy.com'],
    docsUrl: 'https://developers.etsy.com/documentation/',
    externalIdLabel: 'Listing ID',
    fulfillmentModels: ['Artisan Direct Ship', 'Digital Instant Download', 'International Tracked'],
    capabilities: [
      'Handmade & Vintage Listing Push',
      'Variation & Personalization Stock Sync',
      'Receipt / Order Pull & Tracking Sync',
      'Shipping Profile & Fee Reconciliation',
    ],
    webhookEvents: ['receipt.created', 'listing.updated'],
    commissionRatePercent: 6.5,
    closingFeeBase: 0.2,
    envVars: [
      { key: 'ETSY_API_KEY', description: 'Etsy Open API v3 Keystring', requiredForLive: true },
      { key: 'ETSY_SHOP_ID', description: 'Numeric Etsy Shop ID', requiredForLive: true },
      { key: 'ETSY_ACCESS_TOKEN', description: 'Etsy OAuth2 Access Token', requiredForLive: false },
    ],
    setupSteps: [
      'Register an app on Etsy Developers Portal and authorize listings_w + transactions_r.',
      'Add ETSY_API_KEY, ETSY_SHOP_ID, and ETSY_ACCESS_TOKEN to server environment variables.',
    ],
  },
];

export const LOGISTICS_CONNECTORS: readonly ConnectorDefinition[] = [
  {
    provider: 'shiprocket',
    kind: 'logistics_aggregator',
    name: 'Shiprocket (Multi-Courier Aggregator)',
    shortName: 'Shiprocket',
    monogram: 'SR',
    accentClass: 'bg-[#6F57E9] text-white',
    region: 'India & Global',
    currency: 'INR',
    protocol: 'REST API v2 · JWT Bearer Auth',
    officialBaseUrl: 'https://apiv2.shiprocket.in/v1/external',
    allowedHosts: ['apiv2.shiprocket.in'],
    docsUrl: 'https://apidocs.shiprocket.in/',
    externalIdLabel: 'SR AWB',
    fulfillmentModels: ['AI Courier Recommendation', 'Surface Economy', 'Air Express', 'ShiprocketX Cross-Border'],
    capabilities: [
      '25+ Courier Serviceability & Rate Comparison',
      'One-Click AWB Assignment & Label Generation',
      'Pickup Scheduling & Batch Manifest PDF',
      'Live Tracking Timeline & Signed Webhooks',
      'NDR Re-attempt / Address Fix / RTO Workflow',
      'COD Remittance & Early-COD Ledger',
      'Reverse QC Pickup for RMA Returns',
      'Instant Pre-Pickup Cancellation',
    ],
    webhookEvents: ['shipment.picked_up', 'shipment.in_transit', 'shipment.out_for_delivery', 'shipment.delivered', 'shipment.ndr', 'shipment.rto'],
    supportsCod: true,
    supportsReverseQc: true,
    supportsInternational: true,
    supportsHyperlocal: true,
    awbPrefix: 'SRK',
    envVars: [
      { key: 'SHIPROCKET_API_TOKEN', description: 'Shiprocket Bearer JWT Token (or generate via API User email/password)', requiredForLive: true },
      { key: 'SHIPROCKET_EMAIL', description: 'Shiprocket API User Email (optional auto-token refresh)', requiredForLive: false },
      { key: 'SHIPROCKET_PASSWORD', description: 'Shiprocket API User Password (server-side only)', requiredForLive: false },
    ],
    setupSteps: [
      'In Shiprocket Dashboard -> Settings -> API -> Create an API User.',
      'Set SHIPROCKET_API_TOKEN (or SHIPROCKET_EMAIL + SHIPROCKET_PASSWORD) in server env secrets.',
      'Configure your Pickup Location Pincode and register the StoreVize signed webhook URL.',
    ],
  },
  {
    provider: 'delhivery',
    kind: 'carrier',
    name: 'Delhivery One (B2C & B2B Express)',
    shortName: 'Delhivery',
    monogram: 'Dl',
    accentClass: 'bg-[#111827] text-[#EF4444]',
    region: 'India',
    currency: 'INR',
    protocol: 'REST API · Authorization: Token',
    officialBaseUrl: 'https://track.delhivery.com/api',
    allowedHosts: ['track.delhivery.com', 'staging-express.delhivery.com'],
    docsUrl: 'https://one.delhivery.com/developer-portal/',
    externalIdLabel: 'Waybill',
    fulfillmentModels: ['Delhivery Surface', 'Delhivery Express Air', 'Heavy / LTL B2B'],
    capabilities: [
      'Pincode Serviceability (Prepaid / COD / Reverse)',
      'Real-Time Surface & Air Freight Calculator',
      'CMU Manifest & Waybill Pool Generation',
      'Pickup Request (FM) & Packing Slip Label',
      'Live Waybill Tracking + Webhook Push',
      'NDR Re-attempt & Reschedule API',
      'Reverse QC Pickup & COD Remittance',
      'Waybill Cancellation',
    ],
    webhookEvents: ['waybill.manifested', 'waybill.in_transit', 'waybill.dispatched', 'waybill.delivered', 'waybill.ndr', 'waybill.rto'],
    supportsCod: true,
    supportsReverseQc: true,
    supportsInternational: false,
    supportsHyperlocal: false,
    awbPrefix: 'DLV',
    envVars: [
      { key: 'DELHIVERY_API_TOKEN', description: 'Delhivery One API Token (from Settings -> API Setup)', requiredForLive: true },
      { key: 'DELHIVERY_CLIENT_NAME', description: 'Registered Delhivery Warehouse / Client Name', requiredForLive: false },
    ],
    setupSteps: [
      'Log in to Delhivery One -> Settings -> API Setup and request your live API Token.',
      'Set DELHIVERY_API_TOKEN and DELHIVERY_CLIENT_NAME in server environment variables.',
      'Verify serviceability and book AWBs directly from the Rate Calculator.',
    ],
  },
  {
    provider: 'dhl',
    kind: 'carrier',
    name: 'DHL Express (MyDHL API)',
    shortName: 'DHL Express',
    monogram: 'DH',
    accentClass: 'bg-[#FFCC00] text-[#D40511]',
    region: 'India & Global',
    currency: 'INR',
    protocol: 'MyDHL REST API v2.12 · HTTP Basic Auth',
    officialBaseUrl: 'https://express.api.dhl.com/mydhlapi',
    allowedHosts: ['express.api.dhl.com', 'express.api.dhl.com/mydhlapi/test'],
    docsUrl: 'https://developer.dhl.com/api-reference/dhl-express-mydhl-api',
    externalIdLabel: 'DHL Waybill',
    fulfillmentModels: ['Express Worldwide (Air)', 'Express 12:00', 'DDP Duties Paid Export'],
    capabilities: [
      'Global 220+ Country Rate & Transit Quotes',
      'Paperless Trade (PLT) Commercial Invoice & HS Codes',
      'Thermal 4x6 Label & Waybill Generation',
      'Courier Pickup Booking',
      'Global Customs & Milestone Tracking',
      'Landed Duty/Tax Estimation & Return Labels',
      'Pre-Pickup Shipment Cancellation',
    ],
    webhookEvents: ['dhl.picked_up', 'dhl.customs_cleared', 'dhl.out_for_delivery', 'dhl.delivered'],
    supportsCod: false,
    supportsReverseQc: true,
    supportsInternational: true,
    supportsHyperlocal: false,
    awbPrefix: 'DHL',
    envVars: [
      { key: 'DHL_API_KEY', description: 'MyDHL API Key (Username)', requiredForLive: true },
      { key: 'DHL_API_SECRET', description: 'MyDHL API Secret (Password)', requiredForLive: true },
      { key: 'DHL_ACCOUNT_NUMBER', description: '9-Digit DHL Express Shipper Account Number', requiredForLive: true },
    ],
    setupSteps: [
      'Request MyDHL API production credentials via developer.dhl.com.',
      'Add DHL_API_KEY, DHL_API_SECRET, and DHL_ACCOUNT_NUMBER to server environment variables.',
      'Specify HSN / Customs codes when booking international air waybills.',
    ],
  },
  {
    provider: 'bluedart',
    kind: 'carrier',
    name: 'Blue Dart Express (Air & Surface)',
    shortName: 'Blue Dart',
    monogram: 'BD',
    accentClass: 'bg-[#003399] text-[#00B140]',
    region: 'India',
    currency: 'INR',
    protocol: 'Blue Dart REST Gateway · JWT / License Key',
    officialBaseUrl: 'https://apigateway.bluedart.com/in/transportation',
    allowedHosts: ['apigateway.bluedart.com', 'apigateway-sandbox.bluedart.com'],
    docsUrl: 'https://developer.dhl.com/api-reference/blue-dart-india',
    externalIdLabel: 'BD Waybill',
    fulfillmentModels: ['Apex Air Express', 'Dart Plus Priority', 'Surface Line'],
    capabilities: [
      'Pincode & Apex/Dart Plus Serviceability',
      'Air & Surface Rate + Transit Estimation',
      'GenerateWayBill & Routing Area Code',
      'Pickup Registration & Batch Manifest',
      'Thermal Waybill Label & Live Tracking',
      'COD / DOD Remittance & NDR Resolution',
      'Reverse Pickup & Waybill Cancellation',
    ],
    webhookEvents: ['bd.picked_up', 'bd.in_transit', 'bd.out_for_delivery', 'bd.delivered', 'bd.ndr'],
    supportsCod: true,
    supportsReverseQc: true,
    supportsInternational: false,
    supportsHyperlocal: false,
    awbPrefix: 'BDT',
    envVars: [
      { key: 'BLUEDART_LOGIN_ID', description: 'Blue Dart API Login ID', requiredForLive: true },
      { key: 'BLUEDART_LICENSE_KEY', description: 'Blue Dart License Key', requiredForLive: true },
      { key: 'BLUEDART_CUSTOMER_CODE', description: 'Blue Dart Contract Customer Code', requiredForLive: true },
    ],
    setupSteps: [
      'Request Blue Dart API Gateway credentials from your Blue Dart account manager.',
      'Add BLUEDART_LOGIN_ID, BLUEDART_LICENSE_KEY, and BLUEDART_CUSTOMER_CODE to server env.',
      'Use Apex Air or Dart Plus for high-value priority shipments.',
    ],
  },
  {
    provider: 'fedex',
    kind: 'carrier',
    name: 'FedEx REST API v1 (Ship, Rate & Track)',
    shortName: 'FedEx',
    monogram: 'Fx',
    accentClass: 'bg-[#4D148C] text-[#FF6600]',
    region: 'India & Global',
    currency: 'INR',
    protocol: 'FedEx APIs v1 · OAuth 2.0 Client Credentials',
    officialBaseUrl: 'https://apis.fedex.com',
    allowedHosts: ['apis.fedex.com', 'apis-sandbox.fedex.com'],
    docsUrl: 'https://developer.fedex.com/api/en-us/home.html',
    externalIdLabel: 'FedEx Tracking',
    fulfillmentModels: ['International Priority', 'International Economy', 'Standard Overnight'],
    capabilities: [
      'Global & Domestic Rate Quotes',
      'Electronic Trade Documents (ETD) Customs Filing',
      'Ship API v1 AWB & Thermal Label Generation',
      'Pickup Availability & Dispatch Booking',
      'Real-Time Track API v1 + Webhook Subscriptions',
      'Return Labels & Shipment Cancellation',
    ],
    webhookEvents: ['fedex.picked_up', 'fedex.in_transit', 'fedex.clearance_complete', 'fedex.delivered'],
    supportsCod: false,
    supportsReverseQc: true,
    supportsInternational: true,
    supportsHyperlocal: false,
    awbPrefix: 'FDX',
    envVars: [
      { key: 'FEDEX_CLIENT_ID', description: 'FedEx Developer Project API Key', requiredForLive: true },
      { key: 'FEDEX_CLIENT_SECRET', description: 'FedEx Developer Project Secret Key', requiredForLive: true },
      { key: 'FEDEX_ACCOUNT_NUMBER', description: '9-Digit FedEx Shipping Account Number', requiredForLive: true },
    ],
    setupSteps: [
      'Create a project in FedEx Developer Portal enabling Rate, Ship, Track, and Pickup APIs.',
      'Configure FEDEX_CLIENT_ID, FEDEX_CLIENT_SECRET, and FEDEX_ACCOUNT_NUMBER in server env.',
    ],
  },
  {
    provider: 'xpressbees',
    kind: 'carrier',
    name: 'Xpressbees E-Commerce Logistics',
    shortName: 'Xpressbees',
    monogram: 'XB',
    accentClass: 'bg-[#F59E0B] text-[#111827]',
    region: 'India',
    currency: 'INR',
    protocol: 'REST API v1 · Bearer JWT Auth',
    officialBaseUrl: 'https://shipment.xpressbees.com/api',
    allowedHosts: ['shipment.xpressbees.com'],
    docsUrl: 'https://www.xpressbees.com/',
    externalIdLabel: 'XB AWB',
    fulfillmentModels: ['Surface Standard', 'Air Express', 'Same-Day Metro', 'Reverse QC'],
    capabilities: [
      'Pan-India Pincode Serviceability (20,000+)',
      'Surface & Air Rate Calculator',
      'Instant AWB Booking & Thermal Label',
      'Pickup Scheduling & Dispatch Manifest',
      'Live Tracking Timeline + Webhooks',
      'NDR Re-attempt / RTO Action & COD Remittance',
      'Reverse QC Pickup & Cancellation',
    ],
    webhookEvents: ['xb.picked_up', 'xb.in_transit', 'xb.ofd', 'xb.delivered', 'xb.ndr', 'xb.rto'],
    supportsCod: true,
    supportsReverseQc: true,
    supportsInternational: false,
    supportsHyperlocal: false,
    awbPrefix: 'XBS',
    envVars: [
      { key: 'XPRESSBEES_API_TOKEN', description: 'Xpressbees Bearer API Token', requiredForLive: true },
      { key: 'XPRESSBEES_EMAIL', description: 'Xpressbees Account Email (for token refresh)', requiredForLive: false },
    ],
    setupSteps: [
      'Enable API access in Xpressbees Shipper Panel and generate your Bearer token.',
      'Set XPRESSBEES_API_TOKEN in your server environment secrets.',
    ],
  },
  {
    provider: 'shadowfax',
    kind: 'carrier',
    name: 'Shadowfax (Hyperlocal, Express & Reverse QC)',
    shortName: 'Shadowfax',
    monogram: 'SF',
    accentClass: 'bg-[#0F172A] text-[#38BDF8]',
    region: 'India',
    currency: 'INR',
    protocol: 'Dale API v3 · Authorization: Token',
    officialBaseUrl: 'https://dale.shadowfax.in/api/v3',
    allowedHosts: ['dale.shadowfax.in', 'dale.staging.shadowfax.in'],
    docsUrl: 'https://www.shadowfax.in/',
    externalIdLabel: 'SFX AWB',
    fulfillmentModels: ['Hyperlocal 60-Min', 'Same-Day Delivery', 'Next-Day Express', 'Doorstep QC Reverse'],
    capabilities: [
      'Hyperlocal & Same-Day Metro Serviceability',
      'Doorstep Quality-Check (QC) Reverse Pickup',
      'Rider Dispatch & Instant AWB Label',
      'Real-Time Tracking + Webhook Updates',
      'NDR Resolution & Instant COD Reconciliation',
      'Pre-Pickup Cancellation',
    ],
    webhookEvents: ['sfx.rider_assigned', 'sfx.picked_up', 'sfx.qc_passed', 'sfx.delivered', 'sfx.ndr'],
    supportsCod: true,
    supportsReverseQc: true,
    supportsInternational: false,
    supportsHyperlocal: true,
    awbPrefix: 'SFX',
    envVars: [
      { key: 'SHADOWFAX_API_TOKEN', description: 'Shadowfax Dale v3 Client Auth Token', requiredForLive: true },
    ],
    setupSteps: [
      'Obtain your Shadowfax Client Auth Token from your Shadowfax onboarding portal.',
      'Set SHADOWFAX_API_TOKEN in your server environment variables.',
    ],
  },
  {
    provider: 'india_post',
    kind: 'carrier',
    name: 'India Post (Speed Post & Business Parcel)',
    shortName: 'India Post',
    monogram: 'IP',
    accentClass: 'bg-[#B91C1C] text-[#FDE047]',
    region: 'India',
    currency: 'INR',
    protocol: 'India Post Enterprise / BNPL API v1 · API Key',
    officialBaseUrl: 'https://api.indiapost.gov.in/v1',
    allowedHosts: ['api.indiapost.gov.in', 'www.indiapost.gov.in'],
    docsUrl: 'https://www.indiapost.gov.in/',
    externalIdLabel: 'Article No.',
    fulfillmentModels: ['Speed Post (EMS)', 'Business Parcel (COD)', 'Registered Parcel (Rural)'],
    capabilities: [
      '19,000+ Pan-India Urban & Rural Pincode Reach',
      'Speed Post & Business Parcel Tariff Calculator',
      'Article Barcode Generation (EE...IN / CE...IN)',
      'BNPL Contract Manifest & Post Office Handover Sheet',
      'Article Tracking Timeline',
      'COD / VPP Remittance Ledger',
      'Pre-Dispatch Cancellation',
    ],
    webhookEvents: ['ip.item_booked', 'ip.item_dispatched', 'ip.out_for_delivery', 'ip.item_delivered'],
    supportsCod: true,
    supportsReverseQc: false,
    supportsInternational: true,
    supportsHyperlocal: false,
    awbPrefix: 'EE',
    envVars: [
      { key: 'INDIAPOST_API_KEY', description: 'India Post Enterprise API Key', requiredForLive: true },
      { key: 'INDIAPOST_CUSTOMER_ID', description: 'India Post BNPL / Contract Customer ID', requiredForLive: true },
    ],
    setupSteps: [
      'Register for a Book Now Pay Later (BNPL) / Business Parcel contract at your nearest Business Post Centre.',
      'Add INDIAPOST_API_KEY and INDIAPOST_CUSTOMER_ID to server environment secrets.',
    ],
  },
  {
    provider: 'dtdc',
    kind: 'carrier',
    name: 'DTDC Express (Lite, Plus & D-Express)',
    shortName: 'DTDC',
    monogram: 'DT',
    accentClass: 'bg-[#0C4A6E] text-[#F97316]',
    region: 'India',
    currency: 'INR',
    protocol: 'ShipsY / PX REST API · api-key',
    officialBaseUrl: 'https://pxapi.dtdc.in/api',
    allowedHosts: ['pxapi.dtdc.in', 'blktracksvc.dtdc.com'],
    docsUrl: 'https://www.dtdc.in/',
    externalIdLabel: 'Consignment No.',
    fulfillmentModels: ['DTDC Lite Surface', 'DTDC Plus Air', 'D-Express Priority'],
    capabilities: [
      'Pincode Serviceability (14,000+)',
      'Air & Surface Freight Quote',
      'Consignment Booking & Thermal Label',
      'Pickup & Batch Manifest Generation',
      'Live Consignment Tracking + Webhooks',
      'NDR Action, RTO & COD Ledger',
    ],
    webhookEvents: ['dtdc.booked', 'dtdc.in_transit', 'dtdc.ofd', 'dtdc.delivered', 'dtdc.ndr'],
    supportsCod: true,
    supportsReverseQc: true,
    supportsInternational: false,
    supportsHyperlocal: false,
    awbPrefix: 'DTD',
    envVars: [
      { key: 'DTDC_API_KEY', description: 'DTDC PX API Key', requiredForLive: true },
      { key: 'DTDC_CUSTOMER_CODE', description: 'DTDC Contract Customer Code', requiredForLive: true },
    ],
    setupSteps: [
      'Request DTDC PX API access from your DTDC branch/account manager.',
      'Set DTDC_API_KEY and DTDC_CUSTOMER_CODE in server environment secrets.',
    ],
  },
  {
    provider: 'ecom_express',
    kind: 'carrier',
    name: 'Ecom Express (EGS / ROS / COD)',
    shortName: 'Ecom Express',
    monogram: 'EE',
    accentClass: 'bg-[#1D4ED8] text-white',
    region: 'India',
    currency: 'INR',
    protocol: 'Ecom Express API v2 · Username + Password Token',
    officialBaseUrl: 'https://api.ecomexpress.in/apiv2',
    allowedHosts: ['api.ecomexpress.in', 'clbeta.ecomexpress.in'],
    docsUrl: 'https://www.ecomexpress.in/',
    externalIdLabel: 'Ecom AWB',
    fulfillmentModels: ['EXS Standard (Prepaid/COD)', 'EGS Express Air', 'ROS Reverse QC'],
    capabilities: [
      'Deep-Reach 27,000+ Pincode Serviceability',
      'Freight & COD Charge Calculator',
      'Fetch AWB & Manifest API (manifest_awb)',
      'Pickup Scheduling & Thermal Labels',
      'Live Scan Tracking + Webhook Push',
      'NDR Re-attempt / RTO & Reverse QC Pickup',
      'COD Remittance Reconciliation',
    ],
    webhookEvents: ['ecom.softdata_uploaded', 'ecom.in_transit', 'ecom.ofd', 'ecom.delivered', 'ecom.ndr', 'ecom.rto'],
    supportsCod: true,
    supportsReverseQc: true,
    supportsInternational: false,
    supportsHyperlocal: false,
    awbPrefix: 'ECM',
    envVars: [
      { key: 'ECOM_EXPRESS_USERNAME', description: 'Ecom Express API Username', requiredForLive: true },
      { key: 'ECOM_EXPRESS_PASSWORD', description: 'Ecom Express API Password (server-side only)', requiredForLive: true },
    ],
    setupSteps: [
      'Request API credentials from your Ecom Express account manager.',
      'Add ECOM_EXPRESS_USERNAME and ECOM_EXPRESS_PASSWORD to server environment variables.',
    ],
  },
];

export const ALL_CONNECTORS: readonly ConnectorDefinition[] = [
  ...MARKETPLACE_CONNECTORS,
  ...LOGISTICS_CONNECTORS,
];

export const CONNECTOR_MAP: Record<ConnectorProviderId, ConnectorDefinition> = Object.fromEntries(
  ALL_CONNECTORS.map((c) => [c.provider, c]),
) as Record<ConnectorProviderId, ConnectorDefinition>;

export const VALID_CONNECTOR_PROVIDERS: ConnectorProviderId[] = ALL_CONNECTORS.map((c) => c.provider);
export const VALID_MARKETPLACE_PROVIDERS: MarketplaceProviderId[] = MARKETPLACE_CONNECTORS.map(
  (c) => c.provider as MarketplaceProviderId,
);
export const VALID_LOGISTICS_PROVIDERS: LogisticsProviderId[] = LOGISTICS_CONNECTORS.map(
  (c) => c.provider as LogisticsProviderId,
);

export function isAllowedConnectorHost(provider: ConnectorProviderId, targetUrl: string): boolean {
  const def = CONNECTOR_MAP[provider];
  if (!def) return false;
  try {
    const parsed = new URL(targetUrl);
    if (parsed.protocol !== 'https:') return false;
    return def.allowedHosts.some((host) => parsed.hostname === host.split('/')[0]);
  } catch {
    return false;
  }
}

// ==================== PURE VOLUMETRIC WEIGHT & MULTI-CARRIER RATE ENGINE ====================

export interface RateQuoteInput {
  originPincode: string;
  destinationPincode: string;
  destinationCountry?: string; // 'IN', 'US', 'GB', 'DE', 'AE', etc.
  deadWeightKg: number;
  lengthCm: number;
  breadthCm: number;
  heightCm: number;
  paymentMode: 'prepaid' | 'cod';
  declaredValue: number;
  enabledProviders?: LogisticsProviderId[];
}

export interface CarrierRateQuote {
  provider: LogisticsProviderId;
  providerName: string;
  courierPartnerName: string;
  serviceType: 'surface' | 'air' | 'express' | 'hyperlocal' | 'international';
  serviceable: boolean;
  reasonIfUnavailable?: string;
  deadWeightKg: number;
  volumetricWeightKg: number;
  chargeableWeightKg: number;
  zone: 'intra_city' | 'metro' | 'national' | 'remote_rural' | 'international';
  baseFreight: number;
  fuelSurcharge: number;
  codFee: number;
  gstAmount: number;
  totalRate: number;
  currency: 'INR';
  estimatedDays: string;
  minDays: number;
  maxDays: number;
  rating: number;
  badges: ('Cheapest' | 'Fastest' | 'Recommended' | 'Rural Reach' | 'International')[];
}

const METRO_PREFIXES = new Set(['11', '12', '20', '40', '41', '50', '56', '60', '70']);
const REMOTE_PREFIXES = new Set(['18', '19', '78', '79', '73', '74', '37']);

export function classifyShippingZone(
  originPin: string,
  destPin: string,
  destCountry = 'IN',
): 'intra_city' | 'metro' | 'national' | 'remote_rural' | 'international' {
  if (destCountry.toUpperCase() !== 'IN') return 'international';
  const o3 = originPin.slice(0, 3);
  const d3 = destPin.slice(0, 3);
  if (o3 && o3 === d3) return 'intra_city';
  const d2 = destPin.slice(0, 2);
  if (REMOTE_PREFIXES.has(d2)) return 'remote_rural';
  if (METRO_PREFIXES.has(originPin.slice(0, 2)) && METRO_PREFIXES.has(d2)) return 'metro';
  return 'national';
}

export function calculateVolumetricWeightKg(lengthCm: number, breadthCm: number, heightCm: number): number {
  const l = Math.max(1, Number(lengthCm) || 1);
  const b = Math.max(1, Number(breadthCm) || 1);
  const h = Math.max(1, Number(heightCm) || 1);
  return roundMoney((l * b * h) / LOGISTICS_DEFAULTS.VOLUMETRIC_DIVISOR);
}

interface TariffProfile {
  provider: LogisticsProviderId;
  courierPartnerName: string;
  serviceType: CarrierRateQuote['serviceType'];
  base500g: Record<CarrierRateQuote['zone'], number>;
  add500g: number;
  fuelPct: number;
  codMin: number;
  codPct: number;
  days: Record<CarrierRateQuote['zone'], [number, number]>;
  rating: number;
  supportsZones: CarrierRateQuote['zone'][];
}

const CARRIER_TARIFF_PROFILES: TariffProfile[] = [
  {
    provider: 'shiprocket',
    courierPartnerName: 'Shiprocket Recommended (Delhivery Air)',
    serviceType: 'air',
    base500g: { intra_city: 42, metro: 58, national: 68, remote_rural: 92, international: 1480 },
    add500g: 36,
    fuelPct: 0.08,
    codMin: 35,
    codPct: 0.018,
    days: { intra_city: [1, 2], metro: [2, 3], national: [3, 4], remote_rural: [4, 6], international: [5, 8] },
    rating: 4.7,
    supportsZones: ['intra_city', 'metro', 'national', 'remote_rural', 'international'],
  },
  {
    provider: 'shiprocket',
    courierPartnerName: 'Shiprocket Surface Economy',
    serviceType: 'surface',
    base500g: { intra_city: 34, metro: 46, national: 54, remote_rural: 76, international: 0 },
    add500g: 26,
    fuelPct: 0.07,
    codMin: 32,
    codPct: 0.016,
    days: { intra_city: [2, 3], metro: [3, 5], national: [4, 6], remote_rural: [6, 8], international: [0, 0] },
    rating: 4.5,
    supportsZones: ['intra_city', 'metro', 'national', 'remote_rural'],
  },
  {
    provider: 'delhivery',
    courierPartnerName: 'Delhivery Express Surface',
    serviceType: 'surface',
    base500g: { intra_city: 36, metro: 48, national: 57, remote_rural: 82, international: 0 },
    add500g: 28,
    fuelPct: 0.08,
    codMin: 35,
    codPct: 0.018,
    days: { intra_city: [1, 2], metro: [2, 4], national: [3, 5], remote_rural: [5, 7], international: [0, 0] },
    rating: 4.6,
    supportsZones: ['intra_city', 'metro', 'national', 'remote_rural'],
  },
  {
    provider: 'bluedart',
    courierPartnerName: 'Blue Dart Apex Air',
    serviceType: 'air',
    base500g: { intra_city: 58, metro: 78, national: 95, remote_rural: 125, international: 0 },
    add500g: 48,
    fuelPct: 0.12,
    codMin: 45,
    codPct: 0.02,
    days: { intra_city: [1, 1], metro: [1, 2], national: [2, 3], remote_rural: [3, 5], international: [0, 0] },
    rating: 4.8,
    supportsZones: ['intra_city', 'metro', 'national', 'remote_rural'],
  },
  {
    provider: 'xpressbees',
    courierPartnerName: 'Xpressbees Standard Surface',
    serviceType: 'surface',
    base500g: { intra_city: 33, metro: 44, national: 52, remote_rural: 74, international: 0 },
    add500g: 25,
    fuelPct: 0.07,
    codMin: 30,
    codPct: 0.015,
    days: { intra_city: [2, 3], metro: [3, 4], national: [4, 6], remote_rural: [6, 8], international: [0, 0] },
    rating: 4.4,
    supportsZones: ['intra_city', 'metro', 'national', 'remote_rural'],
  },
  {
    provider: 'shadowfax',
    courierPartnerName: 'Shadowfax Same-Day / Hyperlocal',
    serviceType: 'hyperlocal',
    base500g: { intra_city: 45, metro: 62, national: 75, remote_rural: 0, international: 0 },
    add500g: 30,
    fuelPct: 0.05,
    codMin: 30,
    codPct: 0.015,
    days: { intra_city: [0, 1], metro: [1, 2], national: [2, 4], remote_rural: [0, 0], international: [0, 0] },
    rating: 4.6,
    supportsZones: ['intra_city', 'metro', 'national'],
  },
  {
    provider: 'india_post',
    courierPartnerName: 'India Post Speed Post (EMS)',
    serviceType: 'express',
    base500g: { intra_city: 28, metro: 41, national: 49, remote_rural: 58, international: 980 },
    add500g: 22,
    fuelPct: 0.0,
    codMin: 25,
    codPct: 0.012,
    days: { intra_city: [2, 3], metro: [3, 5], national: [4, 7], remote_rural: [5, 8], international: [8, 14] },
    rating: 4.3,
    supportsZones: ['intra_city', 'metro', 'national', 'remote_rural', 'international'],
  },
  {
    provider: 'dtdc',
    courierPartnerName: 'DTDC Plus Air',
    serviceType: 'air',
    base500g: { intra_city: 46, metro: 64, national: 76, remote_rural: 102, international: 0 },
    add500g: 38,
    fuelPct: 0.1,
    codMin: 40,
    codPct: 0.018,
    days: { intra_city: [1, 2], metro: [2, 3], national: [3, 5], remote_rural: [5, 7], international: [0, 0] },
    rating: 4.4,
    supportsZones: ['intra_city', 'metro', 'national', 'remote_rural'],
  },
  {
    provider: 'ecom_express',
    courierPartnerName: 'Ecom Express EXS',
    serviceType: 'surface',
    base500g: { intra_city: 35, metro: 47, national: 55, remote_rural: 72, international: 0 },
    add500g: 27,
    fuelPct: 0.08,
    codMin: 32,
    codPct: 0.016,
    days: { intra_city: [2, 3], metro: [3, 4], national: [4, 6], remote_rural: [5, 7], international: [0, 0] },
    rating: 4.5,
    supportsZones: ['intra_city', 'metro', 'national', 'remote_rural'],
  },
  {
    provider: 'dhl',
    courierPartnerName: 'DHL Express Worldwide',
    serviceType: 'international',
    base500g: { intra_city: 145, metro: 195, national: 240, remote_rural: 0, international: 1850 },
    add500g: 420,
    fuelPct: 0.14,
    codMin: 0,
    codPct: 0,
    days: { intra_city: [1, 1], metro: [1, 2], national: [2, 3], remote_rural: [0, 0], international: [3, 5] },
    rating: 4.9,
    supportsZones: ['intra_city', 'metro', 'national', 'international'],
  },
  {
    provider: 'fedex',
    courierPartnerName: 'FedEx International Priority / Overnight',
    serviceType: 'international',
    base500g: { intra_city: 135, metro: 180, national: 225, remote_rural: 0, international: 1720 },
    add500g: 390,
    fuelPct: 0.13,
    codMin: 0,
    codPct: 0,
    days: { intra_city: [1, 1], metro: [1, 2], national: [2, 3], remote_rural: [0, 0], international: [3, 6] },
    rating: 4.8,
    supportsZones: ['intra_city', 'metro', 'national', 'international'],
  },
];

export function calculateCarrierQuotes(input: RateQuoteInput): CarrierRateQuote[] {
  const destCountry = (input.destinationCountry || LOGISTICS_DEFAULTS.COUNTRY_IN).toUpperCase();
  const originPin = (input.originPincode || LOGISTICS_DEFAULTS.ORIGIN_PINCODE).trim();
  const destPin = (input.destinationPincode || LOGISTICS_DEFAULTS.DESTINATION_PINCODE).trim();
  const zone = classifyShippingZone(originPin, destPin, destCountry);
  const deadWeightKg = Math.max(0.1, roundMoney(Number(input.deadWeightKg) || 0.5));
  const volumetricWeightKg = calculateVolumetricWeightKg(input.lengthCm, input.breadthCm, input.heightCm);
  const chargeableWeightKg = Math.max(deadWeightKg, volumetricWeightKg);
  const extraHalfKgSlabs = Math.max(0, Math.ceil((chargeableWeightKg - 0.5) / 0.5));

  const quotes: CarrierRateQuote[] = [];
  for (const profile of CARRIER_TARIFF_PROFILES) {
    if (input.enabledProviders && !input.enabledProviders.includes(profile.provider)) {
      continue;
    }
    const def = CONNECTOR_MAP[profile.provider];
    const zoneSupported = profile.supportsZones.includes(zone);
    const codSupported = input.paymentMode !== 'cod' || Boolean(def.supportsCod);
    const serviceable = zoneSupported && codSupported;

    if (!serviceable) {
      quotes.push({
        provider: profile.provider,
        providerName: def.shortName,
        courierPartnerName: profile.courierPartnerName,
        serviceType: profile.serviceType,
        serviceable: false,
        reasonIfUnavailable: !zoneSupported
          ? `${def.shortName} does not serve ${zone.replace('_', ' ')} lanes for this service.`
          : `${def.shortName} supports Prepaid only (COD unavailable).`,
        deadWeightKg,
        volumetricWeightKg,
        chargeableWeightKg,
        zone,
        baseFreight: 0,
        fuelSurcharge: 0,
        codFee: 0,
        gstAmount: 0,
        totalRate: 0,
        currency: CURRENCY_DEFAULTS.INR_CODE,
        estimatedDays: 'N/A',
        minDays: 99,
        maxDays: 99,
        rating: profile.rating,
        badges: [],
      });
      continue;
    }

    const slabMultiplier = zone === 'international' ? profile.add500g : Math.min(profile.add500g, 80);
    const baseFreight = roundMoney(profile.base500g[zone] + extraHalfKgSlabs * slabMultiplier);
    const fuelSurcharge = roundMoney(baseFreight * profile.fuelPct);
    const codFee =
      input.paymentMode === 'cod'
        ? roundMoney(Math.max(profile.codMin, Math.max(0, input.declaredValue) * profile.codPct))
        : 0;
    const subtotal = baseFreight + fuelSurcharge + codFee;
    const gstAmount = zone === 'international' ? 0 : roundMoney(subtotal * LOGISTICS_DEFAULTS.INDIA_GST_RATE);
    const totalRate = roundMoney(subtotal + gstAmount);
    const [minDays, maxDays] = profile.days[zone];
    const estimatedDays =
      minDays === 0 ? 'Same Day – 24 hrs' : minDays === maxDays ? `${minDays} business day` : `${minDays}–${maxDays} business days`;

    const badges: CarrierRateQuote['badges'] = [];
    if (profile.provider === 'india_post' && zone === 'remote_rural') badges.push('Rural Reach');
    if (zone === 'international') badges.push('International');

    quotes.push({
      provider: profile.provider,
      providerName: def.shortName,
      courierPartnerName: profile.courierPartnerName,
      serviceType: profile.serviceType,
      serviceable: true,
      deadWeightKg,
      volumetricWeightKg,
      chargeableWeightKg,
      zone,
      baseFreight,
      fuelSurcharge,
      codFee,
      gstAmount,
      totalRate,
      currency: 'INR',
      estimatedDays,
      minDays,
      maxDays,
      rating: profile.rating,
      badges,
    });
  }

  const serviceableQuotes = quotes.filter((q) => q.serviceable);
  if (serviceableQuotes.length > 0) {
    const cheapest = [...serviceableQuotes].sort((a, b) => a.totalRate - b.totalRate)[0];
    const fastest = [...serviceableQuotes].sort((a, b) => a.minDays - b.minDays || a.totalRate - b.totalRate)[0];
    const recommended = [...serviceableQuotes].sort(
      (a, b) => a.totalRate * 0.6 + a.maxDays * 25 - a.rating * 15 - (b.totalRate * 0.6 + b.maxDays * 25 - b.rating * 15),
    )[0];
    cheapest.badges.push('Cheapest');
    fastest.badges.push('Fastest');
    recommended.badges.push('Recommended');
  }

  return quotes.sort((a, b) => {
    if (a.serviceable !== b.serviceable) return a.serviceable ? -1 : 1;
    return a.totalRate - b.totalRate;
  });
}

// ==================== MARKETPLACE MAPPERS, FEEDS & SETTLEMENTS ====================

export function computeChannelPrice(basePrice: number, markupPercent: number, exchangeRate = 1): number {
  const converted = basePrice * exchangeRate;
  return roundMoney(Math.max(1, converted * (1 + (Number(markupPercent) || 0) / 100)));
}

export function generateExternalListingId(provider: MarketplaceProviderId, sku: string): string {
  const clean = sku.replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 8).padEnd(6, '0');
  switch (provider) {
    case 'amazon':
      return `B0${clean.slice(0, 8).padEnd(8, 'X')}`;
    case 'flipkart':
      return `FSN${clean}IND`;
    case 'snapdeal':
      return `SDL${clean}`;
    case 'myntra':
      return `MYN-${clean}`;
    case 'nykaa':
      return `NYK-${clean}`;
    case 'nykaa_fashion':
      return `NYF-${clean}`;
    case 'indiamart':
      return `IM-${clean}`;
    case 'ebay':
      return `EBY-${clean}`;
    case 'meesho':
      return `MSH-${clean}`;
    case 'jiomart':
      return `JIO-${clean}`;
    case 'walmart':
      return `WMT-${clean}`;
    case 'etsy':
      return `ETS-${clean}`;
  }
}

export function buildMarketplaceProductPayload(
  provider: MarketplaceProviderId,
  product: Product,
  externalListingId: string,
  channelPrice: number,
  allocatedStock: number,
  currency: string,
): Record<string, unknown> {
  if (provider === 'amazon') {
    return {
      productType: 'PRODUCT',
      sku: product.sku,
      requirements: 'LISTING',
      attributes: {
        merchant_suggested_asin: [{ value: externalListingId }],
        item_name: [{ value: product.title, language_tag: 'en_IN' }],
        purchasable_offer: [{ currency, our_price: [{ schedule: [{ value_with_tax: channelPrice }] }] }],
        fulfillment_availability: [{ fulfillment_channel_code: 'DEFAULT', quantity: allocatedStock }],
      },
    };
  }
  if (provider === 'flipkart') {
    return {
      sku: product.sku,
      fsn: externalListingId,
      listing_status: allocatedStock > 0 ? 'ACTIVE' : 'INACTIVE',
      price: { mrp: roundMoney(channelPrice * 1.15), selling_price: channelPrice, currency },
      inventory: { available: allocatedStock },
      tax: { hsn: product.hsnCode || '998314', tax_code: 'GST_18' },
    };
  }
  if (provider === 'ebay') {
    return {
      sku: product.sku,
      offerId: externalListingId,
      marketplaceId: 'EBAY_US',
      format: 'FIXED_PRICE',
      availableQuantity: allocatedStock,
      pricingSummary: { price: { value: channelPrice.toFixed(2), currency } },
      product: { title: product.title, description: product.description },
    };
  }
  if (provider === 'indiamart') {
    return {
      productId: externalListingId,
      productName: product.title,
      sku: product.sku,
      price: channelPrice,
      currency,
      minOrderQuantity: product.minOrderQty || 5,
      hsnCode: product.hsnCode || '998314',
      inStock: allocatedStock > 0,
    };
  }
  return {
    provider,
    externalListingId,
    sku: product.sku,
    title: product.title,
    price: channelPrice,
    mrp: roundMoney(channelPrice * 1.15),
    currency,
    quantity: allocatedStock,
    hsn: product.hsnCode || '998314',
    status: allocatedStock > 0 ? 'ACTIVE' : 'OUT_OF_STOCK',
  };
}

function escapeCsvFormulaSafe(val: string | number): string {
  let str = String(val ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function generateMarketplaceCatalogFeedCsv(
  provider: MarketplaceProviderId,
  products: Product[],
  markupPercent: number,
  exchangeRate: number,
): string {
  const def = CONNECTOR_MAP[provider];
  const headers = [
    'sku',
    def.externalIdLabel.toLowerCase().replace(/[^a-z0-9]+/g, '_'),
    'title',
    'channel_price',
    'mrp',
    'currency',
    'quantity',
    'hsn_code',
    'weight_kg',
    'status',
  ];
  const rows = products.map((p) => {
    const channelPrice = computeChannelPrice(p.price, markupPercent, exchangeRate);
    const mrp = roundMoney(channelPrice * 1.15);
    const qty = p.variants.length ? p.variants.reduce((s, v) => s + v.stock, 0) : p.stock;
    return [
      p.sku,
      generateExternalListingId(provider, p.sku),
      p.title,
      channelPrice.toFixed(2),
      mrp.toFixed(2),
      def.currency,
      qty,
      p.hsnCode || '998314',
      p.weightKg || 0.5,
      p.status,
    ]
      .map(escapeCsvFormulaSafe)
      .join(',');
  });
  return [headers.join(','), ...rows].join('\n');
}

export interface MarketplaceSettlementLedger {
  provider: MarketplaceProviderId;
  providerName: string;
  currency: string;
  orderCount: number;
  grossSales: number;
  commissionRatePercent: number;
  commissionFee: number;
  closingAndShippingFees: number;
  tcsGstWithheld: number;
  netPayable: number;
}

export function computeMarketplaceSettlement(
  provider: MarketplaceProviderId,
  orders: Order[],
): MarketplaceSettlementLedger {
  const def = CONNECTOR_MAP[provider];
  const matching = orders.filter((o) => o.marketplaceProvider === provider && o.status !== 'cancelled');
  const grossSales = roundMoney(matching.reduce((sum, o) => sum + o.total, 0));
  const rate = def.commissionRatePercent ?? 10;
  const commissionFee = roundMoney(grossSales * (rate / 100));
  const closingAndShippingFees = roundMoney(matching.length * (def.closingFeeBase ?? 20));
  const tcsGstWithheld = def.currency === 'INR' ? roundMoney(grossSales * 0.01) : 0; // 1% Indian GST TCS u/s 52
  const netPayable = roundMoney(Math.max(0, grossSales - commissionFee - closingAndShippingFees - tcsGstWithheld));
  return {
    provider,
    providerName: def.shortName,
    currency: def.currency,
    orderCount: matching.length,
    grossSales,
    commissionRatePercent: rate,
    commissionFee,
    closingAndShippingFees,
    tcsGstWithheld,
    netPayable,
  };
}

// ==================== CARRIER AWB & TRACKING STATE MACHINE ====================

export function generateProviderAwb(provider: LogisticsProviderId, suffixHex: string): string {
  const num = parseInt(suffixHex.slice(0, 8), 16).toString().padStart(9, '0').slice(0, 9);
  if (provider === 'india_post') {
    return `EE${num}IN`;
  }
  const prefix = CONNECTOR_MAP[provider]?.awbPrefix || 'ECB';
  return `${prefix}${num}`;
}

export function buildCarrierBookingPayload(
  provider: LogisticsProviderId,
  shipment: Pick<
    LogisticsShipmentRecord,
    | 'orderNumber'
    | 'awbNumber'
    | 'originPincode'
    | 'destinationPincode'
    | 'destinationCountry'
    | 'recipientName'
    | 'recipientPhone'
    | 'recipientAddress'
    | 'chargeableWeightKg'
    | 'dimensionsCm'
    | 'paymentMode'
    | 'codAmount'
    | 'declaredValue'
    | 'serviceType'
    | 'direction'
    | 'customsHsCode'
  >,
): Record<string, unknown> {
  if (provider === 'shiprocket') {
    return {
      order_id: shipment.orderNumber,
      pickup_location: shipment.originPincode,
      billing_customer_name: shipment.recipientName,
      billing_address: shipment.recipientAddress,
      billing_pincode: shipment.destinationPincode,
      billing_country: shipment.destinationCountry,
      billing_phone: shipment.recipientPhone,
      payment_method: shipment.paymentMode === 'cod' ? 'COD' : 'Prepaid',
      sub_total: shipment.declaredValue,
      length: shipment.dimensionsCm.length,
      breadth: shipment.dimensionsCm.breadth,
      height: shipment.dimensionsCm.height,
      weight: shipment.chargeableWeightKg,
    };
  }
  if (provider === 'delhivery') {
    return {
      format: 'json',
      data: {
        shipments: [
          {
            waybill: shipment.awbNumber,
            order: shipment.orderNumber,
            name: shipment.recipientName,
            add: shipment.recipientAddress,
            pin: shipment.destinationPincode,
            phone: shipment.recipientPhone,
            payment_mode: shipment.direction === 'reverse_qc' ? 'Pickup' : shipment.paymentMode === 'cod' ? 'COD' : 'Prepaid',
            cod_amount: shipment.codAmount,
            weight: Math.round(shipment.chargeableWeightKg * 1000),
            shipping_mode: shipment.serviceType === 'air' ? 'Express' : 'Surface',
          },
        ],
      },
    };
  }
  if (provider === 'dhl' || provider === 'fedex') {
    return {
      carrier: provider.toUpperCase(),
      serviceType: shipment.serviceType,
      shipperPostalCode: shipment.originPincode,
      recipient: {
        name: shipment.recipientName,
        phone: shipment.recipientPhone,
        address: shipment.recipientAddress,
        postalCode: shipment.destinationPincode,
        countryCode: shipment.destinationCountry,
      },
      packages: [
        {
          weightKg: shipment.chargeableWeightKg,
          dimensionsCm: shipment.dimensionsCm,
          declaredValue: shipment.declaredValue,
          hsCode: shipment.customsHsCode || '940520',
        },
      ],
    };
  }
  return {
    carrier: provider,
    awb: shipment.awbNumber,
    orderReference: shipment.orderNumber,
    direction: shipment.direction,
    serviceType: shipment.serviceType,
    originPincode: shipment.originPincode,
    destinationPincode: shipment.destinationPincode,
    paymentMode: shipment.paymentMode,
    codAmount: shipment.codAmount,
    weightKg: shipment.chargeableWeightKg,
    dimensionsCm: shipment.dimensionsCm,
  };
}

export const FORWARD_TRACKING_PROGRESSION: readonly {
  status: LogisticsShipmentStatus;
  activity: string;
  locationFn: (origin: string, dest: string) => string;
}[] = [
  { status: 'manifested', activity: 'AWB generated and electronic manifest transmitted to carrier', locationFn: (o) => `Origin Warehouse (${o})` },
  { status: 'pickup_scheduled', activity: 'Pickup slot assigned to field executive', locationFn: (o) => `Origin Hub (${o})` },
  { status: 'picked_up', activity: 'Shipment scanned and picked up from merchant facility', locationFn: (o) => `Origin Sortation Center (${o})` },
  { status: 'in_transit', activity: 'Bagged and departed via linehaul network toward destination hub', locationFn: (_o, d) => `Regional Transit Hub (${d.slice(0, 2)}xxxx)` },
  { status: 'out_for_delivery', activity: 'Assigned to delivery executive — out for doorstep delivery', locationFn: (_o, d) => `Destination Delivery Center (${d})` },
  { status: 'delivered', activity: 'Delivered to consignee with digital POD verification', locationFn: (_o, d) => `Consignee Address (${d})` },
];

export function getNextTrackingMilestone(current: LogisticsShipmentStatus): (typeof FORWARD_TRACKING_PROGRESSION)[number] | null {
  if (current === 'delivered' || current === 'cancelled' || current === 'rto_delivered') return null;
  if (current === 'ndr_pending') {
    return FORWARD_TRACKING_PROGRESSION[4]; // Out for re-attempt
  }
  if (current === 'rto_initiated') {
    return {
      status: 'rto_delivered',
      activity: 'RTO shipment returned and handed over to origin warehouse',
      locationFn: (o) => `Origin Warehouse (${o})`,
    };
  }
  const idx = FORWARD_TRACKING_PROGRESSION.findIndex((m) => m.status === current);
  if (idx < 0 || idx + 1 >= FORWARD_TRACKING_PROGRESSION.length) return null;
  return FORWARD_TRACKING_PROGRESSION[idx + 1];
}
