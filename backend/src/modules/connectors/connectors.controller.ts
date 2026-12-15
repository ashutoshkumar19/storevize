import { Body, Controller, Get, Headers, Inject, Param, Patch, Post, Put, Req, UseGuards } from '@nestjs/common';
import { HTTP_HEADERS } from '../../../../shared/constants';
import { MerchantAuthGuard, type AuthedRequest } from '../../common/guards/auth.guard';
import { ConnectorsService } from './connectors.service';

@UseGuards(MerchantAuthGuard)
@Controller('stores/:storeId/connectors')
export class ConnectorsController {
  constructor(@Inject(ConnectorsService) private readonly connectorsService: ConnectorsService) {}

  @Get()
  listConnectors(@Req() req: AuthedRequest, @Param('storeId') storeId: string) {
    return this.connectorsService.listConnectors(req.merchantUser!, storeId);
  }

  @Patch(':provider')
  updateConnector(
    @Req() req: AuthedRequest,
    @Param('storeId') storeId: string,
    @Param('provider') provider: string,
    @Body() body: unknown,
  ) {
    return this.connectorsService.updateConnector(req.merchantUser!, storeId, provider, body);
  }

  @Post(':provider/health')
  testConnectorHealth(
    @Req() req: AuthedRequest,
    @Param('storeId') storeId: string,
    @Param('provider') provider: string,
  ) {
    return this.connectorsService.testConnectorHealth(req.merchantUser!, storeId, provider);
  }

  @Post('marketplaces/:provider/push-catalog')
  pushMarketplaceCatalog(
    @Req() req: AuthedRequest,
    @Param('storeId') storeId: string,
    @Param('provider') provider: string,
  ) {
    return this.connectorsService.pushMarketplaceCatalog(req.merchantUser!, storeId, provider);
  }

  @Post('marketplaces/:provider/sync-inventory')
  syncMarketplaceInventory(
    @Req() req: AuthedRequest,
    @Param('storeId') storeId: string,
    @Param('provider') provider: string,
  ) {
    return this.connectorsService.syncMarketplaceInventory(req.merchantUser!, storeId, provider);
  }

  @Put('marketplaces/:provider/mappings')
  upsertMarketplaceMapping(
    @Req() req: AuthedRequest,
    @Param('storeId') storeId: string,
    @Param('provider') provider: string,
    @Body() body: unknown,
  ) {
    return this.connectorsService.upsertMarketplaceMapping(req.merchantUser!, storeId, provider, body);
  }

  @Post('marketplaces/:provider/pull-orders')
  pullMarketplaceOrders(
    @Req() req: AuthedRequest,
    @Param('storeId') storeId: string,
    @Param('provider') provider: string,
    @Body() body: unknown = {},
  ) {
    return this.connectorsService.pullMarketplaceOrders(req.merchantUser!, storeId, provider, body);
  }

  @Get('marketplaces/:provider/feed')
  exportMarketplaceFeed(
    @Req() req: AuthedRequest,
    @Param('storeId') storeId: string,
    @Param('provider') provider: string,
  ) {
    return this.connectorsService.exportMarketplaceFeed(req.merchantUser!, storeId, provider);
  }

  @Post('logistics/rates')
  compareCarrierRates(@Req() req: AuthedRequest, @Param('storeId') storeId: string, @Body() body: unknown) {
    return this.connectorsService.compareCarrierRates(req.merchantUser!, storeId, body);
  }

  @Post('logistics/shipments')
  bookShipment(
    @Req() req: AuthedRequest,
    @Param('storeId') storeId: string,
    @Headers(HTTP_HEADERS.IDEMPOTENCY_KEY) idempotencyKey: string | undefined,
    @Body() body: unknown,
  ) {
    return this.connectorsService.bookShipment(req.merchantUser!, storeId, idempotencyKey, body);
  }

  @Post('logistics/shipments/:shipmentId/schedule-pickup')
  schedulePickup(
    @Req() req: AuthedRequest,
    @Param('storeId') storeId: string,
    @Param('shipmentId') shipmentId: string,
    @Body() body: unknown = {},
  ) {
    return this.connectorsService.schedulePickup(req.merchantUser!, storeId, shipmentId, body);
  }

  @Post('logistics/shipments/:shipmentId/track')
  syncShipmentTracking(
    @Req() req: AuthedRequest,
    @Param('storeId') storeId: string,
    @Param('shipmentId') shipmentId: string,
  ) {
    return this.connectorsService.syncShipmentTracking(req.merchantUser!, storeId, shipmentId);
  }

  @Post('logistics/shipments/:shipmentId/ndr')
  handleShipmentNdr(
    @Req() req: AuthedRequest,
    @Param('storeId') storeId: string,
    @Param('shipmentId') shipmentId: string,
    @Body() body: unknown,
  ) {
    return this.connectorsService.handleShipmentNdr(req.merchantUser!, storeId, shipmentId, body);
  }

  @Post('logistics/shipments/:shipmentId/cancel')
  cancelShipment(
    @Req() req: AuthedRequest,
    @Param('storeId') storeId: string,
    @Param('shipmentId') shipmentId: string,
  ) {
    return this.connectorsService.cancelShipment(req.merchantUser!, storeId, shipmentId);
  }

  @Post('logistics/manifests')
  generateManifest(@Req() req: AuthedRequest, @Param('storeId') storeId: string, @Body() body: unknown) {
    return this.connectorsService.generateManifest(req.merchantUser!, storeId, body);
  }

  @Post('logistics/cod/:remittanceId/settle')
  settleCodRemittance(
    @Req() req: AuthedRequest,
    @Param('storeId') storeId: string,
    @Param('remittanceId') remittanceId: string,
    @Body() body: unknown = {},
  ) {
    return this.connectorsService.settleCodRemittance(req.merchantUser!, storeId, remittanceId, body);
  }

  @Post('webhooks/simulate')
  simulateSignedWebhook(@Req() req: AuthedRequest, @Param('storeId') storeId: string, @Body() body: unknown) {
    return this.connectorsService.simulateSignedWebhook(req.merchantUser!, storeId, body);
  }
}

@Controller('webhooks/connectors')
export class ConnectorWebhooksController {
  constructor(@Inject(ConnectorsService) private readonly connectorsService: ConnectorsService) {}

  @Post(':storeSlug/:provider')
  receiveSignedWebhook(
    @Param('storeSlug') storeSlug: string,
    @Param('provider') provider: string,
    @Headers(HTTP_HEADERS.CONNECTOR_SIGNATURE) signature: string | undefined,
    @Body() body: Record<string, unknown>,
  ) {
    return this.connectorsService.receiveSignedWebhook(storeSlug, provider, signature, body);
  }
}
