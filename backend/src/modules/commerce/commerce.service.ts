import { BadRequestException, ConflictException, Inject, Injectable, Optional } from '@nestjs/common';
import { evaluateAutomationRule, roundMoney, validateOrderTransition } from '../../../../shared/commerce-engine';
import { ID_PREFIXES, RBAC_ROLES } from '../../../../shared/constants';
import type { MerchantUser, Order, OrderItem, PosHeldCart, PosServiceOrder, ReturnRma } from '../../../../shared/types';
import { makeId, makeNumericCode, paginateItems, resolveCurrencyRate } from '../../common/validation.util';
import { COMMERCE_DEFAULTS } from '../../config/backend.config';
import { StorefrontCacheService } from '../../core/cache/storefront-cache.service';
import type {
  CreateManualOrderDto,
  CreatePosOrderDto,
  CreatePosServiceOrderDto,
  CreateReturnDto,
  HoldPosCartDto,
  PosExchangeDto,
  PosSessionActionDto,
  RefundOrderDto,
  UpdateOrderDto,
  UpdatePosServiceOrderDto,
  UpdateReturnDto,
} from '../../dto/commerce.dto';
import { AuthService } from '../auth/auth.service';
import { IndustryRepository } from '../industry/industry.repository';
import { CommerceRepository } from './commerce.repository';

@Injectable()
export class CommerceService {
  constructor(
    @Inject(CommerceRepository) private readonly commerceRepo: CommerceRepository,
    @Inject(AuthService) private readonly auth: AuthService,
    @Optional() @Inject(IndustryRepository) private readonly industryRepo?: IndustryRepository,
    @Optional() @Inject(StorefrontCacheService) private readonly storefrontCache?: StorefrontCacheService,
  ) {}

  listOrders(
    user: MerchantUser,
    storeId: string,
    query: { status?: string; channel?: string; search?: string; page?: string; limit?: string },
  ) {
    this.auth.assertStoreAccess(user, storeId);
    const q = (query.search || '').trim().toLowerCase();
    const status = query.status || 'all';
    const channel = query.channel || 'all';

    const filtered = this.commerceRepo.findOrdersByStore(storeId, user.tenantId).filter((o) => {
      if (status !== 'all' && o.status !== status) return false;
      if (channel !== 'all' && o.channel !== channel) return false;
      if (q) {
        const hay = `${o.orderNumber} ${o.customerName} ${o.customerEmail} ${o.trackingNumber || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const { items: orders, page, limit, total, totalPages } = paginateItems(filtered, query.page, query.limit);
    const returns = this.commerceRepo.findReturnsByStore(storeId, user.tenantId);
    return {
      orders,
      returns,
      pagination: { page, limit, total, totalPages },
    };
  }

  async createManualOrder(user: MerchantUser, storeId: string, body: CreateManualOrderDto) {
    const store = this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_STAFF);
    if (!body.customerName?.trim() || !body.customerEmail?.includes('@')) {
      throw new BadRequestException('Customer name and valid email are required.');
    }
    if (!Array.isArray(body.items) || body.items.length === 0) {
      throw new BadRequestException('Add at least one product to the manual order.');
    }

    const order = await this.commerceRepo.runTransaction((draft) => {
      const now = new Date().toISOString();
      const currencyCode = body.currency || store.defaultCurrency;
      const rate = resolveCurrencyRate(draft.currencies, currencyCode, 1);
      const lineItems = [];
      let subtotal = 0;

      for (const it of body.items!) {
        const prod = draft.products.find((p) => p.id === it.productId && p.storeId === storeId && p.tenantId === user.tenantId);
        if (!prod) throw new BadRequestException('Product not found.');
        const qty = Math.max(1, Math.min(1000, Math.floor(Number(it.quantity) || 1)));
        if (prod.type === 'physical' && prod.stock < qty) {
          throw new ConflictException(`Insufficient inventory for "${prod.title}" (${prod.stock} available).`);
        }
        const unitPrice = roundMoney(prod.price * rate);
        const lineTotal = roundMoney(unitPrice * qty);
        subtotal = roundMoney(subtotal + lineTotal);
        if (prod.type === 'physical') {
          prod.stock = Math.max(0, prod.stock - qty);
        }
        lineItems.push({
          productId: prod.id,
          title: prod.title,
          sku: prod.sku,
          quantity: qty,
          unitPrice,
          lineTotal,
          image: prod.images[0],
        });
      }

      const orderNumber = makeNumericCode(ID_PREFIXES.MANUAL_ORDER_NUMBER, 1100, 9900);
      const paid = body.paymentStatus === 'paid';
      const next: Order = {
        id: makeId(ID_PREFIXES.ORDER),
        storeId,
        tenantId: user.tenantId,
        orderNumber,
        channel: 'manual',
        customerName: body.customerName!.trim(),
        customerEmail: body.customerEmail!.trim().toLowerCase(),
        currency: currencyCode,
        exchangeRateToBase: rate,
        status: paid ? 'confirmed' : 'pending',
        paymentStatus: paid ? 'paid' : 'unpaid',
        fulfillmentStatus: 'unfulfilled',
        paymentProvider: body.paymentProvider || 'bank_transfer',
        items: lineItems,
        subtotal,
        discountTotal: 0,
        giftCardRedeemed: 0,
        shippingTotal: 0,
        shippingMethod: 'Manual Fulfillment',
        taxTotal: 0,
        total: subtotal,
        refundedTotal: 0,
        shippingAddress: { line1: 'Manual Order Dispatch', city: 'Direct', region: '', postalCode: '00000', country: store.country },
        notes: body.notes?.trim() || 'Created manually in StoreVize Control Panel',
        internalComments: [],
        history: [{ at: now, actor: user.name, event: `Manual order ${orderNumber} created by ${user.name}` }],
        createdAt: now,
        updatedAt: now,
      };
      draft.orders.unshift(next);
      return next;
    });
    return { order };
  }

  async updateOrder(user: MerchantUser, storeId: string, orderId: string, body: UpdateOrderDto) {
    this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_STAFF);

    const order = await this.commerceRepo.runTransaction((draft) => {
      const target = draft.orders.find((o) => o.id === orderId && o.storeId === storeId && o.tenantId === user.tenantId);
      if (!target) throw new BadRequestException('Order not found.');
      const now = new Date().toISOString();

      if (body.status && body.status !== target.status) {
        if (!validateOrderTransition(target.status, body.status)) {
          throw new BadRequestException(`Invalid order transition from "${target.status}" to "${body.status}".`);
        }
        target.status = body.status;
        if (body.status === 'shipped' || body.status === 'delivered') {
          target.fulfillmentStatus = 'fulfilled';
        }
        if (body.status === 'cancelled') {
          for (const item of target.items) {
            const prod = draft.products.find((p) => p.id === item.productId && p.storeId === storeId);
            if (prod) prod.stock += item.quantity;
          }
        }
        target.history.push({ at: now, actor: user.name, event: `Status changed to ${body.status}` });
      }

      if (body.trackingNumber !== undefined) {
        target.trackingNumber = body.trackingNumber.trim();
        target.carrier = body.carrier?.trim() || target.carrier || 'UPS Ground';
        target.history.push({ at: now, actor: user.name, event: `Shipment tracking updated (${target.carrier}: ${target.trackingNumber})` });
      }

      if (body.internalComment?.trim()) {
        target.internalComments.push(`${user.name}: ${body.internalComment.trim()}`);
      }

      target.updatedAt = now;
      return target;
    });
    return { order };
  }

  async refundOrder(user: MerchantUser, storeId: string, orderId: string, body: RefundOrderDto, idempotencyKey?: string) {
    this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_MANAGERS);
    const amount = Number(body.amount || 0);
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new BadRequestException('Refund amount must be greater than zero.');
    }

    const { value: order } = await this.commerceRepo.runIdempotent(`refund:${storeId}:${orderId}`, idempotencyKey, async () =>
      this.commerceRepo.runTransaction((draft) => {
        const target = draft.orders.find((o) => o.id === orderId && o.storeId === storeId && o.tenantId === user.tenantId);
        if (!target) throw new BadRequestException('Order not found.');
        const remaining = roundMoney(target.total - target.refundedTotal);
        if (amount > remaining + 0.01) {
          throw new BadRequestException(`Refund exceeds refundable balance (${remaining.toFixed(2)}).`);
        }
        const now = new Date().toISOString();
        target.refundedTotal = roundMoney(target.refundedTotal + amount);
        target.paymentStatus = target.refundedTotal >= target.total - 0.01 ? 'refunded' : 'partially_refunded';
        if (target.paymentStatus === 'refunded') target.status = 'refunded';

        if (body.toStoreCredit && target.customerId) {
          const cust = draft.customers.find((c) => c.id === target.customerId && c.storeId === storeId && c.tenantId === user.tenantId);
          if (cust) cust.storeCredit = roundMoney(cust.storeCredit + amount);
        }

        target.history.push({
          at: now,
          actor: user.name,
          event: body.toStoreCredit
            ? `Refunded ${amount.toFixed(2)} ${target.currency} to Store Credit`
            : `Processed refund of ${amount.toFixed(2)} ${target.currency}`,
          note: body.reason,
        });
        target.updatedAt = now;
        return target;
      }),
    );
    return { order };
  }

  async createReturn(user: MerchantUser, storeId: string, body: CreateReturnDto) {
    this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_STAFF);
    const rma = await this.commerceRepo.runTransaction((draft) => {
      const order = draft.orders.find((o) => o.id === body.orderId && o.storeId === storeId && o.tenantId === user.tenantId);
      if (!order) throw new BadRequestException('Order not found.');
      const requestedRefund = Number(body.refundAmount ?? order.total);
      if (!Number.isFinite(requestedRefund) || requestedRefund < 0 || requestedRefund > order.total + 0.01) {
        throw new BadRequestException(`Return refund amount must be between 0 and ${order.total.toFixed(2)}.`);
      }
      const next: ReturnRma = {
        id: makeId(ID_PREFIXES.RMA),
        storeId,
        tenantId: user.tenantId,
        rmaNumber: makeNumericCode(ID_PREFIXES.RMA_NUMBER, 1000, 9999),
        orderId: order.id,
        orderNumber: order.orderNumber,
        customerName: order.customerName,
        reason: body.reason?.trim() || 'Customer return request',
        type: body.type || 'refund',
        status: 'requested',
        restockItems: body.restockItems ?? true,
        refundAmount: roundMoney(requestedRefund),
        createdAt: new Date().toISOString(),
      };
      draft.returns.unshift(next);
      return next;
    });
    return { rma };
  }

  async updateReturn(user: MerchantUser, storeId: string, rmaId: string, body: UpdateReturnDto) {
    this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_MANAGERS);
    const rma = await this.commerceRepo.runTransaction((draft) => {
      const target = draft.returns.find((r) => r.id === rmaId && r.storeId === storeId && r.tenantId === user.tenantId);
      if (!target) throw new BadRequestException('RMA not found.');
      const prevStatus = target.status;
      if (body.status && body.status !== prevStatus) {
        target.status = body.status;
        if (body.status === 'completed' && prevStatus !== 'completed' && target.restockItems) {
          const order = draft.orders.find((o) => o.id === target.orderId && o.storeId === storeId && o.tenantId === user.tenantId);
          if (order) {
            order.fulfillmentStatus = 'returned';
            for (const item of order.items) {
              const p = draft.products.find((prod) => prod.id === item.productId && prod.storeId === storeId && prod.tenantId === user.tenantId);
              if (p) p.stock += item.quantity;
            }
          }
        }
      }
      return target;
    });
    return { rma };
  }

  getPosState(user: MerchantUser, storeId: string) {
    const store = this.auth.assertStoreAccess(user, storeId);
    const industryConfig = this.industryRepo?.resolveOrBuildStoreConfig(store);
    return {
      sessions: this.commerceRepo.findPosSessionsByStore(storeId),
      posLocations: this.commerceRepo.findWarehousesByStore(storeId),
      products: this.commerceRepo.findActiveProductsByStore(storeId),
      recentPosOrders: this.commerceRepo.findRecentPosOrders(storeId, 20),
      heldCarts: this.commerceRepo.findPosHeldCartsByStore(storeId),
      serviceOrders: this.commerceRepo.findPosServiceOrdersByStore(storeId),
      customers: this.commerceRepo.findCustomersByStore(storeId, user.tenantId).map((c) => ({
        id: c.id,
        name: c.name,
        email: c.email,
        phone: c.phone,
        group: c.group,
        loyaltyPoints: c.loyaltyPoints,
        storeCredit: c.storeCredit,
      })),
      taxRules: this.commerceRepo.findTaxRulesByStore(storeId, user.tenantId),
      industryConfig,
    };
  }

  async openOrCloseSession(user: MerchantUser, storeId: string, body: PosSessionActionDto) {
    this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.POS_OPERATORS);

    const session = await this.commerceRepo.runTransaction((draft) => {
      if (body.action === 'close' && body.sessionId) {
        const s = draft.posSessions.find((x) => x.id === body.sessionId && x.storeId === storeId);
        if (!s) throw new BadRequestException('Register session not found.');
        s.status = 'closed';
        s.closedAt = new Date().toISOString();
        if (body.countedCash !== undefined && Number.isFinite(Number(body.countedCash))) {
          const counted = Math.max(0, Number(body.countedCash));
          const expected = roundMoney(s.openingFloat + s.cashSales - (s.refundsTotal ?? 0));
          s.countedCash = counted;
          s.cashVariance = roundMoney(counted - expected);
        }
        return s;
      }
      const next = {
        id: makeId(ID_PREFIXES.POS_SESSION),
        storeId,
        warehouseId: body.warehouseId || draft.warehouses.find((w) => w.storeId === storeId)?.id || 'wh_default',
        cashierName: user.name,
        status: 'open' as const,
        openingFloat: Math.max(0, Number(body.openingFloat) || COMMERCE_DEFAULTS.DEFAULT_POS_OPENING_FLOAT),
        cashSales: 0,
        cardSales: 0,
        upiSales: 0,
        taxCollected: 0,
        refundsTotal: 0,
        orderCount: 0,
        openedAt: new Date().toISOString(),
      };
      draft.posSessions.unshift(next);
      return next;
    });
    return { session };
  }

  async createPosOrder(user: MerchantUser, storeId: string, body: CreatePosOrderDto, idempotencyKey?: string) {
    const store = this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.POS_OPERATORS);
    if (!Array.isArray(body.items) || body.items.length === 0) {
      throw new BadRequestException('Add at least one item to the POS register.');
    }
    const industryConfig = this.industryRepo?.resolveOrBuildStoreConfig(store);
    const maxDiscPct = industryConfig?.posProfile.maxCashierDiscountPercent ?? COMMERCE_DEFAULTS.MAX_POS_DISCOUNT_PERCENT;

    const { value: order } = await this.commerceRepo.runIdempotent(`pos:${storeId}`, idempotencyKey, async () =>
      this.commerceRepo.runTransaction((draft) => {
        const now = new Date().toISOString();
        const lineItems: OrderItem[] = [];
        let subtotal = 0;
        const requestedProdQty = new Map<string, number>();
        const requestedVarQty = new Map<string, number>();

        for (const reqItem of body.items) {
          const prod = draft.products.find(
            (p) => p.id === reqItem.productId && p.storeId === storeId && p.tenantId === user.tenantId,
          );
          if (!prod) throw new BadRequestException('Product not found in store catalog.');
          const qty = Math.max(1, Math.min(1000, Math.floor(reqItem.quantity)));
          const variant = reqItem.variantId
            ? prod.variants.find((v) => v.id === reqItem.variantId)
            : prod.variants.length === 1
              ? prod.variants[0]
              : undefined;

          if (reqItem.variantId && !variant) {
            throw new BadRequestException(`Variant "${reqItem.variantId}" not found for "${prod.title}".`);
          }
          if (prod.type === 'physical') {
            const nextProdQty = (requestedProdQty.get(prod.id) ?? 0) + qty;
            requestedProdQty.set(prod.id, nextProdQty);
            if (prod.stock < nextProdQty) {
              throw new ConflictException(`Insufficient stock for "${prod.title}" (${prod.stock} left).`);
            }
            if (variant) {
              const vKey = `${prod.id}:${variant.id}`;
              const nextVQty = (requestedVarQty.get(vKey) ?? 0) + qty;
              requestedVarQty.set(vKey, nextVQty);
              if (variant.stock < nextVQty) {
                throw new ConflictException(`Insufficient variant stock for "${prod.title} (${variant.title})" (${variant.stock} left).`);
              }
            }
          }
          if (industryConfig?.posProfile.requireSerialOnCheckout && prod.type === 'physical' && (!reqItem.serialNumbers || reqItem.serialNumbers.length === 0)) {
            const hasUnits = (draft.inventoryUnits ?? []).some((u) => u.productId === prod.id && u.storeId === storeId && u.status === 'available');
            if (hasUnits) {
              throw new BadRequestException(`Serial/VIN/IMEI capture is required for "${prod.title}".`);
            }
          }

          const unitPrice = variant?.price ?? prod.price;
          const lineTotal = roundMoney(unitPrice * qty);
          subtotal = roundMoney(subtotal + lineTotal);
          lineItems.push({
            productId: prod.id,
            variantId: variant?.id,
            title: variant ? `${prod.title} — ${variant.title}` : prod.title,
            sku: variant?.sku || prod.sku,
            quantity: qty,
            unitPrice,
            lineTotal,
            image: prod.images[0],
            selectedOptions: reqItem.selectedOptions,
            serialNumbers: reqItem.serialNumbers,
            notes: reqItem.notes,
          });
        }

        const discPct = Math.min(maxDiscPct, Math.max(0, Number(body.discountPercent) || 0));
        const discountTotal = roundMoney(subtotal * (discPct / 100));
        const taxableBase = roundMoney(Math.max(0, subtotal - discountTotal));

        // Calculate POS tax using active store tax rules when enabled
        let taxTotal = 0;
        if (industryConfig?.posProfile.enableTaxCalculation !== false) {
          const activeRules = draft.taxRules.filter((t) => t.storeId === storeId && t.tenantId === user.tenantId && t.active);
          const matchingRule = activeRules.find((r) => r.country === store.country || r.country === '*') ?? activeRules[0];
          if (matchingRule && matchingRule.ratePercent > 0) {
            taxTotal = store.taxInclusivePricing
              ? roundMoney(taxableBase - taxableBase / (1 + matchingRule.ratePercent / 100))
              : roundMoney(taxableBase * (matchingRule.ratePercent / 100));
          }
        }

        const total = store.taxInclusivePricing ? taxableBase : roundMoney(taxableBase + taxTotal);
        const depositAmt = body.depositAmount !== undefined ? Math.min(total, Math.max(0, Number(body.depositAmount))) : total;
        const isPartialDeposit = depositAmt < total && depositAmt > 0;

        const whId =
          body.warehouseId ||
          draft.warehouses.find((w) => w.storeId === storeId && w.tenantId === user.tenantId && w.isPosLocation)?.id ||
          draft.warehouses.find((w) => w.storeId === storeId && w.tenantId === user.tenantId)?.id ||
          'wh_default';
        const orderNumber = makeNumericCode(ID_PREFIXES.POS_ORDER_NUMBER, 10000, 99999);

        for (const item of lineItems) {
          const prod = draft.products.find(
            (p) => p.id === item.productId && p.storeId === storeId && p.tenantId === user.tenantId,
          )!;
          if (prod.type === 'physical') {
            prod.stock = Math.max(0, prod.stock - item.quantity);
            if (item.variantId) {
              const v = prod.variants.find((vr) => vr.id === item.variantId);
              if (v) v.stock = Math.max(0, v.stock - item.quantity);
            }
            const whRow = draft.warehouseStocks.find((ws) => ws.productId === prod.id && ws.warehouseId === whId);
            if (whRow) whRow.onHand = Math.max(0, whRow.onHand - item.quantity);
            draft.stockMovements.unshift({
              id: makeId(ID_PREFIXES.MOVEMENT),
              storeId,
              tenantId: user.tenantId,
              productId: prod.id,
              warehouseId: whId,
              delta: -item.quantity,
              reason: 'pos_sale',
              referenceId: orderNumber,
              actor: user.name,
              createdAt: now,
            });
          }
          if (item.serialNumbers?.length && draft.inventoryUnits) {
            for (const sn of item.serialNumbers) {
              const unit = draft.inventoryUnits.find(
                (u) => u.storeId === storeId && u.productId === prod.id && u.serialOrVin.toLowerCase() === sn.trim().toLowerCase(),
              );
              if (unit) unit.status = 'sold';
            }
          }
        }

        const attachedCustomer = body.customerId
          ? draft.customers.find((c) => c.id === body.customerId && c.storeId === storeId && c.tenantId === user.tenantId)
          : undefined;
        if (attachedCustomer) {
          attachedCustomer.orderCount += 1;
          attachedCustomer.totalSpent = roundMoney(attachedCustomer.totalSpent + depositAmt);
          attachedCustomer.loyaltyPoints += Math.floor(depositAmt);
        }

        const contextSummary = body.context && Object.keys(body.context).length > 0
          ? ` | ${Object.entries(body.context).map(([k, v]) => `${k}: ${v}`).join(', ')}`
          : '';

        const newOrder: Order = {
          id: makeId(ID_PREFIXES.ORDER),
          storeId,
          tenantId: user.tenantId,
          orderNumber,
          channel: 'pos',
          customerId: attachedCustomer?.id,
          customerName: attachedCustomer?.name || body.customerName?.trim() || 'Walk-in Customer',
          customerEmail: attachedCustomer?.email || body.customerEmail?.trim() || 'walkin@pos.local',
          currency: store.defaultCurrency,
          exchangeRateToBase: 1,
          status: isPartialDeposit ? 'confirmed' : 'delivered',
          paymentStatus: isPartialDeposit ? 'authorized' : 'paid',
          fulfillmentStatus: isPartialDeposit ? 'unfulfilled' : 'fulfilled',
          paymentProvider: body.paymentMethod,
          items: lineItems,
          subtotal,
          discountTotal,
          giftCardRedeemed: 0,
          shippingTotal: 0,
          shippingMethod: isPartialDeposit ? 'POS Deposit / Scheduled Delivery' : 'In-Store POS Handover',
          taxTotal,
          total,
          refundedTotal: 0,
          shippingAddress: { line1: store.address || 'In-Store POS', city: 'Showroom', region: '', postalCode: '', country: store.country },
          notes:
            (body.notes ? `${body.notes} · ` : '') +
            (isPartialDeposit
              ? `Deposit collected: ${depositAmt.toFixed(2)} of ${total.toFixed(2)} ${store.defaultCurrency}`
              : body.paymentMethod === 'pos_upi'
                ? 'In-person POS UPI QR (PhonePe / Paytm / GPay) settled'
                : body.paymentMethod === 'pos_split'
                  ? `Split tender (Cash: ${(body.cashTendered || total / 2).toFixed(2)}, Card: ${Math.max(0, total - (body.cashTendered || total / 2)).toFixed(2)} ${store.defaultCurrency})`
                  : 'In-person POS receipt') +
            contextSummary,
          internalComments: [],
          history: [{ at: now, actor: user.name, event: `POS sale completed via ${body.paymentMethod}` }],
          createdAt: now,
          updatedAt: now,
        };
        draft.orders.unshift(newOrder);

        const openSession = draft.posSessions.find((s) => s.storeId === storeId && s.status === 'open');
        const collectedNow = depositAmt;
        if (openSession) {
          openSession.orderCount += 1;
          openSession.taxCollected = roundMoney((openSession.taxCollected ?? 0) + taxTotal);
          if (body.paymentMethod === 'pos_cash') openSession.cashSales = roundMoney(openSession.cashSales + collectedNow);
          else if (body.paymentMethod === 'pos_upi') {
            openSession.upiSales = roundMoney((openSession.upiSales ?? 0) + collectedNow);
            openSession.cardSales = roundMoney(openSession.cardSales + collectedNow);
          } else if (body.paymentMethod === 'pos_card') {
            openSession.cardSales = roundMoney(openSession.cardSales + collectedNow);
          } else {
            const cashPart = Math.min(collectedNow, Math.max(0, Number(body.cashTendered) || collectedNow / 2));
            openSession.cashSales = roundMoney(openSession.cashSales + cashPart);
            openSession.cardSales = roundMoney(openSession.cardSales + (collectedNow - cashPart));
          }
        }

        for (const rule of draft.automationRules.filter((r) => r.storeId === storeId && r.trigger === 'order.created' && r.active)) {
          if (evaluateAutomationRule(rule, { total: newOrder.total, channel: 'pos' })) {
            rule.runCount += 1;
            rule.lastRunAt = now;
            draft.automationLogs.unshift({
              id: makeId(ID_PREFIXES.AUTOMATION_LOG),
              storeId,
              ruleId: rule.id,
              ruleName: rule.name,
              trigger: 'order.created',
              status: 'executed',
              detail: `Action "${rule.actionType}" executed for POS order ${newOrder.orderNumber}`,
              at: now,
            });
          }
        }

        return newOrder;
      }),
    );

    this.storefrontCache?.invalidateStore(store.slug);
    return { order };
  }

  async holdPosCart(user: MerchantUser, storeId: string, body: HoldPosCartDto) {
    this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.POS_OPERATORS);
    if (!Array.isArray(body.items) || body.items.length === 0) {
      throw new BadRequestException('Cannot hold an empty cart.');
    }
    const cart = await this.commerceRepo.runTransaction((draft) => {
      draft.posHeldCarts = draft.posHeldCarts ?? [];
      const next: PosHeldCart = {
        id: makeId(ID_PREFIXES.POS_HELD_CART),
        storeId,
        tenantId: user.tenantId,
        warehouseId: body.warehouseId || draft.warehouses.find((w) => w.storeId === storeId)?.id || 'wh_default',
        label: body.label?.trim() || body.customerName?.trim() || `Held Basket #${draft.posHeldCarts.length + 1}`,
        cashierName: user.name,
        customerId: body.customerId,
        customerName: body.customerName,
        customerEmail: body.customerEmail,
        discountPercent: Number(body.discountPercent) || 0,
        items: body.items,
        context: body.context,
        createdAt: new Date().toISOString(),
      };
      draft.posHeldCarts.unshift(next);
      return next;
    });
    return { heldCart: cart };
  }

  async discardHeldCart(user: MerchantUser, storeId: string, cartId: string) {
    this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.POS_OPERATORS);
    await this.commerceRepo.runTransaction((draft) => {
      draft.posHeldCarts = (draft.posHeldCarts ?? []).filter((c) => !(c.id === cartId && c.storeId === storeId));
    });
    return { ok: true };
  }

  async processPosExchange(user: MerchantUser, storeId: string, body: PosExchangeDto) {
    const store = this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.POS_OPERATORS);
    if (!body.originalOrderId || !Array.isArray(body.returnItems) || body.returnItems.length === 0) {
      throw new BadRequestException('Original order and return items are required.');
    }
    const res = await this.commerceRepo.runTransaction((draft) => {
      const orig = draft.orders.find((o) => o.id === body.originalOrderId && o.storeId === storeId && o.tenantId === user.tenantId);
      if (!orig) throw new BadRequestException('Original POS order not found.');

      const now = new Date().toISOString();
      const whId =
        body.warehouseId ||
        draft.warehouses.find((w) => w.storeId === storeId && w.isPosLocation)?.id ||
        draft.warehouses.find((w) => w.storeId === storeId)?.id ||
        'wh_default';

      let creditAmount = 0;
      for (const ret of body.returnItems) {
        const origLine = orig.items.find((i) => i.productId === ret.productId && (!ret.variantId || i.variantId === ret.variantId));
        if (!origLine) throw new BadRequestException('Return item does not belong to the original order.');
        const qty = Math.min(origLine.quantity, Math.max(1, Math.floor(ret.quantity)));
        creditAmount = roundMoney(creditAmount + origLine.unitPrice * qty);

        const prod = draft.products.find((p) => p.id === ret.productId && p.storeId === storeId);
        if (prod && prod.type === 'physical') {
          prod.stock += qty;
          if (ret.variantId) {
            const v = prod.variants.find((vr) => vr.id === ret.variantId);
            if (v) v.stock += qty;
          }
          const ws = draft.warehouseStocks.find((w) => w.productId === prod.id && w.warehouseId === whId);
          if (ws) ws.onHand += qty;
          draft.stockMovements.unshift({
            id: makeId(ID_PREFIXES.MOVEMENT),
            storeId,
            tenantId: user.tenantId,
            productId: prod.id,
            warehouseId: whId,
            delta: qty,
            reason: 'return',
            referenceId: orig.orderNumber,
            actor: user.name,
            createdAt: now,
          });
        }
      }

      let replacementTotal = 0;
      const replacementLines: OrderItem[] = [];
      for (const rep of body.replacementItems ?? []) {
        const prod = draft.products.find((p) => p.id === rep.productId && p.storeId === storeId);
        if (!prod) throw new BadRequestException('Replacement product not found.');
        const qty = Math.max(1, Math.floor(rep.quantity));
        const variant = rep.variantId ? prod.variants.find((v) => v.id === rep.variantId) : undefined;
        if (prod.type === 'physical') {
          if (variant && variant.stock < qty) throw new ConflictException(`Insufficient variant stock for ${prod.title}`);
          if (prod.stock < qty) throw new ConflictException(`Insufficient stock for ${prod.title}`);
          prod.stock = Math.max(0, prod.stock - qty);
          if (variant) variant.stock = Math.max(0, variant.stock - qty);
          const ws = draft.warehouseStocks.find((w) => w.productId === prod.id && w.warehouseId === whId);
          if (ws) ws.onHand = Math.max(0, ws.onHand - qty);
          draft.stockMovements.unshift({
            id: makeId(ID_PREFIXES.MOVEMENT),
            storeId,
            tenantId: user.tenantId,
            productId: prod.id,
            warehouseId: whId,
            delta: -qty,
            reason: 'pos_sale',
            referenceId: `EXCH-${orig.orderNumber}`,
            actor: user.name,
            createdAt: now,
          });
        }
        const unitPrice = variant?.price ?? prod.price;
        const lineTotal = roundMoney(unitPrice * qty);
        replacementTotal = roundMoney(replacementTotal + lineTotal);
        replacementLines.push({
          productId: prod.id,
          variantId: variant?.id,
          title: variant ? `${prod.title} — ${variant.title}` : prod.title,
          sku: variant?.sku || prod.sku,
          quantity: qty,
          unitPrice,
          lineTotal,
        });
      }

      const netDifference = roundMoney(replacementTotal - creditAmount);
      const rma: ReturnRma = {
        id: makeId(ID_PREFIXES.RMA),
        storeId,
        tenantId: user.tenantId,
        rmaNumber: makeNumericCode(ID_PREFIXES.RMA_NUMBER, 1000, 9999),
        orderId: orig.id,
        orderNumber: orig.orderNumber,
        customerName: orig.customerName,
        reason: body.reason || (replacementLines.length > 0 ? 'POS In-Store Exchange' : 'POS In-Store Return'),
        type: replacementLines.length > 0 ? 'exchange' : 'refund',
        status: 'completed',
        restockItems: true,
        refundAmount: netDifference < 0 ? Math.abs(netDifference) : 0,
        createdAt: now,
      };
      draft.returns.unshift(rma);

      const openSession = draft.posSessions.find((s) => s.storeId === storeId && s.status === 'open');
      if (netDifference < 0) {
        orig.refundedTotal = roundMoney(orig.refundedTotal + Math.abs(netDifference));
        if (openSession) {
          openSession.refundsTotal = roundMoney((openSession.refundsTotal ?? 0) + Math.abs(netDifference));
        }
      } else if (netDifference > 0 && openSession) {
        const payMethod = body.paymentMethod ?? 'pos_card';
        if (payMethod === 'pos_cash') openSession.cashSales = roundMoney(openSession.cashSales + netDifference);
        else if (payMethod === 'pos_upi') {
          openSession.upiSales = roundMoney((openSession.upiSales ?? 0) + netDifference);
          openSession.cardSales = roundMoney(openSession.cardSales + netDifference);
        } else {
          openSession.cardSales = roundMoney(openSession.cardSales + netDifference);
        }
      }
      orig.history.unshift({
        at: now,
        actor: user.name,
        event: replacementLines.length > 0 ? `POS exchange processed (${rma.rmaNumber})` : `POS return processed (${rma.rmaNumber})`,
        note: `Net difference: ${netDifference.toFixed(2)} ${orig.currency}`,
      });
      orig.updatedAt = now;

      return { rma, creditAmount, replacementTotal, netDifference };
    });

    this.storefrontCache?.invalidateStore(store.slug);
    return res;
  }

  async createPosServiceOrder(user: MerchantUser, storeId: string, body: CreatePosServiceOrderDto) {
    this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.POS_OPERATORS);
    if (!body.customerName?.trim()) throw new BadRequestException('Customer name is required for service/commission orders.');
    const ticket = await this.commerceRepo.runTransaction((draft) => {
      draft.posServiceOrders = draft.posServiceOrders ?? [];
      const items = body.items ?? [];
      const totalEstimate = roundMoney(items.reduce((s, i) => s + i.unitPrice * i.quantity, 0));
      const now = new Date().toISOString();
      const record: PosServiceOrder = {
        id: makeId(ID_PREFIXES.POS_SERVICE_ORDER),
        storeId,
        tenantId: user.tenantId,
        ticketNumber: makeNumericCode(ID_PREFIXES.POS_SERVICE_NUMBER, 1000, 9999),
        customerId: body.customerId,
        customerName: body.customerName.trim(),
        customerPhone: body.customerPhone?.trim(),
        kind: body.kind,
        status: 'intake',
        scheduledAt: body.scheduledAt,
        assignee: body.assignee || user.name,
        intakeDetails: body.intakeDetails ?? {},
        items,
        totalEstimate,
        depositPaid: Math.max(0, Number(body.depositPaid) || 0),
        createdAt: now,
        updatedAt: now,
      };
      draft.posServiceOrders.unshift(record);
      return record;
    });
    return { serviceOrder: ticket };
  }

  async updatePosServiceOrder(user: MerchantUser, storeId: string, ticketId: string, body: UpdatePosServiceOrderDto) {
    this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.POS_OPERATORS);
    const ticket = await this.commerceRepo.runTransaction((draft) => {
      draft.posServiceOrders = draft.posServiceOrders ?? [];
      const found = draft.posServiceOrders.find((t) => t.id === ticketId && t.storeId === storeId && t.tenantId === user.tenantId);
      if (!found) throw new BadRequestException('Service order not found.');
      found.status = body.status;
      if (body.assignee !== undefined) found.assignee = body.assignee;
      found.updatedAt = new Date().toISOString();
      return found;
    });
    return { serviceOrder: ticket };
  }
}
