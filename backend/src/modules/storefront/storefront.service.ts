import crypto from 'node:crypto';
import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException, Optional, UnauthorizedException } from '@nestjs/common';
import { calculateCheckoutTotals, computeRelativeExchangeRate, convertCurrency, evaluateAutomationRule, roundMoney } from '../../../../shared/commerce-engine';
import { CURRENCY_DEFAULTS, ID_PREFIXES } from '../../../../shared/constants';
import type { Order, SocialLoginProviderId, Store } from '../../../../shared/types';
import { makeId, makeNumericCode, parseDto } from '../../common/validation.util';
import { CACHE_CONFIG, PAYMENT_GATEWAY_CONFIG, SERVER_CONFIG } from '../../config/backend.config';
import { StorefrontCacheService } from '../../core/cache/storefront-cache.service';
import { buildThemePreset, hashPassword } from '../../core/database/seed-data';
import { MetricsService } from '../../core/observability/metrics.service';
import { getServerSigningSecret } from '../../core/security/runtime-secret';
import { VaultService } from '../../core/security/vault.service';
import { AuthService } from '../auth/auth.service';
import { IndustryRepository } from '../industry/industry.repository';
import {
  checkoutSchema,
  type CreateReviewDto,
  type InitiatePaymentDto,
  type QuoteCheckoutDto,
  type SubmitB2bQuoteDto,
  type VerifyPaymentDto,
} from '../../dto/storefront.dto';
import {
  buildPaymentInitiationSession,
  checkGatewayEnvConfigured,
  verifyPayPalOrder,
  verifyPaymentVerificationToken,
  verifyPaytmChecksum,
  verifyPhonePeXVerify,
  verifyRazorpaySignature,
  verifyStripeCheckoutSession,
  verifyStripePaymentIntent,
} from './payment-gateways.service';
import { StorefrontRepository } from './storefront.repository';

export interface CachedResponseResult<T> {
  cacheStatus: 'HIT' | 'MISS';
  etag: string;
  notModified: boolean;
  serializedBuf?: Buffer;
  payload?: T;
}

@Injectable()
export class StorefrontService {
  private appleJwksCache: { keys: Array<JsonWebKey & { kid?: string; alg?: string }>; expiresAt: number } | null = null;

  constructor(
    @Inject(StorefrontRepository) private readonly storefrontRepo: StorefrontRepository,
    @Inject(StorefrontCacheService) private readonly cache: StorefrontCacheService,
    @Inject(MetricsService) private readonly metrics: MetricsService,
    @Inject(VaultService) private readonly vault: VaultService,
    @Optional() @Inject(AuthService) private readonly authService?: AuthService,
    @Optional() @Inject(IndustryRepository) private readonly industryRepo?: IndustryRepository,
  ) {}

  listPublicStores(ifNoneMatch?: string): CachedResponseResult<{ stores: unknown[] }> {
    const cacheKey = 'public:stores:list';
    const cached = this.cache.get<{ stores: unknown[] }>(cacheKey);
    if (cached) {
      this.metrics.recordCacheHit();
      return {
        cacheStatus: 'HIT',
        etag: cached.etag,
        notModified: Boolean(ifNoneMatch && ifNoneMatch === cached.etag),
        serializedBuf: cached.serializedBuf,
      };
    }

    this.metrics.recordCacheMiss();
    const payload = {
      stores: this.storefrontRepo.findPublishedStores().map((s) => ({
        id: s.id,
        name: s.name,
        slug: s.slug,
        tagline: s.tagline,
        activeThemeId: s.activeThemeId,
        defaultCurrency: s.defaultCurrency,
        productCount: this.storefrontRepo.countActiveProducts(s.id),
      })),
    };
    const stored = this.cache.set(cacheKey, CACHE_CONFIG.PUBLIC_LIST_SENTINEL, payload);
    return {
      cacheStatus: 'MISS',
      etag: stored.etag,
      notModified: false,
      payload,
    };
  }

  resolveHost(rawHost?: string) {
    const clean = (rawHost || '').split(',')[0].trim().toLowerCase().replace(/:\d+$/, '').replace(/\.+$/, '');
    const match = clean ? this.storefrontRepo.findPublishedStoreByHost(clean) : null;
    if (!match) {
      return { resolved: false, host: clean };
    }
    return {
      resolved: true,
      host: clean,
      storeSlug: match.store.slug,
      storeName: match.store.name,
      customDomain: match.domainRecord?.hostname || match.store.customDomain,
      canonicalHost: match.redirectTo || match.domainRecord?.hostname || clean,
      redirectTo: match.redirectTo || null,
      forceHttps: match.domainRecord?.forceHttps ?? true,
      hstsEnabled: match.domainRecord?.hstsEnabled ?? true,
      sslStatus: match.domainRecord?.sslStatus ?? 'active',
    };
  }

  async getStorefront(
    slug: string,
    locale?: string,
    ifNoneMatch?: string,
    authHeader?: string,
  ): Promise<CachedResponseResult<Record<string, unknown>> & { isDraftPreview?: boolean }> {
    let previewStore: ReturnType<StorefrontRepository['findAnyStoreBySlug']> | undefined;
    if (authHeader && this.authService) {
      try {
        const user = this.authService.resolveUserFromHeader(authHeader);
        if (user) {
          const candidate = this.storefrontRepo.findAnyStoreBySlug(slug);
          if (candidate && !candidate.published && candidate.tenantId === user.tenantId && user.storeRoles[candidate.id]) {
            previewStore = candidate;
          }
        }
      } catch {
        // ignore invalid auth header on public route
      }
    }

    const cacheKey = `storefront:${slug}:locale:${locale || 'default'}`;
    if (!previewStore) {
      const cached = this.cache.get<Record<string, unknown>>(cacheKey);
      if (cached) {
        this.metrics.recordCacheHit();
        return {
          cacheStatus: 'HIT',
          etag: cached.etag,
          notModified: Boolean(ifNoneMatch && ifNoneMatch === cached.etag),
          serializedBuf: cached.serializedBuf,
        };
      }
    }

    this.metrics.recordCacheMiss();
    const store = previewStore ?? this.storefrontRepo.findPublishedStoreBySlug(slug);
    if (!store) throw new NotFoundException(`Storefront "${slug}" not found.`);

    const bundle = this.storefrontRepo.getStorefrontBundle(store);
    const rawThemeConfig =
      bundle.themeConfig ?? buildThemePreset(store.id, store.tenantId, store.activeThemeId, store.name);
    const { previousSnapshots: _adminSnapshots, ...themeConfig } = rawThemeConfig;

    const activeLocale = locale || store.defaultLocale;
    const compatByProduct = new Map<string, typeof bundle.compatibility>();
    for (const c of bundle.compatibility ?? []) {
      const arr = compatByProduct.get(c.productId) ?? [];
      arr.push(c);
      compatByProduct.set(c.productId, arr);
    }

    const mappedProducts = bundle.products.map((p) => {
      const tr = p.translations?.[activeLocale];
      const { costPrice: _hiddenCost, ...publicProduct } = p;
      const compat = p.compatibility ?? compatByProduct.get(p.id);
      return {
        ...publicProduct,
        ...(compat && compat.length > 0 ? { compatibility: compat } : {}),
        title: tr?.title || p.title,
        description: tr?.description || p.description,
        variants: p.variants.map(({ costPrice: _vc, ...pv }) => pv),
      };
    });
    // Cap initial SSR/hydration payload at 100 items for large catalogs; full catalog uses /catalog/search
    const products = mappedProducts.slice(0, 100);
    const industryConfig = this.industryRepo?.resolveOrBuildStoreConfig(store);

    const paymentGateways = await Promise.all(
      bundle.paymentGateways.map(async ({ requiredEnvVars: _req, ...publicPg }) => {
        const vaultSecrets = this.vault.isEnabled()
          ? await this.vault.resolveSecrets(store.tenantId, store.id, 'payments', publicPg.provider)
          : undefined;
        return {
          ...publicPg,
          credentialsConfigured: checkGatewayEnvConfigured(publicPg.provider, vaultSecrets),
        };
      }),
    );

    const sanitizedSocialLogins: Store['socialLogins'] = {};
    for (const pid of ['google', 'facebook', 'instagram', 'x', 'apple'] as const) {
      const cfg = store.socialLogins?.[pid];
      if (cfg?.enabled) {
        sanitizedSocialLogins[pid] = { enabled: true };
      }
    }
    const publicStore: Store = { ...store, socialLogins: sanitizedSocialLogins };

    const payload = {
      store: publicStore,
      themeConfig,
      industryConfig,
      totalProductCount: mappedProducts.length,
      categories: bundle.categories,
      products,
      reviews: bundle.reviews,
      cmsPages: bundle.cmsPages,
      shippingZones: bundle.shippingZones,
      paymentGateways,
      currencies: bundle.currencies,
    };

    if (previewStore) {
      return {
        cacheStatus: 'MISS',
        etag: '',
        notModified: false,
        payload,
        isDraftPreview: true,
      };
    }

    const stored = this.cache.set(cacheKey, store.slug, payload);
    return {
      cacheStatus: 'MISS',
      etag: stored.etag,
      notModified: false,
      payload,
    };
  }

  searchCatalog(
    slug: string,
    query: {
      q?: string;
      categoryId?: string;
      inStock?: string;
      minPrice?: string;
      maxPrice?: string;
      sort?: string;
      facets?: string;
      compatMake?: string;
      compatModel?: string;
      compatYear?: string;
      page?: string;
      limit?: string;
      locale?: string;
      authHeader?: string;
    },
  ) {
    let previewStore: ReturnType<StorefrontRepository['findAnyStoreBySlug']> | undefined;
    if (query.authHeader && this.authService) {
      try {
        const user = this.authService.resolveUserFromHeader(query.authHeader);
        if (user) {
          const candidate = this.storefrontRepo.findAnyStoreBySlug(slug);
          if (candidate && !candidate.published && candidate.tenantId === user.tenantId && user.storeRoles[candidate.id]) {
            previewStore = candidate;
          }
        }
      } catch {
        // Ignore invalid auth header on public route
      }
    }

    const store = previewStore ?? this.storefrontRepo.findPublishedStoreBySlug(slug);
    if (!store) throw new NotFoundException(`Storefront "${slug}" not found.`);

    const cacheKey = `search:${slug}:${JSON.stringify({ ...query, authHeader: undefined })}`;
    if (!previewStore) {
      const cached = this.cache.get<{
        items: Array<{ id: string } & Record<string, unknown>>;
        pagination: { page: number; limit: number; total: number; totalPages: number };
        facetCounts: Record<string, Record<string, number>>;
        compatibilityOptions: { makes: string[]; models: string[] };
      }>(cacheKey);
      if (cached) {
        this.metrics.recordCacheHit();
        return cached.value;
      }
    }

    const bundle = this.storefrontRepo.getStorefrontBundle(store);
    const industryConfig = this.industryRepo?.resolveOrBuildStoreConfig(store);
    const activeLocale = query.locale || store.defaultLocale;

    const compatByProduct = new Map<string, typeof bundle.compatibility>();
    for (const c of bundle.compatibility ?? []) {
      const arr = compatByProduct.get(c.productId) ?? [];
      arr.push(c);
      compatByProduct.set(c.productId, arr);
    }

    let parsedFacets: Record<string, string[]> = {};
    if (query.facets) {
      try {
        const raw = JSON.parse(query.facets) as Record<string, string[] | string>;
        for (const [k, v] of Object.entries(raw)) {
          parsedFacets[k] = Array.isArray(v) ? v.map(String) : [String(v)];
        }
      } catch {
        parsedFacets = {};
      }
    }

    const q = (query.q || '').trim().toLowerCase();
    const catId = query.categoryId && query.categoryId !== 'all' ? query.categoryId : undefined;
    const inStock = query.inStock === 'true';
    const minP = query.minPrice !== undefined && query.minPrice !== '' ? Number(query.minPrice) : undefined;
    const maxP = query.maxPrice !== undefined && query.maxPrice !== '' ? Number(query.maxPrice) : undefined;
    const cMake = (query.compatMake || '').trim().toLowerCase();
    const cModel = (query.compatModel || '').trim().toLowerCase();
    const cYear = query.compatYear ? Number(query.compatYear) : undefined;

    const allActive = bundle.products.map((p) => {
      const tr = p.translations?.[activeLocale];
      const { costPrice: _hiddenCost, ...publicProduct } = p;
      const compat = p.compatibility ?? compatByProduct.get(p.id) ?? [];
      return {
        ...publicProduct,
        compatibility: compat,
        title: tr?.title || p.title,
        description: tr?.description || p.description,
        variants: p.variants.map(({ costPrice: _vc, ...pv }) => pv),
      };
    });

    // Compute dynamic facet value counts from store products before facet filtering
    const facetCounts: Record<string, Record<string, number>> = {};
    for (const facet of industryConfig?.searchFacets.filter((f) => f.enabled) ?? []) {
      const counts: Record<string, number> = {};
      for (const p of allActive) {
        const rawVal = p.attributes?.[facet.attributeKey] ?? p.customFields?.[facet.attributeKey];
        if (!rawVal) continue;
        for (const token of rawVal.split(',').map((s) => s.trim()).filter(Boolean)) {
          counts[token] = (counts[token] || 0) + 1;
        }
      }
      if (Object.keys(counts).length > 0) {
        facetCounts[facet.attributeKey] = counts;
      }
    }

    // Collect distinct makes/models for compatibility finder dropdowns
    const compatMakesSet = new Set<string>();
    const compatModelsSet = new Set<string>();
    for (const p of allActive) {
      if (p.attributes?.make && p.attributes.make.toLowerCase() !== 'universal') compatMakesSet.add(p.attributes.make);
      if (p.attributes?.model) compatModelsSet.add(p.attributes.model);
      for (const c of p.compatibility ?? []) {
        if (c.make) compatMakesSet.add(c.make);
        if (!cMake || c.make.toLowerCase() === cMake) {
          if (c.model) compatModelsSet.add(c.model);
        }
      }
    }

    const filtered = allActive.filter((p) => {
      if (catId && p.categoryId !== catId) return false;
      if (inStock && p.stock - p.reservedStock <= 0) return false;
      if (minP !== undefined && Number.isFinite(minP) && p.price < minP) return false;
      if (maxP !== undefined && Number.isFinite(maxP) && p.price > maxP) return false;
      if (q) {
        const attrStr = Object.values(p.attributes ?? {}).join(' ');
        const customStr = Object.values(p.customFields ?? {}).join(' ');
        const compatStr = (p.compatibility ?? []).map((c) => `${c.make} ${c.model} ${c.trim ?? ''}`).join(' ');
        const hay = `${p.title} ${p.sku} ${p.barcode} ${p.description} ${p.tags.join(' ')} ${attrStr} ${customStr} ${compatStr}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (cMake || cModel || cYear) {
        const attrMake = (p.attributes?.make || '').toLowerCase();
        const attrModel = (p.attributes?.model || '').toLowerCase();
        const attrYear = p.attributes?.manufacturing_year ? Number(p.attributes.manufacturing_year) : undefined;
        const isUniversal = attrMake === 'universal';
        const attrMatch =
          isUniversal ||
          ((!cMake || attrMake === cMake) &&
            (!cModel || attrModel.includes(cModel)) &&
            (!cYear || !attrYear || attrYear === cYear));
        const compatRows = p.compatibility ?? [];
        const matrixMatch = compatRows.some(
          (c) =>
            (!cMake || c.make.toLowerCase() === cMake || c.make.toLowerCase() === 'universal') &&
            (!cModel || c.model.toLowerCase().includes(cModel)) &&
            (!cYear ||
              ((c.yearFrom === undefined || cYear >= c.yearFrom) &&
                (c.yearTo === undefined || cYear <= c.yearTo))),
        );
        if (compatRows.length > 0 ? !matrixMatch && !isUniversal : !attrMatch) return false;
      }
      for (const [attrKey, wantedVals] of Object.entries(parsedFacets)) {
        if (!wantedVals || wantedVals.length === 0) continue;
        const rawVal = (p.attributes?.[attrKey] ?? p.customFields?.[attrKey] ?? '').toLowerCase();
        if (!rawVal) return false;
        const tokens = rawVal.split(',').map((s) => s.trim());
        const matched = wantedVals.some((w) => tokens.includes(w.toLowerCase()) || rawVal === w.toLowerCase());
        if (!matched) return false;
      }
      return true;
    });

    const sortKey = query.sort || 'featured';
    if (sortKey === 'price-asc') filtered.sort((a, b) => a.price - b.price);
    else if (sortKey === 'price-desc') filtered.sort((a, b) => b.price - a.price);
    else if (sortKey === 'rating') filtered.sort((a, b) => b.rating - a.rating);
    else if (sortKey === 'newest') filtered.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    else if (sortKey.startsWith('attr:')) {
      const [, attrField, dir] = sortKey.split(':');
      const mult = dir === 'asc' ? 1 : -1;
      filtered.sort((a, b) => {
        const av = a.attributes?.[attrField] ?? '';
        const bv = b.attributes?.[attrField] ?? '';
        const an = Number(av);
        const bn = Number(bv);
        if (Number.isFinite(an) && Number.isFinite(bn) && av !== '' && bv !== '') {
          return (an - bn) * mult;
        }
        return av.localeCompare(bv) * mult;
      });
    } else {
      filtered.sort((a, b) => Number(b.featured) - Number(a.featured));
    }

    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 24));
    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const start = (page - 1) * limit;
    const items = filtered.slice(start, start + limit);

    const result = {
      items,
      pagination: { page, limit, total, totalPages },
      facetCounts,
      compatibilityOptions: {
        makes: Array.from(compatMakesSet).sort(),
        models: Array.from(compatModelsSet).sort(),
      },
    };
    if (!previewStore) {
      this.cache.set(cacheKey, store.slug, result);
    }
    return result;
  }

  quoteCheckout(slug: string, body: QuoteCheckoutDto) {
    const store = this.storefrontRepo.findPublishedStoreBySlug(slug);
    if (!store) throw new NotFoundException('Storefront not found.');

    const resolvedItems = (body.items || [])
      .map((it) => {
        const product = this.storefrontRepo.findActiveProduct(it.productId, store.id, store.tenantId);
        return product
          ? { product, variantId: it.variantId, quantity: Math.max(1, Math.min(1000, Math.floor(it.quantity || 1))), selectedOptions: it.selectedOptions }
          : null;
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    if (resolvedItems.length === 0) {
      throw new BadRequestException('Cart is empty.');
    }

    const targetCode = (body.currencyCode || store.defaultCurrency).toUpperCase();
    const allCurrencies = this.storefrontRepo.getAllCurrencies();
    const currency = this.storefrontRepo.findCurrencyByCode(targetCode) ?? this.storefrontRepo.findCurrencyByCode(store.defaultCurrency);
    const exchangeRate = computeRelativeExchangeRate(store.defaultCurrency, targetCode, allCurrencies);
    const giftCard = body.giftCardCode
      ? this.storefrontRepo.findGiftCardByCode(store.id, store.tenantId, body.giftCardCode)
      : null;
    const rules = this.storefrontRepo.getCheckoutRules(store.id, store.tenantId);

    const quote = calculateCheckoutTotals({
      items: resolvedItems,
      country: body.country || store.country || CURRENCY_DEFAULTS.DEFAULT_COUNTRY,
      region: body.region || '',
      shippingMethodId: body.shippingMethodId,
      couponCode: body.couponCode,
      giftCard,
      discounts: rules.discounts,
      shippingZones: rules.shippingZones,
      taxRules: rules.taxRules,
      taxInclusivePricing: store.taxInclusivePricing,
      currency,
      exchangeRate,
    });

    return { quote };
  }

  async placeOrder(slug: string, body: unknown, idempotencyKey?: string) {
    const data = parseDto(checkoutSchema, body, 'Please complete all required checkout fields.');
    const initialStore = this.storefrontRepo.findPublishedStoreBySlug(slug);
    if (!initialStore) throw new NotFoundException('Storefront not found.');

    const { value: order, replayed } = await this.storefrontRepo.runIdempotent(
      `checkout:${initialStore.id}`,
      idempotencyKey,
      async () =>
        this.storefrontRepo.runTransaction((draft) => {
          const store = draft.stores.find((s) => s.id === initialStore.id && s.published);
          if (!store) throw new NotFoundException('Storefront not found.');

          const productQtyRequested = new Map<string, number>();
          const variantQtyRequested = new Map<string, number>();
          const resolvedItems = data.items.map((it) => {
            const product = draft.products.find(
              (p) => p.id === it.productId && p.storeId === store.id && p.tenantId === store.tenantId && p.status === 'active',
            );
            if (!product) throw new BadRequestException('One of the items in your cart is no longer available.');
            const totalForProd = (productQtyRequested.get(product.id) ?? 0) + it.quantity;
            productQtyRequested.set(product.id, totalForProd);
            if (product.type === 'physical' && product.stock < totalForProd) {
              throw new ConflictException(`Insufficient inventory for "${product.title}" (${product.stock} available).`);
            }
            if (it.variantId) {
              const variant = product.variants.find((v) => v.id === it.variantId);
              if (variant && product.type === 'physical') {
                const vKey = `${product.id}:${variant.id}`;
                const totalForVar = (variantQtyRequested.get(vKey) ?? 0) + it.quantity;
                variantQtyRequested.set(vKey, totalForVar);
                if (variant.stock < totalForVar) {
                  throw new ConflictException(`Insufficient stock for variant "${variant.title}" (${variant.stock} available).`);
                }
              }
            }
            return { product, variantId: it.variantId, quantity: it.quantity, selectedOptions: it.selectedOptions };
          });

          const targetCode = (data.currencyCode || store.defaultCurrency).toUpperCase();
          const currency = draft.currencies.find((c) => c.code === targetCode) ?? draft.currencies.find((c) => c.code === store.defaultCurrency);
          const exchangeRate = computeRelativeExchangeRate(store.defaultCurrency, targetCode, draft.currencies);
          const giftCard = data.giftCardCode
            ? draft.giftCards.find(
                (g) =>
                  g.storeId === store.id &&
                  g.tenantId === store.tenantId &&
                  g.code.toUpperCase() === data.giftCardCode!.trim().toUpperCase(),
              )
            : null;

          const quote = calculateCheckoutTotals({
            items: resolvedItems,
            country: data.shippingAddress.country,
            region: data.shippingAddress.region,
            shippingMethodId: data.shippingMethodId,
            couponCode: data.couponCode,
            giftCard,
            discounts: draft.discounts.filter((d) => d.storeId === store.id && d.tenantId === store.tenantId),
            shippingZones: draft.shippingZones.filter((z) => z.storeId === store.id && z.tenantId === store.tenantId),
            taxRules: draft.taxRules.filter((t) => t.storeId === store.id && t.tenantId === store.tenantId),
            taxInclusivePricing: store.taxInclusivePricing,
            currency,
            exchangeRate,
          });

          const now = new Date().toISOString();
          const orderNumber = makeNumericCode(ID_PREFIXES.ORDER_NUMBER, 100000, 999999);
          const defaultWh =
            draft.warehouses.find((w) => w.storeId === store.id && w.tenantId === store.tenantId && w.isDefault) ??
            draft.warehouses.find((w) => w.storeId === store.id && w.tenantId === store.tenantId);

          for (const item of resolvedItems) {
            if (item.product.type === 'physical') {
              item.product.stock = Math.max(0, item.product.stock - item.quantity);
              if (item.variantId) {
                const v = item.product.variants.find((vx) => vx.id === item.variantId);
                if (v) v.stock = Math.max(0, v.stock - item.quantity);
              }
              if (defaultWh) {
                const ws = draft.warehouseStocks.find((w) => w.warehouseId === defaultWh.id && w.productId === item.product.id);
                if (ws) ws.onHand = Math.max(0, ws.onHand - item.quantity);
                draft.stockMovements.unshift({
                  id: makeId(ID_PREFIXES.MOVEMENT),
                  storeId: store.id,
                  tenantId: store.tenantId,
                  productId: item.product.id,
                  warehouseId: defaultWh.id,
                  delta: -item.quantity,
                  reason: 'order',
                  referenceId: orderNumber,
                  actor: 'storefront-checkout',
                  createdAt: now,
                });
              }
            }
          }

          if (giftCard && quote.giftCardRedeemed > 0) {
            const baseRedeem = roundMoney(quote.giftCardRedeemed / (quote.exchangeRateToBase || 1));
            giftCard.currentBalance = Math.max(0, roundMoney(giftCard.currentBalance - baseRedeem));
            giftCard.transactions.unshift({ at: now, delta: -baseRedeem, note: `Redeemed on order ${orderNumber}` });
          }

          if (quote.appliedDiscountCode) {
            const disc = draft.discounts.find(
              (d) => d.storeId === store.id && d.tenantId === store.tenantId && d.code === quote.appliedDiscountCode,
            );
            if (disc) disc.usageCount += 1;
          }

          const normEmail = data.customerEmail.trim().toLowerCase();
          let customer = draft.customers.find(
            (c) => c.storeId === store.id && c.tenantId === store.tenantId && c.email.toLowerCase() === normEmail,
          );
          const baseTotal = roundMoney(quote.total / (quote.exchangeRateToBase || 1));
          if (!customer) {
            customer = {
              id: makeId(ID_PREFIXES.CUSTOMER),
              storeId: store.id,
              tenantId: store.tenantId,
              email: normEmail,
              name: data.customerName.trim(),
              phone: '',
              group: 'retail',
              tags: ['storefront'],
              notes: '',
              storeCredit: 0,
              loyaltyPoints: Math.floor(baseTotal),
              addresses: [{ label: 'Shipping', ...data.shippingAddress }],
              totalSpent: baseTotal,
              orderCount: 1,
              createdAt: now,
            };
            draft.customers.unshift(customer);
          } else {
            customer.totalSpent = roundMoney(customer.totalSpent + baseTotal);
            customer.orderCount += 1;
            customer.loyaltyPoints += Math.floor(baseTotal);
          }

          const gateway = draft.paymentGateways.find((g) => g.storeId === store.id && g.provider === data.paymentProvider);
          if (!gateway || !gateway.enabled) {
            throw new BadRequestException(`Payment method "${data.paymentProvider}" is not enabled on this store.`);
          }
          const isSandboxPaid = data.paymentProvider === 'stripe' && gateway.mode === 'sandbox';

          const createdOrder: Order = {
            id: makeId(ID_PREFIXES.ORDER),
            storeId: store.id,
            tenantId: store.tenantId,
            orderNumber,
            channel: 'storefront',
            customerId: customer.id,
            customerName: data.customerName.trim(),
            customerEmail: normEmail,
            currency: quote.currency,
            exchangeRateToBase: quote.exchangeRateToBase,
            status: isSandboxPaid ? 'confirmed' : 'pending',
            paymentStatus: isSandboxPaid ? 'paid' : 'unpaid',
            fulfillmentStatus: 'unfulfilled',
            paymentProvider: data.paymentProvider,
            items: quote.lineItems.map(({ weightKg: _w, ...li }) => li),
            subtotal: quote.subtotal,
            discountTotal: quote.discountTotal,
            discountCode: quote.appliedDiscountCode,
            giftCardRedeemed: quote.giftCardRedeemed,
            shippingTotal: quote.shippingTotal,
            shippingMethod: quote.shippingMethodName,
            taxTotal: quote.taxTotal,
            total: quote.total,
            refundedTotal: 0,
            shippingAddress: data.shippingAddress,
            notes: data.notes?.trim() || '',
            internalComments: [],
            history: [{ at: now, actor: 'storefront', event: `Order ${orderNumber} placed (${data.paymentProvider})` }],
            createdAt: now,
            updatedAt: now,
          };
          draft.orders.unshift(createdOrder);

          draft.backgroundJobs.unshift({
            id: makeId(ID_PREFIXES.JOB),
            tenantId: store.tenantId,
            storeId: store.id,
            queue: 'emails',
            status: 'queued',
            payloadSummary: `Order confirmation email for ${orderNumber} -> ${normEmail}`,
            payload: {
              to: normEmail,
              subject: `Order ${orderNumber} Confirmed — ${store.name}`,
              text: `Hi ${createdOrder.customerName},\n\nThank you for your order ${orderNumber} with ${store.name}.\nTotal: ${createdOrder.currency} ${createdOrder.total.toFixed(2)}\nPayment method: ${createdOrder.paymentProvider}\n\nWe will notify you when your order ships.`,
            },
            attempts: 0,
            createdAt: now,
          });

          for (const wh of draft.webhooks.filter(
            (w) => w.storeId === store.id && w.tenantId === store.tenantId && w.active && w.events.includes('order.created'),
          )) {
            draft.backgroundJobs.unshift({
              id: makeId(ID_PREFIXES.JOB),
              tenantId: store.tenantId,
              storeId: store.id,
              queue: 'webhooks',
              status: 'queued',
              payloadSummary: `Webhook order.created -> ${wh.url}`,
              payload: {
                url: wh.url,
                event: 'order.created',
                body: { event: 'order.created', storeId: store.id, order: createdOrder },
              },
              attempts: 0,
              createdAt: now,
            });
          }

          for (const rule of draft.automationRules.filter(
            (r) => r.storeId === store.id && r.tenantId === store.tenantId && r.trigger === 'order.created' && r.active,
          )) {
            if (evaluateAutomationRule(rule, { total: baseTotal, channel: 'storefront' })) {
              rule.runCount += 1;
              rule.lastRunAt = now;
              if (rule.actionType === 'tag_customer' && !customer.tags.includes(rule.actionConfig)) {
                customer.tags.push(rule.actionConfig);
              }
              draft.automationLogs.unshift({
                id: makeId(ID_PREFIXES.AUTOMATION_LOG),
                storeId: store.id,
                ruleId: rule.id,
                ruleName: rule.name,
                trigger: 'order.created',
                status: 'executed',
                detail: `Rule "${rule.name}" ran on storefront order ${orderNumber}`,
                at: now,
              });
            }
          }

          return createdOrder;
        }),
      { tenantId: initialStore.tenantId, storeId: initialStore.id },
    );

    return { order, replayed };
  }

  async initiatePayment(slug: string, body: InitiatePaymentDto) {
    const store = this.storefrontRepo.findPublishedStoreBySlug(slug);
    if (!store) throw new NotFoundException('Storefront not found.');
    const order = this.storefrontRepo.findOrderById(body.orderId || '', store.id, store.tenantId);
    if (!order) throw new BadRequestException('Order not found for payment initiation.');
    if (order.paymentStatus === 'paid') {
      throw new ConflictException('Order has already been paid.');
    }
    if (order.status === 'cancelled' || order.status === 'refunded') {
      throw new BadRequestException('Cannot initiate payment for a cancelled or refunded order.');
    }
    const gateway = this.storefrontRepo.findPaymentGateway(store.id, order.paymentProvider);
    if (!gateway || !gateway.enabled) {
      throw new BadRequestException(`Payment gateway "${order.paymentProvider}" is not enabled on this store.`);
    }

    const vaultSecrets = await this.vault.resolveSecrets(store.tenantId, store.id, 'payments', gateway.provider);
    const session = await buildPaymentInitiationSession(
      order,
      gateway,
      store.name,
      process.env.APP_URL || SERVER_CONFIG.DEFAULT_APP_URL,
      store.slug,
      vaultSecrets,
    );
    return { session };
  }

  async verifyPayment(slug: string, body: VerifyPaymentDto, idempotencyKey?: string) {
    const store = this.storefrontRepo.findPublishedStoreBySlug(slug);
    if (!store) throw new NotFoundException('Storefront not found.');
    const existingOrder = this.storefrontRepo.findOrderById(body.orderId || '', store.id, store.tenantId);
    if (!existingOrder) throw new BadRequestException('Order not found.');
    if (existingOrder.status === 'cancelled' || existingOrder.status === 'refunded') {
      throw new BadRequestException('Cannot verify payment for a cancelled or refunded order.');
    }
    if (existingOrder.paymentStatus === 'paid') {
      throw new ConflictException('Payment has already been verified for this order.');
    }

    const gateway = this.storefrontRepo.findPaymentGateway(store.id, existingOrder.paymentProvider);
    if (!gateway || !gateway.enabled) throw new BadRequestException('Payment gateway configuration not found or disabled.');

    const txnId = (body.transactionId || '').trim();
    if (!txnId || txnId.length > 128) throw new BadRequestException('Valid transaction ID is required.');

    if (gateway.mode === 'live') {
      const vaultSecrets = await this.vault.resolveSecrets(store.tenantId, store.id, 'payments', gateway.provider);
      if (gateway.provider === 'phonepe') {
        if (!body.responseBase64 || !body.xVerifyHeader) {
          throw new BadRequestException('Missing required PhonePe X-VERIFY cryptographic signature.');
        }
        const ok = verifyPhonePeXVerify(
          body.responseBase64,
          body.xVerifyHeader,
          vaultSecrets.PHONEPE_SALT_KEY || process.env.PHONEPE_SALT_KEY || '',
          vaultSecrets.PHONEPE_SALT_INDEX || process.env.PHONEPE_SALT_INDEX || PAYMENT_GATEWAY_CONFIG.PHONEPE.DEFAULT_SALT_INDEX,
        );
        if (!ok) throw new BadRequestException('PhonePe X-VERIFY signature verification failed.');
      } else if (gateway.provider === 'paytm') {
        if (!body.paytmPayload || !body.paytmChecksum) {
          throw new BadRequestException('Missing required Paytm HMAC checksum.');
        }
        let paytmParams: Record<string, string | number> = {};
        try {
          paytmParams =
            typeof body.paytmPayload === 'string'
              ? (JSON.parse(body.paytmPayload) as Record<string, string | number>)
              : body.paytmPayload;
        } catch {
          throw new BadRequestException('Malformed Paytm payload.');
        }
        const ok = verifyPaytmChecksum(
          paytmParams,
          body.paytmChecksum,
          vaultSecrets.PAYTM_MERCHANT_KEY || process.env.PAYTM_MERCHANT_KEY || '',
        );
        if (!ok) throw new BadRequestException('Paytm HMAC checksum verification failed.');
      } else if (gateway.provider === 'razorpay') {
        if (!body.razorpayOrderId || !body.razorpayPaymentId || !body.razorpaySignature) {
          throw new BadRequestException('Missing required Razorpay signature fields.');
        }
        const ok = verifyRazorpaySignature(
          body.razorpayOrderId,
          body.razorpayPaymentId,
          body.razorpaySignature,
          vaultSecrets.RAZORPAY_KEY_SECRET || process.env.RAZORPAY_KEY_SECRET || '',
        );
        if (!ok) throw new BadRequestException('Razorpay HMAC-SHA256 signature verification failed.');
      } else if (gateway.provider === 'stripe') {
        const stripeSecret = vaultSecrets.STRIPE_SECRET_KEY || process.env.STRIPE_SECRET_KEY || '';
        if (body.stripeSessionId) {
          const ok = await verifyStripeCheckoutSession(body.stripeSessionId, stripeSecret);
          if (!ok) throw new BadRequestException('Stripe Checkout session verification failed.');
        } else if (body.stripePaymentIntentId) {
          const ok = await verifyStripePaymentIntent(body.stripePaymentIntentId, stripeSecret);
          if (!ok) throw new BadRequestException('Stripe PaymentIntent verification failed.');
        } else {
          throw new BadRequestException('Missing required Stripe PaymentIntent or Checkout Session ID.');
        }
      } else if (gateway.provider === 'paypal') {
        if (!body.paypalOrderId) {
          throw new BadRequestException('Missing required PayPal Order ID.');
        }
        const ok = await verifyPayPalOrder(
          body.paypalOrderId,
          vaultSecrets.PAYPAL_CLIENT_ID || process.env.PAYPAL_CLIENT_ID || '',
          vaultSecrets.PAYPAL_CLIENT_SECRET || process.env.PAYPAL_CLIENT_SECRET || '',
        );
        if (!ok) throw new BadRequestException('PayPal order verification failed.');
      } else {
        if (!body.verificationToken) {
          throw new BadRequestException('Signed provider verification proof is required.');
        }
        const tokenOk = verifyPaymentVerificationToken(existingOrder.id, txnId, existingOrder.total, body.verificationToken);
        if (!tokenOk) throw new BadRequestException('Invalid payment verification proof.');
      }
    } else {
      if (!body.verificationToken) {
        throw new BadRequestException('Missing server-issued payment verification token.');
      }
      const tokenOk = verifyPaymentVerificationToken(
        existingOrder.id,
        txnId,
        existingOrder.total,
        body.verificationToken,
      );
      if (!tokenOk) {
        throw new BadRequestException('Invalid payment session verification token.');
      }
    }

    const { value: order } = await this.storefrontRepo.runIdempotent(
      `payment_verify:${store.id}`,
      idempotencyKey || `${existingOrder.id}:${txnId}`,
      async () =>
        this.storefrontRepo.runTransaction((draft) => {
          const target = draft.orders.find((o) => o.id === existingOrder.id && o.storeId === store.id && o.tenantId === store.tenantId);
          if (!target) throw new BadRequestException('Order not found.');
          if (target.paymentStatus === 'paid') {
            throw new ConflictException('Payment has already been verified for this order.');
          }
          const now = new Date().toISOString();
          target.paymentStatus = 'paid';
          target.status = 'confirmed';
          target.paymentReference = txnId;
          const via = body.upiId ? `UPI (${body.upiId.slice(0, 64)})` : (body.methodLabel || gateway.label).slice(0, 80);
          target.history.push({
            at: now,
            actor: gateway.provider,
            event: `Payment verified via ${via} — Ref: ${txnId} (${gateway.mode.toUpperCase()})`,
          });
          target.updatedAt = now;

          for (const rule of draft.automationRules.filter(
            (r) => r.storeId === store.id && r.tenantId === store.tenantId && r.trigger === 'payment.paid' && r.active,
          )) {
            if (evaluateAutomationRule(rule, { total: target.total, channel: target.channel })) {
              rule.runCount += 1;
              rule.lastRunAt = now;
              draft.automationLogs.unshift({
                id: makeId(ID_PREFIXES.AUTOMATION_LOG),
                storeId: store.id,
                ruleId: rule.id,
                ruleName: rule.name,
                trigger: 'payment.paid',
                status: 'executed',
                detail: `Rule "${rule.name}" ran on verified payment ${txnId} for ${target.orderNumber}`,
                at: now,
              });
            }
          }
          for (const wh of draft.webhooks.filter(
            (w) => w.storeId === store.id && w.tenantId === store.tenantId && w.active && w.events.includes('payment.paid'),
          )) {
            draft.backgroundJobs.unshift({
              id: makeId(ID_PREFIXES.JOB),
              tenantId: store.tenantId,
              storeId: store.id,
              queue: 'webhooks',
              status: 'queued',
              payloadSummary: `Webhook payment.paid -> ${wh.url}`,
              payload: {
                url: wh.url,
                event: 'payment.paid',
                body: { event: 'payment.paid', storeId: store.id, order: target },
              },
              attempts: 0,
              createdAt: now,
            });
          }
          return target;
        }),
      { tenantId: store.tenantId, storeId: store.id },
    );

    return { order, verified: true };
  }

  lookupCustomerOrders(slug: string, email = '', orderNumber = '') {
    const store = this.storefrontRepo.findPublishedStoreBySlug(slug);
    if (!store) throw new NotFoundException('Storefront not found.');
    const normEmail = email.trim().toLowerCase();
    const normOrder = orderNumber.trim().toUpperCase();
    if (!normEmail) return { orders: [] };

    const orders = this.storefrontRepo.findCustomerOrders(store.id, store.tenantId, normEmail, normOrder).map(
      ({ internalComments: _ic, shippingAddress, ...pub }) => ({
        ...pub,
        shippingAddress: normOrder
          ? shippingAddress
          : {
              line1: 'Verified at checkout (supply order number to view)',
              city: shippingAddress.city,
              region: shippingAddress.region,
              postalCode: '•••••',
              country: shippingAddress.country,
            },
      }),
    );
    return { orders };
  }

  async addReview(slug: string, body: CreateReviewDto) {
    const store = this.storefrontRepo.findPublishedStoreBySlug(slug);
    if (!store) throw new NotFoundException('Storefront not found.');
    if (!body.authorName?.trim() || !body.comment?.trim()) {
      throw new BadRequestException('Name and review comment are required.');
    }
    const review = await this.storefrontRepo.runTransaction((draft) => {
      const prod = draft.products.find((p) => p.id === body.productId && p.storeId === store.id && p.tenantId === store.tenantId);
      if (!prod) throw new BadRequestException('Product not found.');
      const next = {
        id: makeId(ID_PREFIXES.REVIEW),
        storeId: store.id,
        productId: prod.id,
        authorName: body.authorName.trim().slice(0, 60),
        rating: Math.min(5, Math.max(1, Math.round(Number(body.rating) || 5))),
        comment: body.comment.trim().slice(0, 600),
        verifiedPurchase: true,
        createdAt: new Date().toISOString(),
      };
      draft.reviews.unshift(next);
      const prodReviews = draft.reviews.filter((r) => r.productId === prod.id && r.storeId === store.id);
      prod.reviewCount = prodReviews.length;
      prod.rating = Math.round((prodReviews.reduce((s, r) => s + r.rating, 0) / prodReviews.length) * 10) / 10;
      return next;
    });
    return { review };
  }

  async submitB2bQuote(slug: string, body: SubmitB2bQuoteDto) {
    const store = this.storefrontRepo.findPublishedStoreBySlug(slug);
    if (!store) throw new NotFoundException('Storefront not found.');
    if (!body.contactName?.trim() && !body.companyName?.trim()) {
      throw new BadRequestException('Buyer / Contact name is required.');
    }

    const requestedItems =
      Array.isArray(body.items) && body.items.length > 0
        ? body.items.slice(0, 25)
        : body.productId
          ? [{ productId: body.productId, quantity: body.quantity ?? 10 }]
          : [];
    if (requestedItems.length === 0) {
      throw new BadRequestException('At least one product item is required.');
    }

    const quote = await this.storefrontRepo.runTransaction((draft) => {
      const resolvedItems: Array<{ productId: string; title: string; quantity: number; unitPrice: number }> = [];
      for (const item of requestedItems) {
        const prod = draft.products.find(
          (p) => p.id === item.productId && p.storeId === store.id && p.tenantId === store.tenantId,
        );
        if (!prod) throw new BadRequestException('One or more selected products were not found.');
        const qty = Math.max(4, Math.min(10000, Math.floor(Number(item.quantity) || 10)));
        const unitPrice = roundMoney(prod.price * 0.8);
        resolvedItems.push({ productId: prod.id, title: prod.title, quantity: qty, unitPrice });
      }
      const subtotal = roundMoney(resolvedItems.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0));
      const phoneStr = body.phone?.trim()
        ? `${body.phoneCountryCode?.trim() ? `${body.phoneCountryCode.trim()} ` : ''}${body.phone.trim()}`
        : '';
      const metaParts = [
        body.contactName?.trim() ? `Contact: ${body.contactName.trim()}` : '',
        body.contactEmail?.trim() ? `Email: ${body.contactEmail.trim()}` : '',
        phoneStr ? `Phone: ${phoneStr}` : '',
        body.taxId?.trim() ? `Tax/GST/VAT: ${body.taxId.trim()}` : '',
        body.paymentTerms?.trim() ? `Terms: ${body.paymentTerms.trim()}` : '',
        body.targetDeliveryDate?.trim() ? `Target Delivery: ${body.targetDeliveryDate.trim()}` : '',
        body.shippingCity?.trim() ? `Destination: ${body.shippingCity.trim()}` : '',
      ].filter(Boolean);
      const combinedNotes = [metaParts.join(' · '), body.notes?.trim()].filter(Boolean).join('\n');

      const next = {
        id: makeId(ID_PREFIXES.QUOTE),
        storeId: store.id,
        tenantId: store.tenantId,
        quoteNumber: makeNumericCode('Q-', 1000, 9999),
        companyId: draft.b2bCompanies.find((c) => c.storeId === store.id && c.tenantId === store.tenantId)?.id || 'b2b_new',
        companyName: (body.companyName?.trim() || body.contactName?.trim() || 'Wholesale Inquiry').slice(0, 120),
        status: 'requested' as const,
        items: resolvedItems,
        subtotal,
        notes: (combinedNotes || 'Submitted via storefront wholesale quote form.').slice(0, 800),
        createdAt: new Date().toISOString(),
      };
      draft.b2bQuotes.unshift(next);
      return next;
    });
    return { quote };
  }

  async getCart(slug: string, sessionId: string) {
    const store = this.storefrontRepo.findPublishedStoreBySlug(slug);
    if (!store) throw new NotFoundException('Storefront not found.');
    const cleanSession = sessionId?.trim().slice(0, 128);
    if (!cleanSession) return { items: [], currency: store.defaultCurrency };

    const carts = await this.storefrontRepo.queryWithTenantRls<{ id: string; currency: string; coupon_code: string }>(
      store.tenantId,
      `SELECT id, currency, coupon_code FROM carts WHERE store_id = $1 AND session_id = $2 AND expires_at > NOW() LIMIT 1`,
      [store.id, cleanSession],
    );
    if (carts.length === 0) return { items: [], currency: store.defaultCurrency };

    const items = await this.storefrontRepo.queryWithTenantRls<{
      product_id: string;
      variant_id: string;
      option_key: string;
      selected_options: Record<string, string | string[]>;
      title: string;
      sku: string;
      unit_price: string | number;
      image_url: string;
      quantity: number;
    }>(
      store.tenantId,
      `SELECT product_id, variant_id, option_key, selected_options, title, sku, unit_price, image_url, quantity
       FROM cart_items WHERE cart_id = $1 ORDER BY created_at ASC`,
      [carts[0].id],
    );

    return {
      currency: carts[0].currency,
      couponCode: carts[0].coupon_code || undefined,
      items: items.map((it) => ({
        productId: it.product_id,
        variantId: it.variant_id || undefined,
        optionKey: it.option_key || undefined,
        selectedOptions: it.selected_options && Object.keys(it.selected_options).length > 0 ? it.selected_options : undefined,
        title: it.title,
        sku: it.sku,
        price: Number(it.unit_price),
        image: it.image_url || undefined,
        quantity: Number(it.quantity),
      })),
    };
  }

  async saveCart(
    slug: string,
    body: {
      sessionId: string;
      currency?: string;
      couponCode?: string;
      items: Array<{
        productId: string;
        variantId?: string;
        optionKey?: string;
        selectedOptions?: Record<string, string | string[]>;
        title: string;
        sku?: string;
        price: number;
        image?: string;
        quantity: number;
      }>;
    },
  ) {
    const store = this.storefrontRepo.findPublishedStoreBySlug(slug);
    if (!store) throw new NotFoundException('Storefront not found.');
    const cleanSession = body.sessionId?.trim().slice(0, 128);
    if (!cleanSession) throw new BadRequestException('sessionId is required.');

    const cartId = `cart_${store.id}_${cleanSession}`;
    await this.storefrontRepo.queryWithTenantRls(
      store.tenantId,
      `INSERT INTO carts (id, store_id, tenant_id, session_id, currency, coupon_code, expires_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, NOW() + INTERVAL '30 days', NOW())
       ON CONFLICT (store_id, session_id) DO UPDATE
         SET currency = EXCLUDED.currency, coupon_code = EXCLUDED.coupon_code,
             expires_at = NOW() + INTERVAL '30 days', updated_at = NOW()`,
      [cartId, store.id, store.tenantId, cleanSession, body.currency || store.defaultCurrency, body.couponCode || ''],
    );

    await this.storefrontRepo.queryWithTenantRls(store.tenantId, `DELETE FROM cart_items WHERE cart_id = $1`, [cartId]);

    const rawItems = Array.isArray(body.items) ? body.items.slice(0, 100) : [];
    const items = rawItems.filter((it) => Boolean(this.storefrontRepo.findActiveProduct(it.productId, store.id, store.tenantId)));
    for (let idx = 0; idx < items.length; idx++) {
      const it = items[idx];
      const qty = Math.max(1, Math.min(999, Math.floor(Number(it.quantity) || 1)));
      await this.storefrontRepo.queryWithTenantRls(
        store.tenantId,
        `INSERT INTO cart_items (id, cart_id, store_id, tenant_id, product_id, variant_id, option_key, selected_options, title, sku, unit_price, image_url, quantity)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, $10, $11, $12, $13)
         ON CONFLICT (id) DO UPDATE SET quantity = EXCLUDED.quantity, unit_price = EXCLUDED.unit_price, updated_at = NOW()`,
        [
          `${cartId}_${idx}`,
          cartId,
          store.id,
          store.tenantId,
          it.productId,
          it.variantId ?? '',
          it.optionKey ?? '',
          JSON.stringify(it.selectedOptions ?? {}),
          String(it.title ?? '').slice(0, 200),
          String(it.sku ?? '').slice(0, 100),
          Number(it.price ?? 0),
          String(it.image ?? '').slice(0, 1000),
          qty,
        ],
      );
    }

    return { ok: true, count: items.length };
  }

  async getWishlist(slug: string, sessionId: string) {
    const store = this.storefrontRepo.findPublishedStoreBySlug(slug);
    if (!store) throw new NotFoundException('Storefront not found.');
    const cleanSession = sessionId?.trim().slice(0, 128);
    if (!cleanSession) return { productIds: [] };

    const rows = await this.storefrontRepo.queryWithTenantRls<{ payload: { productIds?: string[] } }>(
      store.tenantId,
      `SELECT payload FROM wishlists WHERE store_id = $1 AND session_id = $2 LIMIT 1`,
      [store.id, cleanSession],
    );
    return { productIds: rows[0]?.payload?.productIds ?? [] };
  }

  async saveWishlist(slug: string, body: { sessionId: string; productIds: string[] }) {
    const store = this.storefrontRepo.findPublishedStoreBySlug(slug);
    if (!store) throw new NotFoundException('Storefront not found.');
    const cleanSession = body.sessionId?.trim().slice(0, 128);
    if (!cleanSession) throw new BadRequestException('sessionId is required.');

    const productIds = Array.isArray(body.productIds) ? body.productIds.slice(0, 200) : [];
    const wlId = `wl_${store.id}_${cleanSession}`;
    const payload = {
      id: wlId,
      storeId: store.id,
      customerEmail: '',
      name: 'Saved Items',
      shareToken: cleanSession,
      productIds,
      createdAt: new Date().toISOString(),
    };

    await this.storefrontRepo.queryWithTenantRls(
      store.tenantId,
      `INSERT INTO wishlists (id, store_id, tenant_id, session_id, payload)
       VALUES ($1, $2, $3, $4, $5::jsonb)
       ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload`,
      [wlId, store.id, store.tenantId, cleanSession, JSON.stringify(payload)],
    );

    return { ok: true, productIds };
  }

  /**
   * Server-side faceted product search & filtering with currency-aware price filtering.
   */
  async searchProducts(
    slug: string,
    query: {
      q?: string;
      categoryId?: string;
      minPrice?: number;
      maxPrice?: number;
      inStock?: boolean;
      sort?: string;
      currencyCode?: string;
      limit?: number;
    },
  ) {
    const store = this.storefrontRepo.findPublishedStoreBySlug(slug);
    if (!store) throw new NotFoundException('Storefront not found.');

    const allCurrencies = this.storefrontRepo.getAllCurrencies();
    const targetCurrency = (query.currencyCode || store.defaultCurrency).toUpperCase();
    const exchangeRate = computeRelativeExchangeRate(store.defaultCurrency, targetCurrency, allCurrencies);

    const allActive = this.storefrontRepo.findActiveProductsByStore(store.id, store.tenantId);
    const q = (query.q || '').trim().toLowerCase();

    const textFiltered = q
      ? allActive.filter(
          (p) =>
            p.title.toLowerCase().includes(q) ||
            p.description.toLowerCase().includes(q) ||
            p.sku.toLowerCase().includes(q) ||
            p.tags.some((t) => t.toLowerCase().includes(q)),
        )
      : allActive;

    const categoryCounts: Record<string, number> = {};
    let minBase = Infinity;
    let maxBase = 0;
    let inStockCount = 0;

    for (const p of textFiltered) {
      if (p.categoryId) categoryCounts[p.categoryId] = (categoryCounts[p.categoryId] || 0) + 1;
      if (p.price < minBase) minBase = p.price;
      if (p.price > maxBase) maxBase = p.price;
      if (p.stock - p.reservedStock > 0) inStockCount += 1;
    }

    let filtered = textFiltered.filter((p) => {
      if (query.categoryId && query.categoryId !== 'all' && p.categoryId !== query.categoryId) return false;
      if (query.inStock && p.stock - p.reservedStock <= 0) return false;
      const convertedPrice = convertCurrency(p.price, exchangeRate);
      if (query.minPrice !== undefined && Number.isFinite(query.minPrice) && convertedPrice < query.minPrice) return false;
      if (query.maxPrice !== undefined && Number.isFinite(query.maxPrice) && convertedPrice > query.maxPrice) return false;
      return true;
    });

    const sort = query.sort || 'featured';
    if (sort === 'price_asc') filtered = [...filtered].sort((a, b) => a.price - b.price);
    else if (sort === 'price_desc') filtered = [...filtered].sort((a, b) => b.price - a.price);
    else if (sort === 'rating') filtered = [...filtered].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
    else if (sort === 'newest') filtered = [...filtered].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const limit = Math.max(1, Math.min(200, Math.floor(query.limit || 100)));
    return {
      products: filtered.slice(0, limit),
      total: filtered.length,
      currency: targetCurrency,
      exchangeRate,
      facets: {
        categories: categoryCounts,
        inStockCount,
        minPrice: minBase === Infinity ? 0 : convertCurrency(minBase, exchangeRate),
        maxPrice: convertCurrency(maxBase, exchangeRate),
      },
    };
  }

  private signShopperToken(customerId: string, storeId: string, email: string): string {
    const exp = Date.now() + 7 * 24 * 60 * 60 * 1000;
    const payload = Buffer.from(JSON.stringify({ customerId, storeId, email, exp, role: 'shopper' })).toString('base64url');
    const sig = crypto.createHmac('sha256', getServerSigningSecret()).update(payload).digest('base64url');
    return `${payload}.${sig}`;
  }

  private verifyShopperToken(authHeader: string | undefined, storeId: string): { customerId: string; email: string } {
    const raw = authHeader?.replace(/^Bearer\s+/i, '').trim() || '';
    const parts = raw.split('.');
    if (parts.length !== 2) throw new UnauthorizedException('Please sign in to your shopper account.');
    const [payload, sig] = parts;
    const expectedSig = crypto.createHmac('sha256', getServerSigningSecret()).update(payload).digest('base64url');
    const sigBuf = Buffer.from(sig);
    const expectedBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
      throw new UnauthorizedException('Invalid shopper session token.');
    }
    let parsed: { customerId: string; storeId: string; email: string; exp: number; role: string };
    try {
      parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8'));
    } catch {
      throw new UnauthorizedException('Invalid shopper session token.');
    }
    if (parsed.role !== 'shopper' || parsed.storeId !== storeId || parsed.exp < Date.now()) {
      throw new UnauthorizedException('Shopper session expired. Please sign in again.');
    }
    return { customerId: parsed.customerId, email: parsed.email };
  }

  async registerShopper(
    slug: string,
    body: { name?: string; email?: string; password?: string; phoneCountryCode?: string; phone?: string },
  ) {
    const store = this.storefrontRepo.findPublishedStoreBySlug(slug);
    if (!store) throw new NotFoundException('Storefront not found.');
    const email = (body.email || '').trim().toLowerCase();
    const name = (body.name || '').trim();
    const password = body.password || '';
    const rawDial = (body.phoneCountryCode || '').trim();
    const phoneCountryCode = /^\+\d{1,4}$/.test(rawDial) ? rawDial : '';
    const phone = (body.phone || '').trim().slice(0, 32);
    if (!email || !email.includes('@')) throw new BadRequestException('Valid email is required.');
    if (!name) throw new BadRequestException('Full name is required.');
    if (password.length < 6) throw new BadRequestException('Password must be at least 6 characters.');

    const { hash, salt } = hashPassword(password);
    const customer = await this.storefrontRepo.runTransaction((draft) => {
      const existing = draft.customers.find(
        (c) => c.storeId === store.id && c.tenantId === store.tenantId && c.email.toLowerCase() === email,
      );
      if (existing && existing.passwordHash) {
        throw new ConflictException('An account with this email already exists. Please sign in.');
      }
      if (existing) {
        existing.name = name;
        existing.phoneCountryCode = phoneCountryCode || existing.phoneCountryCode;
        existing.phone = phone || existing.phone;
        existing.passwordHash = hash;
        existing.passwordSalt = salt;
        return existing;
      }
      const next = {
        id: makeId(ID_PREFIXES.CUSTOMER),
        storeId: store.id,
        tenantId: store.tenantId,
        email,
        name,
        phoneCountryCode,
        phone,
        group: 'retail' as const,
        tags: ['account'],
        notes: '',
        storeCredit: 0,
        loyaltyPoints: 50,
        addresses: [],
        totalSpent: 0,
        orderCount: 0,
        passwordHash: hash,
        passwordSalt: salt,
        createdAt: new Date().toISOString(),
      };
      draft.customers.push(next);
      return next;
    });

    const token = this.signShopperToken(customer.id, store.id, customer.email);
    const { passwordHash: _h, passwordSalt: _s, ...safeCustomer } = customer;
    return { token, customer: safeCustomer };
  }

  async loginShopper(slug: string, body: { email?: string; password?: string }) {
    const store = this.storefrontRepo.findPublishedStoreBySlug(slug);
    if (!store) throw new NotFoundException('Storefront not found.');
    const email = (body.email || '').trim().toLowerCase();
    const password = body.password || '';
    const customer = this.storefrontRepo.findCustomerByEmail(store.id, store.tenantId, email);
    if (!customer || !customer.passwordHash || !customer.passwordSalt) {
      throw new UnauthorizedException('Invalid email or password.');
    }
    const candidate = hashPassword(password, customer.passwordSalt).hash;
    if (candidate !== customer.passwordHash) {
      throw new UnauthorizedException('Invalid email or password.');
    }
    const token = this.signShopperToken(customer.id, store.id, customer.email);
    const { passwordHash: _h, passwordSalt: _s, ...safeCustomer } = customer;
    return { token, customer: safeCustomer };
  }

  getShopperProfile(slug: string, authHeader: string | undefined) {
    const store = this.storefrontRepo.findPublishedStoreBySlug(slug);
    if (!store) throw new NotFoundException('Storefront not found.');
    const session = this.verifyShopperToken(authHeader, store.id);
    const customer = this.storefrontRepo.findCustomerById(store.id, store.tenantId, session.customerId);
    if (!customer) throw new UnauthorizedException('Customer account not found.');

    const orders = this.storefrontRepo.findCustomerOrders(store.id, store.tenantId, customer.email.toLowerCase());
    const orderIds = new Set(orders.map((o) => o.id));
    const returns = this.storefrontRepo.findReturnsByStoreAndOrders(store.id, orderIds);
    const subscriptions = this.storefrontRepo.findSubscriptionsByCustomer(store.id, customer.id);

    const { passwordHash: _h, passwordSalt: _s, ...safeCustomer } = customer;
    return { customer: safeCustomer, orders, returns, subscriptions };
  }

  async updateShopperAddresses(
    slug: string,
    authHeader: string | undefined,
    body: { addresses: Array<{ label: string; line1: string; city: string; region: string; postalCode: string; country: string }> },
  ) {
    const store = this.storefrontRepo.findPublishedStoreBySlug(slug);
    if (!store) throw new NotFoundException('Storefront not found.');
    const session = this.verifyShopperToken(authHeader, store.id);
    const addresses = Array.isArray(body.addresses) ? body.addresses.slice(0, 10) : [];

    const customer = await this.storefrontRepo.runTransaction((draft) => {
      const target = draft.customers.find((c) => c.id === session.customerId && c.storeId === store.id);
      if (!target) throw new UnauthorizedException('Customer account not found.');
      target.addresses = addresses.map((a) => ({
        label: String(a.label || 'Address').slice(0, 40),
        line1: String(a.line1 || '').slice(0, 180),
        city: String(a.city || '').slice(0, 80),
        region: String(a.region || '').slice(0, 80),
        postalCode: String(a.postalCode || '').slice(0, 20),
        country: String(a.country || store.country || 'IN').slice(0, 3),
      }));
      return target;
    });
    const { passwordHash: _h, passwordSalt: _s, ...safeCustomer } = customer;
    return { customer: safeCustomer };
  }

  async requestShopperReturn(
    slug: string,
    authHeader: string | undefined,
    body: { orderId: string; reason: string },
  ) {
    const store = this.storefrontRepo.findPublishedStoreBySlug(slug);
    if (!store) throw new NotFoundException('Storefront not found.');
    const session = this.verifyShopperToken(authHeader, store.id);

    const rma = await this.storefrontRepo.runTransaction((draft) => {
      const order = draft.orders.find(
        (o) =>
          o.id === body.orderId &&
          o.storeId === store.id &&
          (o.customerId === session.customerId || o.customerEmail.toLowerCase() === session.email.toLowerCase()),
      );
      if (!order) throw new NotFoundException('Order not found for your account.');
      const next = {
        id: makeId('rma_'),
        storeId: store.id,
        tenantId: store.tenantId,
        rmaNumber: makeNumericCode('RMA-', 1000, 9999),
        orderId: order.id,
        orderNumber: order.orderNumber,
        customerName: order.customerName,
        reason: (body.reason || 'Customer return request').trim().slice(0, 300),
        type: 'refund' as const,
        status: 'requested' as const,
        refundAmount: order.total,
        restockItems: true,
        createdAt: new Date().toISOString(),
      };
      draft.returns.unshift(next);
      return next;
    });
    return { returnRequest: rma };
  }

  trackShopperOrder(
    slug: string,
    authHeader: string | undefined,
    queryRaw: string,
    carrierRaw: string,
  ) {
    const store = this.storefrontRepo.findPublishedStoreBySlug(slug);
    if (!store) throw new NotFoundException('Storefront not found.');
    const session = this.verifyShopperToken(authHeader, store.id);
    const customer = this.storefrontRepo.findCustomerById(store.id, store.tenantId, session.customerId);
    if (!customer) throw new UnauthorizedException('Customer account not found.');

    const query = (queryRaw || '').trim().toLowerCase();
    const carrier = (carrierRaw || '').trim().toLowerCase();
    if (!query) {
      throw new BadRequestException('Please enter an Order ID / Order Number or AWB tracking number.');
    }

    const orders = this.storefrontRepo.findCustomerOrders(store.id, store.tenantId, customer.email.toLowerCase());
    const normalizedQuery = query.replace(/^#/, '');

    const matched = orders.find((o) => {
      const idMatch = o.id.toLowerCase() === normalizedQuery;
      const numMatch = o.orderNumber.toLowerCase().replace(/^#/, '') === normalizedQuery;
      if (idMatch || numMatch) return true;

      const awb = (o.trackingNumber || '').trim().toLowerCase();
      if (!awb || awb !== normalizedQuery) return false;
      if (!carrier) return true;
      const orderCarrier = (o.carrier || '').trim().toLowerCase();
      return !orderCarrier || orderCarrier.includes(carrier) || carrier.includes(orderCarrier);
    });

    if (!matched) {
      throw new NotFoundException(
        carrier
          ? `No shipment found matching "${queryRaw.trim()}" with ${carrierRaw.trim()} for your account.`
          : `No order or AWB found matching "${queryRaw.trim()}" for your account.`,
      );
    }

    const statusOrder = ['pending', 'confirmed', 'processing', 'shipped', 'delivered'];
    const currentIdx = Math.max(0, statusOrder.indexOf(matched.status));
    const isCancelled = matched.status === 'cancelled' || matched.status === 'refunded';

    const steps = isCancelled
      ? [
          {
            key: 'placed',
            label: 'Order Placed',
            completed: true,
            current: false,
            timestamp: matched.createdAt,
            detail: `Order #${matched.orderNumber} received`,
          },
          {
            key: matched.status,
            label: matched.status === 'refunded' ? 'Order Refunded' : 'Order Cancelled',
            completed: true,
            current: true,
            timestamp: matched.updatedAt,
            detail: matched.history[matched.history.length - 1]?.event || `Status: ${matched.status}`,
          },
        ]
      : [
          {
            key: 'placed',
            label: 'Order Placed',
            completed: currentIdx >= 0,
            current: currentIdx === 0,
            timestamp: matched.createdAt,
            detail: `${matched.items.length} item(s) · ${matched.shippingMethod || 'Standard Shipping'}`,
          },
          {
            key: 'confirmed',
            label: 'Confirmed & Packed',
            completed: currentIdx >= 1 || matched.fulfillmentStatus === 'partial' || matched.fulfillmentStatus === 'fulfilled',
            current: currentIdx === 1 || currentIdx === 2,
            timestamp: matched.history.find((h) => /confirm|pack|process/i.test(h.event))?.at,
            detail: `Payment: ${matched.paymentStatus}`,
          },
          {
            key: 'shipped',
            label: 'In Transit',
            completed: currentIdx >= 3 || Boolean(matched.trackingNumber),
            current: currentIdx === 3,
            timestamp: matched.history.find((h) => /ship|dispatch|transit|awb/i.test(h.event))?.at,
            detail: matched.trackingNumber
              ? `${matched.carrier || carrierRaw || 'Delivery Partner'} · AWB ${matched.trackingNumber}`
              : 'Awaiting carrier pickup',
          },
          {
            key: 'delivered',
            label: 'Delivered',
            completed: currentIdx >= 4,
            current: currentIdx === 4,
            timestamp: matched.history.find((h) => /deliver/i.test(h.event))?.at,
            detail: `${matched.shippingAddress.city}, ${matched.shippingAddress.country}`,
          },
        ];

    return {
      order: matched,
      tracking: {
        orderNumber: matched.orderNumber,
        trackingNumber: matched.trackingNumber || '',
        carrier: matched.carrier || carrierRaw || matched.shippingMethod || 'Standard Carrier',
        status: matched.status,
        fulfillmentStatus: matched.fulfillmentStatus,
        steps,
        history: matched.history,
      },
    };
  }

  async updateShopperSubscription(
    slug: string,
    authHeader: string | undefined,
    subscriptionId: string,
    action: 'pause' | 'resume' | 'cancel',
  ) {
    const store = this.storefrontRepo.findPublishedStoreBySlug(slug);
    if (!store) throw new NotFoundException('Storefront not found.');
    const session = this.verifyShopperToken(authHeader, store.id);
    if (!['pause', 'resume', 'cancel'].includes(action)) {
      throw new BadRequestException('Invalid subscription action.');
    }

    const subscription = await this.storefrontRepo.runTransaction((draft) => {
      const target = draft.subscriptions.find(
        (s) => s.id === subscriptionId && s.storeId === store.id && s.customerId === session.customerId,
      );
      if (!target) throw new NotFoundException('Subscription not found for your account.');
      if (target.status === 'cancelled' && action !== 'resume') {
        throw new BadRequestException('Cancelled subscriptions cannot be paused.');
      }
      target.status = action === 'pause' ? 'paused' : action === 'resume' ? 'active' : 'cancelled';
      return target;
    });

    return { subscription };
  }

  private normalizePemPrivateKey(rawPem: string): string {
    const withNewlines = rawPem.replace(/\\n/g, '\n').trim();
    const beginMatch = withNewlines.match(/-----BEGIN ([A-Z ]+)-----/);
    const endMatch = withNewlines.match(/-----END ([A-Z ]+)-----/);
    if (beginMatch && endMatch && !withNewlines.includes('\n')) {
      const label = beginMatch[1];
      const body = withNewlines
        .replace(`-----BEGIN ${label}-----`, '')
        .replace(`-----END ${label}-----`, '')
        .replace(/\s+/g, '');
      const wrapped = body.match(/.{1,64}/g)?.join('\n') || body;
      return `-----BEGIN ${label}-----\n${wrapped}\n-----END ${label}-----`;
    }
    return withNewlines;
  }

  private buildAppleClientSecret(clientId: string, rawSecret: string): string {
    const trimmed = rawSecret.trim();
    // If a pre-generated JWT is supplied, pass it straight through.
    if (trimmed.split('.').length === 3 && !trimmed.startsWith('{')) {
      return trimmed;
    }
    // Otherwise expect JSON: { teamId, keyId, privateKey }
    let parsed: { teamId?: string; keyId?: string; privateKey?: string };
    try {
      parsed = JSON.parse(trimmed) as { teamId?: string; keyId?: string; privateKey?: string };
    } catch {
      throw new Error('Apple Client Secret must be a signed ES256 JWT or JSON {teamId, keyId, privateKey}.');
    }
    if (!parsed.teamId || !parsed.keyId || !parsed.privateKey) {
      throw new Error('Apple JSON secret requires teamId, keyId, and privateKey.');
    }
    const now = Math.floor(Date.now() / 1000);
    const header = Buffer.from(JSON.stringify({ alg: 'ES256', kid: parsed.keyId })).toString('base64url');
    const payload = Buffer.from(
      JSON.stringify({
        iss: parsed.teamId,
        iat: now,
        exp: now + 300,
        aud: 'https://appleid.apple.com',
        sub: clientId,
      }),
    ).toString('base64url');
    const signingInput = `${header}.${payload}`;
    const signature = crypto
      .sign('sha256', Buffer.from(signingInput), {
        key: this.normalizePemPrivateKey(parsed.privateKey),
        dsaEncoding: 'ieee-p1363',
      })
      .toString('base64url');
    return `${signingInput}.${signature}`;
  }

  private async readJsonSafe<T>(res: Response, context: string): Promise<T> {
    const raw = await res.text();
    try {
      return JSON.parse(raw) as T;
    } catch {
      throw new Error(`${context} returned invalid JSON (HTTP ${res.status}).`);
    }
  }

  private async getAppleJwks(forceRefresh: boolean, signal: AbortSignal): Promise<Array<JsonWebKey & { kid?: string; alg?: string }>> {
    if (!forceRefresh && this.appleJwksCache && this.appleJwksCache.expiresAt > Date.now()) {
      return this.appleJwksCache.keys;
    }
    const res = await fetch('https://appleid.apple.com/auth/keys', { signal });
    if (!res.ok) throw new Error('Unable to fetch Apple public keys (JWKS).');
    const body = await this.readJsonSafe<{ keys?: Array<JsonWebKey & { kid?: string; alg?: string }> }>(res, 'Apple JWKS');
    if (!Array.isArray(body.keys) || body.keys.length === 0) {
      throw new Error('Apple JWKS response did not contain any keys.');
    }
    this.appleJwksCache = { keys: body.keys, expiresAt: Date.now() + 60 * 60 * 1000 };
    return body.keys;
  }

  private async verifyAppleIdToken(
    idToken: string,
    clientId: string,
    expectedNonce: string | undefined,
    signal: AbortSignal,
  ): Promise<{ sub: string; email?: string; nonce?: string }> {
    const parts = idToken.split('.');
    if (parts.length !== 3) throw new Error('Malformed Apple ID token.');
    const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf-8')) as { kid?: string; alg?: string };
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf-8')) as {
      iss?: string;
      aud?: string;
      exp?: number;
      sub?: string;
      email?: string;
      email_verified?: boolean | string;
      nonce?: string;
    };

    if (!header.kid || header.alg !== 'RS256') {
      throw new Error('Unsupported Apple ID token header.');
    }
    let keys = await this.getAppleJwks(false, signal);
    let jwk = keys.find((k) => k.kid === header.kid);
    if (!jwk) {
      keys = await this.getAppleJwks(true, signal);
      jwk = keys.find((k) => k.kid === header.kid);
    }
    if (!jwk) throw new Error('Matching Apple JWKS signing key not found.');

    const publicKey = crypto.createPublicKey({ key: jwk as crypto.JsonWebKeyInput['key'], format: 'jwk' });
    const verified = crypto.verify(
      'RSA-SHA256',
      Buffer.from(`${parts[0]}.${parts[1]}`),
      publicKey,
      Buffer.from(parts[2], 'base64url'),
    );
    if (!verified) throw new Error('Apple ID token signature verification failed.');

    const nowSec = Math.floor(Date.now() / 1000);
    if (payload.iss !== 'https://appleid.apple.com') {
      throw new Error('Apple ID token issuer mismatch.');
    }
    if (payload.aud !== clientId) {
      throw new Error('Apple ID token audience mismatch.');
    }
    if (typeof payload.exp !== 'number' || payload.exp <= nowSec - 60) {
      throw new Error('Apple ID token expired.');
    }
    if (!payload.sub) {
      throw new Error('Apple ID token missing subject.');
    }
    if (expectedNonce && payload.nonce !== expectedNonce) {
      throw new Error('Apple ID token nonce mismatch.');
    }
    if (payload.email && (payload.email_verified === false || payload.email_verified === 'false')) {
      throw new Error('Apple account email is not verified.');
    }
    return { sub: payload.sub, email: payload.email, nonce: payload.nonce };
  }

  private resolveOAuthCredentials(store: Store, provider: SocialLoginProviderId): { clientId: string; clientSecret: string } {
    const cfg = store.socialLogins?.[provider];
    const envMap: Record<SocialLoginProviderId, { id: string; secret: string }> = {
      google: { id: 'GOOGLE_OAUTH_CLIENT_ID', secret: 'GOOGLE_OAUTH_CLIENT_SECRET' },
      facebook: { id: 'FACEBOOK_APP_ID', secret: 'FACEBOOK_APP_SECRET' },
      instagram: { id: 'INSTAGRAM_APP_ID', secret: 'INSTAGRAM_APP_SECRET' },
      x: { id: 'X_OAUTH_CLIENT_ID', secret: 'X_OAUTH_CLIENT_SECRET' },
      apple: { id: 'APPLE_CLIENT_ID', secret: 'APPLE_CLIENT_SECRET' },
    };
    return {
      clientId: (cfg?.clientId || process.env[envMap[provider].id] || '').trim(),
      clientSecret: (cfg?.clientSecret || process.env[envMap[provider].secret] || '').trim(),
    };
  }

  private signOAuthState(payload: {
    storeId: string;
    slug: string;
    provider: SocialLoginProviderId;
    codeVerifier: string;
    nonce?: string;
    redirectOrigin?: string;
    exp: number;
  }): string {
    const data = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const sig = crypto.createHmac('sha256', getServerSigningSecret()).update(data).digest('base64url');
    return `${data}.${sig}`;
  }

  private verifyOAuthState(state: string): {
    storeId: string;
    slug: string;
    provider: SocialLoginProviderId;
    codeVerifier: string;
    nonce?: string;
    redirectOrigin?: string;
    exp: number;
  } {
    const parts = (state || '').split('.');
    if (parts.length !== 2) throw new UnauthorizedException('Invalid OAuth state.');
    const [data, sig] = parts;
    const expected = crypto.createHmac('sha256', getServerSigningSecret()).update(data).digest('base64url');
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      throw new UnauthorizedException('Invalid OAuth state signature.');
    }
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf-8')) as {
      storeId: string;
      slug: string;
      provider: SocialLoginProviderId;
      codeVerifier: string;
      nonce?: string;
      redirectOrigin?: string;
      exp: number;
    };
    if (parsed.exp < Date.now()) throw new UnauthorizedException('OAuth login session expired.');
    return parsed;
  }

  getSocialAuthStartUrl(slug: string, providerRaw: string, baseOrigin: string): string {
    const provider = providerRaw as SocialLoginProviderId;
    if (!['google', 'facebook', 'instagram', 'x', 'apple'].includes(provider)) {
      throw new BadRequestException('Unsupported social login provider.');
    }
    const store = this.storefrontRepo.findPublishedStoreBySlug(slug);
    if (!store) throw new NotFoundException('Storefront not found.');
    if (!store.socialLogins?.[provider]?.enabled) {
      return `${baseOrigin}/s/${encodeURIComponent(slug)}/account?authError=${encodeURIComponent(`${provider} login is disabled for this store.`)}`;
    }

    const { clientId, clientSecret } = this.resolveOAuthCredentials(store, provider);
    if (!clientId || (provider !== 'x' && !clientSecret)) {
      return `${baseOrigin}/s/${encodeURIComponent(slug)}/account?authError=${encodeURIComponent(`${provider} OAuth credentials are not configured yet for this store.`)}`;
    }

    const codeVerifier = crypto.randomBytes(32).toString('base64url');
    const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');
    const nonce = provider === 'apple' ? crypto.randomBytes(16).toString('base64url') : undefined;
    const state = this.signOAuthState({
      storeId: store.id,
      slug: store.slug,
      provider,
      codeVerifier,
      nonce,
      redirectOrigin: baseOrigin,
      exp: Date.now() + 10 * 60 * 1000,
    });
    const redirectUri = `${baseOrigin}/api/v1/storefront/${encodeURIComponent(store.slug)}/auth/${provider}/callback`;

    if (provider === 'google') {
      const u = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      u.searchParams.set('client_id', clientId);
      u.searchParams.set('redirect_uri', redirectUri);
      u.searchParams.set('response_type', 'code');
      u.searchParams.set('scope', 'openid email profile');
      u.searchParams.set('state', state);
      u.searchParams.set('code_challenge', codeChallenge);
      u.searchParams.set('code_challenge_method', 'S256');
      return u.toString();
    }
    if (provider === 'facebook') {
      const u = new URL('https://www.facebook.com/v22.0/dialog/oauth');
      u.searchParams.set('client_id', clientId);
      u.searchParams.set('redirect_uri', redirectUri);
      u.searchParams.set('response_type', 'code');
      u.searchParams.set('scope', 'email,public_profile');
      u.searchParams.set('state', state);
      return u.toString();
    }
    if (provider === 'instagram') {
      const u = new URL('https://www.instagram.com/oauth/authorize');
      u.searchParams.set('client_id', clientId);
      u.searchParams.set('redirect_uri', redirectUri);
      u.searchParams.set('response_type', 'code');
      u.searchParams.set('scope', 'instagram_business_basic');
      u.searchParams.set('state', state);
      return u.toString();
    }
    if (provider === 'x') {
      const u = new URL('https://x.com/i/oauth2/authorize');
      u.searchParams.set('client_id', clientId);
      u.searchParams.set('redirect_uri', redirectUri);
      u.searchParams.set('response_type', 'code');
      u.searchParams.set('scope', 'users.read tweet.read');
      u.searchParams.set('state', state);
      u.searchParams.set('code_challenge', codeChallenge);
      u.searchParams.set('code_challenge_method', 'S256');
      return u.toString();
    }
    // Sign in with Apple (REST API)
    const u = new URL('https://appleid.apple.com/auth/authorize');
    u.searchParams.set('client_id', clientId);
    u.searchParams.set('redirect_uri', redirectUri);
    u.searchParams.set('response_type', 'code');
    u.searchParams.set('response_mode', 'form_post');
    u.searchParams.set('scope', 'name email');
    u.searchParams.set('state', state);
    if (nonce) u.searchParams.set('nonce', nonce);
    return u.toString();
  }

  async handleSocialAuthCallback(
    slug: string,
    providerRaw: string,
    params: { code?: string; state?: string; error?: string; error_description?: string; user?: string },
    baseOrigin: string,
  ): Promise<string> {
    const provider = providerRaw as SocialLoginProviderId;
    const errorRedirect = (msg: string) =>
      `${baseOrigin}/s/${encodeURIComponent(slug)}/account?authError=${encodeURIComponent(msg)}`;

    if (params.error) {
      return errorRedirect(`Social sign-in cancelled: ${params.error_description || params.error}`);
    }
    const cleanCode = (params.code || '').replace(/#_$/, '').trim();
    if (!cleanCode || !params.state) return errorRedirect('Missing authorization code or state.');

    const store = this.storefrontRepo.findPublishedStoreBySlug(slug);
    if (!store) return errorRedirect('Storefront not found.');
    if (!store.socialLogins?.[provider]?.enabled) {
      return errorRedirect(`${provider} login is disabled for this store.`);
    }

    let verifiedState: ReturnType<StorefrontService['verifyOAuthState']>;
    try {
      verifiedState = this.verifyOAuthState(params.state);
    } catch (err) {
      return errorRedirect((err as Error).message);
    }
    if (verifiedState.storeId !== store.id || verifiedState.provider !== provider) {
      return errorRedirect('OAuth state does not match this store.');
    }
    const resolvedOrigin = verifiedState.redirectOrigin || baseOrigin;
    const safeErrorRedirect = (msg: string) =>
      `${resolvedOrigin}/s/${encodeURIComponent(slug)}/account?authError=${encodeURIComponent(msg)}`;

    const { clientId, clientSecret } = this.resolveOAuthCredentials(store, provider);
    if (!clientId || (provider !== 'x' && !clientSecret)) {
      return safeErrorRedirect(`${provider} OAuth credentials are not configured.`);
    }

    const redirectUri = `${resolvedOrigin}/api/v1/storefront/${encodeURIComponent(store.slug)}/auth/${provider}/callback`;
    let email = '';
    let name = '';
    let providerUserId = '';

    const timeoutSignal = AbortSignal.timeout(10_000);
    try {
      if (provider === 'google') {
        const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
          method: 'POST',
          signal: timeoutSignal,
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            code: cleanCode,
            client_id: clientId,
            client_secret: clientSecret,
            redirect_uri: redirectUri,
            grant_type: 'authorization_code',
            code_verifier: verifiedState.codeVerifier,
          }),
        });
        const tok = await this.readJsonSafe<{ access_token?: string; error?: string; error_description?: string }>(
          tokenRes,
          'Google token exchange',
        );
        if (!tokenRes.ok || !tok.access_token) {
          throw new Error(tok.error_description || tok.error || 'Google token exchange failed.');
        }
        const profileRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
          signal: timeoutSignal,
          headers: { Authorization: `Bearer ${tok.access_token}` },
        });
        const prof = await this.readJsonSafe<{
          sub?: string;
          id?: string;
          email?: string;
          email_verified?: boolean;
          name?: string;
        }>(profileRes, 'Google userinfo lookup');
        if (!profileRes.ok || !prof.email) throw new Error('Google profile lookup failed.');
        if (prof.email_verified !== true) {
          throw new Error('Google account email is not verified.');
        }
        email = prof.email.toLowerCase();
        name = prof.name || email.split('@')[0] || 'Google Shopper';
        providerUserId = prof.sub || prof.id || '';
      } else if (provider === 'facebook') {
        const tokenUrl = new URL('https://graph.facebook.com/v22.0/oauth/access_token');
        tokenUrl.searchParams.set('client_id', clientId);
        tokenUrl.searchParams.set('client_secret', clientSecret);
        tokenUrl.searchParams.set('redirect_uri', redirectUri);
        tokenUrl.searchParams.set('code', cleanCode);
        const tokRes = await fetch(tokenUrl, { signal: timeoutSignal });
        const tok = await this.readJsonSafe<{ access_token?: string; error?: { message?: string } }>(
          tokRes,
          'Facebook token exchange',
        );
        if (!tokRes.ok || !tok.access_token) {
          throw new Error(tok.error?.message || 'Facebook token exchange failed.');
        }
        const profRes = await fetch('https://graph.facebook.com/v22.0/me?fields=id,name,email', {
          signal: timeoutSignal,
          headers: { Authorization: `Bearer ${tok.access_token}` },
        });
        const prof = await this.readJsonSafe<{ id?: string; email?: string; name?: string }>(
          profRes,
          'Facebook profile lookup',
        );
        if (!profRes.ok || !prof.id) throw new Error('Facebook profile lookup failed.');
        providerUserId = prof.id;
        email = (prof.email || `fb_${providerUserId}@social.${store.slug}.local`).toLowerCase();
        name = prof.name || 'Facebook Shopper';
      } else if (provider === 'instagram') {
        const tokRes = await fetch('https://api.instagram.com/oauth/access_token', {
          method: 'POST',
          signal: timeoutSignal,
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            client_id: clientId,
            client_secret: clientSecret,
            grant_type: 'authorization_code',
            redirect_uri: redirectUri,
            code: cleanCode,
          }),
        });
        const tok = await this.readJsonSafe<{
          access_token?: string;
          user_id?: string | number;
          data?: Array<{ access_token?: string; user_id?: string | number }>;
          error_message?: string;
        }>(tokRes, 'Instagram token exchange');
        const igAccessToken = tok.access_token || tok.data?.[0]?.access_token;
        const igUserId = tok.user_id ?? tok.data?.[0]?.user_id;
        if (!tokRes.ok || !igAccessToken) {
          throw new Error(tok.error_message || 'Instagram token exchange failed.');
        }
        const profUrl = new URL('https://graph.instagram.com/v21.0/me');
        profUrl.searchParams.set('fields', 'id,user_id,username,name');
        profUrl.searchParams.set('access_token', igAccessToken);
        const profRes = await fetch(profUrl, { signal: timeoutSignal });
        const prof = await this.readJsonSafe<{ id?: string; user_id?: string; username?: string; name?: string }>(
          profRes,
          'Instagram profile lookup',
        );
        if (!profRes.ok) throw new Error('Instagram profile lookup failed.');
        providerUserId = String(prof.user_id || prof.id || igUserId || '');
        if (!providerUserId) throw new Error('Instagram profile lookup failed.');
        name = prof.name || prof.username || 'Instagram Shopper';
        email = `ig_${providerUserId}@social.${store.slug}.local`;
      } else if (provider === 'x') {
        const xHeaders: Record<string, string> = {
          'Content-Type': 'application/x-www-form-urlencoded',
        };
        const xBody = new URLSearchParams({
          code: cleanCode,
          grant_type: 'authorization_code',
          redirect_uri: redirectUri,
          code_verifier: verifiedState.codeVerifier,
          client_id: clientId,
        });
        if (clientSecret) {
          xHeaders.Authorization = `Basic ${Buffer.from(
            `${encodeURIComponent(clientId)}:${encodeURIComponent(clientSecret)}`,
          ).toString('base64')}`;
        }
        const tokRes = await fetch('https://api.x.com/2/oauth2/token', {
          method: 'POST',
          signal: timeoutSignal,
          headers: xHeaders,
          body: xBody,
        });
        const tok = await this.readJsonSafe<{ access_token?: string; error_description?: string; error?: string }>(
          tokRes,
          'X token exchange',
        );
        if (!tokRes.ok || !tok.access_token) {
          throw new Error(tok.error_description || tok.error || 'X token exchange failed.');
        }
        const profRes = await fetch('https://api.x.com/2/users/me?user.fields=id,name,username', {
          signal: timeoutSignal,
          headers: { Authorization: `Bearer ${tok.access_token}` },
        });
        const prof = await this.readJsonSafe<{ data?: { id?: string; name?: string; username?: string } }>(
          profRes,
          'X profile lookup',
        );
        if (!profRes.ok) throw new Error('X profile lookup failed.');
        providerUserId = prof.data?.id || '';
        if (!providerUserId) throw new Error('X profile lookup failed.');
        name = prof.data?.name || prof.data?.username || 'X Shopper';
        email = `x_${providerUserId}@social.${store.slug}.local`;
      } else if (provider === 'apple') {
        const appleClientSecret = this.buildAppleClientSecret(clientId, clientSecret);
        const tokRes = await fetch('https://appleid.apple.com/auth/token', {
          method: 'POST',
          signal: timeoutSignal,
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            client_id: clientId,
            client_secret: appleClientSecret,
            code: cleanCode,
            grant_type: 'authorization_code',
            redirect_uri: redirectUri,
          }),
        });
        const tok = await this.readJsonSafe<{ id_token?: string; error?: string; error_description?: string }>(
          tokRes,
          'Apple token exchange',
        );
        if (!tokRes.ok || !tok.id_token) {
          throw new Error(tok.error_description || tok.error || 'Apple token exchange failed.');
        }
        const verifiedClaims = await this.verifyAppleIdToken(tok.id_token, clientId, verifiedState.nonce, timeoutSignal);
        providerUserId = verifiedClaims.sub;
        email = (verifiedClaims.email || `apple_${providerUserId}@social.${store.slug}.local`).toLowerCase();
        if (params.user) {
          try {
            const uObj = JSON.parse(params.user) as { name?: { firstName?: string; lastName?: string } };
            const full = `${uObj.name?.firstName || ''} ${uObj.name?.lastName || ''}`.trim();
            if (full) name = full;
          } catch {
            // ignore malformed user json
          }
        }
        if (!name) name = email.split('@')[0] || 'Apple Shopper';
      }
    } catch (err) {
      return safeErrorRedirect((err as Error).message || 'Social authentication failed.');
    }

    if (!email) return safeErrorRedirect('Social provider did not return an account identifier.');

    const customer = await this.storefrontRepo.runTransaction((draft) => {
      const existing = draft.customers.find(
        (c) =>
          c.storeId === store.id &&
          c.tenantId === store.tenantId &&
          (c.email.toLowerCase() === email || (providerUserId && c.providerUserId === providerUserId && c.authProvider === provider)),
      );
      if (existing) {
        existing.authProvider = provider;
        if (providerUserId) existing.providerUserId = providerUserId;
        if (name && (!existing.name || existing.name.startsWith('apple_') || existing.name.includes('@'))) {
          existing.name = name;
        }
        return existing;
      }
      const next = {
        id: makeId(ID_PREFIXES.CUSTOMER),
        storeId: store.id,
        tenantId: store.tenantId,
        email,
        name,
        phone: '',
        group: 'retail' as const,
        tags: ['social', provider],
        notes: '',
        storeCredit: 0,
        loyaltyPoints: 50,
        addresses: [],
        totalSpent: 0,
        orderCount: 0,
        authProvider: provider,
        providerUserId,
        createdAt: new Date().toISOString(),
      };
      draft.customers.push(next);
      return next;
    });

    const token = this.signShopperToken(customer.id, store.id, customer.email);
    return `${resolvedOrigin}/s/${encodeURIComponent(store.slug)}/account#shopperToken=${encodeURIComponent(token)}`;
  }
}
