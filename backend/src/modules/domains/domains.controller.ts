import { Body, Controller, Delete, Get, Inject, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { type AuthedRequest, MerchantAuthGuard } from '../../common/guards/auth.guard';
import type { DomainExportFormat } from '../../dto/domains.dto';
import { DomainsService } from './domains.service';

@Controller('stores/:storeId/domains')
@UseGuards(MerchantAuthGuard)
export class DomainsController {
  constructor(@Inject(DomainsService) private readonly domainsService: DomainsService) {}

  @Get()
  listDomains(@Req() req: AuthedRequest, @Param('storeId') storeId: string) {
    return this.domainsService.listDomains(req.merchantUser!, storeId);
  }

  @Post()
  connectDomain(@Req() req: AuthedRequest, @Param('storeId') storeId: string, @Body() body: unknown) {
    return this.domainsService.connectDomain(req.merchantUser!, storeId, body);
  }

  @Post(':domainId/verify')
  verifyDomain(
    @Req() req: AuthedRequest,
    @Param('storeId') storeId: string,
    @Param('domainId') domainId: string,
    @Body() body: unknown,
  ) {
    return this.domainsService.verifyDomain(req.merchantUser!, storeId, domainId, body);
  }

  @Patch(':domainId')
  updateDomain(
    @Req() req: AuthedRequest,
    @Param('storeId') storeId: string,
    @Param('domainId') domainId: string,
    @Body() body: unknown,
  ) {
    return this.domainsService.updateDomain(req.merchantUser!, storeId, domainId, body);
  }

  @Delete(':domainId')
  deleteDomain(@Req() req: AuthedRequest, @Param('storeId') storeId: string, @Param('domainId') domainId: string) {
    return this.domainsService.deleteDomain(req.merchantUser!, storeId, domainId);
  }

  @Post(':domainId/dns-records')
  addDnsRecord(
    @Req() req: AuthedRequest,
    @Param('storeId') storeId: string,
    @Param('domainId') domainId: string,
    @Body() body: unknown,
  ) {
    return this.domainsService.addCustomDnsRecord(req.merchantUser!, storeId, domainId, body);
  }

  @Patch(':domainId/dns-records/:recordId')
  updateDnsRecord(
    @Req() req: AuthedRequest,
    @Param('storeId') storeId: string,
    @Param('domainId') domainId: string,
    @Param('recordId') recordId: string,
    @Body() body: unknown,
  ) {
    return this.domainsService.updateCustomDnsRecord(req.merchantUser!, storeId, domainId, recordId, body);
  }

  @Delete(':domainId/dns-records/:recordId')
  deleteDnsRecord(
    @Req() req: AuthedRequest,
    @Param('storeId') storeId: string,
    @Param('domainId') domainId: string,
    @Param('recordId') recordId: string,
  ) {
    return this.domainsService.deleteCustomDnsRecord(req.merchantUser!, storeId, domainId, recordId);
  }

  @Get(':domainId/export')
  exportDomainConfig(
    @Req() req: AuthedRequest,
    @Param('storeId') storeId: string,
    @Param('domainId') domainId: string,
    @Query('format') format: string = 'bind',
  ) {
    const normalized: DomainExportFormat = format === 'nginx' || format === 'caddy' ? format : 'bind';
    return this.domainsService.exportDomainConfig(req.merchantUser!, storeId, domainId, normalized);
  }
}
