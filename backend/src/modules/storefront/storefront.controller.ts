import { Body, Controller, Get, Headers, Inject, Param, Post, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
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
}
