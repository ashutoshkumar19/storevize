import { Body, Controller, Get, Inject, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { MerchantAuthGuard, type AuthedRequest } from '../../common/guards/auth.guard';
import { IndustryService } from './industry.service';

@Controller()
export class IndustryController {
  constructor(@Inject(IndustryService) private readonly industryService: IndustryService) {}

  @Get('industries')
  listPublicBlueprints() {
    return this.industryService.listBlueprints();
  }

  @UseGuards(MerchantAuthGuard)
  @Get('industries/catalog')
  listTenantBlueprints(@Req() req: AuthedRequest) {
    return this.industryService.listBlueprints(req.merchantUser!);
  }

  @UseGuards(MerchantAuthGuard)
  @Post('industries/custom')
  createCustomBlueprint(@Req() req: AuthedRequest, @Body() body: unknown) {
    return this.industryService.createCustomBlueprint(req.merchantUser!, body);
  }

  @UseGuards(MerchantAuthGuard)
  @Get('stores/:storeId/configuration')
  getStoreConfiguration(@Req() req: AuthedRequest, @Param('storeId') storeId: string) {
    return this.industryService.getStoreConfiguration(req.merchantUser!, storeId);
  }

  @UseGuards(MerchantAuthGuard)
  @Patch('stores/:storeId/configuration')
  updateStoreConfiguration(
    @Req() req: AuthedRequest,
    @Param('storeId') storeId: string,
    @Body() body: unknown,
  ) {
    return this.industryService.updateStoreConfiguration(req.merchantUser!, storeId, body);
  }

  @UseGuards(MerchantAuthGuard)
  @Post('stores/:storeId/configuration/reset-defaults')
  resetDefaults(@Req() req: AuthedRequest, @Param('storeId') storeId: string) {
    return this.industryService.resetToBlueprintDefaults(req.merchantUser!, storeId);
  }
}
