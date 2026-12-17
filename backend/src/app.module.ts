import { Module } from '@nestjs/common';
import { CoreModule } from './core/core.module';
import { AuthModule } from './modules/auth/auth.module';
import { CatalogModule } from './modules/catalog/catalog.module';
import { CommerceModule } from './modules/commerce/commerce.module';
import { ConnectorsModule } from './modules/connectors/connectors.module';
import { DomainsModule } from './modules/domains/domains.module';
import { GrowthModule } from './modules/growth/growth.module';
import { IndustryModule } from './modules/industry/industry.module';
import { OperationsModule } from './modules/operations/operations.module';
import { PlatformModule } from './modules/platform/platform.module';
import { StorefrontModule } from './modules/storefront/storefront.module';

@Module({
  imports: [
    CoreModule,
    AuthModule,
    IndustryModule,
    CatalogModule,
    CommerceModule,
    OperationsModule,
    GrowthModule,
    ConnectorsModule,
    DomainsModule,
    StorefrontModule,
    PlatformModule,
  ],
})
export class AppModule {}
