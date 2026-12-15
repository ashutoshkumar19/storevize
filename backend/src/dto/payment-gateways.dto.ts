import type { PaymentGatewayConfig } from '../../../shared/types';

export interface GatewayEnvStatusItem {
  key: string;
  configured: boolean;
  description: string;
}

export interface GatewaySetupGuide {
  provider: PaymentGatewayConfig['provider'];
  docsUrl: string;
  callbackPath: string;
  envStatus: GatewayEnvStatusItem[];
  steps: string[];
}

export interface PaymentSessionInitResult {
  provider: 'phonepe' | 'paytm' | 'razorpay' | 'stripe' | 'paypal';
  gatewayLabel: string;
  mode: 'sandbox' | 'live';
  orderId: string;
  orderNumber: string;
  amount: number;
  currency: string;
  amountPaise: number;
  merchantTransactionId: string;
  upiIntentUri?: string;
  checkoutUrl?: string;
  checksumPreview?: string;
  verificationToken: string;
  instructions: string;
  razorpayOrderId?: string;
  razorpayKeyId?: string;
  stripeSessionId?: string;
  paypalOrderId?: string;
  paytmTxnToken?: string;
}
