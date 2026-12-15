import { Module } from '@nestjs/common';
import { CommerceController } from './commerce.controller';
import { CommerceRepository } from './commerce.repository';
import { CommerceService } from './commerce.service';

@Module({
  controllers: [CommerceController],
  providers: [CommerceRepository, CommerceService],
  exports: [CommerceService, CommerceRepository],
})
export class CommerceModule {}
