import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import {
  SYSTEM_INDUSTRY_BLUEPRINTS,
  buildStoreIndustryConfigFromBlueprint,
  createCustomIndustryBlueprint,
  getIndustryBlueprint,
  inferIndustryFromTheme,
  mergeBlueprintUpdateNonDestructively,
} from '../../../../shared/industry-blueprints';
import { ID_PREFIXES, RBAC_ROLES } from '../../../../shared/constants';
import type { IndustryBlueprint, MerchantUser, StoreIndustryConfig } from '../../../../shared/types';
import { makeId, parseDto } from '../../common/validation.util';
import { createCustomBlueprintSchema, updateStoreIndustryConfigSchema } from '../../dto/industry.dto';
import { AuthService } from '../auth/auth.service';
import { IndustryRepository } from './industry.repository';

@Injectable()
export class IndustryService {
  constructor(
    @Inject(IndustryRepository) private readonly industryRepo: IndustryRepository,
    @Inject(AuthService) private readonly auth: AuthService,
  ) {}

  listBlueprints(user?: MerchantUser) {
    const custom = this.industryRepo.findCustomBlueprints(user?.tenantId);
    return {
      systemBlueprints: SYSTEM_INDUSTRY_BLUEPRINTS,
      customBlueprints: custom,
      allBlueprints: [...SYSTEM_INDUSTRY_BLUEPRINTS, ...custom],
    };
  }

  async createCustomBlueprint(user: MerchantUser, body: unknown): Promise<{ blueprint: IndustryBlueprint }> {
    const data = parseDto(createCustomBlueprintSchema, body, 'Invalid custom store type definition.');
    const bp = createCustomIndustryBlueprint({
      id: makeId(ID_PREFIXES.INDUSTRY_BLUEPRINT),
      tenantId: user.tenantId,
      name: data.name,
      tagline: data.tagline,
      description: data.description,
      icon: data.icon,
      baseBlueprintId: data.baseBlueprintId,
      attributeGroups: data.attributeGroups,
      attributeDefinitions: data.attributeDefinitions,
      searchFacets: data.searchFacets,
    });

    await this.industryRepo.runTransaction((draft) => {
      draft.industryBlueprints = draft.industryBlueprints ?? [];
      draft.industryBlueprints.unshift(bp);
      draft.auditLogs.unshift({
        id: makeId(ID_PREFIXES.AUDIT),
        tenantId: user.tenantId,
        actor: user.email,
        action: 'industry.blueprint.created',
        resource: bp.slug,
        at: new Date().toISOString(),
      });
    });

    return { blueprint: bp };
  }

  getStoreConfiguration(user: MerchantUser, storeId: string): { config: StoreIndustryConfig } {
    const store = this.auth.assertStoreAccess(user, storeId);
    const config = this.industryRepo.resolveOrBuildStoreConfig(store);
    return { config };
  }

  async updateStoreConfiguration(user: MerchantUser, storeId: string, body: unknown): Promise<{ config: StoreIndustryConfig }> {
    const store = this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_MANAGERS);
    const data = parseDto(updateStoreIndustryConfigSchema, body, 'Invalid store configuration payload.');

    const config = await this.industryRepo.runTransaction((draft) => {
      draft.storeIndustryConfigs = draft.storeIndustryConfigs ?? [];
      const customBps = (draft.industryBlueprints ?? []).filter((b) => !b.tenantId || b.tenantId === user.tenantId);
      const targetStore = draft.stores.find((s) => s.id === storeId && s.tenantId === user.tenantId);
      if (!targetStore) throw new BadRequestException('Store not found.');

      let idx = draft.storeIndustryConfigs.findIndex((c) => c.storeId === storeId && c.tenantId === user.tenantId);
      if (idx < 0) {
        const bp = getIndustryBlueprint(targetStore.industryId || inferIndustryFromTheme(targetStore.activeThemeId), customBps);
        draft.storeIndustryConfigs.push(
          buildStoreIndustryConfigFromBlueprint(makeId(ID_PREFIXES.STORE_CONFIG), storeId, user.tenantId, bp),
        );
        idx = draft.storeIndustryConfigs.length - 1;
      }

      let current = draft.storeIndustryConfigs[idx];

      if (data.industryId && data.applyBlueprintDefaults) {
        const nextBp = getIndustryBlueprint(data.industryId, customBps);
        current = buildStoreIndustryConfigFromBlueprint(current.id, storeId, user.tenantId, nextBp);
        targetStore.industryId = nextBp.id;
        targetStore.storeTypeMode = nextBp.isSystem ? 'preset' : 'custom';
      } else if (data.industryId) {
        const nextBp = getIndustryBlueprint(data.industryId, customBps);
        current = mergeBlueprintUpdateNonDestructively(current, nextBp);
        current.industryId = nextBp.id;
        current.industryName = data.industryName ?? nextBp.name;
        targetStore.industryId = nextBp.id;
      }

      const customized = new Set(current.customizedKeys ?? []);

      if (data.industryName) {
        current.industryName = data.industryName;
        customized.add('industryName');
      }
      if (data.attributeGroups) {
        current.attributeGroups = data.attributeGroups;
        customized.add('attributeGroups');
      }
      if (data.attributeDefinitions) {
        const seenKeys = new Set<string>();
        for (const field of data.attributeDefinitions) {
          if (seenKeys.has(field.key)) {
            throw new BadRequestException(`Duplicate attribute key "${field.key}".`);
          }
          seenKeys.add(field.key);
        }
        current.attributeDefinitions = data.attributeDefinitions;
        customized.add('attributeDefinitions');
      }
      if (data.variantPresets) {
        current.variantPresets = data.variantPresets;
        customized.add('variantPresets');
      }
      if (data.searchFacets) {
        current.searchFacets = data.searchFacets;
        customized.add('searchFacets');
      }
      if (data.sortOptions) {
        current.sortOptions = data.sortOptions;
        customized.add('sortOptions');
      }
      if (data.inventoryProfile) {
        current.inventoryProfile = { ...current.inventoryProfile, ...data.inventoryProfile };
        customized.add('inventoryProfile');
      }
      if (data.posProfile) {
        current.posProfile = { ...current.posProfile, ...data.posProfile };
        customized.add('posProfile');
      }
      if (data.storefrontProfile) {
        current.storefrontProfile = { ...current.storefrontProfile, ...data.storefrontProfile };
        customized.add('storefrontProfile');
      }

      current.customizedKeys = Array.from(customized);
      current.updatedAt = new Date().toISOString();
      draft.storeIndustryConfigs[idx] = current;

      draft.auditLogs.unshift({
        id: makeId(ID_PREFIXES.AUDIT),
        tenantId: user.tenantId,
        storeId,
        actor: user.email,
        action: 'store.industry_config.updated',
        resource: `${store.slug} (${current.industryId})`,
        at: current.updatedAt,
      });

      return current;
    });

    return { config };
  }

  async resetToBlueprintDefaults(user: MerchantUser, storeId: string): Promise<{ config: StoreIndustryConfig }> {
    const store = this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_ADMINS);
    const config = await this.industryRepo.runTransaction((draft) => {
      draft.storeIndustryConfigs = draft.storeIndustryConfigs ?? [];
      const customBps = (draft.industryBlueprints ?? []).filter((b) => !b.tenantId || b.tenantId === user.tenantId);
      const bp = getIndustryBlueprint(store.industryId || inferIndustryFromTheme(store.activeThemeId), customBps);
      const idx = draft.storeIndustryConfigs.findIndex((c) => c.storeId === storeId && c.tenantId === user.tenantId);
      const fresh = buildStoreIndustryConfigFromBlueprint(
        idx >= 0 ? draft.storeIndustryConfigs[idx].id : makeId(ID_PREFIXES.STORE_CONFIG),
        storeId,
        user.tenantId,
        bp,
      );
      if (idx >= 0) draft.storeIndustryConfigs[idx] = fresh;
      else draft.storeIndustryConfigs.push(fresh);
      return fresh;
    });
    return { config };
  }
}
