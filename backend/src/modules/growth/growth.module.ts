import { Module } from '@nestjs/common';
import { GrowthController } from './growth.controller';
import { GrowthRepository } from './growth.repository';
import { GrowthService } from './growth.service';

@Module({
  controllers: [GrowthController],
  providers: [GrowthRepository, GrowthService],
  exports: [GrowthService, GrowthRepository],
})
export class GrowthModule {}
