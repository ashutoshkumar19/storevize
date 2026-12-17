import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { roundMoney } from '../../../../shared/commerce-engine';
import { ID_PREFIXES, RBAC_ROLES } from '../../../../shared/constants';
import type { MerchantUser, Order, PurchaseOrder } from '../../../../shared/types';
import { futureIsoDate, makeId, makeNumericCode, paginateItems } from '../../common/validation.util';
import { COMMERCE_DEFAULTS, CONNECTOR_RUNTIME_CONFIG } from '../../config/backend.config';
import type {
  AdjustStockDto,
  CreateCustomerDto,
  CreatePurchaseOrderDto,
  RegisterInventoryUnitDto,
  ReplyTicketDto,
  UpdateCustomerDto,
  UpdateInventoryUnitDto,
  UpdateSubscriptionDto,
} from '../../dto/operations.dto';
import { AuthService } from '../auth/auth.service';
import { OperationsRepository } from './operations.repository';

@Injectable()
export class OperationsService {
  constructor(
    @Inject(OperationsRepository) private readonly opsRepo: OperationsRepository,
    @Inject(AuthService) private readonly auth: AuthService,
  ) {}

  getInventory(user: MerchantUser, storeId: string) {
    this.auth.assertStoreAccess(user, storeId);
    return this.opsRepo.getInventorySnapshot(storeId, user.tenantId);
  }

  async adjustStock(user: MerchantUser, storeId: string, body: AdjustStockDto) {
    this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_MANAGERS);
    const delta = Math.trunc(Number(body.delta));
    if (!body.productId || !body.warehouseId || !delta) {
      throw new BadRequestException('Product, warehouse, and non-zero quantity delta are required.');
    }

    const result = await this.opsRepo.runTransaction((draft) => {
      const prod = draft.products.find((p) => p.id === body.productId && p.storeId === storeId && p.tenantId === user.tenantId);
      if (!prod) throw new BadRequestException('Product not found.');
      const srcWh = draft.warehouses.find((w) => w.id === body.warehouseId && w.storeId === storeId && w.tenantId === user.tenantId);
      if (!srcWh) throw new BadRequestException('Source warehouse not found in this store.');
      const now = new Date().toISOString();

      if (body.reason === 'transfer' && body.targetWarehouseId && body.targetWarehouseId !== body.warehouseId) {
        const destWh = draft.warehouses.find((w) => w.id === body.targetWarehouseId && w.storeId === storeId && w.tenantId === user.tenantId);
        if (!destWh) throw new BadRequestException('Destination warehouse not found in this store.');
        const qty = Math.abs(delta);
        let src = draft.warehouseStocks.find((ws) => ws.warehouseId === body.warehouseId && ws.productId === prod.id);
        if (!src) {
          src = { warehouseId: body.warehouseId, productId: prod.id, onHand: prod.stock, reserved: 0, incoming: 0, reorderPoint: prod.lowStockThreshold };
          draft.warehouseStocks.push(src);
        }
        if (src.onHand < qty) throw new BadRequestException(`Only ${src.onHand} units available in source warehouse.`);
        src.onHand -= qty;

        let dest = draft.warehouseStocks.find((ws) => ws.warehouseId === body.targetWarehouseId && ws.productId === prod.id);
        if (!dest) {
          dest = { warehouseId: body.targetWarehouseId, productId: prod.id, onHand: 0, reserved: 0, incoming: 0, reorderPoint: prod.lowStockThreshold };
          draft.warehouseStocks.push(dest);
        }
        dest.onHand += qty;

        draft.stockMovements.unshift(
          { id: makeId(ID_PREFIXES.MOVEMENT), storeId, tenantId: user.tenantId, productId: prod.id, warehouseId: body.warehouseId, delta: -qty, reason: 'transfer', referenceId: body.targetWarehouseId, actor: user.name, createdAt: now },
          { id: makeId(ID_PREFIXES.MOVEMENT), storeId, tenantId: user.tenantId, productId: prod.id, warehouseId: body.targetWarehouseId, delta: qty, reason: 'transfer', referenceId: body.warehouseId, actor: user.name, createdAt: now },
        );
        return prod;
      }

      const nextStock = prod.stock + delta;
      if (nextStock < 0) throw new BadRequestException('Stock cannot fall below zero.');
      prod.stock = nextStock;

      if (body.variantId && Array.isArray(prod.variants)) {
        const variant = prod.variants.find((v) => v.id === body.variantId);
        if (!variant) throw new BadRequestException('Product variant not found.');
        const nextVarStock = variant.stock + delta;
        if (nextVarStock < 0) throw new BadRequestException('Variant stock cannot fall below zero.');
        variant.stock = nextVarStock;
      }

      let ws = draft.warehouseStocks.find((w) => w.warehouseId === body.warehouseId && w.productId === prod.id);
      if (!ws) {
        ws = { warehouseId: body.warehouseId, productId: prod.id, onHand: nextStock, reserved: 0, incoming: 0, reorderPoint: prod.lowStockThreshold };
        draft.warehouseStocks.push(ws);
      } else {
        ws.onHand = Math.max(0, ws.onHand + delta);
      }

      draft.stockMovements.unshift({
        id: makeId(ID_PREFIXES.MOVEMENT),
        storeId,
        tenantId: user.tenantId,
        productId: prod.id,
        warehouseId: body.warehouseId,
        delta,
        reason: body.reason || 'adjustment',
        referenceId: body.variantId ? `variant:${body.variantId}` : 'manual',
        actor: user.name,
        createdAt: now,
      });
      return prod;
    });

    return { product: result };
  }

  async registerInventoryUnit(user: MerchantUser, storeId: string, body: RegisterInventoryUnitDto) {
    this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_MANAGERS);
    if (!body.productId || !body.warehouseId || !body.serialOrVin?.trim()) {
      throw new BadRequestException('Product, warehouse, and serial/VIN/batch identifier are required.');
    }
    const unit = await this.opsRepo.runTransaction((draft) => {
      const prod = draft.products.find((p) => p.id === body.productId && p.storeId === storeId && p.tenantId === user.tenantId);
      if (!prod) throw new BadRequestException('Product not found.');
      const wh = draft.warehouses.find((w) => w.id === body.warehouseId && w.storeId === storeId && w.tenantId === user.tenantId);
      if (!wh) throw new BadRequestException('Warehouse not found.');
      draft.inventoryUnits = draft.inventoryUnits ?? [];
      const dup = draft.inventoryUnits.find(
        (u) => u.storeId === storeId && u.serialOrVin.toLowerCase() === body.serialOrVin.trim().toLowerCase(),
      );
      if (dup) throw new BadRequestException(`Serial/VIN "${body.serialOrVin}" is already registered.`);
      const record = {
        id: makeId(ID_PREFIXES.INVENTORY_UNIT),
        storeId,
        tenantId: user.tenantId,
        productId: prod.id,
        variantId: body.variantId,
        warehouseId: wh.id,
        serialOrVin: body.serialOrVin.trim(),
        batchOrIsbn: body.batchOrIsbn?.trim(),
        status: 'available' as const,
        expiryOrWarrantyEnd: body.expiryOrWarrantyEnd?.trim(),
        metadata: body.metadata ?? {},
        createdAt: new Date().toISOString(),
      };
      draft.inventoryUnits.unshift(record);
      return record;
    });
    return { unit };
  }

  async updateInventoryUnit(user: MerchantUser, storeId: string, unitId: string, body: UpdateInventoryUnitDto) {
    this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_MANAGERS);
    const unit = await this.opsRepo.runTransaction((draft) => {
      draft.inventoryUnits = draft.inventoryUnits ?? [];
      const found = draft.inventoryUnits.find((u) => u.id === unitId && u.storeId === storeId && u.tenantId === user.tenantId);
      if (!found) throw new BadRequestException('Inventory unit not found.');
      found.status = body.status;
      if (body.warehouseId) found.warehouseId = body.warehouseId;
      return found;
    });
    return { unit };
  }

  async createPurchaseOrder(user: MerchantUser, storeId: string, body: CreatePurchaseOrderDto) {
    this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_MANAGERS);
    const qty = Math.max(1, Math.floor(Number(body.quantity) || 10));
    const po = await this.opsRepo.runTransaction((draft) => {
      const prod = draft.products.find((p) => p.id === body.productId && p.storeId === storeId && p.tenantId === user.tenantId);
      if (!prod) throw new BadRequestException('Product not found.');
      const supplier = draft.suppliers.find((s) => s.id === body.supplierId && s.storeId === storeId && s.tenantId === user.tenantId);
      if (!supplier) throw new BadRequestException('Supplier not found in this store.');
      const warehouse = draft.warehouses.find((w) => w.id === body.warehouseId && w.storeId === storeId && w.tenantId === user.tenantId);
      if (!warehouse) throw new BadRequestException('Warehouse not found in this store.');
      const currentYear = new Date().getUTCFullYear();
      const next: PurchaseOrder = {
        id: makeId(ID_PREFIXES.PO),
        storeId,
        tenantId: user.tenantId,
        poNumber: makeNumericCode(`PO-${currentYear}-`, 1000, 9999),
        supplierId: supplier.id,
        warehouseId: warehouse.id,
        status: 'ordered',
        expectedDate: body.expectedDate || futureIsoDate(supplier.leadTimeDays || COMMERCE_DEFAULTS.DEFAULT_PO_LEAD_DAYS),
        items: [{ productId: prod.id, sku: prod.sku, orderedQty: qty, receivedQty: 0, unitCost: prod.costPrice || Math.round(prod.price * 0.4) }],
        totalCost: roundMoney((prod.costPrice || prod.price * 0.4) * qty),
        createdAt: new Date().toISOString(),
      };
      draft.purchaseOrders.unshift(next);
      return next;
    });
    return { purchaseOrder: po };
  }

  async receivePurchaseOrder(user: MerchantUser, storeId: string, poId: string) {
    this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_MANAGERS);
    const po = await this.opsRepo.runTransaction((draft) => {
      const target = draft.purchaseOrders.find((p) => p.id === poId && p.storeId === storeId && p.tenantId === user.tenantId);
      if (!target) throw new BadRequestException('Purchase order not found.');
      if (target.status === 'received') return target;
      const now = new Date().toISOString();
      for (const item of target.items) {
        const remaining = item.orderedQty - item.receivedQty;
        if (remaining <= 0) continue;
        item.receivedQty = item.orderedQty;
        const prod = draft.products.find((p) => p.id === item.productId && p.storeId === storeId && p.tenantId === user.tenantId);
        if (prod) prod.stock += remaining;
        const ws = draft.warehouseStocks.find((w) => w.warehouseId === target.warehouseId && w.productId === item.productId);
        if (ws) {
          ws.onHand += remaining;
          ws.incoming = Math.max(0, ws.incoming - remaining);
        }
        draft.stockMovements.unshift({
          id: makeId(ID_PREFIXES.MOVEMENT),
          storeId,
          tenantId: user.tenantId,
          productId: item.productId,
          warehouseId: target.warehouseId,
          delta: remaining,
          reason: 'purchase_order',
          referenceId: target.poNumber,
          actor: user.name,
          createdAt: now,
        });
      }
      target.status = 'received';
      return target;
    });
    return { purchaseOrder: po };
  }

  getCustomers(user: MerchantUser, storeId: string, pageRaw?: string, limitRaw?: string) {
    this.auth.assertStoreAccess(user, storeId);
    const allCustomers = this.opsRepo.findCustomersByStore(storeId, user.tenantId);
    const { items: customers, page, limit, total, totalPages } = paginateItems(allCustomers, pageRaw, limitRaw);
    return {
      customers,
      wishlists: this.opsRepo.findWishlistsByStore(storeId),
      supportTickets: this.opsRepo.findSupportTicketsByStore(storeId, user.tenantId),
      pagination: { page, limit, total, totalPages },
    };
  }

  exportCustomerData(user: MerchantUser, storeId: string, customerId: string) {
    this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_MANAGERS);
    const customer = this.opsRepo.findCustomerById(customerId, storeId, user.tenantId);
    if (!customer) throw new BadRequestException('Customer not found.');
    const orders = this.opsRepo.findOrdersForCustomer(storeId, user.tenantId, customer.id, customer.email);
    const tickets = this.opsRepo.findTicketsForCustomer(storeId, user.tenantId, customer.email);
    return {
      exportedAt: new Date().toISOString(),
      dataSubject: customer,
      orders,
      supportTickets: tickets,
    };
  }

  async eraseCustomerPii(user: MerchantUser, storeId: string, customerId: string) {
    this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_ADMINS);
    const erased = await this.opsRepo.runTransaction((draft) => {
      const customer = draft.customers.find((c) => c.id === customerId && c.storeId === storeId && c.tenantId === user.tenantId);
      if (!customer) throw new BadRequestException('Customer not found.');
      const originalEmail = customer.email.toLowerCase();
      const anonToken = `erased-${customer.id}@anonymized.invalid`;

      customer.name = 'Erased Customer';
      customer.email = anonToken;
      customer.phone = '';
      customer.notes = '';
      customer.addresses = [];
      customer.tags = ['gdpr-erased'];

      let anonymizedOrders = 0;
      for (const order of draft.orders) {
        if (
          order.storeId === storeId &&
          order.tenantId === user.tenantId &&
          (order.customerId === customer.id || order.customerEmail.toLowerCase() === originalEmail)
        ) {
          order.customerName = 'Erased Customer';
          order.customerEmail = anonToken;
          order.shippingAddress = { line1: '[REDACTED]', city: '[REDACTED]', region: '', postalCode: '00000', country: order.shippingAddress.country };
          order.notes = '';
          anonymizedOrders += 1;
        }
      }

      draft.auditLogs.unshift({
        id: makeId(ID_PREFIXES.AUDIT),
        tenantId: user.tenantId,
        storeId,
        actor: user.email,
        action: 'privacy.customer_erased',
        resource: customer.id,
        at: new Date().toISOString(),
      });

      return { customerId: customer.id, anonymizedOrders };
    });
    return { ok: true, ...erased };
  }

  async createCustomer(user: MerchantUser, storeId: string, body: CreateCustomerDto) {
    this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_MANAGERS);
    const name = (body.name || '').trim();
    const email = (body.email || '').trim().toLowerCase();
    if (name.length < 2 || !email.includes('@')) {
      throw new BadRequestException('Customer name and valid email are required.');
    }
    const customer = await this.opsRepo.runTransaction((draft) => {
      if (draft.customers.some((c) => c.storeId === storeId && c.email.toLowerCase() === email)) {
        throw new BadRequestException('A customer with this email already exists in this store.');
      }
      const next = {
        id: makeId(ID_PREFIXES.CUSTOMER),
        storeId,
        tenantId: user.tenantId,
        email,
        name,
        phone: (body.phone || '').trim(),
        group: body.group || 'retail',
        tags: ['manual-crm'],
        notes: (body.notes || '').trim(),
        storeCredit: 0,
        loyaltyPoints: 0,
        addresses: [],
        totalSpent: 0,
        orderCount: 0,
        createdAt: new Date().toISOString(),
      };
      draft.customers.unshift(next);
      return next;
    });
    return { customer };
  }

  async updateCustomer(user: MerchantUser, storeId: string, customerId: string, body: UpdateCustomerDto) {
    this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_MANAGERS);
    const customer = await this.opsRepo.runTransaction((draft) => {
      const c = draft.customers.find((x) => x.id === customerId && x.storeId === storeId && x.tenantId === user.tenantId);
      if (!c) throw new BadRequestException('Customer not found.');
      if (body.group) c.group = body.group;
      if (body.notes !== undefined) c.notes = body.notes;
      if (Number.isFinite(body.creditDelta)) c.storeCredit = Math.max(0, roundMoney(c.storeCredit + body.creditDelta!));
      if (Number.isFinite(body.pointsDelta)) c.loyaltyPoints = Math.max(0, c.loyaltyPoints + Math.trunc(body.pointsDelta!));
      return c;
    });
    return { customer };
  }

  async replyTicket(user: MerchantUser, storeId: string, ticketId: string, body: ReplyTicketDto) {
    this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_STAFF);
    const ticket = await this.opsRepo.runTransaction((draft) => {
      const t = draft.supportTickets.find((x) => x.id === ticketId && x.storeId === storeId && x.tenantId === user.tenantId);
      if (!t) throw new BadRequestException('Support ticket not found.');
      if (body.body?.trim()) {
        t.messages.push({
          at: new Date().toISOString(),
          sender: body.internal ? 'internal' : 'agent',
          author: user.name,
          body: body.body.trim(),
        });
      }
      if (body.status) t.status = body.status;
      return t;
    });
    return { ticket };
  }

  getB2bAndSubscriptions(user: MerchantUser, storeId: string) {
    this.auth.assertStoreAccess(user, storeId);
    return this.opsRepo.getB2bAndSubscriptionsSnapshot(storeId, user.tenantId);
  }

  async convertQuoteToOrder(user: MerchantUser, storeId: string, quoteId: string) {
    const store = this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_MANAGERS);
    return this.opsRepo.runTransaction((draft) => {
      const quote = draft.b2bQuotes.find((q) => q.id === quoteId && q.storeId === storeId && q.tenantId === user.tenantId);
      if (!quote) throw new BadRequestException('B2B quote not found.');
      if (quote.status === 'converted') throw new BadRequestException('Quote has already been converted.');
      const company = draft.b2bCompanies.find((c) => c.id === quote.companyId);
      const now = new Date().toISOString();
      const orderNumber = makeNumericCode(ID_PREFIXES.B2B_ORDER_NUMBER, 2000, 9999);

      const order: Order = {
        id: makeId(ID_PREFIXES.ORDER),
        storeId,
        tenantId: user.tenantId,
        orderNumber,
        channel: 'b2b',
        customerName: quote.companyName,
        customerEmail: company?.buyers[0]?.email || 'wholesale@buyer.local',
        currency: store.defaultCurrency,
        exchangeRateToBase: 1,
        status: 'confirmed',
        paymentStatus: 'authorized',
        fulfillmentStatus: 'unfulfilled',
        paymentProvider: 'net_terms',
        items: quote.items.map((i) => ({
          productId: i.productId,
          title: i.title,
          sku: draft.products.find((p) => p.id === i.productId)?.sku || 'B2B-SKU',
          quantity: i.quantity,
          unitPrice: i.unitPrice,
          lineTotal: roundMoney(i.unitPrice * i.quantity),
        })),
        subtotal: quote.subtotal,
        discountTotal: 0,
        giftCardRedeemed: 0,
        shippingTotal: 0,
        shippingMethod: 'Wholesale Freight LTL',
        taxTotal: 0,
        total: quote.subtotal,
        refundedTotal: 0,
        shippingAddress: { ...CONNECTOR_RUNTIME_CONFIG.DEFAULT_SHIPPING_ADDRESSES.US, line1: 'Wholesale Dock' },
        notes: `Converted from ${quote.quoteNumber} (Net-${company?.netTermsDays || CONNECTOR_RUNTIME_CONFIG.DEFAULT_B2B_COMPANY.NET_TERMS_DAYS})`,
        internalComments: [],
        history: [{ at: now, actor: user.name, event: `Converted B2B Quote ${quote.quoteNumber} into ${orderNumber}` }],
        createdAt: now,
        updatedAt: now,
      };
      draft.orders.unshift(order);
      quote.status = 'converted';
      quote.convertedOrderId = order.id;
      if (company) company.creditUsed = roundMoney(company.creditUsed + order.total);
      return { quote, order };
    });
  }

  async updateSubscription(user: MerchantUser, storeId: string, subId: string, body: UpdateSubscriptionDto) {
    this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_MANAGERS);
    const subscription = await this.opsRepo.runTransaction((draft) => {
      const s = draft.subscriptions.find((x) => x.id === subId && x.storeId === storeId && x.tenantId === user.tenantId);
      if (!s) throw new BadRequestException('Subscription not found.');
      s.status = body.status;
      return s;
    });
    return { subscription };
  }
}
