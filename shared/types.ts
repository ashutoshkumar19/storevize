import type { UiLibraryId } from './ui-libraries';

export type { UiLibraryId };
export type PlatformRole = 'merchant' | 'super_admin';
export type StoreRole = 'owner' | 'admin' | 'manager' | 'staff' | 'pos_cashier';

export type ThemeId =
  // Core 6 + 25 existing themes (31)
  | 'minimal-luxury'
  | 'modern-fashion'
  | 'electronics-tech'
  | 'lifestyle-home'
  | 'general-commerce'
  | 'boutique-artisan'
  | 'indian-heritage'
  | 'd2c-ayurveda'
  | 'handloom-craft'
  | 'fine-jewelry'
  | 'fragrance-noir'
  | 'watch-horology'
  | 'streetwear-drop'
  | 'athletic-pro'
  | 'eyewear-optical'
  | 'nordic-furniture'
  | 'floral-botanical'
  | 'organic-grocer'
  | 'specialty-coffee'
  | 'bakery-patisserie'
  | 'beauty-clinical'
  | 'pharmacy-health'
  | 'gaming-gear'
  | 'saas-digital'
  | 'auto-moto'
  | 'wholesale-b2b'
  | 'outdoor-trail'
  | 'pet-boutique'
  | 'kids-playful'
  | 'bookshop-press'
  | 'music-vinyl'
  // 50 new storefront themes (total 81)
  | 'banarasi-silk'
  | 'kerala-spice'
  | 'kashmir-pashmina'
  | 'mumbai-street'
  | 'diwali-festive'
  | 'swiss-atelier'
  | 'pearl-bridal'
  | 'bespoke-leather'
  | 'haute-couture'
  | 'marble-gallery'
  | 'denim-selvedge'
  | 'lingerie-silk'
  | 'sneaker-vault'
  | 'linen-resort'
  | 'tailored-menswear'
  | 'modest-couture'
  | 'korean-glass-skin'
  | 'organic-apothecary'
  | 'luxury-makeup'
  | 'clean-haircare'
  | 'mens-grooming'
  | 'spa-aromatherapy'
  | 'japandi-zen'
  | 'mediterranean-clay'
  | 'kitchen-culinary'
  | 'lighting-atelier'
  | 'smart-home-minimal'
  | 'craft-chocolate'
  | 'artisan-wine'
  | 'tea-ceremony'
  | 'cloud-kitchen'
  | 'protein-nutrition'
  | 'camera-optics'
  | 'drone-robotics'
  | 'smart-wearables'
  | 'modular-synth'
  | 'pc-workstation'
  | 'cycling-pro'
  | 'surf-coastal'
  | 'yoga-pilates'
  | 'golf-clubhouse'
  | 'mega-marketplace'
  | 'industrial-mro'
  | 'office-ergonomics'
  | 'medical-equipment'
  | 'online-academy'
  | 'creative-assets'
  | 'salon-booking'
  | 'travel-luggage'
  | 'curated-gifting'
  // 10 automobile & accessories storefront themes
  | 'ev-mobility'
  | 'supercar-carbon'
  | 'offroad-overland'
  | 'oem-parts-hub'
  | 'car-detailing'
  | 'classic-heritage-motors'
  | 'moto-rider-gear'
  | 'wheel-tire-pro'
  | 'fleet-commercial-parts'
  | 'car-audio-tech'
  // 9 traditional, aesthetic, modern, Indic & continental themes (total 100)
  | 'kashi-brass-silk'
  | 'jaipur-blockprint'
  | 'ayurveda-vedic'
  | 'amalfi-limonata'
  | 'parisian-boulangerie'
  | 'alpine-horology'
  | 'kyoto-ryokan'
  | 'nordic-saas-digital'
  | 'cyber-robotics';

export type ProductType = 'physical' | 'digital' | 'downloadable' | 'service' | 'bundle' | 'subscription';
export type ProductStatus = 'active' | 'draft' | 'archived';

export type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'processing'
  | 'shipped'
  | 'delivered'
  | 'cancelled'
  | 'refunded';

export type PaymentStatus = 'unpaid' | 'authorized' | 'paid' | 'partially_refunded' | 'refunded' | 'failed';
export type FulfillmentStatus = 'unfulfilled' | 'partial' | 'fulfilled' | 'returned';

export interface Tenant {
  id: string;
  name: string;
  slug: string;
  plan: 'open-source-self-hosted' | 'community-cloud';
  status: 'active' | 'suspended';
  createdAt: string;
}

export interface MerchantUser {
  id: string;
  tenantId: string;
  email: string;
  name: string;
  passwordHash: string;
  passwordSalt: string;
  emailVerified: boolean;
  platformRole: PlatformRole;
  storeRoles: Record<string, StoreRole>;
  createdAt: string;
}

export interface CurrencyRate {
  code: string;
  symbol: string;
  name: string;
  rateFromBase: number;
  updatedAt: string;
  source: 'manual' | 'ecb-feed' | 'rbi-feed';
}

export type SocialLoginProviderId = 'google' | 'facebook' | 'instagram' | 'x' | 'apple';

export interface SocialLoginProviderConfig {
  enabled: boolean;
  clientId?: string;
  clientSecret?: string;
}

export interface Store {
  id: string;
  tenantId: string;
  name: string;
  slug: string;
  tagline: string;
  logoText: string;
  email: string;
  phone: string;
  address: string;
  country: string;
  defaultCurrency: string;
  supportedCurrencies: string[];
  defaultLocale: string;
  supportedLocales: string[];
  supportedCountries?: string[];
  showRegionSelector?: boolean;
  socialLogins?: Partial<Record<SocialLoginProviderId, SocialLoginProviderConfig>>;
  timezone: string;
  customDomain: string;
  activeThemeId: ThemeId;
  industryId?: string;
  storeTypeMode?: 'preset' | 'custom';
  published: boolean;
  environmentMode?: 'sandbox' | 'production';
  seoTitle: string;
  seoDescription: string;
  taxInclusivePricing: boolean;
  guestCheckoutEnabled: boolean;
  analyticsGaId: string;
  metaPixelId: string;
  createdAt: string;
}

export interface Category {
  id: string;
  storeId: string;
  tenantId: string;
  name: string;
  slug: string;
  parentId: string | null;
  description: string;
  sortOrder: number;
}

export interface ProductVariant {
  id: string;
  sku: string;
  barcode: string;
  title: string;
  options: Record<string, string>;
  price: number;
  compareAtPrice?: number;
  costPrice: number;
  stock: number;
  weightKg: number;
}

export type ProductOptionType = 'dropdown' | 'radio' | 'swatch' | 'checkbox' | 'text' | 'date';

export interface ProductOptionChoice {
  id?: string;
  label: string;
  priceModifier?: number; // Delta in store base currency (e.g., +15 or 0)
  priceDelta?: number; // Alias for priceModifier
  colorHex?: string; // Used when option type is 'swatch'
}

export interface ProductOption {
  id: string;
  name: string;
  type: ProductOptionType;
  required: boolean;
  placeholder?: string;
  priceModifier?: number; // Used for text/date/single checkbox
  priceDelta?: number; // Alias for priceModifier
  choices?: ProductOptionChoice[];
}

export interface VolumeTier {
  minQty: number;
  discountPercent: number;
}

export interface BundleItem {
  productId: string;
  title?: string;
  quantity: number;
}

export interface Product {
  id: string;
  storeId: string;
  tenantId: string;
  title: string;
  slug: string;
  description: string;
  type: ProductType;
  status: ProductStatus;
  featured: boolean;
  categoryId: string;
  tags: string[];
  sku: string;
  barcode: string;
  price: number;
  compareAtPrice?: number;
  costPrice: number;
  stock: number;
  reservedStock: number;
  lowStockThreshold: number;
  weightKg: number;
  dimensionsCm: string;
  images: string[];
  videos?: string[];
  videoUrl?: string;
  downloadUrl?: string;
  variants: ProductVariant[];
  productOptions?: ProductOption[];
  attributes: Record<string, string>;
  customFields: Record<string, string>;
  compatibility?: Omit<ProductCompatibilityRecord, 'id' | 'storeId' | 'tenantId' | 'productId'>[];
  volumeTiers: VolumeTier[];
  bundleItems: BundleItem[];
  subscriptionInterval?: 'weekly' | 'monthly' | 'quarterly' | 'annual';
  subscriptionDiscountPercent?: number;
  seoTitle: string;
  seoDescription: string;
  taxable: boolean;
  hsnCode?: string;
  minOrderQty?: number;
  rating: number;
  reviewCount: number;
  translations: Record<string, { title?: string; description?: string }>;
  createdAt: string;
  updatedAt: string;
}

export interface ProductReview {
  id: string;
  storeId: string;
  productId: string;
  authorName: string;
  rating: number;
  comment: string;
  verifiedPurchase: boolean;
  createdAt: string;
}

export interface Warehouse {
  id: string;
  storeId: string;
  tenantId: string;
  name: string;
  code: string;
  address: string;
  isPosLocation: boolean;
  isDefault: boolean;
}

export interface WarehouseStock {
  warehouseId: string;
  productId: string;
  onHand: number;
  reserved: number;
  incoming: number;
  batchCode?: string;
  reorderPoint: number;
}

export interface StockMovement {
  id: string;
  storeId: string;
  tenantId: string;
  productId: string;
  warehouseId: string;
  delta: number;
  reason: 'order' | 'pos_sale' | 'restock' | 'transfer' | 'adjustment' | 'return' | 'purchase_order';
  referenceId: string;
  actor: string;
  createdAt: string;
}

export interface Supplier {
  id: string;
  storeId: string;
  tenantId: string;
  name: string;
  contactName: string;
  email: string;
  leadTimeDays: number;
  currency: string;
}

export interface PurchaseOrder {
  id: string;
  storeId: string;
  tenantId: string;
  poNumber: string;
  supplierId: string;
  warehouseId: string;
  status: 'draft' | 'ordered' | 'partial_received' | 'received';
  expectedDate: string;
  items: { productId: string; sku: string; orderedQty: number; receivedQty: number; unitCost: number }[];
  totalCost: number;
  createdAt: string;
}

export interface Customer {
  id: string;
  storeId: string;
  tenantId: string;
  email: string;
  name: string;
  phoneCountryCode?: string;
  phone: string;
  group: 'retail' | 'vip' | 'wholesale';
  tags: string[];
  notes: string;
  storeCredit: number;
  loyaltyPoints: number;
  addresses: { label: string; line1: string; city: string; region: string; postalCode: string; country: string }[];
  companyId?: string;
  totalSpent: number;
  orderCount: number;
  passwordHash?: string;
  passwordSalt?: string;
  authProvider?: 'email' | SocialLoginProviderId;
  providerUserId?: string;
  createdAt: string;
}

export interface OrderItem {
  productId: string;
  variantId?: string;
  title: string;
  sku: string;
  quantity: number;
  unitPrice: number;
  taxAmount?: number;
  lineTotal: number;
  image?: string;
  selectedOptions?: Record<string, string | string[]>;
  serialNumbers?: string[];
  notes?: string;
}

export interface OrderHistoryEvent {
  at: string;
  actor: string;
  event: string;
  note?: string;
}

export interface Order {
  id: string;
  storeId: string;
  tenantId: string;
  orderNumber: string;
  channel: 'storefront' | 'pos' | 'b2b' | 'subscription' | 'marketplace' | 'headless_api' | 'manual';
  customerId?: string;
  customerName: string;
  customerEmail: string;
  currency: string;
  exchangeRateToBase: number;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  fulfillmentStatus: FulfillmentStatus;
  paymentProvider: 'phonepe' | 'paytm' | 'razorpay' | 'stripe' | 'paypal' | 'cod' | 'bank_transfer' | 'pos_cash' | 'pos_card' | 'pos_upi' | 'pos_split' | 'net_terms';
  paymentReference?: string;
  items: OrderItem[];
  subtotal: number;
  discountTotal: number;
  discountCode?: string;
  giftCardRedeemed: number;
  shippingTotal: number;
  shippingMethod: string;
  taxTotal: number;
  total: number;
  refundedTotal: number;
  shippingAddress: { line1: string; city: string; region: string; postalCode: string; country: string };
  trackingNumber?: string;
  carrier?: string;
  externalOrderId?: string;
  marketplaceProvider?: MarketplaceProviderId;
  notes: string;
  internalComments: string[];
  history: OrderHistoryEvent[];
  createdAt: string;
  updatedAt: string;
}

export interface ReturnRma {
  id: string;
  storeId: string;
  tenantId: string;
  rmaNumber: string;
  orderId: string;
  orderNumber: string;
  customerName: string;
  reason: string;
  type: 'refund' | 'exchange' | 'store_credit';
  status: 'requested' | 'approved' | 'received' | 'completed' | 'rejected';
  restockItems: boolean;
  refundAmount: number;
  createdAt: string;
}

export interface Discount {
  id: string;
  storeId: string;
  tenantId: string;
  code: string;
  title: string;
  type: 'percentage' | 'fixed' | 'free_shipping' | 'buy_x_get_y';
  value: number;
  automatic: boolean;
  minOrderValue: number;
  customerGroup?: 'retail' | 'vip' | 'wholesale';
  usageCount: number;
  usageLimit?: number;
  expiresAt?: string;
  active: boolean;
}

export interface GiftCard {
  id: string;
  storeId: string;
  tenantId: string;
  code: string;
  recipientEmail: string;
  initialBalance: number;
  currentBalance: number;
  currency: string;
  active: boolean;
  expiresAt?: string;
  transactions: { at: string; delta: number; note: string }[];
  createdAt: string;
}

export interface SubscriptionPlanRecord {
  id: string;
  storeId: string;
  tenantId: string;
  customerId: string;
  customerName: string;
  productId: string;
  productTitle: string;
  interval: 'weekly' | 'monthly' | 'annual';
  price: number;
  currency: string;
  status: 'active' | 'paused' | 'past_due' | 'cancelled';
  nextBillingDate: string;
  retryCount: number;
  createdAt: string;
}

export interface B2bCompany {
  id: string;
  storeId: string;
  tenantId: string;
  name: string;
  taxId: string;
  taxExempt: boolean;
  netTermsDays: number;
  creditLimit: number;
  creditUsed: number;
  wholesaleDiscountPercent: number;
  minOrderQty: number;
  buyers: { name: string; email: string; role: 'approver' | 'buyer' }[];
  approved: boolean;
}

export interface B2bQuote {
  id: string;
  storeId: string;
  tenantId: string;
  quoteNumber: string;
  companyId: string;
  companyName: string;
  status: 'requested' | 'negotiating' | 'approved' | 'converted' | 'declined';
  items: { productId: string; title: string; quantity: number; unitPrice: number }[];
  subtotal: number;
  notes: string;
  convertedOrderId?: string;
  createdAt: string;
}

export interface SupportTicket {
  id: string;
  storeId: string;
  tenantId: string;
  ticketNumber: string;
  customerEmail: string;
  customerName: string;
  orderNumber?: string;
  subject: string;
  status: 'open' | 'pending' | 'resolved';
  assignee: string;
  messages: { at: string; sender: 'customer' | 'agent' | 'internal'; author: string; body: string }[];
  createdAt: string;
}

export type PageSectionType =
  | 'promo-banner'
  | 'hero'
  | 'finder-bar'
  | 'featured-products'
  | 'collection-grid'
  | 'shop-the-look'
  | 'comparison-matrix'
  | 'specs-spotlight'
  | 'editorial-story'
  | 'maker-provenance'
  | 'faq-accordion'
  | 'testimonials'
  | 'gallery'
  | 'newsletter'
  | 'custom-notice'
  | 'rich-html';

export type LinkTargetType =
  | 'system'
  | 'cms_page'
  | 'product'
  | 'category'
  | 'collection'
  | 'anchor'
  | 'external';

export interface LinkTargetRef {
  type: LinkTargetType;
  refId?: string;
  slug?: string;
  url?: string;
  label?: string;
}

export interface PageSection {
  id: string;
  type: PageSectionType;
  visible: boolean;
  visibility?: {
    desktop?: boolean;
    tablet?: boolean;
    mobile?: boolean;
  };
  title: string;
  subtitle: string;
  ctaLabel?: string;
  ctaTarget?: string;
  ctaLinkRef?: LinkTargetRef;
  secondaryCtaLabel?: string;
  secondaryCtaTarget?: string;
  secondaryCtaLinkRef?: LinkTargetRef;
  badgeText?: string;
  imageUrl?: string;
  body?: string;
  htmlContent?: string;
  alignment?: 'left' | 'center' | 'right';
  imagePosition?: 'left' | 'right' | 'background' | 'top';
  layoutVariant?: 'default' | 'compact' | 'spacious' | 'split' | 'full-bleed';
  columns?: 2 | 3 | 4;
  paddingY?: 'none' | 'sm' | 'md' | 'lg' | 'xl';
  backgroundColor?: string;
  textColor?: string;
  overlayOpacity?: number;
  items?: { title: string; subtitle?: string; quote?: string; author?: string; role?: string; image?: string; target?: string; linkRef?: LinkTargetRef }[];
}

export interface StorefrontNavLink {
  id: string;
  label: string;
  target: string;
  linkRef?: LinkTargetRef;
  visible: boolean;
  openInNewTab?: boolean;
  column?: 'shop' | 'company' | 'support';
  children?: StorefrontNavLink[];
}

export interface ThemeConfig {
  id: string;
  storeId: string;
  tenantId: string;
  themeId: ThemeId;
  uiLibrary?: UiLibraryId;
  primaryColor: string;
  accentColor: string;
  backgroundColor: string;
  surfaceColor: string;
  textColor: string;
  announcementBgColor?: string;
  announcementTextColor?: string;
  headerBgColor?: string;
  headerTextColor?: string;
  footerBgColor?: string;
  footerTextColor?: string;
  buttonRadius: 'none' | 'sm' | 'md' | 'full';
  cardStyle: 'gallery' | 'bordered' | 'editorial' | 'technical';
  headerStyle: 'centered' | 'split' | 'compact';
  showAnnouncement: boolean;
  announcementText: string;
  headingFont?: 'display' | 'sans' | 'serif' | 'mono';
  bodyFont?: 'sans' | 'serif' | 'mono';
  fontSizeScale?: 'sm' | 'md' | 'lg';
  headingSizeScale?: 'sm' | 'md' | 'lg';
  containerWidth?: 'narrow' | 'standard' | 'wide' | 'full';
  gridColumns?: 2 | 3 | 4;
  sectionSpacing?: 'compact' | 'comfortable' | 'spacious';
  heroLayoutOverride?: string;
  pageArchitectureOverride?: string;
  pdpArchitectureOverride?: string;
  cardVariantOverride?: string;
  industryWidgetOverrides?: Record<string, boolean>;
  logoText?: string;
  logoImageUrl?: string;
  faviconUrl?: string;
  headerSticky?: boolean;
  headerShowSearch?: boolean;
  headerShowCurrency?: boolean;
  headerShowLocale?: boolean;
  headerLinks?: StorefrontNavLink[];
  footerStyle?: 'minimal' | 'columns' | 'editorial';
  footerText?: string;
  footerLinks?: StorefrontNavLink[];
  sections: PageSection[];
  publishedAt: string;
  previousSnapshots: { savedAt: string; themeId: ThemeId; uiLibrary?: UiLibraryId; primaryColor: string; accentColor: string; sections: PageSection[] }[];
}

export type PagePlacementLocation =
  | 'header'
  | 'footer_shop'
  | 'footer_company'
  | 'footer_support'
  | 'pdp_tab'
  | 'pdp_callout'
  | 'checkout_notice'
  | 'announcement';

export interface CmsPage {
  id: string;
  storeId: string;
  tenantId: string;
  slug: string;
  title: string;
  kind: 'page' | 'blog' | 'policy' | 'landing';
  status: 'published' | 'draft';
  content: string;
  blocks?: PageSection[];
  placements?: PagePlacementLocation[];
  layoutSettings?: {
    containerWidth?: 'narrow' | 'standard' | 'wide' | 'full';
    showHeader?: boolean;
    showFooter?: boolean;
    showBreadcrumb?: boolean;
    hideOnMobile?: boolean;
  };
  seoTitle: string;
  seoDescription: string;
  updatedAt: string;
}

export interface ShippingMethod {
  id: string;
  name: string;
  type: 'flat' | 'free' | 'weight_based' | 'price_based' | 'local_pickup';
  rate: number;
  freeOver?: number;
  ratePerKg?: number;
  carrierAdapter?: 'manual' | 'shippo' | 'shiprocket';
  estimatedDays: string;
}

export interface ShippingZone {
  id: string;
  storeId: string;
  tenantId: string;
  name: string;
  countries: string[];
  methods: ShippingMethod[];
}

export interface TaxRule {
  id: string;
  storeId: string;
  tenantId: string;
  name: string;
  country: string;
  region: string;
  ratePercent: number;
  appliesToShipping: boolean;
  active: boolean;
}

export interface PaymentGatewayConfig {
  id: string;
  storeId: string;
  provider: 'phonepe' | 'paytm' | 'razorpay' | 'stripe' | 'paypal' | 'cod' | 'bank_transfer';
  label: string;
  enabled: boolean;
  mode: 'sandbox' | 'live';
  credentialsConfigured: boolean;
  requiredEnvVars: string[];
  instructions?: string;
  supportedCurrencies?: string[];
}

export interface SalesChannelAdapter {
  id: string;
  storeId: string;
  provider: 'amazon' | 'ebay' | 'etsy' | 'walmart' | 'meta_shops' | 'google_merchant' | 'embedded_widget';
  name: string;
  status: 'connected' | 'requires_credentials' | 'syncing' | 'paused';
  syncedProductCount: number;
  lastSyncAt?: string;
  requiredCredentials: string[];
  lastError?: string;
}

export interface ApiKeyRecord {
  id: string;
  storeId: string;
  tenantId: string;
  name: string;
  prefix: string;
  scopes: string[];
  createdAt: string;
  lastUsedAt?: string;
  active: boolean;
}

export interface WebhookSubscription {
  id: string;
  storeId: string;
  tenantId: string;
  url: string;
  events: string[];
  active: boolean;
  signingSecretHint: string;
  deliveries: { id: string; at: string; event: string; statusCode: number; ok: boolean; durationMs: number }[];
}

export interface AutomationRule {
  id: string;
  storeId: string;
  tenantId: string;
  name: string;
  trigger: 'order.created' | 'payment.paid' | 'inventory.low' | 'customer.registered' | 'return.requested' | 'abandoned_cart';
  conditionField: string;
  conditionOperator: 'gte' | 'lte' | 'eq' | 'contains';
  conditionValue: string;
  actionType: 'send_email' | 'tag_customer' | 'notify_staff' | 'trigger_webhook' | 'update_order_status';
  actionConfig: string;
  active: boolean;
  runCount: number;
  lastRunAt?: string;
}

export interface AutomationExecutionLog {
  id: string;
  storeId: string;
  ruleId: string;
  ruleName: string;
  trigger: string;
  status: 'executed' | 'skipped' | 'failed';
  detail: string;
  at: string;
}

export interface PosRegisterSession {
  id: string;
  storeId: string;
  warehouseId: string;
  cashierName: string;
  status: 'open' | 'closed';
  openingFloat: number;
  cashSales: number;
  cardSales: number;
  upiSales?: number;
  taxCollected?: number;
  refundsTotal?: number;
  countedCash?: number;
  cashVariance?: number;
  orderCount: number;
  openedAt: string;
  closedAt?: string;
}

export interface PosHeldCart {
  id: string;
  storeId: string;
  tenantId: string;
  warehouseId: string;
  label: string;
  cashierName: string;
  customerId?: string;
  customerName?: string;
  customerEmail?: string;
  discountPercent: number;
  items: {
    productId: string;
    variantId?: string;
    title: string;
    sku: string;
    unitPrice: number;
    quantity: number;
    serialNumbers?: string[];
    notes?: string;
  }[];
  context?: Record<string, string>;
  createdAt: string;
}

export interface PosServiceOrder {
  id: string;
  storeId: string;
  tenantId: string;
  ticketNumber: string;
  orderId?: string;
  customerId?: string;
  customerName: string;
  customerPhone?: string;
  kind: 'service_bay' | 'alteration' | 'custom_commission' | 'assembly_delivery';
  status: 'intake' | 'in_progress' | 'ready' | 'completed' | 'cancelled';
  scheduledAt?: string;
  assignee?: string;
  intakeDetails: Record<string, string>;
  items: { productId?: string; title: string; quantity: number; unitPrice: number }[];
  totalEstimate: number;
  depositPaid: number;
  createdAt: string;
  updatedAt: string;
}

export type AttributeFieldType =
  | 'text'
  | 'number'
  | 'select'
  | 'multiselect'
  | 'boolean'
  | 'date'
  | 'dimensions'
  | 'range'
  | 'compatibility'
  | 'rich_text';

export interface AttributeValidationRule {
  required?: boolean;
  min?: number;
  max?: number;
  pattern?: string;
  patternMessage?: string;
}

export interface AttributeFieldDef {
  key: string;
  label: string;
  groupId: string;
  type: AttributeFieldType;
  enabled: boolean;
  placeholder?: string;
  helpText?: string;
  unit?: string;
  options?: string[];
  validation?: AttributeValidationRule;
  filterable?: boolean;
  sortable?: boolean;
  searchable?: boolean;
  showOnCard?: boolean;
  showOnPdp?: boolean;
  showInPos?: boolean;
  sortOrder: number;
}

export interface AttributeGroupDef {
  id: string;
  label: string;
  description?: string;
  enabled: boolean;
  sortOrder: number;
}

export interface VariantPresetDef {
  id: string;
  label: string;
  axes: { name: string; defaultValues: string[] }[];
}

export interface SearchFacetDef {
  key: string;
  label: string;
  type: 'checkbox' | 'swatch' | 'range' | 'compatibility' | 'boolean';
  attributeKey: string;
  enabled: boolean;
  sortOrder: number;
}

export interface SortOptionDef {
  id: string;
  label: string;
  field: string;
  direction: 'asc' | 'desc';
  enabled: boolean;
}

export interface InventoryWorkflowProfile {
  trackVariants: boolean;
  trackSerialNumbers: boolean;
  serialLabel?: string;
  trackBatchesAndExpiry: boolean;
  batchLabel?: string;
  allowMadeToOrder: boolean;
  defaultLeadTimeDays?: number;
  trackAssemblyParts: boolean;
  requiresFreightMetadata: boolean;
  lowStockDefaultThreshold: number;
}

export type PosModuleId =
  | 'variant_matrix'
  | 'vehicle_fitment'
  | 'service_bay'
  | 'serial_imei_capture'
  | 'isbn_lookup'
  | 'deposit_layaway'
  | 'delivery_scheduling'
  | 'custom_commission'
  | 'fast_exchange'
  | 'customer_loyalty'
  | 'hold_cart'
  | 'gift_receipt';

export interface PosWorkflowProfile {
  enabledModules: PosModuleId[];
  requireCustomerForService: boolean;
  requireSerialOnCheckout: boolean;
  enableTaxCalculation: boolean;
  maxCashierDiscountPercent: number;
  managerApprovalThresholdPercent: number;
  receiptFooterTemplate: string;
  quickFilterAttributes: string[];
}

export interface StorefrontCapabilityProfile {
  enableCompatibilityFinder: boolean;
  finderTitle?: string;
  finderFields?: string[];
  enableSizeGuide: boolean;
  enableSpecComparison: boolean;
  enableDimensionVisualizer: boolean;
  enableCustomizationNotes: boolean;
  enableBookExcerpt: boolean;
  recommendedHeroLayout?: string;
  recommendedCardVariant?: string;
  recommendedThemeIds: ThemeId[];
}

export interface IndustryBlueprint {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  description: string;
  icon: string;
  version: number;
  isSystem: boolean;
  tenantId?: string;
  defaultCategories: { name: string; slug: string; description: string; children?: { name: string; slug: string; description: string }[] }[];
  attributeGroups: AttributeGroupDef[];
  attributeDefinitions: AttributeFieldDef[];
  variantPresets: VariantPresetDef[];
  searchFacets: SearchFacetDef[];
  sortOptions: SortOptionDef[];
  inventoryProfile: InventoryWorkflowProfile;
  posProfile: PosWorkflowProfile;
  storefrontProfile: StorefrontCapabilityProfile;
}

export interface StoreIndustryConfig {
  id: string;
  storeId: string;
  tenantId: string;
  industryId: string;
  industryName: string;
  blueprintVersion: number;
  attributeGroups: AttributeGroupDef[];
  attributeDefinitions: AttributeFieldDef[];
  variantPresets: VariantPresetDef[];
  searchFacets: SearchFacetDef[];
  sortOptions: SortOptionDef[];
  inventoryProfile: InventoryWorkflowProfile;
  posProfile: PosWorkflowProfile;
  storefrontProfile: StorefrontCapabilityProfile;
  customizedKeys: string[];
  updatedAt: string;
}

export interface ProductCompatibilityRecord {
  id: string;
  storeId: string;
  tenantId: string;
  productId: string;
  dimensionType: 'vehicle' | 'device' | 'universal';
  make: string;
  model: string;
  yearFrom?: number;
  yearTo?: number;
  trim?: string;
  notes?: string;
}

export interface InventoryUnitRecord {
  id: string;
  storeId: string;
  tenantId: string;
  productId: string;
  variantId?: string;
  warehouseId: string;
  serialOrVin: string;
  batchOrIsbn?: string;
  status: 'available' | 'reserved' | 'sold' | 'service' | 'damaged';
  expiryOrWarrantyEnd?: string;
  metadata?: Record<string, string>;
  createdAt: string;
}

export interface BackgroundJob {
  id: string;
  tenantId: string;
  storeId?: string;
  queue: 'emails' | 'webhooks' | 'inventory_sync' | 'analytics' | 'imports';
  status: 'completed' | 'queued' | 'running' | 'failed';
  payloadSummary: string;
  payload?: Record<string, unknown>;
  lastError?: string;
  attempts: number;
  createdAt: string;
  completedAt?: string;
}

export interface AuditLog {
  id: string;
  tenantId: string;
  storeId?: string;
  actor: string;
  action: string;
  resource: string;
  at: string;
}

export interface FeatureFlag {
  key: string;
  label: string;
  description: string;
  enabled: boolean;
}

export interface WishlistRecord {
  id: string;
  storeId: string;
  customerEmail: string;
  name: string;
  shareToken: string;
  productIds: string[];
  priceDropAlerts: boolean;
  backInStockAlerts: boolean;
}

export type MarketplaceProviderId =
  | 'amazon'
  | 'flipkart'
  | 'snapdeal'
  | 'myntra'
  | 'nykaa'
  | 'nykaa_fashion'
  | 'indiamart'
  | 'ebay'
  | 'meesho'
  | 'jiomart'
  | 'walmart'
  | 'etsy';

export type LogisticsProviderId =
  | 'shiprocket'
  | 'delhivery'
  | 'dhl'
  | 'bluedart'
  | 'fedex'
  | 'xpressbees'
  | 'shadowfax'
  | 'india_post'
  | 'dtdc'
  | 'ecom_express';

export type ConnectorProviderId = MarketplaceProviderId | LogisticsProviderId;
export type ConnectorKind = 'marketplace' | 'logistics_aggregator' | 'carrier';

export interface ConnectorConfigRecord {
  id: string;
  storeId: string;
  tenantId: string;
  provider: ConnectorProviderId;
  kind: ConnectorKind;
  enabled: boolean;
  mode: 'sandbox' | 'live';
  status: 'connected' | 'paused' | 'error' | 'requires_credentials';
  fulfillmentModel?: string;
  pickupPincode?: string;
  warehouseId?: string;
  sellerAccountId?: string;
  priceMarkupPercent: number;
  inventoryBuffer: number;
  autoSyncInventory: boolean;
  autoImportOrders: boolean;
  codEnabled?: boolean;
  reversePickupEnabled?: boolean;
  defaultServiceType?: 'surface' | 'air' | 'express' | 'hyperlocal' | 'international';
  syncedProductCount: number;
  importedOrderCount: number;
  shipmentsBookedCount: number;
  lastSyncAt?: string;
  lastHealthCheckAt?: string;
  lastError?: string;
  updatedAt: string;
}

export interface MarketplaceListingMapping {
  id: string;
  storeId: string;
  tenantId: string;
  provider: MarketplaceProviderId;
  productId: string;
  localSku: string;
  externalListingId: string; // ASIN / FSN / SUPC / StyleID / ItemID
  externalCategoryCode: string;
  channelPrice: number;
  channelCurrency: string;
  allocatedStock: number;
  listingStatus: 'active' | 'queued' | 'suppressed' | 'out_of_stock';
  lastPushedAt: string;
}

export type LogisticsShipmentStatus =
  | 'manifested'
  | 'pickup_scheduled'
  | 'picked_up'
  | 'in_transit'
  | 'out_for_delivery'
  | 'delivered'
  | 'ndr_pending'
  | 'rto_initiated'
  | 'rto_delivered'
  | 'cancelled';

export interface ShipmentTrackingEvent {
  at: string;
  status: LogisticsShipmentStatus;
  location: string;
  activity: string;
  source: 'carrier_api' | 'webhook' | 'manual_sync';
}

export interface LogisticsShipmentRecord {
  id: string;
  storeId: string;
  tenantId: string;
  orderId: string;
  orderNumber: string;
  provider: LogisticsProviderId;
  courierPartnerName: string; // e.g., "Delhivery Air via Shiprocket" or "Blue Dart Apex"
  direction: 'forward' | 'reverse_qc';
  serviceType: 'surface' | 'air' | 'express' | 'hyperlocal' | 'international';
  awbNumber: string;
  externalShipmentId: string;
  routingCode: string;
  status: LogisticsShipmentStatus;
  originPincode: string;
  destinationPincode: string;
  destinationCountry: string;
  recipientName: string;
  recipientPhone: string;
  recipientAddress: string;
  deadWeightKg: number;
  dimensionsCm: { length: number; breadth: number; height: number };
  chargeableWeightKg: number;
  paymentMode: 'prepaid' | 'cod';
  codAmount: number;
  declaredValue: number;
  shippingCost: number;
  currency: string;
  estimatedDays: string;
  pickupScheduledAt?: string;
  pickupSlot?: string;
  manifestId?: string;
  ndrReason?: string;
  ndrAttempts: number;
  ndrResolution?: 'reattempt' | 'address_updated' | 'rto_requested';
  customsHsCode?: string;
  events: ShipmentTrackingEvent[];
  createdAt: string;
  updatedAt: string;
}

export interface LogisticsManifestRecord {
  id: string;
  storeId: string;
  tenantId: string;
  manifestNumber: string;
  provider: LogisticsProviderId;
  shipmentIds: string[];
  awbNumbers: string[];
  pickupPincode: string;
  pickupDate: string;
  status: 'generated' | 'handed_over';
  createdAt: string;
}

export interface CodRemittanceRecord {
  id: string;
  storeId: string;
  tenantId: string;
  provider: LogisticsProviderId;
  shipmentId: string;
  orderNumber: string;
  awbNumber: string;
  codCollectedAmount: number;
  freightAndCodCharges: number;
  netPayableAmount: number;
  currency: string;
  status: 'pending_delivery' | 'ready_for_remittance' | 'remitted';
  utrReference?: string;
  remittedAt?: string;
  updatedAt: string;
}

export interface ConnectorSyncLog {
  id: string;
  storeId: string;
  tenantId: string;
  provider: ConnectorProviderId;
  kind: ConnectorKind;
  operation: string;
  mode: 'sandbox' | 'live';
  status: 'success' | 'failed';
  recordsAffected: number;
  durationMs: number;
  detail: string;
  at: string;
}

export type CustomDomainType = 'apex' | 'subdomain';
export type DomainVerificationStatus = 'pending_dns' | 'verified' | 'mismatch' | 'failed';
export type SslCertificateStatus = 'pending_dns' | 'issuing' | 'active' | 'renewing' | 'failed';
export type DomainRedirectMode = 'none' | 'apex_to_www' | 'www_to_apex' | 'redirect_to_primary';
export type SslProviderMode = 'letsencrypt_auto' | 'cloudflare_proxy' | 'custom_cert';
export type DnsRecordType = 'A' | 'AAAA' | 'CNAME' | 'TXT' | 'MX' | 'CAA' | 'SRV';

export interface RequiredDnsInstruction {
  id: string;
  purpose: 'routing' | 'www_alias' | 'ownership' | 'ssl_caa' | 'email_spf' | 'email_dkim' | 'email_dmarc';
  type: DnsRecordType;
  host: string;
  fqdn: string;
  expectedValue: string;
  ttl: number;
  required: boolean;
  status: 'pending' | 'verified' | 'mismatch';
  observedValues: string[];
  note: string;
}

export interface CustomDnsZoneRecord {
  id: string;
  type: DnsRecordType;
  name: string;
  value: string;
  ttl: number;
  priority?: number;
  proxied?: boolean;
  comment?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DomainDnsCheckResult {
  checkedAt: string;
  mode: 'live_dns' | 'sandbox_simulated';
  overallStatus: DomainVerificationStatus;
  summary: string;
  records: RequiredDnsInstruction[];
}

export interface CustomDomainRecord {
  id: string;
  storeId: string;
  tenantId: string;
  hostname: string;
  rootDomain: string;
  subdomainLabel: string;
  domainType: CustomDomainType;
  isPrimary: boolean;
  verificationStatus: DomainVerificationStatus;
  verificationToken: string;
  verifiedAt?: string;
  lastCheckedAt?: string;
  lastCheckSummary?: string;
  sslStatus: SslCertificateStatus;
  sslProvider: SslProviderMode;
  sslIssuer?: string;
  sslIssuedAt?: string;
  sslExpiresAt?: string;
  forceHttps: boolean;
  hstsEnabled: boolean;
  redirectMode: DomainRedirectMode;
  emailAuthEnabled: boolean;
  requiredRecords: RequiredDnsInstruction[];
  customDnsRecords: CustomDnsZoneRecord[];
  createdAt: string;
  updatedAt: string;
}

export interface DatabaseState {
  tenants: Tenant[];
  users: MerchantUser[];
  stores: Store[];
  currencies: CurrencyRate[];
  categories: Category[];
  products: Product[];
  reviews: ProductReview[];
  warehouses: Warehouse[];
  warehouseStocks: WarehouseStock[];
  stockMovements: StockMovement[];
  suppliers: Supplier[];
  purchaseOrders: PurchaseOrder[];
  customers: Customer[];
  orders: Order[];
  returns: ReturnRma[];
  discounts: Discount[];
  giftCards: GiftCard[];
  subscriptions: SubscriptionPlanRecord[];
  b2bCompanies: B2bCompany[];
  b2bQuotes: B2bQuote[];
  supportTickets: SupportTicket[];
  themeConfigs: ThemeConfig[];
  cmsPages: CmsPage[];
  shippingZones: ShippingZone[];
  taxRules: TaxRule[];
  paymentGateways: PaymentGatewayConfig[];
  salesChannels: SalesChannelAdapter[];
  connectorConfigs?: ConnectorConfigRecord[];
  marketplaceListings?: MarketplaceListingMapping[];
  logisticsShipments?: LogisticsShipmentRecord[];
  logisticsManifests?: LogisticsManifestRecord[];
  codRemittances?: CodRemittanceRecord[];
  connectorSyncLogs?: ConnectorSyncLog[];
  customDomains?: CustomDomainRecord[];
  apiKeys: ApiKeyRecord[];
  webhooks: WebhookSubscription[];
  automationRules: AutomationRule[];
  automationLogs: AutomationExecutionLog[];
  posSessions: PosRegisterSession[];
  posHeldCarts?: PosHeldCart[];
  posServiceOrders?: PosServiceOrder[];
  industryBlueprints?: IndustryBlueprint[];
  storeIndustryConfigs?: StoreIndustryConfig[];
  productCompatibility?: ProductCompatibilityRecord[];
  inventoryUnits?: InventoryUnitRecord[];
  wishlists: WishlistRecord[];
  backgroundJobs: BackgroundJob[];
  auditLogs: AuditLog[];
  featureFlags: FeatureFlag[];
}
