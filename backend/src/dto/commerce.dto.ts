import type { Order, OrderStatus, ReturnRma } from '../../../shared/types';

export interface OrderLineInputDto {
  productId: string;
  quantity: number;
}

export interface CreateManualOrderDto {
  customerName?: string;
  customerEmail?: string;
  items?: OrderLineInputDto[];
  paymentProvider?: Order['paymentProvider'];
  paymentStatus?: Order['paymentStatus'];
  notes?: string;
  currency?: string;
}

export interface UpdateOrderDto {
  status?: OrderStatus;
  trackingNumber?: string;
  carrier?: string;
  internalComment?: string;
}

export interface RefundOrderDto {
  amount?: number;
  reason?: string;
  toStoreCredit?: boolean;
}

export interface CreateReturnDto {
  orderId?: string;
  reason?: string;
  type?: ReturnRma['type'];
  refundAmount?: number;
  restockItems?: boolean;
}

export interface UpdateReturnDto {
  status?: ReturnRma['status'];
}

export interface PosSessionActionDto {
  action: 'open' | 'close';
  sessionId?: string;
  warehouseId?: string;
  openingFloat?: number;
}

export interface CreatePosOrderDto {
  items: OrderLineInputDto[];
  discountPercent?: number;
  paymentMethod: 'pos_cash' | 'pos_card' | 'pos_split' | 'pos_upi';
  cashTendered?: number;
  customerName?: string;
  customerEmail?: string;
  warehouseId?: string;
}
