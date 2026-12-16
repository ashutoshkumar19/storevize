import type {
  AutomationRule,
  CurrencyRate,
  Discount,
  GiftCard,
  Order,
  OrderStatus,
  Product,
  ShippingZone,
  TaxRule,
} from './types';

export const ALLOWED_ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  pending: ['confirmed', 'processing', 'cancelled'],
  confirmed: ['processing', 'shipped', 'cancelled', 'refunded'],
  processing: ['shipped', 'delivered', 'cancelled', 'refunded'],
  shipped: ['delivered', 'refunded'],
  delivered: ['refunded'],
  cancelled: [],
  refunded: [],
};

export function validateOrderTransition(current: OrderStatus, next: OrderStatus): boolean {
  if (current === next) return true;
  return ALLOWED_ORDER_TRANSITIONS[current]?.includes(next) ?? false;
}

export function roundMoney(amount: number): number {
  return Math.round((amount + Number.EPSILON) * 100) / 100;
}

export function convertCurrency(amountBase: number, rateFromBase: number): number {
  if (!Number.isFinite(rateFromBase) || rateFromBase <= 0) return roundMoney(amountBase);
  return roundMoney(amountBase * rateFromBase);
}

/**
 * Computes the exchange rate from a store's base currency (e.g. INR) to a target
 * display/checkout currency (e.g. USD) using currency rates normalized to USD.
 */
export function computeRelativeExchangeRate(
  baseCurrencyCode: string,
  targetCurrencyCode: string,
  currencies: readonly CurrencyRate[],
): number {
  const baseCode = (baseCurrencyCode || 'USD').toUpperCase();
  const targetCode = (targetCurrencyCode || baseCode).toUpperCase();
  if (baseCode === targetCode) return 1;
  const baseRate = currencies.find((c) => c.code === baseCode)?.rateFromBase ?? 1;
  const targetRate = currencies.find((c) => c.code === targetCode)?.rateFromBase ?? 1;
  if (!Number.isFinite(baseRate) || baseRate <= 0 || !Number.isFinite(targetRate) || targetRate <= 0) return 1;
  return Number((targetRate / baseRate).toFixed(6));
}

export function formatMoney(amount: number, currencyCode = 'USD', locale?: string): string {
  const code = (currencyCode || 'USD').toUpperCase();
  const resolvedLocale =
    locale ?? (code === 'INR' ? 'en-IN' : code === 'EUR' ? 'de-DE' : code === 'GBP' ? 'en-GB' : code === 'JPY' ? 'ja-JP' : 'en-US');
  const decimals = code === 'JPY' ? 0 : 2;
  try {
    return new Intl.NumberFormat(resolvedLocale, {
      style: 'currency',
      currency: code,
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(amount);
  } catch {
    const sym = code === 'INR' ? '₹' : code === 'EUR' ? '€' : code === 'GBP' ? '£' : code === 'JPY' ? '¥' : `${code} `;
    return `${sym}${amount.toFixed(decimals)}`;
  }
}

export function summarizeProductOptions(
  product: Pick<Product, 'productOptions'>,
  selectedOptions?: Record<string, string | string[]>,
): { delta: number; summary: string[] } {
  if (!product.productOptions?.length || !selectedOptions) return { delta: 0, summary: [] };
  let delta = 0;
  const summary: string[] = [];

  for (const opt of product.productOptions) {
    const rawVal = selectedOptions[opt.id] ?? selectedOptions[opt.name];
    if (rawVal === undefined || rawVal === null) continue;
    const choices = opt.choices ?? [];
    const optFee = Number(opt.priceDelta ?? opt.priceModifier ?? 0) || 0;

    if (opt.type === 'text' || opt.type === 'date') {
      const str = Array.isArray(rawVal) ? rawVal.join(', ').trim() : String(rawVal).trim();
      if (!str) continue;
      delta += optFee;
      summary.push(`${opt.name}: ${str}`);
    } else if (opt.type === 'checkbox') {
      const selectedList = Array.isArray(rawVal)
        ? rawVal.map((s) => String(s).trim()).filter(Boolean)
        : String(rawVal)
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);
      if (!selectedList.length) continue;
      for (const label of selectedList) {
        const choice = choices.find((c) => c.label === label);
        if (choice) delta += Number(choice.priceDelta ?? choice.priceModifier ?? 0) || 0;
        else if (label === 'Yes' && optFee) delta += optFee;
      }
      summary.push(`${opt.name}: ${selectedList.join(', ')}`);
    } else {
      const str = Array.isArray(rawVal) ? String(rawVal[0] || '').trim() : String(rawVal).trim();
      if (!str) continue;
      const choice = choices.find((c) => c.label === str);
      if (choice) delta += Number(choice.priceDelta ?? choice.priceModifier ?? 0) || 0;
      summary.push(`${opt.name}: ${str}`);
    }
  }
  return { delta: roundMoney(delta), summary };
}

export function calculateOptionPriceDelta(
  product: Pick<Product, 'productOptions'>,
  selectedOptions?: Record<string, string | string[]>,
): number {
  return summarizeProductOptions(product, selectedOptions).delta;
}

export function calculateAvailableToPromise(onHand: number, reserved: number, incoming = 0, includeIncoming = false): number {
  const base = Math.max(0, onHand - reserved);
  return includeIncoming ? base + Math.max(0, incoming) : base;
}

export function calculateBundleStock(
  bundleItems: { productId: string; quantity: number }[],
  stockLookup: Record<string, number>,
): number {
  if (!bundleItems.length) return 0;
  let maxBundles = Infinity;
  for (const item of bundleItems) {
    if (item.quantity <= 0) continue;
    const available = Math.max(0, stockLookup[item.productId] ?? 0);
    maxBundles = Math.min(maxBundles, Math.floor(available / item.quantity));
  }
  return maxBundles === Infinity ? 0 : maxBundles;
}

export function getVolumeDiscountedUnitPrice(basePrice: number, quantity: number, tiers: { minQty: number; discountPercent: number }[] = []): number {
  if (!tiers.length || quantity <= 1) return roundMoney(basePrice);
  const matching = tiers
    .filter((t) => quantity >= t.minQty)
    .sort((a, b) => b.minQty - a.minQty)[0];
  if (!matching) return roundMoney(basePrice);
  return roundMoney(basePrice * (1 - Math.min(90, Math.max(0, matching.discountPercent)) / 100));
}

export interface CheckoutQuoteInput {
  items: { product: Product; variantId?: string; quantity: number; selectedOptions?: Record<string, string | string[]> }[];
  country: string;
  region?: string;
  shippingMethodId?: string;
  couponCode?: string;
  giftCard?: GiftCard | null;
  discounts: Discount[];
  shippingZones: ShippingZone[];
  taxRules: TaxRule[];
  taxInclusivePricing: boolean;
  currency?: CurrencyRate;
  exchangeRate?: number;
  wholesaleDiscountPercent?: number;
  taxExempt?: boolean;
}

export interface CheckoutQuoteResult {
  currency: string;
  exchangeRateToBase: number;
  subtotal: number;
  discountTotal: number;
  appliedDiscountCode?: string;
  shippingTotal: number;
  shippingMethodName: string;
  taxTotal: number;
  giftCardRedeemed: number;
  total: number;
  lineItems: {
    productId: string;
    variantId?: string;
    title: string;
    sku: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
    weightKg: number;
    image?: string;
    selectedOptions?: Record<string, string | string[]>;
  }[];
}

export function calculateCheckoutTotals(input: CheckoutQuoteInput): CheckoutQuoteResult {
  const rate = input.exchangeRate ?? input.currency?.rateFromBase ?? 1;
  const currencyCode = input.currency?.code ?? 'USD';

  let subtotalBase = 0;
  let totalWeightKg = 0;

  const lineItems = input.items.map(({ product, variantId, quantity, selectedOptions }) => {
    const qty = Math.max(1, Math.floor(quantity));
    const variant = variantId ? product.variants.find((v) => v.id === variantId) : undefined;
    const { delta: optionDelta, summary: optSummaryParts } = summarizeProductOptions(product, selectedOptions);
    const rawUnit = roundMoney((variant ? variant.price : product.price) + optionDelta);
    const volumeUnit = getVolumeDiscountedUnitPrice(rawUnit, qty, product.volumeTiers);
    const b2bUnit = input.wholesaleDiscountPercent
      ? roundMoney(volumeUnit * (1 - Math.min(60, input.wholesaleDiscountPercent) / 100))
      : volumeUnit;
    const lineBase = roundMoney(b2bUnit * qty);
    subtotalBase = roundMoney(subtotalBase + lineBase);
    totalWeightKg += (variant?.weightKg ?? product.weightKg ?? 0) * qty;

    const optSummary = optSummaryParts.join(', ');
    const baseTitle = variant ? `${product.title} — ${variant.title}` : product.title;

    return {
      productId: product.id,
      variantId: variant?.id,
      title: optSummary ? `${baseTitle} (${optSummary})` : baseTitle,
      sku: variant?.sku ?? product.sku,
      quantity: qty,
      unitPrice: convertCurrency(b2bUnit, rate),
      lineTotal: convertCurrency(lineBase, rate),
      weightKg: (variant?.weightKg ?? product.weightKg ?? 0) * qty,
      image: product.images[0],
      selectedOptions,
    };
  });

  // Resolve discount (explicit coupon takes precedence over automatic)
  let discountBase = 0;
  let appliedDiscountCode: string | undefined;
  let freeShippingUnlocked = false;

  const normalizedCoupon = input.couponCode?.trim().toUpperCase();
  const activeDiscounts = input.discounts.filter((d) => {
    if (!d.active) return false;
    if (d.expiresAt && new Date(d.expiresAt).getTime() < Date.now()) return false;
    if (d.usageLimit && d.usageCount >= d.usageLimit) return false;
    if (subtotalBase < d.minOrderValue) return false;
    return true;
  });

  const matchedDiscount =
    (normalizedCoupon
      ? activeDiscounts.find((d) => d.code.toUpperCase() === normalizedCoupon)
      : undefined) ?? activeDiscounts.find((d) => d.automatic);

  if (matchedDiscount) {
    appliedDiscountCode = matchedDiscount.code;
    if (matchedDiscount.type === 'percentage') {
      discountBase = roundMoney(subtotalBase * (Math.min(100, matchedDiscount.value) / 100));
    } else if (matchedDiscount.type === 'fixed') {
      discountBase = roundMoney(Math.min(subtotalBase, matchedDiscount.value));
    } else if (matchedDiscount.type === 'free_shipping') {
      freeShippingUnlocked = true;
    } else if (matchedDiscount.type === 'buy_x_get_y') {
      const totalQty = input.items.reduce((acc, i) => acc + Math.max(1, i.quantity), 0);
      if (totalQty >= 2) {
        const cheapest = Math.min(...input.items.map((i) => i.product.price));
        discountBase = roundMoney(cheapest * (matchedDiscount.value / 100));
      }
    }
  }

  const discountedSubtotalBase = Math.max(0, roundMoney(subtotalBase - discountBase));

  // Shipping resolution
  const zone =
    input.shippingZones.find((z) => z.countries.includes(input.country.toUpperCase())) ??
    input.shippingZones.find((z) => z.countries.includes('*')) ??
    input.shippingZones[0];

  const method =
    zone?.methods.find((m) => m.id === input.shippingMethodId) ??
    zone?.methods[0];

  let shippingBase = 0;
  let shippingMethodName = method?.name ?? 'Standard Shipping';

  if (method && !freeShippingUnlocked) {
    if (method.type === 'free' || method.type === 'local_pickup') {
      shippingBase = 0;
    } else if (method.type === 'flat') {
      shippingBase = method.freeOver && discountedSubtotalBase >= method.freeOver ? 0 : method.rate;
    } else if (method.type === 'weight_based') {
      shippingBase = roundMoney(method.rate + totalWeightKg * (method.ratePerKg ?? 2.5));
    } else if (method.type === 'price_based') {
      shippingBase = method.freeOver && discountedSubtotalBase >= method.freeOver ? 0 : method.rate;
    }
  }

  // Tax calculation
  let taxBase = 0;
  if (!input.taxExempt) {
    const matchedTax =
      input.taxRules.find(
        (t) =>
          t.active &&
          t.country.toUpperCase() === input.country.toUpperCase() &&
          (!t.region || t.region === '*' || t.region.toUpperCase() === (input.region ?? '').toUpperCase()),
      ) ?? input.taxRules.find((t) => t.active && t.country === '*');

    if (matchedTax) {
      const taxableAmount = matchedTax.appliesToShipping
        ? discountedSubtotalBase + shippingBase
        : discountedSubtotalBase;
      if (input.taxInclusivePricing) {
        taxBase = roundMoney(taxableAmount - taxableAmount / (1 + matchedTax.ratePercent / 100));
      } else {
        taxBase = roundMoney(taxableAmount * (matchedTax.ratePercent / 100));
      }
    }
  }

  const preGiftCardBase = input.taxInclusivePricing
    ? roundMoney(discountedSubtotalBase + shippingBase)
    : roundMoney(discountedSubtotalBase + shippingBase + taxBase);

  let giftCardBase = 0;
  if (input.giftCard && input.giftCard.active && input.giftCard.currentBalance > 0) {
    giftCardBase = roundMoney(Math.min(preGiftCardBase, input.giftCard.currentBalance));
  }

  const finalBase = Math.max(0, roundMoney(preGiftCardBase - giftCardBase));

  return {
    currency: currencyCode,
    exchangeRateToBase: rate,
    subtotal: convertCurrency(subtotalBase, rate),
    discountTotal: convertCurrency(discountBase, rate),
    appliedDiscountCode,
    shippingTotal: convertCurrency(shippingBase, rate),
    shippingMethodName,
    taxTotal: convertCurrency(taxBase, rate),
    giftCardRedeemed: convertCurrency(giftCardBase, rate),
    total: convertCurrency(finalBase, rate),
    lineItems,
  };
}

export function evaluateAutomationRule(
  rule: AutomationRule,
  payload: Record<string, string | number | boolean>,
): boolean {
  if (!rule.active) return false;
  const raw = payload[rule.conditionField];
  if (raw === undefined || raw === null) return false;

  const numVal = Number(raw);
  const targetNum = Number(rule.conditionValue);

  switch (rule.conditionOperator) {
    case 'gte':
      return Number.isFinite(numVal) && Number.isFinite(targetNum) && numVal >= targetNum;
    case 'lte':
      return Number.isFinite(numVal) && Number.isFinite(targetNum) && numVal <= targetNum;
    case 'eq':
      return String(raw).toLowerCase() === rule.conditionValue.toLowerCase();
    case 'contains':
      return String(raw).toLowerCase().includes(rule.conditionValue.toLowerCase());
    default:
      return false;
  }
}

export function computeStoreAnalytics(orders: Order[], products: Product[], categoryMap: Record<string, string>) {
  const validOrders = orders.filter((o) => o.status !== 'cancelled');
  const totalRevenue = roundMoney(
    validOrders.reduce((sum, o) => sum + o.total / (o.exchangeRateToBase || 1), 0),
  );
  const refundedTotal = roundMoney(
    orders.reduce((sum, o) => sum + o.refundedTotal / (o.exchangeRateToBase || 1), 0),
  );
  const netRevenue = roundMoney(Math.max(0, totalRevenue - refundedTotal));
  const orderCount = validOrders.length;
  const averageOrderValue = orderCount > 0 ? roundMoney(totalRevenue / orderCount) : 0;
  const taxCollected = roundMoney(
    validOrders.reduce((sum, o) => sum + o.taxTotal / (o.exchangeRateToBase || 1), 0),
  );
  const discountGiven = roundMoney(
    validOrders.reduce((sum, o) => sum + o.discountTotal / (o.exchangeRateToBase || 1), 0),
  );

  // Sales by channel
  const channelMap: Record<string, { channel: string; revenue: number; orders: number }> = {};
  for (const o of validOrders) {
    const rev = roundMoney(o.total / (o.exchangeRateToBase || 1));
    if (!channelMap[o.channel]) {
      channelMap[o.channel] = { channel: o.channel, revenue: 0, orders: 0 };
    }
    channelMap[o.channel].revenue = roundMoney(channelMap[o.channel].revenue + rev);
    channelMap[o.channel].orders += 1;
  }

  // Top products & category revenue
  const prodPerf: Record<string, { productId: string; title: string; units: number; revenue: number }> = {};
  const catPerf: Record<string, { category: string; revenue: number; units: number }> = {};
  const productById = new Map(products.map((p) => [p.id, p]));

  for (const o of validOrders) {
    const rate = o.exchangeRateToBase || 1;
    for (const item of o.items) {
      const lineBase = roundMoney(item.lineTotal / rate);
      if (!prodPerf[item.productId]) {
        prodPerf[item.productId] = { productId: item.productId, title: item.title, units: 0, revenue: 0 };
      }
      prodPerf[item.productId].units += item.quantity;
      prodPerf[item.productId].revenue = roundMoney(prodPerf[item.productId].revenue + lineBase);

      const prod = productById.get(item.productId);
      const catName = prod ? categoryMap[prod.categoryId] ?? 'Uncategorized' : 'Uncategorized';
      if (!catPerf[catName]) {
        catPerf[catName] = { category: catName, revenue: 0, units: 0 };
      }
      catPerf[catName].revenue = roundMoney(catPerf[catName].revenue + lineBase);
      catPerf[catName].units += item.quantity;
    }
  }

  // Daily trend
  const dailyMap: Record<string, { date: string; revenue: number; orders: number }> = {};
  for (const o of validOrders) {
    const day = o.createdAt.slice(0, 10);
    if (!dailyMap[day]) dailyMap[day] = { date: day, revenue: 0, orders: 0 };
    dailyMap[day].revenue = roundMoney(dailyMap[day].revenue + o.total / (o.exchangeRateToBase || 1));
    dailyMap[day].orders += 1;
  }

  // Returning customer rate
  const customerOrderCounts: Record<string, number> = {};
  for (const o of validOrders) {
    const key = o.customerEmail.toLowerCase();
    customerOrderCounts[key] = (customerOrderCounts[key] ?? 0) + 1;
  }
  const uniqueCustomers = Object.keys(customerOrderCounts).length;
  const returningCustomers = Object.values(customerOrderCounts).filter((c) => c > 1).length;
  const repeatPurchaseRate = uniqueCustomers > 0 ? roundMoney((returningCustomers / uniqueCustomers) * 100) : 0;

  const lowStockProducts = products.filter((p) => p.status === 'active' && p.stock <= p.lowStockThreshold);

  return {
    totalRevenue,
    netRevenue,
    refundedTotal,
    orderCount,
    averageOrderValue,
    taxCollected,
    discountGiven,
    uniqueCustomers,
    returningCustomers,
    repeatPurchaseRate,
    lowStockCount: lowStockProducts.length,
    salesByChannel: Object.values(channelMap).sort((a, b) => b.revenue - a.revenue),
    salesByCategory: Object.values(catPerf).sort((a, b) => b.revenue - a.revenue),
    topProducts: Object.values(prodPerf).sort((a, b) => b.revenue - a.revenue).slice(0, 8),
    dailyTrend: Object.values(dailyMap).sort((a, b) => a.date.localeCompare(b.date)),
  };
}

export function sanitizeUrl(url: string): string {
  const trimmed = (url ?? '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

export function isPrivateOrLocalHostname(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '0.0.0.0') return true;
  if (host.startsWith('10.') || host.startsWith('192.168.') || host.startsWith('169.254.')) return true;
  const match172 = /^172\.(\d+)\./.exec(host);
  if (match172) {
    const second = Number(match172[1]);
    if (second >= 16 && second <= 31) return true;
  }
  return false;
}
