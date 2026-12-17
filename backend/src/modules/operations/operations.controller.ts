import { Body, Controller, Delete, Get, Inject, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { MerchantAuthGuard, type AuthedRequest } from '../../common/guards/auth.guard';
import type {
  AdjustStockDto,
  CreateCustomerDto,
  CreatePurchaseOrderDto,
  RegisterInventoryUnitDto,
  ReplyTicketDto,
  UpdateCustomerDto,
  UpdateInventoryUnitDto,
  UpdateSubscriptionDto,
} from '../../dto/operations.dto';
import { OperationsService } from './operations.service';

@UseGuards(MerchantAuthGuard)
@Controller('stores/:storeId/operations')
export class OperationsController {
  constructor(@Inject(OperationsService) private readonly operationsService: OperationsService) {}

  @Get('inventory')
  getInventory(@Req() req: AuthedRequest, @Param('storeId') storeId: string) {
    return this.operationsService.getInventory(req.merchantUser!, storeId);
  }

  @Post('inventory/adjust')
  adjustStock(@Req() req: AuthedRequest, @Param('storeId') storeId: string, @Body() body: AdjustStockDto) {
    return this.operationsService.adjustStock(req.merchantUser!, storeId, body);
  }

  @Post('inventory/units')
  registerInventoryUnit(@Req() req: AuthedRequest, @Param('storeId') storeId: string, @Body() body: RegisterInventoryUnitDto) {
    return this.operationsService.registerInventoryUnit(req.merchantUser!, storeId, body);
  }

  @Patch('inventory/units/:unitId')
  updateInventoryUnit(
    @Req() req: AuthedRequest,
    @Param('storeId') storeId: string,
    @Param('unitId') unitId: string,
    @Body() body: UpdateInventoryUnitDto,
  ) {
    return this.operationsService.updateInventoryUnit(req.merchantUser!, storeId, unitId, body);
  }

  @Post('purchase-orders')
  createPurchaseOrder(@Req() req: AuthedRequest, @Param('storeId') storeId: string, @Body() body: CreatePurchaseOrderDto) {
    return this.operationsService.createPurchaseOrder(req.merchantUser!, storeId, body);
  }

  @Post('purchase-orders/:poId/receive')
  receivePurchaseOrder(@Req() req: AuthedRequest, @Param('storeId') storeId: string, @Param('poId') poId: string) {
    return this.operationsService.receivePurchaseOrder(req.merchantUser!, storeId, poId);
  }

  @Get('customers')
  getCustomers(
    @Req() req: AuthedRequest,
    @Param('storeId') storeId: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.operationsService.getCustomers(req.merchantUser!, storeId, page, limit);
  }

  @Get('customers/:customerId/export')
  exportCustomerData(@Req() req: AuthedRequest, @Param('storeId') storeId: string, @Param('customerId') customerId: string) {
    return this.operationsService.exportCustomerData(req.merchantUser!, storeId, customerId);
  }

  @Delete('customers/:customerId/erase')
  eraseCustomerPii(@Req() req: AuthedRequest, @Param('storeId') storeId: string, @Param('customerId') customerId: string) {
    return this.operationsService.eraseCustomerPii(req.merchantUser!, storeId, customerId);
  }

  @Post('customers')
  createCustomer(@Req() req: AuthedRequest, @Param('storeId') storeId: string, @Body() body: CreateCustomerDto) {
    return this.operationsService.createCustomer(req.merchantUser!, storeId, body);
  }

  @Patch('customers/:customerId')
  updateCustomer(
    @Req() req: AuthedRequest,
    @Param('storeId') storeId: string,
    @Param('customerId') customerId: string,
    @Body() body: UpdateCustomerDto,
  ) {
    return this.operationsService.updateCustomer(req.merchantUser!, storeId, customerId, body);
  }

  @Post('support/:ticketId/reply')
  replyTicket(
    @Req() req: AuthedRequest,
    @Param('storeId') storeId: string,
    @Param('ticketId') ticketId: string,
    @Body() body: ReplyTicketDto,
  ) {
    return this.operationsService.replyTicket(req.merchantUser!, storeId, ticketId, body);
  }

  @Get('b2b-subscriptions')
  getB2bAndSubscriptions(@Req() req: AuthedRequest, @Param('storeId') storeId: string) {
    return this.operationsService.getB2bAndSubscriptions(req.merchantUser!, storeId);
  }

  @Post('b2b/quotes/:quoteId/convert')
  convertQuoteToOrder(@Req() req: AuthedRequest, @Param('storeId') storeId: string, @Param('quoteId') quoteId: string) {
    return this.operationsService.convertQuoteToOrder(req.merchantUser!, storeId, quoteId);
  }

  @Patch('subscriptions/:subId')
  updateSubscription(
    @Req() req: AuthedRequest,
    @Param('storeId') storeId: string,
    @Param('subId') subId: string,
    @Body() body: UpdateSubscriptionDto,
  ) {
    return this.operationsService.updateSubscription(req.merchantUser!, storeId, subId, body);
  }
}
