import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { calculateCheckoutTotals, evaluateAutomationRule, roundMoney } from '../../../../shared/commerce-engine';
import { CURRENCY_DEFAULTS, ID_PREFIXES } from '../../../../shared/constants';
import type { Order } from '../../../../shared/types';
import { makeId, makeNumericCode, parseDto } from '../../common/validation.util';
import { CACHE_CONFIG, PAYMENT_GATEWAY_CONFIG, SERVER_CONFIG } from '../../config/backend.config';
import { StorefrontCacheService } from '../../core/cache/storefront-cache.service';
import { buildThemePreset } from '../../core/database/seed-data';
import { MetricsService } from '../../core/observability/metrics.service';
import { VaultService } from '../../core/security/vault.service';
import { AuthService } from '../auth/auth.service';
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
  constructor(
    @Inject(StorefrontRepository) private readonly storefrontRepo: StorefrontRepository,
    @Inject(StorefrontCacheService) private readonly cache: StorefrontCacheService,
    @Inject(MetricsService) private readonly metrics: MetricsService,
    @Inject(VaultService) private readonly vault: VaultService,
    @Optional() @Inject(AuthService) private readonly authService?: AuthService,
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
    const products = bundle.products.map((p) => {
      const tr = p.translations?.[activeLocale];
      const { costPrice: _hiddenCost, ...publicProduct } = p;
      return {
        ...publicProduct,
        title: tr?.title || p.title,
        description: tr?.description || p.description,
        variants: p.variants.map(({ costPrice: _vc, ...pv }) => pv),
      };
    });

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

    const payload = {
      store,
      themeConfig,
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

    const currency = this.storefrontRepo.findCurrencyByCode(body.currencyCode || store.defaultCurrency);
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

          const currency = draft.currencies.find((c) => c.code === (data.currencyCode || store.defaultCurrency));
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
    if (!body.companyName?.trim()) throw new BadRequestException('Company name is required.');

    const quote = await this.storefrontRepo.runTransaction((draft) => {
      const prod = draft.products.find((p) => p.id === body.productId && p.storeId === store.id && p.tenantId === store.tenantId);
      if (!prod) throw new BadRequestException('Product not found.');
      const qty = Math.max(4, Math.min(10000, Math.floor(Number(body.quantity) || 10)));
      const unitPrice = roundMoney(prod.price * 0.8);
      const next = {
        id: makeId(ID_PREFIXES.QUOTE),
        storeId: store.id,
        tenantId: store.tenantId,
        quoteNumber: makeNumericCode('Q-', 1000, 9999),
        companyId: draft.b2bCompanies.find((c) => c.storeId === store.id && c.tenantId === store.tenantId)?.id || 'b2b_new',
        companyName: body.companyName.trim().slice(0, 120),
        status: 'requested' as const,
        items: [{ productId: prod.id, title: prod.title, quantity: qty, unitPrice }],
        subtotal: roundMoney(unitPrice * qty),
        notes: (body.notes?.trim() || 'Submitted via storefront wholesale quote form.').slice(0, 500),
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
}
