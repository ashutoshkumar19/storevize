import { Global, Module } from '@nestjs/common';
import { IndustryController } from './industry.controller';
import { IndustryRepository } from './industry.repository';
import { IndustryService } from './industry.service';

@Global()
@Module({
  controllers: [IndustryController],
  providers: [IndustryRepository, IndustryService],
  exports: [IndustryRepository, IndustryService],
})
export class IndustryModule {}
