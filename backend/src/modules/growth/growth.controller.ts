import { Body, Controller, Delete, Get, Inject, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { MerchantAuthGuard, type AuthedRequest } from '../../common/guards/auth.guard';
import type {
  AddCurrencyDto,
  AiAssistDto,
  CreateApiKeyDto,
  CreateAutomationDto,
  CreateDiscountDto,
  CreateShippingZoneDto,
  CreateTaxRuleDto,
  CreateWebhookDto,
  IssueGiftCardDto,
  RestoreThemeSnapshotDto,
  SaveCmsPageDto,
  SwitchThemeDto,
  ToggleDiscountDto,
  UpdateCurrencyRateDto,
  UpdatePaymentGatewayDto,
  UpdateTaxRuleDto,
  UpdateThemeDto,
} from '../../dto/growth.dto';
import { GrowthService } from './growth.service';

@UseGuards(MerchantAuthGuard)
@Controller('stores/:storeId/growth')
export class GrowthController {
  constructor(@Inject(GrowthService) private readonly growthService: GrowthService) {}

  @Get('analytics')
  getAnalytics(@Req() req: AuthedRequest, @Param('storeId') storeId: string, @Query('days') days = '30') {
    return this.growthService.getAnalytics(req.merchantUser!, storeId, days);
  }

  @Get('theme')
  getTheme(@Req() req: AuthedRequest, @Param('storeId') storeId: string) {
    return this.growthService.getTheme(req.merchantUser!, storeId);
  }

  @Post('theme/switch')
  switchTheme(@Req() req: AuthedRequest, @Param('storeId') storeId: string, @Body() body: SwitchThemeDto) {
    return this.growthService.switchTheme(req.merchantUser!, storeId, body);
  }

  @Patch('theme')
  updateTheme(@Req() req: AuthedRequest, @Param('storeId') storeId: string, @Body() body: UpdateThemeDto) {
    return this.growthService.updateTheme(req.merchantUser!, storeId, body);
  }

  @Post('theme/restore')
  restoreSnapshot(@Req() req: AuthedRequest, @Param('storeId') storeId: string, @Body() body: RestoreThemeSnapshotDto) {
    return this.growthService.restoreSnapshot(req.merchantUser!, storeId, body);
  }

  @Get('marketing')
  getMarketing(@Req() req: AuthedRequest, @Param('storeId') storeId: string) {
    return this.growthService.getMarketing(req.merchantUser!, storeId);
  }

  @Post('discounts')
  createDiscount(@Req() req: AuthedRequest, @Param('storeId') storeId: string, @Body() body: CreateDiscountDto) {
    return this.growthService.createDiscount(req.merchantUser!, storeId, body);
  }

  @Patch('discounts/:discountId')
  toggleDiscount(
    @Req() req: AuthedRequest,
    @Param('storeId') storeId: string,
    @Param('discountId') discountId: string,
    @Body() body: ToggleDiscountDto,
  ) {
    return this.growthService.toggleDiscount(req.merchantUser!, storeId, discountId, body);
  }

  @Delete('discounts/:discountId')
  deleteDiscount(@Req() req: AuthedRequest, @Param('storeId') storeId: string, @Param('discountId') discountId: string) {
    return this.growthService.deleteDiscount(req.merchantUser!, storeId, discountId);
  }

  @Post('gift-cards')
  issueGiftCard(@Req() req: AuthedRequest, @Param('storeId') storeId: string, @Body() body: IssueGiftCardDto) {
    return this.growthService.issueGiftCard(req.merchantUser!, storeId, body);
  }

  @Post('cms')
  saveCmsPage(@Req() req: AuthedRequest, @Param('storeId') storeId: string, @Body() body: SaveCmsPageDto) {
    return this.growthService.saveCmsPage(req.merchantUser!, storeId, body);
  }

  @Delete('cms/:pageId')
  deleteCmsPage(@Req() req: AuthedRequest, @Param('storeId') storeId: string, @Param('pageId') pageId: string) {
    return this.growthService.deleteCmsPage(req.merchantUser!, storeId, pageId);
  }

  @Get('integrations')
  getIntegrations(@Req() req: AuthedRequest, @Param('storeId') storeId: string) {
    return this.growthService.getIntegrations(req.merchantUser!, storeId);
  }

  @Patch('payments/:gatewayId')
  updateGateway(
    @Req() req: AuthedRequest,
    @Param('storeId') storeId: string,
    @Param('gatewayId') gatewayId: string,
    @Body() body: UpdatePaymentGatewayDto,
  ) {
    return this.growthService.updateGateway(req.merchantUser!, storeId, gatewayId, body);
  }

  @Post('shipping-zones')
  createShippingZone(@Req() req: AuthedRequest, @Param('storeId') storeId: string, @Body() body: CreateShippingZoneDto) {
    return this.growthService.createShippingZone(req.merchantUser!, storeId, body);
  }

  @Delete('shipping-zones/:zoneId')
  deleteShippingZone(@Req() req: AuthedRequest, @Param('storeId') storeId: string, @Param('zoneId') zoneId: string) {
    return this.growthService.deleteShippingZone(req.merchantUser!, storeId, zoneId);
  }

  @Post('tax-rules')
  createTaxRule(@Req() req: AuthedRequest, @Param('storeId') storeId: string, @Body() body: CreateTaxRuleDto) {
    return this.growthService.createTaxRule(req.merchantUser!, storeId, body);
  }

  @Patch('tax-rules/:taxId')
  toggleTaxRule(
    @Req() req: AuthedRequest,
    @Param('storeId') storeId: string,
    @Param('taxId') taxId: string,
    @Body() body: UpdateTaxRuleDto,
  ) {
    return this.growthService.toggleTaxRule(req.merchantUser!, storeId, taxId, body);
  }

  @Delete('tax-rules/:taxId')
  deleteTaxRule(@Req() req: AuthedRequest, @Param('storeId') storeId: string, @Param('taxId') taxId: string) {
    return this.growthService.deleteTaxRule(req.merchantUser!, storeId, taxId);
  }

  @Post('api-keys')
  createApiKey(@Req() req: AuthedRequest, @Param('storeId') storeId: string, @Body() body: CreateApiKeyDto) {
    return this.growthService.createApiKey(req.merchantUser!, storeId, body);
  }

  @Delete('api-keys/:keyId')
  revokeApiKey(@Req() req: AuthedRequest, @Param('storeId') storeId: string, @Param('keyId') keyId: string) {
    return this.growthService.revokeApiKey(req.merchantUser!, storeId, keyId);
  }

  @Post('webhooks')
  createWebhook(@Req() req: AuthedRequest, @Param('storeId') storeId: string, @Body() body: CreateWebhookDto) {
    return this.growthService.createWebhook(req.merchantUser!, storeId, body);
  }

  @Post('automations')
  createAutomation(@Req() req: AuthedRequest, @Param('storeId') storeId: string, @Body() body: CreateAutomationDto) {
    return this.growthService.createAutomation(req.merchantUser!, storeId, body);
  }

  @Post('automations/:ruleId/test')
  testAutomation(@Req() req: AuthedRequest, @Param('storeId') storeId: string, @Param('ruleId') ruleId: string) {
    return this.growthService.testAutomation(req.merchantUser!, storeId, ruleId);
  }

  @Patch('currencies/:code')
  updateCurrencyRate(
    @Req() req: AuthedRequest,
    @Param('storeId') storeId: string,
    @Param('code') code: string,
    @Body() body: UpdateCurrencyRateDto,
  ) {
    return this.growthService.updateCurrencyRate(req.merchantUser!, storeId, code, body);
  }

  @Post('currencies')
  addCurrency(@Req() req: AuthedRequest, @Param('storeId') storeId: string, @Body() body: AddCurrencyDto) {
    return this.growthService.addCurrency(req.merchantUser!, storeId, body);
  }

  @Post('ai-assist')
  aiAssist(@Req() req: AuthedRequest, @Param('storeId') storeId: string, @Body() body: AiAssistDto) {
    return this.growthService.aiAssist(req.merchantUser!, storeId, body);
  }

  @Post('gateways/:gatewayId/test')
  testGatewayKeys(@Req() req: AuthedRequest, @Param('storeId') storeId: string, @Param('gatewayId') gatewayId: string) {
    return this.growthService.testGatewayKeys(req.merchantUser!, storeId, gatewayId);
  }

  @Post('integrations/:provider/test')
  testThirdPartyIntegration(@Req() req: AuthedRequest, @Param('storeId') storeId: string, @Param('provider') provider: string) {
    return this.growthService.testThirdPartyIntegration(req.merchantUser!, storeId, provider);
  }

  @Post('webhooks/:webhookId/test')
  testWebhookEndpoint(@Req() req: AuthedRequest, @Param('storeId') storeId: string, @Param('webhookId') webhookId: string) {
    return this.growthService.testWebhookEndpoint(req.merchantUser!, storeId, webhookId);
  }
}
