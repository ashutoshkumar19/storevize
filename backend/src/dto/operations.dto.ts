import type { SubscriptionPlanRecord, SupportTicket } from '../../../shared/types';

export interface AdjustStockDto {
  productId: string;
  variantId?: string;
  warehouseId: string;
  delta: number;
  reason?: 'restock' | 'adjustment' | 'transfer';
  targetWarehouseId?: string;
}

export interface RegisterInventoryUnitDto {
  productId: string;
  variantId?: string;
  warehouseId: string;
  serialOrVin: string;
  batchOrIsbn?: string;
  expiryOrWarrantyEnd?: string;
  metadata?: Record<string, string>;
}

export interface UpdateInventoryUnitDto {
  status: 'available' | 'reserved' | 'sold' | 'service' | 'damaged';
  warehouseId?: string;
}

export interface CreatePurchaseOrderDto {
  supplierId: string;
  warehouseId: string;
  productId: string;
  quantity: number;
  expectedDate?: string;
}

export interface CreateCustomerDto {
  name?: string;
  email?: string;
  phone?: string;
  group?: 'retail' | 'vip' | 'wholesale';
  notes?: string;
}

export interface UpdateCustomerDto {
  group?: 'retail' | 'vip' | 'wholesale';
  notes?: string;
  creditDelta?: number;
  pointsDelta?: number;
}

export interface ReplyTicketDto {
  body?: string;
  internal?: boolean;
  status?: SupportTicket['status'];
}

export interface UpdateSubscriptionDto {
  status: SubscriptionPlanRecord['status'];
}
