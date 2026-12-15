import { Inject, Injectable } from '@nestjs/common';
import type { CurrencyRate, DatabaseState, MerchantUser, Store } from '../../../../shared/types';
import { BaseRepository } from '../../core/repositories/base.repository';

@Injectable()
export class AuthRepository {
  constructor(@Inject(BaseRepository) private readonly baseRepo: BaseRepository) {}

  findUserByEmail(email: string): MerchantUser | undefined {
    const normalized = email.trim().toLowerCase();
    return this.baseRepo.findOne('users', (u) => u.email.toLowerCase() === normalized);
  }

  findUserByIdAndTenant(userId: string, tenantId: string): MerchantUser | undefined {
    return this.baseRepo.findOne('users', (u) => u.id === userId && u.tenantId === tenantId);
  }

  findFirstUser(): MerchantUser | undefined {
    return this.baseRepo.findAll('users')[0];
  }

  findTeamByTenant(tenantId: string): MerchantUser[] {
    return this.baseRepo.findAll('users', (u) => u.tenantId === tenantId);
  }

  findStoreById(storeId: string): Store | undefined {
    return this.baseRepo.findById('stores', storeId);
  }

  findStoreBySlug(slug: string): Store | undefined {
    return this.baseRepo.findOne('stores', (s) => s.slug === slug);
  }

  findStoresForUser(user: MerchantUser): Store[] {
    return this.baseRepo.findAll('stores', (s) => s.tenantId === user.tenantId && Boolean(user.storeRoles[s.id]));
  }

  listCurrencies(): CurrencyRate[] {
    return this.baseRepo.findAll('currencies');
  }

  runTransaction<T>(work: (draft: DatabaseState) => T): Promise<T> {
    return this.baseRepo.runInTransaction(work);
  }
}
