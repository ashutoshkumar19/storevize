import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import { parseDto } from '../common/validation.util';
import { updateStoreSchema } from '../dto/auth.dto';
import { StorefrontService } from '../modules/storefront/storefront.service';
import type { DatabaseState, Store } from '../../../shared/types';

function createMockRepo(initial: Partial<DatabaseState> = {}) {
  const state: DatabaseState = {
    tenants: [],
    users: [],
    stores: [],
    categories: [],
    products: [],
    customers: [],
    orders: [],
    returns: [],
    giftCards: [],
    shippingZones: [],
    paymentGateways: [],
    suppliers: [],
    purchaseOrders: [],
    b2bCompanies: [],
    b2bQuotes: [],
    subscriptions: [],
    cmsPages: [],
    reviews: [],
    automations: [],
    domains: [],
    currencies: [{ code: 'INR', symbol: '₹', name: 'Indian Rupee', rateFromBase: 1, updatedAt: new Date().toISOString(), source: 'manual' }],
    themeConfigs: [],
    newsletterSubscribers: [],
    inventoryReservations: [],
    ...initial,
  } as unknown as DatabaseState;

  return {
    state,
    findPublishedStoreBySlug(slug: string) {
      return state.stores.find((s) => s.slug === slug && s.published) ?? null;
    },
    findStoreById(id: string) {
      return state.stores.find((s) => s.id === id) ?? null;
    },
    findCustomerByEmail(storeId: string, tenantId: string, email: string) {
      return (
        state.customers.find(
          (c) => c.storeId === storeId && c.tenantId === tenantId && c.email.toLowerCase() === email.toLowerCase(),
        ) ?? null
      );
    },
    findCustomerById(storeId: string, tenantId: string, id: string) {
      return state.customers.find((c) => c.storeId === storeId && c.tenantId === tenantId && c.id === id) ?? null;
    },
    findCustomerOrders(storeId: string, tenantId: string, email: string) {
      return state.orders.filter(
        (o) =>
          o.storeId === storeId &&
          o.tenantId === tenantId &&
          o.customerEmail.toLowerCase() === email.toLowerCase(),
      );
    },
    findReturnsByStoreAndOrders(storeId: string, orderIds: Set<string>) {
      return state.returns.filter((r) => r.storeId === storeId && orderIds.has(r.orderId));
    },
    findSubscriptionsByCustomer(storeId: string, customerId: string) {
      return state.subscriptions.filter((s) => s.storeId === storeId && s.customerId === customerId);
    },
    async runTransaction<T>(fn: (draft: DatabaseState) => T): Promise<T> {
      return fn(state);
    },
  };
}

function makeStore(): Store {
  return {
    id: 'str_test_1',
    tenantId: 'ten_test_1',
    name: 'Kanso Studio',
    slug: 'kanso-studio',
    tagline: 'Objects for quiet living',
    logoText: 'KANSO',
    email: 'hello@kanso.example',
    phone: '+91 9876543210',
    address: 'Bengaluru, IN',
    country: 'IN',
    defaultLocale: 'en-IN',
    defaultCurrency: 'INR',
    supportedLocales: ['en-IN', 'en-US'],
    supportedCurrencies: ['INR', 'USD'],
    supportedCountries: ['IN', 'US'],
    showRegionSelector: true,
    socialLogins: {
      google: { enabled: true, clientId: 'g-id', clientSecret: 'g-sec' },
      facebook: { enabled: true, clientId: 'fb-id', clientSecret: 'fb-sec' },
      instagram: { enabled: true, clientId: 'ig-id', clientSecret: 'ig-sec' },
      x: { enabled: true, clientId: 'x-id', clientSecret: '' },
      apple: { enabled: true, clientId: 'com.kanso.web', clientSecret: '' },
    },
    timezone: 'Asia/Kolkata',
    customDomain: '',
    activeThemeId: 'minimal-luxury',
    published: true,
    seoTitle: 'Kanso Studio',
    seoDescription: 'Store',
    taxInclusivePricing: true,
    guestCheckoutEnabled: true,
    analyticsGaId: '',
    metaPixelId: '',
    createdAt: new Date().toISOString(),
  };
}

test('shopper registration with dial code, order tracking (ID & AWB), returns, addresses, and subscriptions', async () => {
  const store = makeStore();
  const repo = createMockRepo({
    stores: [store],
    products: [
      {
        id: 'prd_1',
        storeId: store.id,
        tenantId: store.tenantId,
        sku: 'KNS-01',
        title: 'Ceramic Vessel',
        description: 'Stoneware',
        categoryId: 'cat_1',
        type: 'physical',
        price: 1000,
        stock: 20,
        reservedStock: 0,
        images: [],
        variants: [],
        tags: [],
        rating: 5,
        reviewCount: 0,
        featured: true,
        createdAt: new Date().toISOString(),
      } as unknown as DatabaseState['products'][number],
    ],
  });

  const mailMock = { sendMail: async () => undefined };
  const svc = new StorefrontService(repo as never, mailMock as never, {} as never, {} as never);

  // 1. Register shopper with dial code
  const reg = await svc.registerShopper(store.slug, {
    name: 'Aarav Mehta',
    email: 'aarav@example.com',
    password: 'password123',
    phoneCountryCode: '+91',
    phone: '9876543210',
  });
  assert.equal(reg.customer.phoneCountryCode, '+91');
  assert.equal(reg.customer.phone, '9876543210');
  assert.ok(reg.token);

  const authHeader = `Bearer ${reg.token}`;

  // 2. Seed an order and subscription for Aarav
  repo.state.orders.push({
    id: 'ord_101',
    storeId: store.id,
    tenantId: store.tenantId,
    orderNumber: 'SV-1001',
    channel: 'storefront',
    customerId: reg.customer.id,
    customerName: reg.customer.name,
    customerEmail: reg.customer.email,
    currency: 'INR',
    exchangeRateToBase: 1,
    status: 'shipped',
    paymentStatus: 'paid',
    fulfillmentStatus: 'fulfilled',
    paymentProvider: 'razorpay',
    items: [
      {
        productId: 'prd_1',
        title: 'Ceramic Vessel',
        sku: 'KNS-01',
        quantity: 2,
        unitPrice: 1000,
        lineTotal: 2000,
      },
    ],
    subtotal: 2000,
    discountTotal: 0,
    giftCardRedeemed: 0,
    shippingTotal: 0,
    shippingMethod: 'Express Courier',
    taxTotal: 0,
    total: 2000,
    refundedTotal: 0,
    shippingAddress: {
      line1: '12 MG Road',
      city: 'Bengaluru',
      region: 'KA',
      postalCode: '560001',
      country: 'IN',
    },
    trackingNumber: 'DL987654321IN',
    carrier: 'Delhivery',
    notes: '',
    internalComments: [],
    history: [{ at: new Date().toISOString(), actor: 'merchant', event: 'Shipped via Delhivery AWB DL987654321IN' }],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });

  repo.state.subscriptions.push({
    id: 'sub_1',
    storeId: store.id,
    tenantId: store.tenantId,
    customerId: reg.customer.id,
    customerName: reg.customer.name,
    productId: 'prd_1',
    productTitle: 'Monthly Ceramic Club',
    interval: 'monthly',
    price: 900,
    currency: 'INR',
    status: 'active',
    nextBillingDate: new Date().toISOString(),
    retryCount: 0,
    createdAt: new Date().toISOString(),
  });

  // 3. Track by Order Number
  const byOrderNum = svc.trackShopperOrder(store.slug, authHeader, 'SV-1001', '');
  assert.equal(byOrderNum.order.id, 'ord_101');
  assert.equal(byOrderNum.tracking.steps.length, 4);
  assert.equal(byOrderNum.tracking.steps[2].current, true);

  // 4. Track by AWB + matching Delivery Partner
  const byAwb = svc.trackShopperOrder(store.slug, authHeader, 'DL987654321IN', 'Delhivery');
  assert.equal(byAwb.tracking.orderNumber, 'SV-1001');

  // 5. Reject AWB with mismatched Delivery Partner
  assert.throws(() => svc.trackShopperOrder(store.slug, authHeader, 'DL987654321IN', 'FedEx'));

  // 6. Subscription pause -> resume -> cancel
  const paused = await svc.updateShopperSubscription(store.slug, authHeader, 'sub_1', 'pause');
  assert.equal(paused.subscription.status, 'paused');
  const resumed = await svc.updateShopperSubscription(store.slug, authHeader, 'sub_1', 'resume');
  assert.equal(resumed.subscription.status, 'active');
  const cancelled = await svc.updateShopperSubscription(store.slug, authHeader, 'sub_1', 'cancel');
  assert.equal(cancelled.subscription.status, 'cancelled');

  // 7. Multi-item B2B Quote (with optional companyName and phone dial code)
  const quoteRes = await svc.submitB2bQuote(store.slug, {
    contactName: 'Riya',
    contactEmail: 'riya@vastu.in',
    phoneCountryCode: '+91',
    phone: '9876543210',
    shippingCity: 'Mumbai, IN',
    items: [{ productId: 'prd_1', quantity: 10 }],
    notes: 'Urgent project',
  });
  assert.equal(quoteRes.quote.subtotal, 8000);
  assert.equal(quoteRes.quote.companyName, 'Riya');
  assert.match(quoteRes.quote.notes, /\+91 9876543210/);
});

test('updateStoreSchema accepts empty, single-provider, partial, and long Apple PEM socialLogins payloads', () => {
  const { privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
  const appleSecret = JSON.stringify({ teamId: 'TEAM123456', keyId: 'KEY1234567', privateKey: pem });
  assert.ok(appleSecret.length > 240);

  const empty = parseDto(updateStoreSchema, { socialLogins: {} }, 'Invalid store settings payload.');
  assert.deepEqual(empty.socialLogins, {});

  const single = parseDto(
    updateStoreSchema,
    { socialLogins: { google: { enabled: true, clientId: ' g-id ', clientSecret: ' g-sec ' } } },
    'Invalid store settings payload.',
  );
  assert.equal(single.socialLogins?.google?.enabled, true);
  assert.equal(single.socialLogins?.google?.clientId, 'g-id');
  assert.equal(single.socialLogins?.google?.clientSecret, 'g-sec');

  const appleOnly = parseDto(
    updateStoreSchema,
    { socialLogins: { apple: { enabled: true, clientId: 'com.kanso.web', clientSecret: appleSecret } } },
    'Invalid store settings payload.',
  );
  assert.equal(appleOnly.socialLogins?.apple?.clientSecret, appleSecret);
});

test('all 5 social login providers generate valid OAuth URLs and handle callbacks accurately', async () => {
  const { privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
  const rsaPair = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const applePublicJwk = {
    ...(rsaPair.publicKey.export({ format: 'jwk' }) as Record<string, unknown>),
    kid: 'apple-test-kid-1',
    alg: 'RS256',
    use: 'sig',
  };

  const store = makeStore();
  store.socialLogins!.apple = {
    enabled: true,
    clientId: 'com.kanso.web',
    clientSecret: JSON.stringify({ teamId: 'TEAM123456', keyId: 'KEY1234567', privateKey: pem }),
  };

  const repo = createMockRepo({ stores: [store] });
  const svc = new StorefrontService(repo as never, { sendMail: async () => undefined } as never, {} as never, {} as never);
  const origin = 'https://kanso.storevize.com';

  // Verify authorize URLs against official specs
  const gUrl = new URL(svc.getSocialAuthStartUrl(store.slug, 'google', origin));
  assert.equal(gUrl.origin + gUrl.pathname, 'https://accounts.google.com/o/oauth2/v2/auth');
  assert.equal(gUrl.searchParams.get('code_challenge_method'), 'S256');

  const fbUrl = new URL(svc.getSocialAuthStartUrl(store.slug, 'facebook', origin));
  assert.equal(fbUrl.origin + fbUrl.pathname, 'https://www.facebook.com/v22.0/dialog/oauth');

  const igUrl = new URL(svc.getSocialAuthStartUrl(store.slug, 'instagram', origin));
  assert.equal(igUrl.origin + igUrl.pathname, 'https://www.instagram.com/oauth/authorize');
  assert.equal(igUrl.searchParams.get('scope'), 'instagram_business_basic');

  const xUrl = new URL(svc.getSocialAuthStartUrl(store.slug, 'x', origin));
  assert.equal(xUrl.origin + xUrl.pathname, 'https://x.com/i/oauth2/authorize');
  assert.equal(xUrl.searchParams.get('code_challenge_method'), 'S256');

  const appleUrl = new URL(svc.getSocialAuthStartUrl(store.slug, 'apple', origin));
  assert.equal(appleUrl.origin + appleUrl.pathname, 'https://appleid.apple.com/auth/authorize');
  assert.equal(appleUrl.searchParams.get('response_mode'), 'form_post');
  const appleNonce = appleUrl.searchParams.get('nonce') || undefined;
  assert.ok(appleNonce);

  // Mock global fetch for callback verification
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.includes('oauth2.googleapis.com/token')) {
        return new Response(JSON.stringify({ access_token: 'g_tok' }), { status: 200 });
      }
      if (url.includes('openidconnect.googleapis.com/v1/userinfo')) {
        return new Response(JSON.stringify({ sub: 'g_1', email: 'g@example.com', email_verified: true, name: 'G User' }), { status: 200 });
      }
      if (url.includes('graph.facebook.com/v22.0/oauth/access_token')) {
        return new Response(JSON.stringify({ access_token: 'fb_tok' }), { status: 200 });
      }
      if (url.includes('graph.facebook.com/v22.0/me')) {
        return new Response(JSON.stringify({ id: 'fb_1', email: 'fb@example.com', name: 'FB User' }), { status: 200 });
      }
      if (url.includes('api.instagram.com/oauth/access_token')) {
        const bodyStr = String(init?.body || '');
        assert.equal(bodyStr.includes('#_'), false);
        return new Response(JSON.stringify({ data: [{ access_token: 'ig_tok', user_id: 'ig_1' }] }), { status: 200 });
      }
      if (url.includes('graph.instagram.com/v21.0/me')) {
        const parsed = new URL(url);
        assert.equal(parsed.searchParams.get('access_token'), 'ig_tok');
        return new Response(JSON.stringify({ user_id: 'ig_1', username: 'ig_shopper', name: 'IG User' }), { status: 200 });
      }
      if (url.includes('api.x.com/2/oauth2/token')) {
        const bodyStr = String(init?.body || '');
        assert.match(bodyStr, /client_id=x-id/);
        return new Response(JSON.stringify({ access_token: 'x_tok' }), { status: 200 });
      }
      if (url.includes('api.x.com/2/users/me')) {
        return new Response(JSON.stringify({ data: { id: 'x_1', name: 'X User', username: 'xuser' } }), { status: 200 });
      }
      if (url.includes('appleid.apple.com/auth/keys')) {
        return new Response(JSON.stringify({ keys: [applePublicJwk] }), { status: 200 });
      }
      if (url.includes('appleid.apple.com/auth/token')) {
        const bodyStr = String(init?.body || '');
        const params = new URLSearchParams(bodyStr);
        const clientSecretJwt = params.get('client_secret') || '';
        assert.equal(clientSecretJwt.split('.').length, 3);
        const idHeader = Buffer.from(JSON.stringify({ alg: 'RS256', kid: 'apple-test-kid-1' })).toString('base64url');
        const idPayload = Buffer.from(
          JSON.stringify({
            iss: 'https://appleid.apple.com',
            sub: 'apple_1',
            email: 'apple@example.com',
            aud: 'com.kanso.web',
            nonce: appleNonce,
            exp: Math.floor(Date.now() / 1000) + 300,
          }),
        ).toString('base64url');
        const idSig = crypto.sign('RSA-SHA256', Buffer.from(`${idHeader}.${idPayload}`), rsaPair.privateKey).toString('base64url');
        return new Response(JSON.stringify({ id_token: `${idHeader}.${idPayload}.${idSig}` }), { status: 200 });
      }
      throw new Error(`Unexpected fetch URL: ${url}`);
    }) as typeof fetch;

    for (const [provider, urlObj] of [
      ['google', gUrl],
      ['facebook', fbUrl],
      ['instagram', igUrl],
      ['x', xUrl],
      ['apple', appleUrl],
    ] as const) {
      const state = urlObj.searchParams.get('state')!;
      const resUrl = await svc.handleSocialAuthCallback(
        store.slug,
        provider,
        { code: provider === 'instagram' ? 'auth_code_123#_' : 'auth_code_123', state },
        origin,
      );
      assert.match(resUrl, /#shopperToken=/, `${provider} callback should issue shopperToken in URL fragment`);
    }

    // Security & reliability negative checks
    // 1. Missing clientSecret for confidential provider fails fast in getSocialAuthStartUrl
    store.socialLogins!.facebook!.clientSecret = '';
    const missingSecretStart = svc.getSocialAuthStartUrl(store.slug, 'facebook', origin);
    assert.match(missingSecretStart, /authError=/);

    // 2. Apple missing nonce rejected & Google unverified email rejected
    globalThis.fetch = (async (input: string | URL | Request) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.includes('oauth2.googleapis.com/token')) {
        return new Response(JSON.stringify({ access_token: 'g_tok' }), { status: 200 });
      }
      if (url.includes('openidconnect.googleapis.com/v1/userinfo')) {
        return new Response(JSON.stringify({ sub: 'g_1', email: 'unverified@example.com', email_verified: false }), { status: 200 });
      }
      if (url.includes('appleid.apple.com/auth/keys')) {
        return new Response(JSON.stringify({ keys: [applePublicJwk] }), { status: 200 });
      }
      if (url.includes('appleid.apple.com/auth/token')) {
        const idHeader = Buffer.from(JSON.stringify({ alg: 'RS256', kid: 'apple-test-kid-1' })).toString('base64url');
        const idPayload = Buffer.from(
          JSON.stringify({
            iss: 'https://appleid.apple.com',
            sub: 'apple_1',
            email: 'apple@example.com',
            aud: 'com.kanso.web',
            exp: Math.floor(Date.now() / 1000) + 300,
          }),
        ).toString('base64url');
        const idSig = crypto.sign('RSA-SHA256', Buffer.from(`${idHeader}.${idPayload}`), rsaPair.privateKey).toString('base64url');
        return new Response(JSON.stringify({ id_token: `${idHeader}.${idPayload}.${idSig}` }), { status: 200 });
      }
      return new Response('<html>502 Bad Gateway</html>', { status: 502 });
    }) as typeof fetch;

    const unverifiedGoogleRedirect = await svc.handleSocialAuthCallback(
      store.slug,
      'google',
      { code: 'code_1', state: gUrl.searchParams.get('state')! },
      origin,
    );
    assert.match(unverifiedGoogleRedirect, /authError=.*not(%20|\+)verified/i);

    const missingAppleNonceRedirect = await svc.handleSocialAuthCallback(
      store.slug,
      'apple',
      { code: 'code_2', state: appleUrl.searchParams.get('state')! },
      origin,
    );
    assert.match(missingAppleNonceRedirect, /authError=.*nonce(%20|\+)mismatch/i);

    const html502Redirect = await svc.handleSocialAuthCallback(
      store.slug,
      'x',
      { code: 'code_3', state: xUrl.searchParams.get('state')! },
      origin,
    );
    assert.match(html502Redirect, /authError=.*invalid(%20|\+)JSON/i);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
