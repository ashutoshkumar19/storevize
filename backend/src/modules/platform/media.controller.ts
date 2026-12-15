import { Controller, Get, Inject, NotFoundException, Param, Res } from '@nestjs/common';
import type { Response } from 'express';
import { S3StorageService } from '../../core/storage/s3-storage.service';

@Controller('media')
export class MediaController {
  constructor(@Inject(S3StorageService) private readonly storage: S3StorageService) {}

  @Get(':tenantId/:storeId/:filename')
  async getMedia(
    @Param('tenantId') tenantId: string,
    @Param('storeId') storeId: string,
    @Param('filename') filename: string,
    @Res() res: Response,
  ) {
    const file = await this.storage.readImage(tenantId, storeId, filename);
    if (!file) {
      throw new NotFoundException('Media asset not found.');
    }
    res.setHeader('Content-Type', file.contentType);
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.status(200).send(file.buffer);
  }
}
