import { Module } from '@nestjs/common';
import { ConnectorWebhooksController, ConnectorsController } from './connectors.controller';
import { ConnectorsRepository } from './connectors.repository';
import { ConnectorsService } from './connectors.service';

@Module({
  controllers: [ConnectorsController, ConnectorWebhooksController],
  providers: [ConnectorsRepository, ConnectorsService],
  exports: [ConnectorsService, ConnectorsRepository],
})
export class ConnectorsModule {}
