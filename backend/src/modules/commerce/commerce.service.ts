import { BadRequestException, ConflictException, Inject, Injectable } from '@nestjs/common';
import { evaluateAutomationRule, roundMoney, validateOrderTransition } from '../../../../shared/commerce-engine';
import { ID_PREFIXES, RBAC_ROLES } from '../../../../shared/constants';
import type { MerchantUser, Order, ReturnRma } from '../../../../shared/types';
import { makeId, makeNumericCode, paginateItems, resolveCurrencyRate } from '../../common/validation.util';
import { COMMERCE_DEFAULTS } from '../../config/backend.config';
import type {
  CreateManualOrderDto,
  CreatePosOrderDto,
  CreateReturnDto,
  PosSessionActionDto,
  RefundOrderDto,
  UpdateOrderDto,
  UpdateReturnDto,
} from '../../dto/commerce.dto';
import { AuthService } from '../auth/auth.service';
import { CommerceRepository } from './commerce.repository';

@Injectable()
export class CommerceService {
  constructor(
    @Inject(CommerceRepository) private readonly commerceRepo: CommerceRepository,
    @Inject(AuthService) private readonly auth: AuthService,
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
    this.auth.assertStoreAccess(user, storeId);
    return {
      sessions: this.commerceRepo.findPosSessionsByStore(storeId),
      posLocations: this.commerceRepo.findWarehousesByStore(storeId),
      products: this.commerceRepo.findActiveProductsByStore(storeId),
      recentPosOrders: this.commerceRepo.findRecentPosOrders(storeId, 15),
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

    const { value: order } = await this.commerceRepo.runIdempotent(`pos:${storeId}`, idempotencyKey, async () =>
      this.commerceRepo.runTransaction((draft) => {
        const now = new Date().toISOString();
        const lineItems = [];
        let subtotal = 0;

        for (const reqItem of body.items) {
          const prod = draft.products.find(
            (p) => p.id === reqItem.productId && p.storeId === storeId && p.tenantId === user.tenantId,
          );
          if (!prod) throw new BadRequestException('Product not found in store catalog.');
          const qty = Math.max(1, Math.min(1000, Math.floor(reqItem.quantity)));
          if (prod.type === 'physical' && prod.stock < qty) {
            throw new ConflictException(`Insufficient stock for "${prod.title}" (${prod.stock} left).`);
          }
          const lineTotal = roundMoney(prod.price * qty);
          subtotal = roundMoney(subtotal + lineTotal);
          lineItems.push({
            productId: prod.id,
            title: prod.title,
            sku: prod.sku,
            quantity: qty,
            unitPrice: prod.price,
            lineTotal,
            image: prod.images[0],
          });
        }

        const discPct = Math.min(COMMERCE_DEFAULTS.MAX_POS_DISCOUNT_PERCENT, Math.max(0, Number(body.discountPercent) || 0));
        const discountTotal = roundMoney(subtotal * (discPct / 100));
        const total = roundMoney(Math.max(0, subtotal - discountTotal));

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
        }

        const newOrder: Order = {
          id: makeId(ID_PREFIXES.ORDER),
          storeId,
          tenantId: user.tenantId,
          orderNumber,
          channel: 'pos',
          customerName: body.customerName?.trim() || 'Walk-in Customer',
          customerEmail: body.customerEmail?.trim() || 'walkin@pos.local',
          currency: store.defaultCurrency,
          exchangeRateToBase: 1,
          status: 'delivered',
          paymentStatus: 'paid',
          fulfillmentStatus: 'fulfilled',
          paymentProvider: body.paymentMethod,
          items: lineItems,
          subtotal,
          discountTotal,
          giftCardRedeemed: 0,
          shippingTotal: 0,
          shippingMethod: 'In-Store POS Handover',
          taxTotal: 0,
          total,
          refundedTotal: 0,
          shippingAddress: { line1: store.address || 'In-Store POS', city: 'Showroom', region: '', postalCode: '', country: store.country },
          notes:
            body.paymentMethod === 'pos_upi'
              ? 'In-person POS UPI QR (PhonePe / Paytm / GPay) settled'
              : body.paymentMethod === 'pos_split'
                ? `Split tender (Cash: ${(body.cashTendered || total / 2).toFixed(2)}, Card: ${Math.max(0, total - (body.cashTendered || total / 2)).toFixed(2)} ${store.defaultCurrency})`
                : 'In-person POS receipt',
          internalComments: [],
          history: [{ at: now, actor: user.name, event: `POS sale completed via ${body.paymentMethod}` }],
          createdAt: now,
          updatedAt: now,
        };
        draft.orders.unshift(newOrder);

        const openSession = draft.posSessions.find((s) => s.storeId === storeId && s.status === 'open');
        if (openSession) {
          openSession.orderCount += 1;
          if (body.paymentMethod === 'pos_cash') openSession.cashSales = roundMoney(openSession.cashSales + total);
          else if (body.paymentMethod === 'pos_card' || body.paymentMethod === 'pos_upi') openSession.cardSales = roundMoney(openSession.cardSales + total);
          else {
            const cashPart = Math.min(total, Math.max(0, Number(body.cashTendered) || total / 2));
            openSession.cashSales = roundMoney(openSession.cashSales + cashPart);
            openSession.cardSales = roundMoney(openSession.cardSales + (total - cashPart));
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

    return { order };
  }
}
