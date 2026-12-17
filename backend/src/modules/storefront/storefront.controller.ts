import { Body, Controller, Get, Headers, Inject, Param, Patch, Post, Put, Query, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { HTTP_HEADERS } from '../../../../shared/constants';
import { CACHE_CONFIG } from '../../config/backend.config';
import type {
  CreateReviewDto,
  InitiatePaymentDto,
  QuoteCheckoutDto,
  SubmitB2bQuoteDto,
  VerifyPaymentDto,
} from '../../dto/storefront.dto';
import { StorefrontService } from './storefront.service';

@Controller('storefront')
export class StorefrontController {
  constructor(@Inject(StorefrontService) private readonly storefrontService: StorefrontService) {}

  @Get()
  listPublicStores(
    @Headers('if-none-match') ifNoneMatch: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = this.storefrontService.listPublicStores(ifNoneMatch);
    res.setHeader('ETag', result.etag);
    res.setHeader('Cache-Control', CACHE_CONFIG.STOREFRONT_CACHE_CONTROL);
    res.setHeader(HTTP_HEADERS.CACHE_STATUS, result.cacheStatus);
    if (result.notModified) {
      res.status(304).end();
      return;
    }
    if (result.serializedBuf) {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Length', String(result.serializedBuf.length));
      res.end(result.serializedBuf);
      return;
    }
    return result.payload;
  }

  @Get('resolve-host')
  resolveHost(
    @Query('host') hostQuery: string | undefined,
    @Headers('x-forwarded-host') forwardedHost: string | undefined,
    @Headers('host') hostHeader: string | undefined,
  ) {
    return this.storefrontService.resolveHost(hostQuery || forwardedHost || hostHeader);
  }

  @Get('tls-ask')
  tlsAsk(@Query('domain') domain: string | undefined, @Res() res: Response) {
    const result = this.storefrontService.resolveHost(domain);
    if (result.resolved) {
      res.status(200).json({ allow: true, storeSlug: result.storeSlug });
      return;
    }
    res.status(403).json({ allow: false });
  }

  @Get(':slug')
  async getStorefront(
    @Param('slug') slug: string,
    @Query('locale') locale: string | undefined,
    @Headers('if-none-match') ifNoneMatch: string | undefined,
    @Headers('authorization') authHeader: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.storefrontService.getStorefront(slug, locale, ifNoneMatch, authHeader);
    if (result.isDraftPreview) {
      res.setHeader('Cache-Control', 'no-store');
    } else {
      res.setHeader('ETag', result.etag);
      res.setHeader('Cache-Control', CACHE_CONFIG.STOREFRONT_CACHE_CONTROL);
    }
    res.setHeader(HTTP_HEADERS.CACHE_STATUS, result.cacheStatus);
    if (result.notModified) {
      res.status(304).end();
      return;
    }
    if (result.serializedBuf) {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Length', String(result.serializedBuf.length));
      res.end(result.serializedBuf);
      return;
    }
    return result.payload;
  }

  @Post(':slug/quote')
  quoteCheckout(@Param('slug') slug: string, @Body() body: QuoteCheckoutDto) {
    return this.storefrontService.quoteCheckout(slug, body);
  }

  @Post(':slug/checkout')
  async placeOrder(
    @Param('slug') slug: string,
    @Body() body: unknown,
    @Headers(HTTP_HEADERS.IDEMPOTENCY_KEY) idempotencyKey?: string,
    @Res({ passthrough: true }) res?: Response,
  ) {
    const { order, replayed } = await this.storefrontService.placeOrder(slug, body, idempotencyKey);
    if (res && replayed) {
      res.setHeader(HTTP_HEADERS.IDEMPOTENT_REPLAY, 'true');
    }
    return { order };
  }

  @Post(':slug/payments/initiate')
  initiatePayment(@Param('slug') slug: string, @Body() body: InitiatePaymentDto) {
    return this.storefrontService.initiatePayment(slug, body);
  }

  @Post(':slug/payments/verify')
  verifyPayment(
    @Param('slug') slug: string,
    @Body() body: VerifyPaymentDto,
    @Headers(HTTP_HEADERS.IDEMPOTENCY_KEY) idempotencyKey?: string,
  ) {
    return this.storefrontService.verifyPayment(slug, body, idempotencyKey);
  }

  @Get(':slug/customer-orders')
  lookupCustomerOrders(
    @Param('slug') slug: string,
    @Query('email') email = '',
    @Query('orderNumber') orderNumber = '',
  ) {
    return this.storefrontService.lookupCustomerOrders(slug, email, orderNumber);
  }

  @Post(':slug/reviews')
  addReview(@Param('slug') slug: string, @Body() body: CreateReviewDto) {
    return this.storefrontService.addReview(slug, body);
  }

  @Post(':slug/b2b-quote')
  submitB2bQuote(@Param('slug') slug: string, @Body() body: SubmitB2bQuoteDto) {
    return this.storefrontService.submitB2bQuote(slug, body);
  }

  @Get(':slug/cart')
  getCart(@Param('slug') slug: string, @Query('sessionId') sessionId = '') {
    return this.storefrontService.getCart(slug, sessionId);
  }

  @Post(':slug/cart')
  saveCart(
    @Param('slug') slug: string,
    @Body()
    body: {
      sessionId: string;
      currency?: string;
      couponCode?: string;
      items: Array<{
        productId: string;
        variantId?: string;
        optionKey?: string;
        selectedOptions?: Record<string, string | string[]>;
        title: string;
        sku?: string;
        price: number;
        image?: string;
        quantity: number;
      }>;
    },
  ) {
    return this.storefrontService.saveCart(slug, body);
  }

  @Get(':slug/wishlist')
  getWishlist(@Param('slug') slug: string, @Query('sessionId') sessionId = '') {
    return this.storefrontService.getWishlist(slug, sessionId);
  }

  @Post(':slug/wishlist')
  saveWishlist(@Param('slug') slug: string, @Body() body: { sessionId: string; productIds: string[] }) {
    return this.storefrontService.saveWishlist(slug, body);
  }

  @Get(':slug/products/search')
  searchProducts(
    @Param('slug') slug: string,
    @Query('q') q?: string,
    @Query('categoryId') categoryId?: string,
    @Query('minPrice') minPrice?: string,
    @Query('maxPrice') maxPrice?: string,
    @Query('inStock') inStock?: string,
    @Query('sort') sort?: string,
    @Query('currencyCode') currencyCode?: string,
    @Query('limit') limit?: string,
  ) {
    return this.storefrontService.searchProducts(slug, {
      q,
      categoryId,
      minPrice: minPrice !== undefined && minPrice !== '' ? Number(minPrice) : undefined,
      maxPrice: maxPrice !== undefined && maxPrice !== '' ? Number(maxPrice) : undefined,
      inStock: inStock === 'true',
      sort,
      currencyCode,
      limit: limit !== undefined ? Number(limit) : undefined,
    });
  }

  @Post(':slug/account/register')
  registerShopper(
    @Param('slug') slug: string,
    @Body() body: { name?: string; email?: string; password?: string; phoneCountryCode?: string; phone?: string },
  ) {
    return this.storefrontService.registerShopper(slug, body);
  }

  @Post(':slug/account/login')
  loginShopper(@Param('slug') slug: string, @Body() body: { email?: string; password?: string }) {
    return this.storefrontService.loginShopper(slug, body);
  }

  @Get(':slug/account/me')
  getShopperProfile(@Param('slug') slug: string, @Headers('authorization') authHeader?: string) {
    return this.storefrontService.getShopperProfile(slug, authHeader);
  }

  @Put(':slug/account/addresses')
  updateShopperAddresses(
    @Param('slug') slug: string,
    @Headers('authorization') authHeader: string | undefined,
    @Body() body: { addresses: Array<{ label: string; line1: string; city: string; region: string; postalCode: string; country: string }> },
  ) {
    return this.storefrontService.updateShopperAddresses(slug, authHeader, body);
  }

  @Post(':slug/account/returns')
  requestShopperReturn(
    @Param('slug') slug: string,
    @Headers('authorization') authHeader: string | undefined,
    @Body() body: { orderId: string; reason: string },
  ) {
    return this.storefrontService.requestShopperReturn(slug, authHeader, body);
  }

  @Get(':slug/account/track')
  trackShopperOrder(
    @Param('slug') slug: string,
    @Headers('authorization') authHeader: string | undefined,
    @Query('query') query = '',
    @Query('carrier') carrier = '',
  ) {
    return this.storefrontService.trackShopperOrder(slug, authHeader, query, carrier);
  }

  @Patch(':slug/account/subscriptions/:subscriptionId')
  updateShopperSubscription(
    @Param('slug') slug: string,
    @Param('subscriptionId') subscriptionId: string,
    @Headers('authorization') authHeader: string | undefined,
    @Body() body: { action: 'pause' | 'resume' | 'cancel' },
  ) {
    return this.storefrontService.updateShopperSubscription(slug, authHeader, subscriptionId, body.action);
  }

  private resolveSafeOrigin(req: Request, slug: string): string {
    const rawHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
    const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'http').split(',')[0].trim();
    const safeProto = proto === 'https' ? 'https' : 'http';
    const hostOnly = rawHost.split(':')[0].toLowerCase();
    const appOrigin = process.env.APP_URL || 'http://localhost:3000';
    if (hostOnly === 'localhost' || hostOnly === '127.0.0.1') {
      return `${safeProto}://${rawHost}`;
    }
    const resolved = this.storefrontService.resolveHost(hostOnly);
    if (resolved.resolved && resolved.storeSlug === slug) {
      return `${safeProto}://${rawHost}`;
    }
    try {
      const appHost = new URL(appOrigin).host.toLowerCase();
      if (rawHost.toLowerCase() === appHost) return `${safeProto}://${rawHost}`;
    } catch {
      // fall through
    }
    return appOrigin.replace(/\/+$/, '');
  }

  @Get(':slug/auth/:provider/start')
  startSocialAuth(
    @Param('slug') slug: string,
    @Param('provider') provider: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const url = this.storefrontService.getSocialAuthStartUrl(slug, provider, this.resolveSafeOrigin(req, slug));
    res.redirect(302, url);
  }

  @Get(':slug/auth/:provider/callback')
  async socialAuthCallbackGet(
    @Param('slug') slug: string,
    @Param('provider') provider: string,
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Query('error') error: string | undefined,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const redirectUrl = await this.storefrontService.handleSocialAuthCallback(
      slug,
      provider,
      { code, state, error },
      this.resolveSafeOrigin(req, slug),
    );
    res.redirect(303, redirectUrl);
  }

  @Post(':slug/auth/:provider/callback')
  async socialAuthCallbackPost(
    @Param('slug') slug: string,
    @Param('provider') provider: string,
    @Body() body: { code?: string; state?: string; error?: string; user?: string },
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const redirectUrl = await this.storefrontService.handleSocialAuthCallback(
      slug,
      provider,
      body,
      this.resolveSafeOrigin(req, slug),
    );
    res.redirect(303, redirectUrl);
  }
}
