import type {
  AttributeFieldDef,
  AttributeGroupDef,
  IndustryBlueprint,
  InventoryWorkflowProfile,
  PosWorkflowProfile,
  Product,
  SearchFacetDef,
  SortOptionDef,
  StorefrontCapabilityProfile,
  StoreIndustryConfig,
  ThemeId,
} from './types';

const DEFAULT_INVENTORY_PROFILE: InventoryWorkflowProfile = {
  trackVariants: true,
  trackSerialNumbers: false,
  trackBatchesAndExpiry: false,
  allowMadeToOrder: false,
  trackAssemblyParts: false,
  requiresFreightMetadata: false,
  lowStockDefaultThreshold: 5,
};

const DEFAULT_POS_PROFILE: PosWorkflowProfile = {
  enabledModules: ['variant_matrix', 'customer_loyalty', 'hold_cart', 'gift_receipt'],
  requireCustomerForService: false,
  requireSerialOnCheckout: false,
  enableTaxCalculation: true,
  maxCashierDiscountPercent: 25,
  managerApprovalThresholdPercent: 15,
  receiptFooterTemplate: 'Thank you for shopping with us!',
  quickFilterAttributes: [],
};

const DEFAULT_SORT_OPTIONS: SortOptionDef[] = [
  { id: 'featured', label: 'Featured', field: 'featured', direction: 'desc', enabled: true },
  { id: 'price-asc', label: 'Price: Low to High', field: 'price', direction: 'asc', enabled: true },
  { id: 'price-desc', label: 'Price: High to Low', field: 'price', direction: 'desc', enabled: true },
  { id: 'rating', label: 'Customer Rating', field: 'rating', direction: 'desc', enabled: true },
  { id: 'newest', label: 'Newest Arrivals', field: 'createdAt', direction: 'desc', enabled: true },
];

const DEFAULT_STOREFRONT_PROFILE: StorefrontCapabilityProfile = {
  enableCompatibilityFinder: false,
  enableSizeGuide: false,
  enableSpecComparison: false,
  enableDimensionVisualizer: false,
  enableCustomizationNotes: false,
  enableBookExcerpt: false,
  recommendedThemeIds: ['minimal-luxury', 'general-commerce'],
};

function field(
  key: string,
  label: string,
  groupId: string,
  type: AttributeFieldDef['type'],
  sortOrder: number,
  extra: Partial<AttributeFieldDef> = {},
): AttributeFieldDef {
  return {
    key,
    label,
    groupId,
    type,
    enabled: true,
    filterable: false,
    sortable: false,
    searchable: true,
    showOnCard: false,
    showOnPdp: true,
    showInPos: false,
    sortOrder,
    ...extra,
  };
}

export const SYSTEM_INDUSTRY_BLUEPRINTS: IndustryBlueprint[] = [
  {
    id: 'automotive',
    slug: 'automotive',
    name: 'Automotive & Parts',
    tagline: 'Vehicle fitment, OEM part numbers, specs, compatibility & service-bay POS.',
    description: 'Built for auto parts retailers, performance shops, EV mobility, motorcycles, and garages with Year/Make/Model compatibility.',
    icon: 'Car',
    version: 1,
    isSystem: true,
    defaultCategories: [
      { name: 'Engine & Drivetrain', slug: 'engine-drivetrain', description: 'Filters, pistons, belts, and cooling components' },
      { name: 'Brakes & Suspension', slug: 'brakes-suspension', description: 'Pads, rotors, coilovers, and control arms' },
      { name: 'Wheels & Tires', slug: 'wheels-tires', description: 'All-season tires, forged alloys, and TPMS' },
      { name: 'Lighting & Electrical', slug: 'lighting-electrical', description: 'LED headlights, batteries, and wiring' },
      { name: 'Detailing & Care', slug: 'detailing-care', description: 'Ceramic coatings, waxes, and microfiber kits' },
    ],
    attributeGroups: [
      { id: 'vehicle_identity', label: 'Vehicle & Part Identity', enabled: true, sortOrder: 1 },
      { id: 'powertrain', label: 'Powertrain & Technical Specs', enabled: true, sortOrder: 2 },
      { id: 'fitment', label: 'Vehicle Compatibility', enabled: true, sortOrder: 3 },
    ],
    attributeDefinitions: [
      field('brand', 'Brand / Manufacturer', 'vehicle_identity', 'text', 1, { filterable: true, showOnCard: true, showInPos: true, validation: { required: true } }),
      field('oem_part_number', 'OEM / Part Number', 'vehicle_identity', 'text', 2, { showOnCard: true, showInPos: true }),
      field('make', 'Compatible Make', 'vehicle_identity', 'select', 3, { filterable: true, showInPos: true, options: ['Universal', 'Toyota', 'Honda', 'Ford', 'BMW', 'Mercedes-Benz', 'Hyundai', 'Tata', 'Mahindra', 'Suzuki', 'Tesla'] }),
      field('model', 'Model', 'vehicle_identity', 'text', 4, { filterable: true, showInPos: true }),
      field('manufacturing_year', 'Manufacturing Year', 'vehicle_identity', 'number', 5, { filterable: true, sortable: true, validation: { min: 1950, max: 2030 } }),
      field('fuel_type', 'Fuel Type', 'powertrain', 'select', 6, { filterable: true, options: ['Petrol', 'Diesel', 'Electric (EV)', 'Hybrid', 'CNG', 'Universal'] }),
      field('transmission', 'Transmission', 'powertrain', 'select', 7, { filterable: true, options: ['Manual', 'Automatic', 'CVT', 'DCT', 'Single-Speed EV', 'Universal'] }),
      field('engine_capacity', 'Engine Capacity (cc)', 'powertrain', 'number', 8, { unit: 'cc', sortable: true, validation: { min: 50, max: 12000 } }),
      field('vehicle_compatibility', 'Vehicle Fitment Notes', 'fitment', 'compatibility', 9, { showOnPdp: true, showInPos: true }),
    ],
    variantPresets: [
      { id: 'fitment-finish', label: 'Side / Finish', axes: [{ name: 'Position', defaultValues: ['Front Left', 'Front Right', 'Rear Pair'] }, { name: 'Finish', defaultValues: ['Matte Black', 'Machined Alloy'] }] },
      { id: 'tire-size', label: 'Wheel Diameter / Width', axes: [{ name: 'Diameter', defaultValues: ['17"', '18"', '19"', '20"'] }] },
    ],
    searchFacets: [
      { key: 'compat_vehicle', label: 'Vehicle Finder', type: 'compatibility', attributeKey: 'vehicle_compatibility', enabled: true, sortOrder: 1 },
      { key: 'brand', label: 'Brand', type: 'checkbox', attributeKey: 'brand', enabled: true, sortOrder: 2 },
      { key: 'fuel_type', label: 'Fuel Type', type: 'checkbox', attributeKey: 'fuel_type', enabled: true, sortOrder: 3 },
      { key: 'transmission', label: 'Transmission', type: 'checkbox', attributeKey: 'transmission', enabled: true, sortOrder: 4 },
      { key: 'manufacturing_year', label: 'Model Year', type: 'range', attributeKey: 'manufacturing_year', enabled: true, sortOrder: 5 },
    ],
    sortOptions: [
      ...DEFAULT_SORT_OPTIONS,
      { id: 'year-desc', label: 'Model Year: Newest', field: 'attr:manufacturing_year', direction: 'desc', enabled: true },
      { id: 'cc-asc', label: 'Engine CC: Low to High', field: 'attr:engine_capacity', direction: 'asc', enabled: true },
    ],
    inventoryProfile: {
      ...DEFAULT_INVENTORY_PROFILE,
      trackSerialNumbers: true,
      serialLabel: 'VIN / Part Serial',
      requiresFreightMetadata: true,
      lowStockDefaultThreshold: 3,
    },
    posProfile: {
      ...DEFAULT_POS_PROFILE,
      enabledModules: ['vehicle_fitment', 'service_bay', 'serial_imei_capture', 'hold_cart', 'customer_loyalty', 'fast_exchange'],
      requireCustomerForService: true,
      quickFilterAttributes: ['brand', 'make', 'fuel_type'],
      receiptFooterTemplate: 'Retain invoice for OEM warranty & fitment guarantee.',
    },
    storefrontProfile: {
      ...DEFAULT_STOREFRONT_PROFILE,
      enableCompatibilityFinder: true,
      finderTitle: 'Find Parts That Fit Your Vehicle',
      finderFields: ['year', 'make', 'model'],
      enableSpecComparison: true,
      recommendedHeroLayout: 'tech-spec',
      recommendedCardVariant: 'spec-sheet',
      recommendedThemeIds: ['oem-parts-hub', 'auto-moto', 'ev-mobility', 'supercar-carbon', 'offroad-overland', 'wheel-tire-pro'] as ThemeId[],
    },
  },
  {
    id: 'clothing',
    slug: 'clothing',
    name: 'Clothing & Apparel',
    tagline: 'Size & color swatches, lookbooks, fabric care, and matrix variant POS.',
    description: 'Tailored for fashion labels, streetwear, ethnic wear, and multi-brand apparel boutiques.',
    icon: 'Shirt',
    version: 1,
    isSystem: true,
    defaultCategories: [
      { name: 'Tops & Shirts', slug: 'tops-shirts', description: 'Tailored shirts, tees, and knitwear' },
      { name: 'Bottoms & Denim', slug: 'bottoms-denim', description: 'Trousers, selvedge denim, and skirts' },
      { name: 'Outerwear', slug: 'outerwear', description: 'Coats, jackets, and seasonal layers' },
      { name: 'Footwear & Accessories', slug: 'footwear-accessories', description: 'Leather goods, belts, and footwear' },
    ],
    attributeGroups: [
      { id: 'apparel_core', label: 'Apparel Attributes', enabled: true, sortOrder: 1 },
      { id: 'materials', label: 'Fabric & Construction', enabled: true, sortOrder: 2 },
    ],
    attributeDefinitions: [
      field('brand', 'Brand / Designer', 'apparel_core', 'text', 1, { filterable: true, showOnCard: true, showInPos: true }),
      field('gender', 'Gender / Department', 'apparel_core', 'select', 2, { filterable: true, options: ['Women', 'Men', 'Unisex', 'Kids'] }),
      field('size', 'Primary Size', 'apparel_core', 'multiselect', 3, { filterable: true, showOnCard: true, showInPos: true, options: ['XS', 'S', 'M', 'L', 'XL', 'XXL'] }),
      field('color', 'Colorway', 'apparel_core', 'text', 4, { filterable: true, showOnCard: true, showInPos: true }),
      field('fit', 'Fit', 'apparel_core', 'select', 5, { filterable: true, options: ['Slim', 'Regular', 'Relaxed', 'Oversized', 'Tailored'] }),
      field('fabric', 'Fabric', 'materials', 'select', 6, { filterable: true, options: ['100% Cotton', 'Belgian Linen', 'Merino Wool', 'Mulberry Silk', 'Denim', 'Organic Blend', 'Polyester'] }),
      field('pattern', 'Pattern', 'materials', 'select', 7, { filterable: true, options: ['Solid', 'Striped', 'Checked', 'Floral', 'Geometric', 'Block Print', 'Embroidered'] }),
      field('material', 'Care & Composition', 'materials', 'text', 8, { showOnPdp: true }),
    ],
    variantPresets: [
      { id: 'size-color', label: 'Size × Color', axes: [{ name: 'Size', defaultValues: ['XS', 'S', 'M', 'L', 'XL'] }, { name: 'Color', defaultValues: ['Ivory', 'Obsidian', 'Sage'] }] },
      { id: 'waist-length', label: 'Denim Waist × Inseam', axes: [{ name: 'Waist', defaultValues: ['28', '30', '32', '34', '36'] }, { name: 'Inseam', defaultValues: ['30', '32'] }] },
    ],
    searchFacets: [
      { key: 'size', label: 'Size', type: 'checkbox', attributeKey: 'size', enabled: true, sortOrder: 1 },
      { key: 'color', label: 'Color', type: 'swatch', attributeKey: 'color', enabled: true, sortOrder: 2 },
      { key: 'gender', label: 'Department', type: 'checkbox', attributeKey: 'gender', enabled: true, sortOrder: 3 },
      { key: 'fabric', label: 'Fabric', type: 'checkbox', attributeKey: 'fabric', enabled: true, sortOrder: 4 },
      { key: 'fit', label: 'Fit', type: 'checkbox', attributeKey: 'fit', enabled: true, sortOrder: 5 },
    ],
    sortOptions: DEFAULT_SORT_OPTIONS,
    inventoryProfile: {
      ...DEFAULT_INVENTORY_PROFILE,
      trackVariants: true,
      lowStockDefaultThreshold: 4,
    },
    posProfile: {
      ...DEFAULT_POS_PROFILE,
      enabledModules: ['variant_matrix', 'fast_exchange', 'gift_receipt', 'hold_cart', 'customer_loyalty'],
      quickFilterAttributes: ['gender', 'size', 'color'],
      receiptFooterTemplate: '30-day unworn exchange with original tags attached.',
    },
    storefrontProfile: {
      ...DEFAULT_STOREFRONT_PROFILE,
      enableSizeGuide: true,
      recommendedHeroLayout: 'fashion-split',
      recommendedCardVariant: 'lookbook',
      recommendedThemeIds: ['modern-fashion', 'streetwear-drop', 'haute-couture', 'banarasi-silk', 'denim-selvedge', 'linen-resort'] as ThemeId[],
    },
  },
  {
    id: 'books',
    slug: 'books',
    name: 'Books & Publishing',
    tagline: 'ISBN metadata, author/publisher facets, edition tracking & bookstore POS.',
    description: 'For independent bookshops, academic publishers, rare editions, and comic/manga stores.',
    icon: 'BookOpen',
    version: 1,
    isSystem: true,
    defaultCategories: [
      { name: 'Fiction & Literature', slug: 'fiction-literature', description: 'Contemporary novels, classics, and translated fiction' },
      { name: 'Non-Fiction & Essays', slug: 'non-fiction', description: 'History, design, science, and biography' },
      { name: 'Art & Monograph', slug: 'art-monograph', description: 'Hardcover art books and photography monographs' },
      { name: 'Children & Young Adult', slug: 'children-ya', description: 'Illustrated editions and YA series' },
    ],
    attributeGroups: [
      { id: 'bibliographic', label: 'Bibliographic Details', enabled: true, sortOrder: 1 },
      { id: 'edition_info', label: 'Edition & Format', enabled: true, sortOrder: 2 },
    ],
    attributeDefinitions: [
      field('author', 'Author(s)', 'bibliographic', 'text', 1, { filterable: true, showOnCard: true, showInPos: true, validation: { required: true } }),
      field('isbn', 'ISBN-10 / ISBN-13', 'bibliographic', 'text', 2, { showOnCard: false, showInPos: true, validation: { pattern: '^[0-9Xx-]{10,17}$', patternMessage: 'Enter a valid 10 or 13 digit ISBN.' } }),
      field('publisher', 'Publisher', 'bibliographic', 'text', 3, { filterable: true }),
      field('language', 'Language', 'bibliographic', 'select', 4, { filterable: true, options: ['English', 'Hindi', 'French', 'German', 'Spanish', 'Japanese', 'Tamil', 'Bengali', 'Multilingual'] }),
      field('genre', 'Genre', 'bibliographic', 'select', 5, { filterable: true, showOnCard: true, options: ['Literary Fiction', 'Sci-Fi & Fantasy', 'Mystery & Thriller', 'Biography', 'History', 'Design & Architecture', 'Business', 'Poetry'] }),
      field('edition', 'Edition / Binding', 'edition_info', 'select', 6, { filterable: true, options: ['Hardcover', 'Paperback', 'First Edition', 'Signed Collector', 'Audiobook', 'eBook'] }),
      field('publication_date', 'Publication Date', 'edition_info', 'date', 7, { sortable: true }),
      field('page_count', 'Page Count', 'edition_info', 'number', 8, { validation: { min: 1, max: 10000 } }),
    ],
    variantPresets: [
      { id: 'binding-edition', label: 'Format / Binding', axes: [{ name: 'Format', defaultValues: ['Hardcover', 'Paperback', 'Digital eBook'] }] },
    ],
    searchFacets: [
      { key: 'genre', label: 'Genre', type: 'checkbox', attributeKey: 'genre', enabled: true, sortOrder: 1 },
      { key: 'language', label: 'Language', type: 'checkbox', attributeKey: 'language', enabled: true, sortOrder: 2 },
      { key: 'edition', label: 'Format / Edition', type: 'checkbox', attributeKey: 'edition', enabled: true, sortOrder: 3 },
      { key: 'publisher', label: 'Publisher', type: 'checkbox', attributeKey: 'publisher', enabled: true, sortOrder: 4 },
    ],
    sortOptions: [
      ...DEFAULT_SORT_OPTIONS,
      { id: 'pub-desc', label: 'Publication Date: Newest', field: 'attr:publication_date', direction: 'desc', enabled: true },
    ],
    inventoryProfile: {
      ...DEFAULT_INVENTORY_PROFILE,
      trackBatchesAndExpiry: true,
      batchLabel: 'Print Run / Edition Lot',
      lowStockDefaultThreshold: 3,
    },
    posProfile: {
      ...DEFAULT_POS_PROFILE,
      enabledModules: ['isbn_lookup', 'variant_matrix', 'hold_cart', 'customer_loyalty', 'gift_receipt'],
      quickFilterAttributes: ['genre', 'language', 'edition'],
      receiptFooterTemplate: 'Thank you for supporting independent publishing.',
    },
    storefrontProfile: {
      ...DEFAULT_STOREFRONT_PROFILE,
      enableBookExcerpt: true,
      recommendedHeroLayout: 'editorial-warm',
      recommendedCardVariant: 'editorial',
      recommendedThemeIds: ['bookshop-press', 'minimal-luxury', 'kyoto-ryokan'] as ThemeId[],
    },
  },
  {
    id: 'electronics',
    slug: 'electronics',
    name: 'Electronics & Tech',
    tagline: 'Tech spec comparisons, serial/IMEI tracking, warranty & compatibility.',
    description: 'For consumer electronics, audio hardware, PC components, cameras, drones, and smart devices.',
    icon: 'Cpu',
    version: 1,
    isSystem: true,
    defaultCategories: [
      { name: 'Audio & Headphones', slug: 'audio-headphones', description: 'Studio monitors, DACs, and wireless headphones' },
      { name: 'Computing & Peripherals', slug: 'computing-peripherals', description: 'Workstations, mechanical keyboards, and displays' },
      { name: 'Smart Home & IoT', slug: 'smart-home', description: 'Connected hubs, sensors, and lighting' },
      { name: 'Accessories & Power', slug: 'accessories-power', description: 'GaN chargers, cables, and docks' },
    ],
    attributeGroups: [
      { id: 'tech_identity', label: 'Device Identity', enabled: true, sortOrder: 1 },
      { id: 'electrical_specs', label: 'Technical & Power Specs', enabled: true, sortOrder: 2 },
    ],
    attributeDefinitions: [
      field('brand', 'Brand', 'tech_identity', 'text', 1, { filterable: true, showOnCard: true, showInPos: true, validation: { required: true } }),
      field('model_number', 'Model Number', 'tech_identity', 'text', 2, { showOnCard: true, showInPos: true }),
      field('warranty', 'Warranty Period', 'tech_identity', 'select', 3, { filterable: true, showInPos: true, options: ['6 Months', '1 Year', '2 Years', '3 Years', '5 Years'] }),
      field('power_rating', 'Power Rating / Wattage', 'electrical_specs', 'text', 4, { unit: 'W' }),
      field('connectivity', 'Connectivity', 'electrical_specs', 'multiselect', 5, { filterable: true, options: ['USB-C', 'Bluetooth 5.3', 'Wi-Fi 6E', 'Thunderbolt 4', 'HDMI 2.1', '3.5mm Analog', 'Matter'] }),
      field('compatibility', 'OS / Device Compatibility', 'electrical_specs', 'text', 6, { filterable: true }),
      field('specifications', 'Key Technical Specifications', 'electrical_specs', 'rich_text', 7, { showOnPdp: true }),
    ],
    variantPresets: [
      { id: 'storage-color', label: 'Storage × Color', axes: [{ name: 'Storage', defaultValues: ['128GB', '256GB', '512GB', '1TB'] }, { name: 'Finish', defaultValues: ['Graphite', 'Silver'] }] },
    ],
    searchFacets: [
      { key: 'brand', label: 'Brand', type: 'checkbox', attributeKey: 'brand', enabled: true, sortOrder: 1 },
      { key: 'warranty', label: 'Warranty', type: 'checkbox', attributeKey: 'warranty', enabled: true, sortOrder: 2 },
      { key: 'connectivity', label: 'Connectivity', type: 'checkbox', attributeKey: 'connectivity', enabled: true, sortOrder: 3 },
    ],
    sortOptions: DEFAULT_SORT_OPTIONS,
    inventoryProfile: {
      ...DEFAULT_INVENTORY_PROFILE,
      trackSerialNumbers: true,
      serialLabel: 'Serial / IMEI',
      lowStockDefaultThreshold: 4,
    },
    posProfile: {
      ...DEFAULT_POS_PROFILE,
      enabledModules: ['serial_imei_capture', 'variant_matrix', 'hold_cart', 'customer_loyalty', 'fast_exchange'],
      requireSerialOnCheckout: true,
      quickFilterAttributes: ['brand', 'warranty'],
      receiptFooterTemplate: 'Serial/IMEI recorded for manufacturer warranty activation.',
    },
    storefrontProfile: {
      ...DEFAULT_STOREFRONT_PROFILE,
      enableSpecComparison: true,
      enableCompatibilityFinder: true,
      finderTitle: 'Check Device Compatibility',
      finderFields: ['make', 'model'],
      recommendedHeroLayout: 'dark-showcase',
      recommendedCardVariant: 'spec-sheet',
      recommendedThemeIds: ['electronics-tech', 'gaming-gear', 'camera-optics', 'pc-workstation', 'smart-home-minimal'] as ThemeId[],
    },
  },
  {
    id: 'furniture',
    slug: 'furniture',
    name: 'Furniture & Interiors',
    tagline: 'Dimensions, materials, assembly specs, freight inventory & delivery POS.',
    description: 'For furniture studios, home decor, lighting ateliers, and architectural interior brands.',
    icon: 'Armchair',
    version: 1,
    isSystem: true,
    defaultCategories: [
      { name: 'Seating', slug: 'seating', description: 'Sofas, lounge chairs, and dining seating' },
      { name: 'Tables & Desks', slug: 'tables-desks', description: 'Solid wood dining tables and studio desks' },
      { name: 'Lighting', slug: 'lighting', description: 'Architectural pendants, sconces, and floor lamps' },
      { name: 'Storage & Shelving', slug: 'storage-shelving', description: 'Credenzas, bookcases, and modular cabinetry' },
    ],
    attributeGroups: [
      { id: 'materials_finish', label: 'Materials & Finish', enabled: true, sortOrder: 1 },
      { id: 'dimensions_logistics', label: 'Dimensions & Assembly', enabled: true, sortOrder: 2 },
    ],
    attributeDefinitions: [
      field('material', 'Primary Material', 'materials_finish', 'select', 1, { filterable: true, showOnCard: true, options: ['White Oak', 'Walnut', 'Travertine', 'Brushed Brass', 'Bouclé', 'Full-Grain Leather', 'Powder-Coated Steel'] }),
      field('finish', 'Surface Finish', 'materials_finish', 'select', 2, { filterable: true, options: ['Matte Oil', 'Natural Wax', 'Honed Stone', 'Satin Lacquer', 'Raw Unlacquered'] }),
      field('color', 'Color Tone', 'materials_finish', 'text', 3, { filterable: true, showOnCard: true }),
      field('room_type', 'Room', 'materials_finish', 'select', 4, { filterable: true, options: ['Living Room', 'Dining', 'Bedroom', 'Home Office', 'Outdoor'] }),
      field('dimensions', 'Dimensions (W × D × H cm)', 'dimensions_logistics', 'dimensions', 5, { showOnCard: true, showInPos: true }),
      field('weight_limit_kg', 'Item / Load Weight (kg)', 'dimensions_logistics', 'number', 6, { unit: 'kg', sortable: true }),
      field('assembly_required', 'Assembly Required', 'dimensions_logistics', 'select', 7, { filterable: true, options: ['Arrives Assembled', 'Light Assembly (15 min)', 'Full Assembly', 'White-Glove Included'] }),
    ],
    variantPresets: [
      { id: 'finish-upholstery', label: 'Wood Finish × Upholstery', axes: [{ name: 'Frame', defaultValues: ['White Oak', 'Smoked Walnut'] }, { name: 'Upholstery', defaultValues: ['Oatmeal Bouclé', 'Cognac Leather'] }] },
    ],
    searchFacets: [
      { key: 'material', label: 'Material', type: 'checkbox', attributeKey: 'material', enabled: true, sortOrder: 1 },
      { key: 'room_type', label: 'Room', type: 'checkbox', attributeKey: 'room_type', enabled: true, sortOrder: 2 },
      { key: 'assembly_required', label: 'Assembly', type: 'checkbox', attributeKey: 'assembly_required', enabled: true, sortOrder: 3 },
      { key: 'finish', label: 'Finish', type: 'checkbox', attributeKey: 'finish', enabled: true, sortOrder: 4 },
    ],
    sortOptions: DEFAULT_SORT_OPTIONS,
    inventoryProfile: {
      ...DEFAULT_INVENTORY_PROFILE,
      allowMadeToOrder: true,
      defaultLeadTimeDays: 21,
      trackAssemblyParts: true,
      requiresFreightMetadata: true,
      lowStockDefaultThreshold: 2,
    },
    posProfile: {
      ...DEFAULT_POS_PROFILE,
      enabledModules: ['deposit_layaway', 'delivery_scheduling', 'variant_matrix', 'hold_cart', 'customer_loyalty'],
      requireCustomerForService: true,
      quickFilterAttributes: ['material', 'room_type'],
      receiptFooterTemplate: 'Scheduled white-glove delivery updates will be sent via SMS & email.',
    },
    storefrontProfile: {
      ...DEFAULT_STOREFRONT_PROFILE,
      enableDimensionVisualizer: true,
      enableCustomizationNotes: true,
      recommendedHeroLayout: 'gallery',
      recommendedCardVariant: 'gallery',
      recommendedThemeIds: ['nordic-furniture', 'minimal-luxury', 'japandi-zen', 'office-ergonomics', 'lighting-atelier'] as ThemeId[],
    },
  },
  {
    id: 'artisan',
    slug: 'artisan',
    name: 'Artisan & Handmade',
    tagline: 'Craft provenance, handmade techniques, origin stories & bespoke commissions.',
    description: 'For craft collectives, handloom textiles, ceramics, woodcraft, and bespoke makers.',
    icon: 'Sparkles',
    version: 1,
    isSystem: true,
    defaultCategories: [
      { name: 'Handloom & Textiles', slug: 'handloom-textiles', description: 'Woven throws, silks, and block-printed linens' },
      { name: 'Ceramics & Pottery', slug: 'ceramics-pottery', description: 'Wheel-thrown stoneware and kiln-fired vessels' },
      { name: 'Metal & Woodcraft', slug: 'metal-woodcraft', description: 'Hand-beaten brass and carved hardwood pieces' },
    ],
    attributeGroups: [
      { id: 'craft_provenance', label: 'Craft & Provenance', enabled: true, sortOrder: 1 },
      { id: 'bespoke', label: 'Bespoke & Customization', enabled: true, sortOrder: 2 },
    ],
    attributeDefinitions: [
      field('craft_type', 'Craft Discipline', 'craft_provenance', 'select', 1, { filterable: true, showOnCard: true, options: ['Handloom Weaving', 'Wheel Pottery', 'Block Printing', 'Brass Casting', 'Wood Carving', 'Leathercraft', 'Embroidery'] }),
      field('technique', 'Technique', 'craft_provenance', 'text', 2, { filterable: true }),
      field('material', 'Natural Material', 'craft_provenance', 'text', 3, { filterable: true, showOnCard: true }),
      field('origin', 'Geographic Origin / Cluster', 'craft_provenance', 'text', 4, { filterable: true, showOnCard: true }),
      field('handmade_status', 'Handmade Certification', 'craft_provenance', 'select', 5, { filterable: true, options: ['100% Handmade', 'Small-Batch Artisan', 'GI Tagged Heritage', 'One-of-a-Kind'] }),
      field('customization_options', 'Customization Options', 'bespoke', 'text', 6, { showOnPdp: true, showInPos: true }),
      field('lead_time_days', 'Crafting Lead Time (Days)', 'bespoke', 'number', 7, { unit: 'days', validation: { min: 0, max: 180 } }),
    ],
    variantPresets: [
      { id: 'glaze-size', label: 'Glaze / Edition', axes: [{ name: 'Glaze', defaultValues: ['Raw Clay', 'Ash Celadon', 'Iron Oxide'] }] },
    ],
    searchFacets: [
      { key: 'craft_type', label: 'Craft Type', type: 'checkbox', attributeKey: 'craft_type', enabled: true, sortOrder: 1 },
      { key: 'origin', label: 'Origin', type: 'checkbox', attributeKey: 'origin', enabled: true, sortOrder: 2 },
      { key: 'handmade_status', label: 'Craft Status', type: 'checkbox', attributeKey: 'handmade_status', enabled: true, sortOrder: 3 },
    ],
    sortOptions: DEFAULT_SORT_OPTIONS,
    inventoryProfile: {
      ...DEFAULT_INVENTORY_PROFILE,
      allowMadeToOrder: true,
      defaultLeadTimeDays: 10,
      lowStockDefaultThreshold: 2,
    },
    posProfile: {
      ...DEFAULT_POS_PROFILE,
      enabledModules: ['custom_commission', 'gift_receipt', 'hold_cart', 'customer_loyalty'],
      quickFilterAttributes: ['craft_type', 'origin'],
      receiptFooterTemplate: 'Each handmade piece carries subtle variations celebrating the maker.',
    },
    storefrontProfile: {
      ...DEFAULT_STOREFRONT_PROFILE,
      enableCustomizationNotes: true,
      recommendedHeroLayout: 'artisan-monograph',
      recommendedCardVariant: 'artisan',
      recommendedThemeIds: ['boutique-artisan', 'handloom-craft', 'jaipur-blockprint', 'kashi-brass-silk', 'mediterranean-clay'] as ThemeId[],
    },
  },
  {
    id: 'jewelry',
    slug: 'jewelry',
    name: 'Fine Jewelry & Watches',
    tagline: 'Metal purity, gemstone grading, ring sizing, serialized vault stock & appraisals.',
    description: 'For fine jewelers, watchmakers, bridal ateliers, and certified gemstone retailers.',
    icon: 'Gem',
    version: 1,
    isSystem: true,
    defaultCategories: [
      { name: 'Rings & Bridal', slug: 'rings-bridal', description: 'Solitaires, bands, and heirloom rings' },
      { name: 'Necklaces & Pendants', slug: 'necklaces-pendants', description: 'Gold chains and gemstone pendants' },
      { name: 'Timepieces', slug: 'timepieces', description: 'Automatic and mechanical wristwatches' },
    ],
    attributeGroups: [
      { id: 'precious_specs', label: 'Metal & Gemstone Specs', enabled: true, sortOrder: 1 },
    ],
    attributeDefinitions: [
      field('metal_type', 'Metal & Purity', 'precious_specs', 'select', 1, { filterable: true, showOnCard: true, options: ['18K Yellow Gold', '18K White Gold', '14K Rose Gold', '22K Hallmarked Gold', '950 Platinum', 'Sterling Silver', 'Stainless Steel'] }),
      field('gemstone', 'Primary Gemstone', 'precious_specs', 'select', 2, { filterable: true, options: ['Natural Diamond', 'Lab Diamond', 'Emerald', 'Sapphire', 'Pearl', 'None'] }),
      field('carat_weight', 'Carat / Movement', 'precious_specs', 'text', 3, { showOnCard: true }),
      field('certification', 'Certification Lab', 'precious_specs', 'select', 4, { filterable: true, options: ['GIA', 'IGI', 'BIS Hallmark', 'COSC Chronometer', 'In-House'] }),
    ],
    variantPresets: [
      { id: 'ring-size', label: 'Ring Size', axes: [{ name: 'Ring Size', defaultValues: ['5', '6', '7', '8', '9', '10'] }] },
    ],
    searchFacets: [
      { key: 'metal_type', label: 'Metal', type: 'checkbox', attributeKey: 'metal_type', enabled: true, sortOrder: 1 },
      { key: 'gemstone', label: 'Gemstone', type: 'checkbox', attributeKey: 'gemstone', enabled: true, sortOrder: 2 },
      { key: 'certification', label: 'Certification', type: 'checkbox', attributeKey: 'certification', enabled: true, sortOrder: 3 },
    ],
    sortOptions: DEFAULT_SORT_OPTIONS,
    inventoryProfile: {
      ...DEFAULT_INVENTORY_PROFILE,
      trackSerialNumbers: true,
      serialLabel: 'Certificate / Serial #',
      allowMadeToOrder: true,
      lowStockDefaultThreshold: 1,
    },
    posProfile: {
      ...DEFAULT_POS_PROFILE,
      enabledModules: ['serial_imei_capture', 'custom_commission', 'deposit_layaway', 'gift_receipt', 'customer_loyalty'],
      requireSerialOnCheckout: true,
      quickFilterAttributes: ['metal_type', 'gemstone'],
      receiptFooterTemplate: 'Certificate & appraisal documentation issued with purchase.',
    },
    storefrontProfile: {
      ...DEFAULT_STOREFRONT_PROFILE,
      enableCustomizationNotes: true,
      recommendedHeroLayout: 'heritage-arch',
      recommendedCardVariant: 'luxury-dark',
      recommendedThemeIds: ['fine-jewelry', 'watch-horology', 'pearl-bridal', 'swiss-atelier', 'alpine-horology'] as ThemeId[],
    },
  },
  {
    id: 'beauty',
    slug: 'beauty',
    name: 'Beauty, Skincare & Wellness',
    tagline: 'Skin type, active ingredients, batch/expiry tracking & shade matching.',
    description: 'For clean skincare, ayurvedic wellness, fragrances, cosmetics, and apothecaries.',
    icon: 'Droplets',
    version: 1,
    isSystem: true,
    defaultCategories: [
      { name: 'Skincare & Serums', slug: 'skincare-serums', description: 'Cleansers, actives, and barrier repair' },
      { name: 'Fragrance', slug: 'fragrance', description: 'Extrait de parfum and botanical oils' },
      { name: 'Hair & Body', slug: 'hair-body', description: 'Scalp treatments and botanical body care' },
    ],
    attributeGroups: [
      { id: 'formulation', label: 'Formulation & Suitability', enabled: true, sortOrder: 1 },
    ],
    attributeDefinitions: [
      field('skin_type', 'Skin / Hair Type', 'formulation', 'multiselect', 1, { filterable: true, options: ['All Skin Types', 'Dry', 'Oily', 'Combination', 'Sensitive', 'Acne-Prone'] }),
      field('key_actives', 'Key Ingredients / Actives', 'formulation', 'text', 2, { showOnCard: true }),
      field('volume_ml', 'Volume / Net Weight', 'formulation', 'text', 3, { showOnCard: true }),
      field('formulation_claims', 'Claims', 'formulation', 'multiselect', 4, { filterable: true, options: ['Vegan', 'Cruelty-Free', 'Fragrance-Free', 'Dermatologist Tested', 'Ayurvedic'] }),
    ],
    variantPresets: [
      { id: 'bottle-size', label: 'Volume Size', axes: [{ name: 'Volume', defaultValues: ['30ml', '50ml', '100ml'] }] },
    ],
    searchFacets: [
      { key: 'skin_type', label: 'Skin Type', type: 'checkbox', attributeKey: 'skin_type', enabled: true, sortOrder: 1 },
      { key: 'formulation_claims', label: 'Formulation', type: 'checkbox', attributeKey: 'formulation_claims', enabled: true, sortOrder: 2 },
    ],
    sortOptions: DEFAULT_SORT_OPTIONS,
    inventoryProfile: {
      ...DEFAULT_INVENTORY_PROFILE,
      trackBatchesAndExpiry: true,
      batchLabel: 'Batch / Expiry Date',
      lowStockDefaultThreshold: 8,
    },
    posProfile: {
      ...DEFAULT_POS_PROFILE,
      enabledModules: ['variant_matrix', 'customer_loyalty', 'gift_receipt', 'hold_cart'],
      quickFilterAttributes: ['skin_type'],
    },
    storefrontProfile: {
      ...DEFAULT_STOREFRONT_PROFILE,
      recommendedHeroLayout: 'editorial-warm',
      recommendedCardVariant: 'minimal-borderless',
      recommendedThemeIds: ['beauty-clinical', 'd2c-ayurveda', 'korean-glass-skin', 'organic-apothecary', 'fragrance-noir'] as ThemeId[],
    },
  },
  {
    id: 'grocery',
    slug: 'grocery',
    name: 'Grocery, Food & Specialty',
    tagline: 'Expiry/batch FEFO tracking, dietary tags, weight variants & fast counter POS.',
    description: 'For organic grocers, specialty coffee roasters, bakeries, gourmet food, and tea ateliers.',
    icon: 'Coffee',
    version: 1,
    isSystem: true,
    defaultCategories: [
      { name: 'Pantry & Staples', slug: 'pantry-staples', description: 'Grains, spices, oils, and single-origin staples' },
      { name: 'Coffee & Tea', slug: 'coffee-tea', description: 'Whole bean roasts and ceremonial teas' },
      { name: 'Fresh & Artisanal', slug: 'fresh-artisanal', description: 'Bakery, chocolate, and farm-fresh produce' },
    ],
    attributeGroups: [
      { id: 'food_specs', label: 'Dietary & Freshness', enabled: true, sortOrder: 1 },
    ],
    attributeDefinitions: [
      field('dietary_tags', 'Dietary Profile', 'food_specs', 'multiselect', 1, { filterable: true, showOnCard: true, options: ['Organic', 'Vegan', 'Gluten-Free', 'Keto', 'Single-Origin', 'Fair Trade'] }),
      field('origin', 'Origin / Estate', 'food_specs', 'text', 2, { filterable: true }),
      field('shelf_life', 'Shelf Life / Best Before', 'food_specs', 'text', 3, { showInPos: true }),
      field('allergens', 'Allergens', 'food_specs', 'text', 4, { showOnPdp: true }),
    ],
    variantPresets: [
      { id: 'pack-weight', label: 'Pack Weight', axes: [{ name: 'Weight', defaultValues: ['250g', '500g', '1kg'] }] },
    ],
    searchFacets: [
      { key: 'dietary_tags', label: 'Dietary', type: 'checkbox', attributeKey: 'dietary_tags', enabled: true, sortOrder: 1 },
      { key: 'origin', label: 'Origin', type: 'checkbox', attributeKey: 'origin', enabled: true, sortOrder: 2 },
    ],
    sortOptions: DEFAULT_SORT_OPTIONS,
    inventoryProfile: {
      ...DEFAULT_INVENTORY_PROFILE,
      trackBatchesAndExpiry: true,
      batchLabel: 'Lot / Best-Before',
      lowStockDefaultThreshold: 12,
    },
    posProfile: {
      ...DEFAULT_POS_PROFILE,
      enabledModules: ['variant_matrix', 'hold_cart', 'customer_loyalty'],
      quickFilterAttributes: ['dietary_tags'],
    },
    storefrontProfile: {
      ...DEFAULT_STOREFRONT_PROFILE,
      recommendedHeroLayout: 'retail-banner',
      recommendedCardVariant: 'retail',
      recommendedThemeIds: ['organic-grocer', 'specialty-coffee', 'bakery-patisserie', 'kerala-spice', 'craft-chocolate'] as ThemeId[],
    },
  },
  {
    id: 'pharmacy',
    slug: 'pharmacy',
    name: 'Pharmacy & Medical Supplies',
    tagline: 'Batch/expiry compliance, active composition, dosage & regulated POS.',
    description: 'For pharmacies, nutraceuticals, clinical wellness, and medical equipment suppliers.',
    icon: 'HeartPulse',
    version: 1,
    isSystem: true,
    defaultCategories: [
      { name: 'Supplements & Nutrition', slug: 'supplements-nutrition', description: 'Vitamins, minerals, and daily clinical nutrition' },
      { name: 'OTC & First Aid', slug: 'otc-first-aid', description: 'Everyday healthcare essentials' },
      { name: 'Diagnostics & Devices', slug: 'diagnostics-devices', description: 'Monitors, thermometers, and home care devices' },
    ],
    attributeGroups: [
      { id: 'clinical_specs', label: 'Clinical & Regulatory Details', enabled: true, sortOrder: 1 },
    ],
    attributeDefinitions: [
      field('manufacturer', 'Manufacturer', 'clinical_specs', 'text', 1, { filterable: true, showOnCard: true }),
      field('active_composition', 'Active Composition', 'clinical_specs', 'text', 2, { showOnPdp: true, showInPos: true }),
      field('dosage_form', 'Form', 'clinical_specs', 'select', 3, { filterable: true, options: ['Tablet', 'Capsule', 'Syrup', 'Topical', 'Device', 'Powder'] }),
      field('prescription_required', 'Prescription Required', 'clinical_specs', 'boolean', 4, { filterable: true, showInPos: true }),
    ],
    variantPresets: [
      { id: 'pack-count', label: 'Pack Size', axes: [{ name: 'Count', defaultValues: ['30 Count', '60 Count', '120 Count'] }] },
    ],
    searchFacets: [
      { key: 'dosage_form', label: 'Form', type: 'checkbox', attributeKey: 'dosage_form', enabled: true, sortOrder: 1 },
      { key: 'prescription_required', label: 'OTC vs Rx', type: 'boolean', attributeKey: 'prescription_required', enabled: true, sortOrder: 2 },
    ],
    sortOptions: DEFAULT_SORT_OPTIONS,
    inventoryProfile: {
      ...DEFAULT_INVENTORY_PROFILE,
      trackBatchesAndExpiry: true,
      batchLabel: 'Batch # / Expiry',
      trackSerialNumbers: true,
      serialLabel: 'Device Serial #',
      lowStockDefaultThreshold: 10,
    },
    posProfile: {
      ...DEFAULT_POS_PROFILE,
      enabledModules: ['serial_imei_capture', 'hold_cart', 'customer_loyalty'],
      quickFilterAttributes: ['dosage_form', 'prescription_required'],
    },
    storefrontProfile: {
      ...DEFAULT_STOREFRONT_PROFILE,
      enableSpecComparison: true,
      recommendedHeroLayout: 'retail-banner',
      recommendedCardVariant: 'spec-sheet',
      recommendedThemeIds: ['pharmacy-health', 'medical-equipment', 'protein-nutrition'] as ThemeId[],
    },
  },
  {
    id: 'sports',
    slug: 'sports',
    name: 'Sports, Fitness & Outdoors',
    tagline: 'Sizing, performance specs, terrain/skill ratings & rental/service POS.',
    description: 'For athletic gear, cycling shops, surf & trail equipment, yoga, and golf clubs.',
    icon: 'Dumbbell',
    version: 1,
    isSystem: true,
    defaultCategories: [
      { name: 'Performance Gear', slug: 'performance-gear', description: 'Technical equipment and protective gear' },
      { name: 'Athletic Apparel', slug: 'athletic-apparel', description: 'Moisture-wicking and compression layers' },
    ],
    attributeGroups: [
      { id: 'performance', label: 'Performance & Fit', enabled: true, sortOrder: 1 },
    ],
    attributeDefinitions: [
      field('brand', 'Brand', 'performance', 'text', 1, { filterable: true, showOnCard: true }),
      field('sport_activity', 'Activity', 'performance', 'select', 2, { filterable: true, options: ['Running', 'Cycling', 'Trail & Camping', 'Yoga & Pilates', 'Surf & Water', 'Gym & Strength'] }),
      field('size', 'Size', 'performance', 'multiselect', 3, { filterable: true, options: ['XS', 'S', 'M', 'L', 'XL', 'One Size'] }),
      field('skill_level', 'Skill Level', 'performance', 'select', 4, { filterable: true, options: ['Beginner', 'Intermediate', 'Pro / Race'] }),
    ],
    variantPresets: [
      { id: 'size-color', label: 'Size × Color', axes: [{ name: 'Size', defaultValues: ['S', 'M', 'L', 'XL'] }, { name: 'Color', defaultValues: ['Carbon', 'Volt', 'Slate'] }] },
    ],
    searchFacets: [
      { key: 'sport_activity', label: 'Activity', type: 'checkbox', attributeKey: 'sport_activity', enabled: true, sortOrder: 1 },
      { key: 'skill_level', label: 'Level', type: 'checkbox', attributeKey: 'skill_level', enabled: true, sortOrder: 2 },
      { key: 'size', label: 'Size', type: 'checkbox', attributeKey: 'size', enabled: true, sortOrder: 3 },
    ],
    sortOptions: DEFAULT_SORT_OPTIONS,
    inventoryProfile: DEFAULT_INVENTORY_PROFILE,
    posProfile: {
      ...DEFAULT_POS_PROFILE,
      enabledModules: ['variant_matrix', 'fast_exchange', 'service_bay', 'hold_cart', 'customer_loyalty'],
      quickFilterAttributes: ['sport_activity', 'size'],
    },
    storefrontProfile: {
      ...DEFAULT_STOREFRONT_PROFILE,
      enableSizeGuide: true,
      recommendedHeroLayout: 'bold-grid',
      recommendedCardVariant: 'lookbook',
      recommendedThemeIds: ['athletic-pro', 'outdoor-trail', 'cycling-pro', 'surf-coastal', 'yoga-pilates'] as ThemeId[],
    },
  },
  {
    id: 'b2b-industrial',
    slug: 'b2b-industrial',
    name: 'B2B Wholesale & Industrial MRO',
    tagline: 'MOQ tiers, safety standards, bulk CSV ordering & Net-terms POS.',
    description: 'For industrial supply, MRO equipment, wholesale distributors, and trade showrooms.',
    icon: 'Factory',
    version: 1,
    isSystem: true,
    defaultCategories: [
      { name: 'Tools & Hardware', slug: 'tools-hardware', description: 'Industrial fasteners, power tools, and consumables' },
      { name: 'Safety & PPE', slug: 'safety-ppe', description: 'Certified workplace protection' },
    ],
    attributeGroups: [
      { id: 'industrial_specs', label: 'Industrial & Compliance', enabled: true, sortOrder: 1 },
    ],
    attributeDefinitions: [
      field('manufacturer_sku', 'Manufacturer Part #', 'industrial_specs', 'text', 1, { showOnCard: true, showInPos: true }),
      field('compliance_standard', 'Certification / ISO Standard', 'industrial_specs', 'text', 2, { filterable: true }),
      field('case_pack_qty', 'Case Pack Qty', 'industrial_specs', 'number', 3, { validation: { min: 1 } }),
      field('voltage_rating', 'Voltage / Grade', 'industrial_specs', 'text', 4, { filterable: true }),
    ],
    variantPresets: [
      { id: 'pack-size', label: 'Pack Quantity', axes: [{ name: 'Pack', defaultValues: ['Single', 'Box of 10', 'Pallet (100)'] }] },
    ],
    searchFacets: [
      { key: 'compliance_standard', label: 'Standard', type: 'checkbox', attributeKey: 'compliance_standard', enabled: true, sortOrder: 1 },
      { key: 'voltage_rating', label: 'Grade / Voltage', type: 'checkbox', attributeKey: 'voltage_rating', enabled: true, sortOrder: 2 },
    ],
    sortOptions: DEFAULT_SORT_OPTIONS,
    inventoryProfile: {
      ...DEFAULT_INVENTORY_PROFILE,
      requiresFreightMetadata: true,
      lowStockDefaultThreshold: 20,
    },
    posProfile: {
      ...DEFAULT_POS_PROFILE,
      enabledModules: ['variant_matrix', 'hold_cart', 'customer_loyalty', 'delivery_scheduling'],
      quickFilterAttributes: ['compliance_standard'],
    },
    storefrontProfile: {
      ...DEFAULT_STOREFRONT_PROFILE,
      enableSpecComparison: true,
      recommendedHeroLayout: 'catalog-b2b',
      recommendedCardVariant: 'compact-b2b',
      recommendedThemeIds: ['wholesale-b2b', 'industrial-mro', 'mega-marketplace'] as ThemeId[],
    },
  },
  {
    id: 'digital-services',
    slug: 'digital-services',
    name: 'Digital Goods, SaaS & Services',
    tagline: 'License tiers, delivery formats, instant downloads & service bookings.',
    description: 'For digital assets, online courses, software licenses, creative templates, and studio bookings.',
    icon: 'Cloud',
    version: 1,
    isSystem: true,
    defaultCategories: [
      { name: 'Digital Downloads', slug: 'digital-downloads', description: 'Templates, fonts, presets, and source files' },
      { name: 'Courses & Memberships', slug: 'courses-memberships', description: 'On-demand training and subscriptions' },
    ],
    attributeGroups: [
      { id: 'digital_specs', label: 'Licensing & Delivery', enabled: true, sortOrder: 1 },
    ],
    attributeDefinitions: [
      field('license_type', 'License Tier', 'digital_specs', 'select', 1, { filterable: true, showOnCard: true, options: ['Personal', 'Commercial', 'Enterprise / Unlimited'] }),
      field('file_format', 'Included Formats', 'digital_specs', 'multiselect', 2, { filterable: true, options: ['PDF', 'Figma', 'React / Code', 'RAW / PSD', 'MP4 / Audio', 'Web App'] }),
      field('version', 'Release Version', 'digital_specs', 'text', 3, { showOnCard: true }),
    ],
    variantPresets: [
      { id: 'license-seat', label: 'License Seat Tier', axes: [{ name: 'License', defaultValues: ['Single Seat', 'Team (5 Seats)', 'Agency Unlimited'] }] },
    ],
    searchFacets: [
      { key: 'license_type', label: 'License', type: 'checkbox', attributeKey: 'license_type', enabled: true, sortOrder: 1 },
      { key: 'file_format', label: 'Format', type: 'checkbox', attributeKey: 'file_format', enabled: true, sortOrder: 2 },
    ],
    sortOptions: DEFAULT_SORT_OPTIONS,
    inventoryProfile: {
      ...DEFAULT_INVENTORY_PROFILE,
      trackVariants: true,
      lowStockDefaultThreshold: 0,
    },
    posProfile: {
      ...DEFAULT_POS_PROFILE,
      enabledModules: ['customer_loyalty', 'hold_cart'],
      enableTaxCalculation: true,
    },
    storefrontProfile: {
      ...DEFAULT_STOREFRONT_PROFILE,
      enableSpecComparison: true,
      recommendedHeroLayout: 'bento-mosaic',
      recommendedCardVariant: 'bento-tile',
      recommendedThemeIds: ['saas-digital', 'nordic-saas-digital', 'creative-assets', 'online-academy'] as ThemeId[],
    },
  },
  {
    id: 'general-retail',
    slug: 'general-retail',
    name: 'General Commerce & Multi-Category',
    tagline: 'Flexible general-purpose storefront, catalog, inventory, and POS.',
    description: 'Balanced default configuration for department stores, lifestyle boutiques, and multi-category brands.',
    icon: 'Store',
    version: 1,
    isSystem: true,
    defaultCategories: [
      { name: 'Featured Arrivals', slug: 'featured-arrivals', description: 'Latest releases across the store' },
      { name: 'Core Essentials', slug: 'core-essentials', description: 'Everyday customer favorites' },
    ],
    attributeGroups: [
      { id: 'general', label: 'Product Highlights', enabled: true, sortOrder: 1 },
    ],
    attributeDefinitions: [
      field('brand', 'Brand', 'general', 'text', 1, { filterable: true, showOnCard: true }),
      field('material', 'Material', 'general', 'text', 2, { filterable: true }),
      field('color', 'Color', 'general', 'text', 3, { filterable: true }),
    ],
    variantPresets: [
      { id: 'size-color', label: 'Size × Color', axes: [{ name: 'Size', defaultValues: ['Small', 'Medium', 'Large'] }, { name: 'Color', defaultValues: ['Black', 'White'] }] },
    ],
    searchFacets: [
      { key: 'brand', label: 'Brand', type: 'checkbox', attributeKey: 'brand', enabled: true, sortOrder: 1 },
      { key: 'material', label: 'Material', type: 'checkbox', attributeKey: 'material', enabled: true, sortOrder: 2 },
    ],
    sortOptions: DEFAULT_SORT_OPTIONS,
    inventoryProfile: DEFAULT_INVENTORY_PROFILE,
    posProfile: DEFAULT_POS_PROFILE,
    storefrontProfile: DEFAULT_STOREFRONT_PROFILE,
  },
];

export const SYSTEM_BLUEPRINT_MAP: Record<string, IndustryBlueprint> = Object.fromEntries(
  SYSTEM_INDUSTRY_BLUEPRINTS.map((b) => [b.id, b]),
);

export function getIndustryBlueprint(
  industryId: string | undefined,
  customBlueprints: IndustryBlueprint[] = [],
): IndustryBlueprint {
  if (industryId) {
    const custom = customBlueprints.find((b) => b.id === industryId || b.slug === industryId);
    if (custom) return custom;
    if (SYSTEM_BLUEPRINT_MAP[industryId]) return SYSTEM_BLUEPRINT_MAP[industryId];
  }
  return SYSTEM_BLUEPRINT_MAP['general-retail'];
}

export function inferIndustryFromTheme(themeId?: ThemeId): string {
  if (!themeId) return 'general-retail';
  for (const bp of SYSTEM_INDUSTRY_BLUEPRINTS) {
    if (bp.storefrontProfile.recommendedThemeIds.includes(themeId)) {
      return bp.id;
    }
  }
  return 'general-retail';
}

export function buildStoreIndustryConfigFromBlueprint(
  id: string,
  storeId: string,
  tenantId: string,
  blueprint: IndustryBlueprint,
): StoreIndustryConfig {
  return {
    id,
    storeId,
    tenantId,
    industryId: blueprint.id,
    industryName: blueprint.name,
    blueprintVersion: blueprint.version,
    attributeGroups: structuredClone(blueprint.attributeGroups),
    attributeDefinitions: structuredClone(blueprint.attributeDefinitions),
    variantPresets: structuredClone(blueprint.variantPresets),
    searchFacets: structuredClone(blueprint.searchFacets),
    sortOptions: structuredClone(blueprint.sortOptions),
    inventoryProfile: structuredClone(blueprint.inventoryProfile),
    posProfile: structuredClone(blueprint.posProfile),
    storefrontProfile: structuredClone(blueprint.storefrontProfile),
    customizedKeys: [],
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Non-destructively merges updates from a newer blueprint version into an existing StoreIndustryConfig
 * without overwriting any section or field listed in `customizedKeys`.
 */
export function mergeBlueprintUpdateNonDestructively(
  existing: StoreIndustryConfig,
  blueprint: IndustryBlueprint,
): StoreIndustryConfig {
  const customSet = new Set(existing.customizedKeys ?? []);
  const next = structuredClone(existing);

  if (!customSet.has('attributeGroups')) {
    const existingIds = new Set(next.attributeGroups.map((g) => g.id));
    for (const grp of blueprint.attributeGroups) {
      if (!existingIds.has(grp.id)) next.attributeGroups.push(structuredClone(grp));
    }
  }
  if (!customSet.has('attributeDefinitions')) {
    const existingKeys = new Set(next.attributeDefinitions.map((a) => a.key));
    for (const attr of blueprint.attributeDefinitions) {
      if (!existingKeys.has(attr.key)) next.attributeDefinitions.push(structuredClone(attr));
    }
  }
  if (!customSet.has('searchFacets')) {
    const existingKeys = new Set(next.searchFacets.map((f) => f.key));
    for (const facet of blueprint.searchFacets) {
      if (!existingKeys.has(facet.key)) next.searchFacets.push(structuredClone(facet));
    }
  }
  if (!customSet.has('sortOptions')) {
    const existingIds = new Set(next.sortOptions.map((s) => s.id));
    for (const s of blueprint.sortOptions) {
      if (!existingIds.has(s.id)) next.sortOptions.push(structuredClone(s));
    }
  }

  next.blueprintVersion = blueprint.version;
  next.updatedAt = new Date().toISOString();
  return next;
}

/**
 * Validates product attributes against enabled rules in StoreIndustryConfig.
 * Returns normalized attribute values and an array of validation error strings.
 */
export function validateProductAttributesAgainstConfig(
  attributes: Record<string, string> | undefined,
  config: StoreIndustryConfig | undefined,
  options: { strictRequired?: boolean } = {},
): { valid: boolean; errors: string[]; normalized: Record<string, string> } {
  const raw = attributes ?? {};
  const normalized: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (v !== undefined && v !== null) {
      normalized[k] = String(v).trim();
    }
  }

  if (!config) {
    return { valid: true, errors: [], normalized };
  }

  const errors: string[] = [];
  const enabledFields = config.attributeDefinitions.filter((f) => f.enabled);

  for (const def of enabledFields) {
    const val = normalized[def.key] ?? '';
    const rules = def.validation;
    if (!rules) continue;

    if (options.strictRequired && rules.required && !val) {
      errors.push(`${def.label} is required.`);
      continue;
    }
    if (!val) continue;

    if (def.type === 'number' || def.type === 'range') {
      const num = Number(val);
      if (!Number.isFinite(num)) {
        errors.push(`${def.label} must be a valid number.`);
        continue;
      }
      if (rules.min !== undefined && num < rules.min) {
        errors.push(`${def.label} must be at least ${rules.min}.`);
      }
      if (rules.max !== undefined && num > rules.max) {
        errors.push(`${def.label} must be at most ${rules.max}.`);
      }
    }

    if (rules.pattern) {
      try {
        const regex = new RegExp(rules.pattern);
        if (!regex.test(val)) {
          errors.push(rules.patternMessage || `${def.label} format is invalid.`);
        }
      } catch {
        // Ignore invalid admin-configured regex pattern instead of crashing
      }
    }
  }

  return { valid: errors.length === 0, errors, normalized };
}

export function generateVariantCombinations(
  baseSku: string,
  basePrice: number,
  baseCost: number,
  axes: { name: string; values: string[] }[],
): NonNullable<Product['variants']> {
  const cleanAxes = axes
    .map((a) => ({ name: a.name.trim(), values: a.values.map((v) => v.trim()).filter(Boolean) }))
    .filter((a) => a.name && a.values.length > 0);
  if (cleanAxes.length === 0) return [];

  let combos: Record<string, string>[] = [{}];
  for (const axis of cleanAxes) {
    const next: Record<string, string>[] = [];
    for (const prefix of combos) {
      for (const val of axis.values) {
        next.push({ ...prefix, [axis.name]: val });
      }
    }
    combos = next;
  }

  return combos.slice(0, 120).map((opts, idx) => {
    const title = Object.values(opts).join(' / ');
    const skuSuffix = Object.values(opts)
      .map((v) => v.replace(/[^a-zA-Z0-9]/g, '').slice(0, 4).toUpperCase())
      .join('-');
    return {
      id: `var_${Date.now().toString(36)}_${idx + 1}`,
      sku: `${baseSku}-${skuSuffix || idx + 1}`,
      barcode: '',
      title,
      options: opts,
      price: basePrice,
      costPrice: baseCost,
      stock: 10,
      weightKg: 0.5,
    };
  });
}

export function createCustomIndustryBlueprint(input: {
  id?: string;
  tenantId?: string;
  name: string;
  tagline?: string;
  description?: string;
  icon?: string;
  baseBlueprintId?: string;
  attributeGroups?: AttributeGroupDef[];
  attributeDefinitions?: AttributeFieldDef[];
  searchFacets?: SearchFacetDef[];
  inventoryProfile?: Partial<InventoryWorkflowProfile>;
  posProfile?: Partial<PosWorkflowProfile>;
  storefrontProfile?: Partial<StorefrontCapabilityProfile>;
}): IndustryBlueprint {
  const base = input.baseBlueprintId ? getIndustryBlueprint(input.baseBlueprintId) : SYSTEM_BLUEPRINT_MAP['general-retail'];
  const slug = input.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || `custom-${Date.now()}`;
  return {
    id: input.id || `ind_${slug}_${Date.now().toString(36)}`,
    slug,
    name: input.name.trim(),
    tagline: input.tagline?.trim() || `Custom configuration for ${input.name.trim()}`,
    description: input.description?.trim() || `Custom store type blueprint tailored for ${input.name.trim()}.`,
    icon: input.icon || 'Sparkles',
    version: 1,
    isSystem: false,
    tenantId: input.tenantId,
    defaultCategories: structuredClone(base.defaultCategories),
    attributeGroups: input.attributeGroups ? structuredClone(input.attributeGroups) : structuredClone(base.attributeGroups),
    attributeDefinitions: input.attributeDefinitions ? structuredClone(input.attributeDefinitions) : structuredClone(base.attributeDefinitions),
    variantPresets: structuredClone(base.variantPresets),
    searchFacets: input.searchFacets ? structuredClone(input.searchFacets) : structuredClone(base.searchFacets),
    sortOptions: structuredClone(base.sortOptions),
    inventoryProfile: { ...structuredClone(base.inventoryProfile), ...(input.inventoryProfile ?? {}) },
    posProfile: { ...structuredClone(base.posProfile), ...(input.posProfile ?? {}) },
    storefrontProfile: { ...structuredClone(base.storefrontProfile), ...(input.storefrontProfile ?? {}) },
  };
}
