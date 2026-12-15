import { BadRequestException } from '@nestjs/common';
import crypto from 'node:crypto';
import { APP_IDENTITY, CURRENCY_DEFAULTS } from '../../../../shared/constants';
import type { Order, PaymentGatewayConfig } from '../../../../shared/types';
import { PAYMENT_GATEWAY_CONFIG } from '../../config/backend.config';
import type { GatewaySetupGuide, PaymentSessionInitResult } from '../../dto/payment-gateways.dto';
import { getServerSigningSecret } from '../../core/security/runtime-secret';

export type { GatewaySetupGuide, PaymentSessionInitResult };

/**
 * Generates authentic PhonePe PG v1 X-VERIFY header signature:
 * SHA256(base64Payload + apiEndpoint + saltKey) + "###" + saltIndex
 */
export function generatePhonePeXVerify(
  base64Payload: string,
  apiEndpoint: string,
  saltKey: string,
  saltIndex = '1',
): string {
  const hash = crypto.createHash('sha256').update(`${base64Payload}${apiEndpoint}${saltKey}`).digest('hex');
  return `${hash}###${saltIndex}`;
}

/**
 * Verifies an incoming PhonePe webhook/callback X-VERIFY signature using constant-time comparison.
 */
export function verifyPhonePeXVerify(
  base64Response: string,
  receivedHeader: string,
  saltKey: string,
  saltIndex = '1',
): boolean {
  const expected = generatePhonePeXVerify(base64Response, '', saltKey, saltIndex);
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(receivedHeader || '', 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * Generates a canonical Paytm HMAC-SHA256 transaction checksum over sorted parameters.
 */
export function generatePaytmChecksum(params: Record<string, string | number>, merchantKey: string): string {
  const canonical = Object.keys(params)
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join('|');
  return crypto.createHmac('sha256', merchantKey).update(canonical).digest('hex');
}

/**
 * Official Paytm All-in-One PG v2 checksum for JSON `body` payloads:
 * SHA256(bodyJson + "|" + salt4) + salt4, encrypted with AES-128-CBC
 * using merchantKey (16 bytes) and Paytm's fixed IV "@@@@&&&&####$$$$".
 */
export function generatePaytmBodySignature(bodyJson: string, merchantKey: string): string {
  const salt = crypto.randomBytes(2).toString('hex'); // 4-char alphanumeric salt
  const hash = crypto.createHash('sha256').update(`${bodyJson}|${salt}`).digest('hex');
  const keyBuf = Buffer.from(merchantKey.padEnd(16, '\0').slice(0, 16), 'utf8');
  const ivBuf = Buffer.from('@@@@&&&&####$$$$', 'utf8');
  const cipher = crypto.createCipheriv('aes-128-cbc', keyBuf, ivBuf);
  let encrypted = cipher.update(`${hash}${salt}`, 'utf8', 'base64');
  encrypted += cipher.final('base64');
  return encrypted;
}

export async function verifyPhonePeStatus(
  merchantId: string,
  merchantTransactionId: string,
  saltKey: string,
  saltIndex = '1',
  env = 'UAT',
): Promise<boolean> {
  if (!merchantId || !merchantTransactionId || !saltKey) return false;
  const endpoint = `/pg/v1/status/${encodeURIComponent(merchantId)}/${encodeURIComponent(merchantTransactionId)}`;
  const xVerify = generatePhonePeXVerify('', endpoint, saltKey, saltIndex);
  const baseHost =
    env === 'PROD' ? PAYMENT_GATEWAY_CONFIG.PHONEPE.PROD_BASE_HOST : PAYMENT_GATEWAY_CONFIG.PHONEPE.SANDBOX_BASE_HOST;
  try {
    const res = await fetch(`${baseHost}${endpoint}`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'X-VERIFY': xVerify,
        'X-MERCHANT-ID': merchantId,
      },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { success?: boolean; code?: string };
    return Boolean(data.success && data.code === 'PAYMENT_SUCCESS');
  } catch {
    return false;
  }
}

export function verifyPaytmChecksum(
  params: Record<string, string | number>,
  receivedChecksum: string,
  merchantKey: string,
): boolean {
  const expected = generatePaytmChecksum(params, merchantKey);
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(receivedChecksum || '', 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * Verifies Razorpay Checkout signature: HMAC-SHA256(keySecret, `${orderId}|${paymentId}`).
 */
export function verifyRazorpaySignature(
  razorpayOrderId: string,
  razorpayPaymentId: string,
  receivedSignature: string,
  keySecret: string,
): boolean {
  if (!razorpayOrderId || !razorpayPaymentId || !receivedSignature || !keySecret) return false;
  const expected = crypto
    .createHmac('sha256', keySecret)
    .update(`${razorpayOrderId}|${razorpayPaymentId}`)
    .digest('hex');
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(receivedSignature.trim(), 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function verifyStripePaymentIntent(
  paymentIntentId: string,
  secretKey: string,
): Promise<boolean> {
  if (!paymentIntentId || !secretKey || !/^pi_[a-zA-Z0-9_]+$/.test(paymentIntentId)) return false;
  try {
    const res = await fetch(`https://api.stripe.com/v1/payment_intents/${encodeURIComponent(paymentIntentId)}`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${secretKey}` },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { status?: string };
    return data.status === 'succeeded';
  } catch {
    return false;
  }
}

export async function verifyStripeCheckoutSession(
  sessionId: string,
  secretKey: string,
): Promise<boolean> {
  if (!sessionId || !secretKey || !/^cs_(test|live)_[a-zA-Z0-9_]+$/.test(sessionId)) return false;
  try {
    const res = await fetch(`https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${secretKey}` },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { payment_status?: string; status?: string };
    return data.payment_status === 'paid' || data.status === 'complete';
  } catch {
    return false;
  }
}

export async function verifyPayPalOrder(
  paypalOrderId: string,
  clientId: string,
  clientSecret: string,
): Promise<boolean> {
  if (!paypalOrderId || !clientId || !clientSecret) return false;
  try {
    const auth = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
    const tokenRes = await fetch('https://api-m.paypal.com/v1/oauth2/token', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: 'grant_type=client_credentials',
      signal: AbortSignal.timeout(6000),
    });
    if (!tokenRes.ok) return false;
    const tokenJson = (await tokenRes.json()) as { access_token?: string };
    if (!tokenJson.access_token) return false;

    const orderRes = await fetch(`https://api-m.paypal.com/v2/checkout/orders/${encodeURIComponent(paypalOrderId)}`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${tokenJson.access_token}` },
      signal: AbortSignal.timeout(6000),
    });
    if (!orderRes.ok) return false;
    const orderJson = (await orderRes.json()) as { status?: string };
    if (orderJson.status === 'COMPLETED') return true;
    if (orderJson.status === 'APPROVED') {
      const capRes = await fetch(
        `https://api-m.paypal.com/v2/checkout/orders/${encodeURIComponent(paypalOrderId)}/capture`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${tokenJson.access_token}`,
            'Content-Type': 'application/json',
          },
          signal: AbortSignal.timeout(6000),
        },
      );
      if (!capRes.ok) return false;
      const capJson = (await capRes.json()) as { status?: string };
      return capJson.status === 'COMPLETED';
    }
    return false;
  } catch {
    return false;
  }
}

function getGatewaySecret(key: string, vaultSecrets?: Record<string, string>): string {
  return (vaultSecrets?.[key] && vaultSecrets[key].trim()) || process.env[key] || '';
}

export function checkGatewayEnvConfigured(
  provider: PaymentGatewayConfig['provider'],
  vaultSecrets?: Record<string, string>,
): boolean {
  switch (provider) {
    case 'phonepe':
      return Boolean(getGatewaySecret('PHONEPE_MERCHANT_ID', vaultSecrets) && getGatewaySecret('PHONEPE_SALT_KEY', vaultSecrets));
    case 'paytm':
      return Boolean(getGatewaySecret('PAYTM_MID', vaultSecrets) && getGatewaySecret('PAYTM_MERCHANT_KEY', vaultSecrets));
    case 'razorpay':
      return Boolean(getGatewaySecret('RAZORPAY_KEY_ID', vaultSecrets) && getGatewaySecret('RAZORPAY_KEY_SECRET', vaultSecrets));
    case 'stripe':
      return Boolean(getGatewaySecret('STRIPE_SECRET_KEY', vaultSecrets));
    case 'paypal':
      return Boolean(getGatewaySecret('PAYPAL_CLIENT_ID', vaultSecrets) && getGatewaySecret('PAYPAL_CLIENT_SECRET', vaultSecrets));
    case 'cod':
    case 'bank_transfer':
      return true;
    default:
      return false;
  }
}

export function getGatewaySetupGuide(
  provider: PaymentGatewayConfig['provider'],
  storeSlug: string,
  vaultSecrets?: Record<string, string>,
): GatewaySetupGuide {
  const callbackPath = `${APP_IDENTITY.API_BASE_PATH}/storefront/${storeSlug}/payments/verify`;
  if (provider === 'phonepe') {
    return {
      provider: 'phonepe',
      docsUrl: PAYMENT_GATEWAY_CONFIG.PHONEPE.DOCS_URL,
      callbackPath,
      envStatus: [
        { key: 'PHONEPE_MERCHANT_ID', configured: Boolean(getGatewaySecret('PHONEPE_MERCHANT_ID', vaultSecrets)), description: 'Merchant ID from PhonePe Business Dashboard (e.g. PGTESTPAYUAT or live MID)' },
        { key: 'PHONEPE_SALT_KEY', configured: Boolean(getGatewaySecret('PHONEPE_SALT_KEY', vaultSecrets)), description: 'Secret Salt Key used to sign X-VERIFY SHA-256 headers server-side' },
        { key: 'PHONEPE_SALT_INDEX', configured: Boolean(getGatewaySecret('PHONEPE_SALT_INDEX', vaultSecrets)), description: 'Key index (usually "1")' },
        { key: 'PHONEPE_ENV', configured: Boolean(getGatewaySecret('PHONEPE_ENV', vaultSecrets)), description: 'Set to "UAT" for sandbox or "PROD" for production settlements' },
      ],
      steps: [
        '1. Sign in to PhonePe Business Developer Dashboard and obtain your Merchant ID, Salt Key, and Salt Index.',
        '2. Add PHONEPE_MERCHANT_ID, PHONEPE_SALT_KEY, PHONEPE_SALT_INDEX, and PHONEPE_ENV to your server environment (.env or cloud Secrets).',
        `3. Register ${callbackPath} as your S2S callback URL in PhonePe Dashboard.`,
        '4. Test checkout immediately in Sandbox mode (no credentials required), then switch Mode to Live once server env vars are configured.',
      ],
    };
  }
  if (provider === 'paytm') {
    return {
      provider: 'paytm',
      docsUrl: PAYMENT_GATEWAY_CONFIG.PAYTM.DOCS_URL,
      callbackPath,
      envStatus: [
        { key: 'PAYTM_MID', configured: Boolean(getGatewaySecret('PAYTM_MID', vaultSecrets)), description: 'Paytm Merchant ID (MID) from Paytm for Business -> Developer Settings -> API Keys' },
        { key: 'PAYTM_MERCHANT_KEY', configured: Boolean(getGatewaySecret('PAYTM_MERCHANT_KEY', vaultSecrets)), description: 'Secret Merchant Key for server-side checksum signing & verification' },
        { key: 'PAYTM_WEBSITE', configured: Boolean(getGatewaySecret('PAYTM_WEBSITE', vaultSecrets)), description: 'Use "WEBSTAGING" for test or "DEFAULT" for live production' },
        { key: 'PAYTM_ENV', configured: Boolean(getGatewaySecret('PAYTM_ENV', vaultSecrets)), description: 'Set to "STAGING" or "PROD"' },
      ],
      steps: [
        '1. Open Paytm for Business Dashboard -> Developer Settings -> API Keys.',
        '2. Copy your Merchant ID (MID), Merchant Key, and Website name into your server environment (.env or cloud Secrets).',
        `3. Set the Payment Webhook / Callback URL to ${callbackPath}.`,
        '4. Enable Paytm below in Sandbox mode to test UPI/Wallet checkout immediately, then toggle to Live mode when ready for INR settlements.',
      ],
    };
  }
  if (provider === 'razorpay') {
    return {
      provider: 'razorpay',
      docsUrl: PAYMENT_GATEWAY_CONFIG.RAZORPAY.DOCS_URL,
      callbackPath,
      envStatus: [
        { key: 'RAZORPAY_KEY_ID', configured: Boolean(getGatewaySecret('RAZORPAY_KEY_ID', vaultSecrets)), description: 'Razorpay Key ID (rzp_test_... or rzp_live_...)' },
        { key: 'RAZORPAY_KEY_SECRET', configured: Boolean(getGatewaySecret('RAZORPAY_KEY_SECRET', vaultSecrets)), description: 'Razorpay Key Secret for HMAC signature validation' },
      ],
      steps: [
        '1. Generate API keys in Razorpay Dashboard -> Account & Settings -> API Keys.',
        '2. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET to your server environment.',
        '3. Enable Razorpay below and switch between Sandbox and Live mode.',
      ],
    };
  }
  return {
    provider,
    docsUrl: provider === 'paypal' ? PAYMENT_GATEWAY_CONFIG.PAYPAL.DOCS_URL : PAYMENT_GATEWAY_CONFIG.STRIPE.DOCS_URL,
    callbackPath,
    envStatus:
      provider === 'stripe'
        ? [
            { key: 'STRIPE_SECRET_KEY', configured: Boolean(getGatewaySecret('STRIPE_SECRET_KEY', vaultSecrets)), description: 'Stripe Secret Key (sk_test_... or sk_live_...)' },
            { key: 'STRIPE_WEBHOOK_SECRET', configured: Boolean(getGatewaySecret('STRIPE_WEBHOOK_SECRET', vaultSecrets)), description: 'Stripe Webhook signing secret (whsec_...)' },
          ]
        : provider === 'paypal'
          ? [
              { key: 'PAYPAL_CLIENT_ID', configured: Boolean(getGatewaySecret('PAYPAL_CLIENT_ID', vaultSecrets)), description: 'PayPal REST App Client ID' },
              { key: 'PAYPAL_CLIENT_SECRET', configured: Boolean(getGatewaySecret('PAYPAL_CLIENT_SECRET', vaultSecrets)), description: 'PayPal REST App Secret' },
            ]
          : [],
    steps: [
      '1. Configure the required server environment variables in .env or your cloud Secrets manager.',
      '2. Enable the gateway toggle and choose Sandbox for testing or Live for real settlements.',
    ],
  };
}

export function createPaymentVerificationToken(
  orderId: string,
  merchantTransactionId: string,
  total: number,
): string {
  return crypto
    .createHmac('sha256', getServerSigningSecret())
    .update(`${orderId}:${merchantTransactionId}:${total.toFixed(2)}`)
    .digest('hex')
    .slice(0, PAYMENT_GATEWAY_CONFIG.VERIFICATION_TOKEN_LENGTH);
}

export function verifyPaymentVerificationToken(
  orderId: string,
  merchantTransactionId: string,
  total: number,
  receivedToken: string,
): boolean {
  if (!receivedToken || typeof receivedToken !== 'string') return false;
  const expected = createPaymentVerificationToken(orderId, merchantTransactionId, total);
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(receivedToken, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function buildPaymentInitiationSession(
  order: Order,
  gateway: PaymentGatewayConfig,
  storeName: string,
  appUrl: string,
  storeSlug?: string,
  vaultSecrets?: Record<string, string>,
): Promise<PaymentSessionInitResult> {
  const provider = gateway.provider as 'phonepe' | 'paytm' | 'razorpay' | 'stripe' | 'paypal';
  const amountPaise = Math.round(order.total * 100);
  const merchantTransactionId = `${provider.toUpperCase()}_${order.orderNumber.replace(/[^A-Z0-9]/g, '')}_${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const verificationToken = createPaymentVerificationToken(order.id, merchantTransactionId, order.total);
  const callbackSlug = storeSlug || order.storeId;
  const cleanAppUrl = appUrl.replace(/\/+$/, '');
  const returnBaseUrl = `${cleanAppUrl}/?checkoutReturn=1&store=${encodeURIComponent(callbackSlug)}&orderId=${encodeURIComponent(order.id)}&provider=${encodeURIComponent(provider)}`;

  if (gateway.mode === 'live' && !checkGatewayEnvConfigured(provider, vaultSecrets)) {
    throw new BadRequestException(
      `${gateway.label} is set to Live mode, but merchant credentials are not configured in Vault or server environment.`,
    );
  }

  const safeStorePa =
    storeName.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, PAYMENT_GATEWAY_CONFIG.SAFE_VPA_MAX_LENGTH) ||
    PAYMENT_GATEWAY_CONFIG.SAFE_VPA_FALLBACK;
  const upiVpa =
    provider === 'phonepe'
      ? `${safeStorePa}${PAYMENT_GATEWAY_CONFIG.PHONEPE.UPI_HANDLE_SUFFIX}`
      : `${safeStorePa}${PAYMENT_GATEWAY_CONFIG.PAYTM.UPI_HANDLE_SUFFIX}`;
  const upiIntentUri = `upi://pay?pa=${encodeURIComponent(upiVpa)}&pn=${encodeURIComponent(storeName)}&tr=${encodeURIComponent(merchantTransactionId)}&am=${order.total.toFixed(2)}&cu=${encodeURIComponent(CURRENCY_DEFAULTS.INR_CODE)}`;

  const derivedSandboxKey = crypto
    .createHmac('sha256', getServerSigningSecret())
    .update(`sandbox:${provider}:${order.storeId}`)
    .digest('hex');

  if (provider === 'phonepe') {
    const merchantId = getGatewaySecret('PHONEPE_MERCHANT_ID', vaultSecrets) || PAYMENT_GATEWAY_CONFIG.PHONEPE.DEFAULT_SANDBOX_MID;
    const saltKey = getGatewaySecret('PHONEPE_SALT_KEY', vaultSecrets) || derivedSandboxKey;
    const saltIndex = getGatewaySecret('PHONEPE_SALT_INDEX', vaultSecrets) || PAYMENT_GATEWAY_CONFIG.PHONEPE.DEFAULT_SALT_INDEX;
    const payloadObj = {
      merchantId,
      merchantTransactionId,
      merchantUserId: order.customerId || 'GUEST',
      amount: amountPaise,
      redirectUrl: `${appUrl}/checkout/return?order=${order.orderNumber}`,
      redirectMode: 'POST',
      callbackUrl: `${appUrl}${APP_IDENTITY.API_BASE_PATH}/storefront/${callbackSlug}/payments/verify`,
      paymentInstrument: { type: 'PAY_PAGE' },
    };
    const base64Payload = Buffer.from(JSON.stringify(payloadObj)).toString('base64');
    const xVerify = generatePhonePeXVerify(base64Payload, PAYMENT_GATEWAY_CONFIG.PHONEPE.PAY_ENDPOINT, saltKey, saltIndex);
    const baseHost =
      getGatewaySecret('PHONEPE_ENV', vaultSecrets) === 'PROD'
        ? PAYMENT_GATEWAY_CONFIG.PHONEPE.PROD_BASE_HOST
        : PAYMENT_GATEWAY_CONFIG.PHONEPE.SANDBOX_BASE_HOST;

    let liveCheckoutUrl = `${baseHost}${PAYMENT_GATEWAY_CONFIG.PHONEPE.PAY_ENDPOINT}`;
    if (gateway.mode === 'live') {
      const ppRes = await fetch(`${baseHost}${PAYMENT_GATEWAY_CONFIG.PHONEPE.PAY_ENDPOINT}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-VERIFY': xVerify,
        },
        body: JSON.stringify({ request: base64Payload }),
        signal: AbortSignal.timeout(8000),
      });
      const ppJson = (await ppRes.json().catch(() => ({}))) as {
        success?: boolean;
        message?: string;
        data?: { instrumentResponse?: { redirectInfo?: { url?: string } } };
      };
      const redirect = ppJson?.data?.instrumentResponse?.redirectInfo?.url;
      if (!ppRes.ok || !ppJson?.success || !redirect) {
        throw new BadRequestException(ppJson?.message || 'PhonePe live payment session creation failed.');
      }
      liveCheckoutUrl = redirect;
    }

    return {
      provider: 'phonepe',
      gatewayLabel: gateway.label,
      mode: gateway.mode,
      orderId: order.id,
      orderNumber: order.orderNumber,
      amount: order.total,
      currency: order.currency,
      amountPaise,
      merchantTransactionId,
      upiIntentUri,
      checkoutUrl: liveCheckoutUrl,
      checksumPreview: `${xVerify.slice(0, 18)}…###${saltIndex}`,
      verificationToken,
      instructions:
        gateway.mode === 'live'
          ? 'Redirecting to PhonePe PG v1 hosted checkout.'
          : 'PhonePe Sandbox UPI / Card flow ready. Approve payment below to simulate instant S2S callback verification.',
    };
  }

  if (provider === 'paytm') {
    const mid = getGatewaySecret('PAYTM_MID', vaultSecrets) || PAYMENT_GATEWAY_CONFIG.PAYTM.DEFAULT_SANDBOX_MID;
    const key = getGatewaySecret('PAYTM_MERCHANT_KEY', vaultSecrets) || derivedSandboxKey;
    const website = getGatewaySecret('PAYTM_WEBSITE', vaultSecrets) || PAYMENT_GATEWAY_CONFIG.PAYTM.DEFAULT_SANDBOX_WEBSITE;
    const params = {
      MID: mid,
      ORDER_ID: merchantTransactionId,
      TXN_AMOUNT: order.total.toFixed(2),
      CURRENCY: order.currency,
      WEBSITE: website,
    };
    const checksum = generatePaytmChecksum(params, key);
    const baseHost =
      getGatewaySecret('PAYTM_ENV', vaultSecrets) === 'PROD'
        ? PAYMENT_GATEWAY_CONFIG.PAYTM.PROD_BASE_HOST
        : PAYMENT_GATEWAY_CONFIG.PAYTM.SANDBOX_BASE_HOST;

    let paytmTxnToken: string | undefined;
    if (gateway.mode === 'live') {
      const bodyPayload = {
        requestType: 'Payment',
        mid,
        websiteName: website,
        orderId: merchantTransactionId,
        callbackUrl: `${returnBaseUrl}&txnId=${encodeURIComponent(merchantTransactionId)}`,
        txnAmount: { value: order.total.toFixed(2), currency: order.currency },
        userInfo: { custId: order.customerId || 'GUEST' },
      };
      const bodyJson = JSON.stringify(bodyPayload);
      const bodySignature = generatePaytmBodySignature(bodyJson, key);
      const ptRes = await fetch(
        `${baseHost}${PAYMENT_GATEWAY_CONFIG.PAYTM.INITIATE_TXN_PATH}?mid=${encodeURIComponent(mid)}&orderId=${encodeURIComponent(merchantTransactionId)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            body: bodyPayload,
            head: { signature: bodySignature },
          }),
          signal: AbortSignal.timeout(8000),
        },
      );
      const ptJson = (await ptRes.json().catch(() => ({}))) as {
        body?: { txnToken?: string; resultInfo?: { resultMsg?: string } };
      };
      paytmTxnToken = ptJson?.body?.txnToken;
      if (!ptRes.ok || !paytmTxnToken) {
        throw new BadRequestException(ptJson?.body?.resultInfo?.resultMsg || 'Paytm live transaction initiation failed.');
      }
    }

    return {
      provider: 'paytm',
      gatewayLabel: gateway.label,
      mode: gateway.mode,
      orderId: order.id,
      orderNumber: order.orderNumber,
      amount: order.total,
      currency: order.currency,
      amountPaise,
      merchantTransactionId,
      upiIntentUri,
      paytmTxnToken,
      checkoutUrl: paytmTxnToken
        ? `${baseHost}/theia/api/v1/showPaymentPage?mid=${encodeURIComponent(mid)}&orderId=${encodeURIComponent(merchantTransactionId)}&txnToken=${encodeURIComponent(paytmTxnToken)}`
        : `${baseHost}${PAYMENT_GATEWAY_CONFIG.PAYTM.INITIATE_TXN_PATH}?mid=${mid}&orderId=${merchantTransactionId}`,
      checksumPreview: `${checksum.slice(0, 20)}…`,
      verificationToken,
      instructions:
        gateway.mode === 'live'
          ? 'Redirecting to Paytm All-in-One PG hosted checkout.'
          : 'Paytm Staging UPI / Wallet flow ready. Confirm payment below to verify checksum and mark order Paid.',
    };
  }

  if (provider === 'razorpay' && gateway.mode === 'live') {
    const keyId = getGatewaySecret('RAZORPAY_KEY_ID', vaultSecrets);
    const keySecret = getGatewaySecret('RAZORPAY_KEY_SECRET', vaultSecrets);
    const auth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
    const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: order.currency,
        receipt: order.orderNumber,
        notes: { orderId: order.id, storeId: order.storeId },
      }),
      signal: AbortSignal.timeout(8000),
    });
    const rzpJson = (await rzpRes.json().catch(() => ({}))) as { id?: string; error?: { description?: string } };
    if (!rzpRes.ok || !rzpJson.id) {
      throw new BadRequestException(rzpJson?.error?.description || 'Razorpay live order creation failed.');
    }
    return {
      provider: 'razorpay',
      gatewayLabel: gateway.label,
      mode: gateway.mode,
      orderId: order.id,
      orderNumber: order.orderNumber,
      amount: order.total,
      currency: order.currency,
      amountPaise,
      merchantTransactionId,
      razorpayOrderId: rzpJson.id,
      razorpayKeyId: keyId,
      verificationToken,
      instructions: 'Opening Razorpay Checkout.',
    };
  }

  if (provider === 'stripe' && gateway.mode === 'live') {
    const secretKey = getGatewaySecret('STRIPE_SECRET_KEY', vaultSecrets);
    const form = new URLSearchParams();
    form.set('mode', 'payment');
    form.set('success_url', `${returnBaseUrl}&session_id={CHECKOUT_SESSION_ID}`);
    form.set('cancel_url', `${cleanAppUrl}/?store=${encodeURIComponent(callbackSlug)}`);
    form.set('customer_email', order.customerEmail);
    form.set('line_items[0][price_data][currency]', order.currency.toLowerCase());
    form.set('line_items[0][price_data][unit_amount]', String(amountPaise));
    form.set('line_items[0][price_data][product_data][name]', `${storeName} — Order ${order.orderNumber}`);
    form.set('line_items[0][quantity]', '1');
    form.set('metadata[orderId]', order.id);

    const stRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secretKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: form.toString(),
      signal: AbortSignal.timeout(8000),
    });
    const stJson = (await stRes.json().catch(() => ({}))) as {
      id?: string;
      url?: string;
      error?: { message?: string };
    };
    if (!stRes.ok || !stJson.id || !stJson.url) {
      throw new BadRequestException(stJson?.error?.message || 'Stripe Checkout session creation failed.');
    }
    return {
      provider: 'stripe',
      gatewayLabel: gateway.label,
      mode: gateway.mode,
      orderId: order.id,
      orderNumber: order.orderNumber,
      amount: order.total,
      currency: order.currency,
      amountPaise,
      merchantTransactionId,
      stripeSessionId: stJson.id,
      checkoutUrl: stJson.url,
      verificationToken,
      instructions: 'Redirecting to Stripe Checkout.',
    };
  }

  if (provider === 'paypal' && gateway.mode === 'live') {
    const clientId = getGatewaySecret('PAYPAL_CLIENT_ID', vaultSecrets);
    const clientSecret = getGatewaySecret('PAYPAL_CLIENT_SECRET', vaultSecrets);
    const auth = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
    const tokRes = await fetch('https://api-m.paypal.com/v1/oauth2/token', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: 'grant_type=client_credentials',
      signal: AbortSignal.timeout(8000),
    });
    const tokJson = (await tokRes.json().catch(() => ({}))) as { access_token?: string };
    if (!tokRes.ok || !tokJson.access_token) {
      throw new BadRequestException('PayPal OAuth authentication failed.');
    }
    const ppOrderRes = await fetch('https://api-m.paypal.com/v2/checkout/orders', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokJson.access_token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        intent: 'CAPTURE',
        purchase_units: [
          {
            reference_id: order.orderNumber,
            amount: { currency_code: order.currency, value: order.total.toFixed(2) },
          },
        ],
        application_context: {
          return_url: returnBaseUrl,
          cancel_url: `${cleanAppUrl}/?store=${encodeURIComponent(callbackSlug)}`,
        },
      }),
      signal: AbortSignal.timeout(8000),
    });
    const ppOrderJson = (await ppOrderRes.json().catch(() => ({}))) as {
      id?: string;
      links?: Array<{ rel?: string; href?: string }>;
    };
    const approveHref = ppOrderJson.links?.find((l) => l.rel === 'approve')?.href;
    if (!ppOrderRes.ok || !ppOrderJson.id || !approveHref) {
      throw new BadRequestException('PayPal live order creation failed.');
    }
    return {
      provider: 'paypal',
      gatewayLabel: gateway.label,
      mode: gateway.mode,
      orderId: order.id,
      orderNumber: order.orderNumber,
      amount: order.total,
      currency: order.currency,
      amountPaise,
      merchantTransactionId,
      paypalOrderId: ppOrderJson.id,
      checkoutUrl: approveHref,
      verificationToken,
      instructions: 'Redirecting to PayPal Checkout.',
    };
  }

  return {
    provider,
    gatewayLabel: gateway.label,
    mode: gateway.mode,
    orderId: order.id,
    orderNumber: order.orderNumber,
    amount: order.total,
    currency: order.currency,
    amountPaise,
    merchantTransactionId,
    upiIntentUri,
    verificationToken,
    instructions: `${gateway.label} sandbox session initialized.`,
  };
}
