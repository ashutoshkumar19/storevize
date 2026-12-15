import { Inject, Injectable } from '@nestjs/common';
import type { CustomDomainRecord, DatabaseState } from '../../../../shared/types';
import { BaseRepository } from '../../core/repositories/base.repository';

@Injectable()
export class DomainsRepository {
  constructor(@Inject(BaseRepository) private readonly baseRepo: BaseRepository) {}

  findByStore(storeId: string, tenantId: string): CustomDomainRecord[] {
    return this.baseRepo.findAll('customDomains', (d) => d.storeId === storeId && d.tenantId === tenantId);
  }

  findById(domainId: string, storeId: string, tenantId: string): CustomDomainRecord | undefined {
    return this.baseRepo.findOne(
      'customDomains',
      (d) => d.id === domainId && d.storeId === storeId && d.tenantId === tenantId,
    );
  }

  findGlobalByHostname(hostname: string): CustomDomainRecord | undefined {
    const target = hostname.trim().toLowerCase();
    return this.baseRepo.findOne('customDomains', (d) => d.hostname.toLowerCase() === target);
  }

  countByStore(storeId: string, tenantId: string): number {
    return this.baseRepo.count('customDomains', (d) => d.storeId === storeId && d.tenantId === tenantId);
  }

  runTransaction<T>(work: (draft: DatabaseState) => T): Promise<T> {
    return this.baseRepo.runInTransaction(work);
  }
}
