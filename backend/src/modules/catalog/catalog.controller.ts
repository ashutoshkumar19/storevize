import { Body, Controller, Delete, Get, Inject, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { RBAC_ROLES } from '../../../../shared/constants';
import { MerchantAuthGuard, type AuthedRequest } from '../../common/guards/auth.guard';
import { S3StorageService } from '../../core/storage/s3-storage.service';
import type { BulkProductActionDto, ImportCatalogCsvDto, UpsertCategoryDto } from '../../dto/catalog.dto';
import { AuthService } from '../auth/auth.service';
import { CatalogService } from './catalog.service';

@UseGuards(MerchantAuthGuard)
@Controller('stores/:storeId/catalog')
export class CatalogController {
  constructor(
    @Inject(CatalogService) private readonly catalogService: CatalogService,
    @Inject(S3StorageService) private readonly storage: S3StorageService,
    @Inject(AuthService) private readonly authService: AuthService,
  ) {}

  @Post('media')
  async uploadMedia(
    @Req() req: AuthedRequest,
    @Param('storeId') storeId: string,
    @Body() body: { filename?: string; contentType?: string; dataBase64?: string },
  ) {
    const user = req.merchantUser!;
    this.authService.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_MANAGERS);
    return this.storage.uploadImage({
      tenantId: user.tenantId,
      storeId,
      filename: body?.filename || 'asset.png',
      contentType: body?.contentType || 'image/png',
      dataBase64: body?.dataBase64 || '',
    });
  }

  @Get('products')
  listProducts(
    @Req() req: AuthedRequest,
    @Param('storeId') storeId: string,
    @Query('search') search = '',
    @Query('status') status = 'all',
    @Query('categoryId') categoryId = 'all',
    @Query('type') type = 'all',
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.catalogService.listProducts(req.merchantUser!, storeId, { search, status, categoryId, type, page, limit });
  }

  @Post('products')
  createProduct(@Req() req: AuthedRequest, @Param('storeId') storeId: string, @Body() body: unknown) {
    return this.catalogService.createProduct(req.merchantUser!, storeId, body);
  }

  @Patch('products/:productId')
  updateProduct(
    @Req() req: AuthedRequest,
    @Param('storeId') storeId: string,
    @Param('productId') productId: string,
    @Body() body: unknown,
  ) {
    return this.catalogService.updateProduct(req.merchantUser!, storeId, productId, body);
  }

  @Post('products/:productId/duplicate')
  duplicateProduct(@Req() req: AuthedRequest, @Param('storeId') storeId: string, @Param('productId') productId: string) {
    return this.catalogService.duplicateProduct(req.merchantUser!, storeId, productId);
  }

  @Delete('products/:productId')
  deleteProduct(@Req() req: AuthedRequest, @Param('storeId') storeId: string, @Param('productId') productId: string) {
    return this.catalogService.deleteProduct(req.merchantUser!, storeId, productId);
  }

  @Post('products/bulk')
  bulkAction(@Req() req: AuthedRequest, @Param('storeId') storeId: string, @Body() body: BulkProductActionDto) {
    return this.catalogService.bulkAction(req.merchantUser!, storeId, body);
  }

  @Post('products/import-csv')
  importCsv(@Req() req: AuthedRequest, @Param('storeId') storeId: string, @Body() body: ImportCatalogCsvDto) {
    return this.catalogService.importCsv(req.merchantUser!, storeId, body);
  }

  @Post('categories')
  createCategory(@Req() req: AuthedRequest, @Param('storeId') storeId: string, @Body() body: UpsertCategoryDto) {
    return this.catalogService.createCategory(req.merchantUser!, storeId, body);
  }

  @Patch('categories/:categoryId')
  updateCategory(
    @Req() req: AuthedRequest,
    @Param('storeId') storeId: string,
    @Param('categoryId') categoryId: string,
    @Body() body: UpsertCategoryDto,
  ) {
    return this.catalogService.updateCategory(req.merchantUser!, storeId, categoryId, body);
  }

  @Delete('categories/:categoryId')
  deleteCategory(@Req() req: AuthedRequest, @Param('storeId') storeId: string, @Param('categoryId') categoryId: string) {
    return this.catalogService.deleteCategory(req.merchantUser!, storeId, categoryId);
  }
}
