import { Module } from '@nestjs/common';
import { MediaController } from './media.controller';
import { PlatformController } from './platform.controller';
import { PlatformRepository } from './platform.repository';
import { PlatformService } from './platform.service';
import { VaultController } from './vault.controller';

@Module({
  controllers: [PlatformController, VaultController, MediaController],
  providers: [PlatformRepository, PlatformService],
  exports: [PlatformService, PlatformRepository],
})
export class PlatformModule {}
