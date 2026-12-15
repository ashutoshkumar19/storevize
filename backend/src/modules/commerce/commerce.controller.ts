import { Body, Controller, Get, Headers, Inject, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { HTTP_HEADERS } from '../../../../shared/constants';
import { MerchantAuthGuard, type AuthedRequest } from '../../common/guards/auth.guard';
import type {
  CreateManualOrderDto,
  CreatePosOrderDto,
  CreateReturnDto,
  PosSessionActionDto,
  RefundOrderDto,
  UpdateOrderDto,
  UpdateReturnDto,
} from '../../dto/commerce.dto';
import { CommerceService } from './commerce.service';

@UseGuards(MerchantAuthGuard)
@Controller('stores/:storeId/commerce')
export class CommerceController {
  constructor(@Inject(CommerceService) private readonly commerceService: CommerceService) {}

  @Get('orders')
  listOrders(
    @Req() req: AuthedRequest,
    @Param('storeId') storeId: string,
    @Query('status') status = 'all',
    @Query('channel') channel = 'all',
    @Query('search') search = '',
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.commerceService.listOrders(req.merchantUser!, storeId, { status, channel, search, page, limit });
  }

  @Post('orders')
  createManualOrder(
    @Req() req: AuthedRequest,
    @Param('storeId') storeId: string,
    @Body() body: CreateManualOrderDto,
  ) {
    return this.commerceService.createManualOrder(req.merchantUser!, storeId, body);
  }

  @Patch('orders/:orderId')
  updateOrder(
    @Req() req: AuthedRequest,
    @Param('storeId') storeId: string,
    @Param('orderId') orderId: string,
    @Body() body: UpdateOrderDto,
  ) {
    return this.commerceService.updateOrder(req.merchantUser!, storeId, orderId, body);
  }

  @Post('orders/:orderId/refund')
  refundOrder(
    @Req() req: AuthedRequest,
    @Param('storeId') storeId: string,
    @Param('orderId') orderId: string,
    @Body() body: RefundOrderDto,
    @Headers(HTTP_HEADERS.IDEMPOTENCY_KEY) idempotencyKey?: string,
  ) {
    return this.commerceService.refundOrder(req.merchantUser!, storeId, orderId, body, idempotencyKey);
  }

  @Post('returns')
  createReturn(
    @Req() req: AuthedRequest,
    @Param('storeId') storeId: string,
    @Body() body: CreateReturnDto,
  ) {
    return this.commerceService.createReturn(req.merchantUser!, storeId, body);
  }

  @Patch('returns/:rmaId')
  updateReturn(
    @Req() req: AuthedRequest,
    @Param('storeId') storeId: string,
    @Param('rmaId') rmaId: string,
    @Body() body: UpdateReturnDto,
  ) {
    return this.commerceService.updateReturn(req.merchantUser!, storeId, rmaId, body);
  }

  @Get('pos/state')
  getPosState(@Req() req: AuthedRequest, @Param('storeId') storeId: string) {
    return this.commerceService.getPosState(req.merchantUser!, storeId);
  }

  @Post('pos/sessions')
  openOrCloseSession(
    @Req() req: AuthedRequest,
    @Param('storeId') storeId: string,
    @Body() body: PosSessionActionDto,
  ) {
    return this.commerceService.openOrCloseSession(req.merchantUser!, storeId, body);
  }

  @Post('pos/checkout')
  createPosOrder(
    @Req() req: AuthedRequest,
    @Param('storeId') storeId: string,
    @Body() body: CreatePosOrderDto,
    @Headers(HTTP_HEADERS.IDEMPOTENCY_KEY) idempotencyKey?: string,
  ) {
    return this.commerceService.createPosOrder(req.merchantUser!, storeId, body, idempotencyKey);
  }
}
