import { Inject, Injectable } from '@nestjs/common';
import {
  buildStoreIndustryConfigFromBlueprint,
  getIndustryBlueprint,
  inferIndustryFromTheme,
} from '../../../../shared/industry-blueprints';
import { ID_PREFIXES } from '../../../../shared/constants';
import type { DatabaseState, IndustryBlueprint, Store, StoreIndustryConfig } from '../../../../shared/types';
import { makeId } from '../../common/validation.util';
import { BaseRepository } from '../../core/repositories/base.repository';

@Injectable()
export class IndustryRepository {
  constructor(@Inject(BaseRepository) private readonly baseRepo: BaseRepository) {}

  findCustomBlueprints(tenantId?: string): IndustryBlueprint[] {
    return this.baseRepo.findAll(
      'industryBlueprints',
      (bp) => !bp.tenantId || (tenantId ? bp.tenantId === tenantId : false),
    );
  }

  findStoreConfig(storeId: string, tenantId: string): StoreIndustryConfig | undefined {
    return this.baseRepo.findOne(
      'storeIndustryConfigs',
      (cfg) => cfg.storeId === storeId && cfg.tenantId === tenantId,
    );
  }

  /**
   * Resolves a StoreIndustryConfig even for legacy stores created prior to migration 002.
   */
  resolveOrBuildStoreConfig(store: Store): StoreIndustryConfig {
    const existing = this.findStoreConfig(store.id, store.tenantId);
    if (existing) return existing;
    const customBlueprints = this.findCustomBlueprints(store.tenantId);
    const inferredIndustryId = store.industryId || inferIndustryFromTheme(store.activeThemeId);
    const bp = getIndustryBlueprint(inferredIndustryId, customBlueprints);
    return buildStoreIndustryConfigFromBlueprint(makeId(ID_PREFIXES.STORE_CONFIG), store.id, store.tenantId, bp);
  }

  runTransaction<T>(work: (draft: DatabaseState) => T): Promise<T> {
    return this.baseRepo.runInTransaction(work);
  }
}
