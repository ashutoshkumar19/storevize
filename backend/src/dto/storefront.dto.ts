import { z } from 'zod';
import { CURRENCY_DEFAULTS } from '../../../shared/constants';

export const checkoutSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.string().min(1).max(80),
        variantId: z.string().max(80).optional(),
        quantity: z.number().int().min(1).max(1000),
        selectedOptions: z
          .record(z.string(), z.union([z.string().max(200), z.array(z.string().max(200)).max(20)]))
          .optional(),
      }),
    )
    .min(1)
    .max(100),
  customerName: z.string().min(2).max(120),
  customerEmail: z.string().email().max(160),
  shippingAddress: z.object({
    line1: z.string().min(2).max(180),
    city: z.string().min(2).max(80),
    region: z.string().max(40).default(''),
    postalCode: z.string().min(2).max(20),
    country: z.string().min(2).max(3).default(CURRENCY_DEFAULTS.DEFAULT_COUNTRY),
  }),
  shippingMethodId: z.string().max(80).optional(),
  paymentProvider: z.enum(['phonepe', 'paytm', 'razorpay', 'stripe', 'paypal', 'cod', 'bank_transfer']).default('cod'),
  couponCode: z.string().max(64).optional(),
  giftCardCode: z.string().max(64).optional(),
  currencyCode: z.string().max(5).optional(),
  notes: z.string().max(400).optional(),
});

export type CheckoutDto = z.infer<typeof checkoutSchema>;

export interface QuoteCheckoutItemDto {
  productId: string;
  variantId?: string;
  quantity: number;
  selectedOptions?: Record<string, string | string[]>;
}

export interface QuoteCheckoutDto {
  items: QuoteCheckoutItemDto[];
  country?: string;
  region?: string;
  shippingMethodId?: string;
  couponCode?: string;
  giftCardCode?: string;
  currencyCode?: string;
}

export interface InitiatePaymentDto {
  orderId?: string;
}

export interface VerifyPaymentDto {
  orderId?: string;
  transactionId?: string;
  verificationToken?: string;
  upiId?: string;
  methodLabel?: string;
  xVerifyHeader?: string;
  responseBase64?: string;
  paytmChecksum?: string;
  paytmPayload?: string | Record<string, string | number>;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  razorpaySignature?: string;
  stripePaymentIntentId?: string;
  stripeSessionId?: string;
  paypalOrderId?: string;
}

export interface CreateReviewDto {
  productId: string;
  authorName: string;
  rating: number;
  comment: string;
}

export interface SubmitB2bQuoteItemDto {
  productId: string;
  quantity: number;
}

export interface SubmitB2bQuoteDto {
  companyName?: string;
  contactName?: string;
  contactEmail?: string;
  phoneCountryCode?: string;
  phone?: string;
  taxId?: string;
  paymentTerms?: string;
  targetDeliveryDate?: string;
  shippingCity?: string;
  productId?: string;
  quantity?: number;
  items?: SubmitB2bQuoteItemDto[];
  notes?: string;
}
