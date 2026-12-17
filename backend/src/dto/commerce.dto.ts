import type { Order, OrderStatus, ReturnRma } from '../../../shared/types';

export interface OrderLineInputDto {
  productId: string;
  variantId?: string;
  quantity: number;
  selectedOptions?: Record<string, string | string[]>;
  serialNumbers?: string[];
  notes?: string;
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
  countedCash?: number;
}

export interface CreatePosOrderDto {
  items: OrderLineInputDto[];
  discountPercent?: number;
  paymentMethod: 'pos_cash' | 'pos_card' | 'pos_split' | 'pos_upi';
  cashTendered?: number;
  depositAmount?: number;
  customerId?: string;
  customerName?: string;
  customerEmail?: string;
  warehouseId?: string;
  notes?: string;
  context?: Record<string, string>;
}

export interface HoldPosCartDto {
  label?: string;
  warehouseId?: string;
  customerId?: string;
  customerName?: string;
  customerEmail?: string;
  discountPercent?: number;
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
}

export interface PosExchangeDto {
  originalOrderId: string;
  returnItems: { productId: string; variantId?: string; quantity: number }[];
  replacementItems?: OrderLineInputDto[];
  paymentMethod?: 'pos_cash' | 'pos_card' | 'pos_upi';
  warehouseId?: string;
  reason?: string;
}

export interface CreatePosServiceOrderDto {
  customerId?: string;
  customerName: string;
  customerPhone?: string;
  kind: 'service_bay' | 'alteration' | 'custom_commission' | 'assembly_delivery';
  scheduledAt?: string;
  assignee?: string;
  intakeDetails?: Record<string, string>;
  items?: { productId?: string; title: string; quantity: number; unitPrice: number }[];
  depositPaid?: number;
}

export interface UpdatePosServiceOrderDto {
  status: 'intake' | 'in_progress' | 'ready' | 'completed' | 'cancelled';
  assignee?: string;
}
