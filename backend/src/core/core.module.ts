import { Global, Inject, Module, OnModuleInit } from '@nestjs/common';
import { StorefrontCacheService } from './cache/storefront-cache.service';
import { RedisService } from './cache/redis.service';
import { DATABASE_ADAPTER_TOKEN } from './database/database-adapter.interface';
import { DatabaseService } from './database/database.service';
import { SmtpService } from './mail/smtp.service';
import { MetricsService } from './observability/metrics.service';
import { BaseRepository } from './repositories/base.repository';
import { VaultService } from './security/vault.service';
import { S3StorageService } from './storage/s3-storage.service';

@Global()
@Module({
  providers: [
    DatabaseService,
    {
      provide: DATABASE_ADAPTER_TOKEN,
      useExisting: DatabaseService,
    },
    BaseRepository,
    RedisService,
    StorefrontCacheService,
    MetricsService,
    VaultService,
    S3StorageService,
    SmtpService,
  ],
  exports: [
    DATABASE_ADAPTER_TOKEN,
    DatabaseService,
    BaseRepository,
    RedisService,
    StorefrontCacheService,
    MetricsService,
    VaultService,
    S3StorageService,
    SmtpService,
  ],
})
export class CoreModule implements OnModuleInit {
  constructor(
    @Inject(BaseRepository) private readonly baseRepo: BaseRepository,
    @Inject(StorefrontCacheService) private readonly cache: StorefrontCacheService,
  ) {}

  onModuleInit(): void {
    this.baseRepo.onMutate(() => {
      this.cache.invalidateAll();
    });
  }
}
