import { Injectable } from '@nestjs/common';
import crypto from 'node:crypto';
import { CACHE_CONFIG } from '../../config/backend.config';

interface CacheEntry<T> {
  value: T;
  serializedBuf: Buffer;
  etag: string;
  expiresAt: number;
  storeSlug: string;
}

/**
 * Store-isolated in-memory TTL cache with pre-serialized JSON Buffer, ETag generation,
 * LRU eviction, and automatic invalidation on database mutations (Redis-ready contract).
 */
@Injectable()
export class StorefrontCacheService {
  private readonly entries = new Map<string, CacheEntry<unknown>>();
  private version = 1;

  get<T>(key: string): { value: T; serializedBuf: Buffer; etag: string } | null {
    const entry = this.entries.get(key);
    if (!entry) return null;
    if (entry.expiresAt <= Date.now()) {
      this.entries.delete(key);
      return null;
    }
    // Refresh LRU order
    this.entries.delete(key);
    this.entries.set(key, entry);
    return {
      value: entry.value as T,
      serializedBuf: entry.serializedBuf,
      etag: entry.etag,
    };
  }

  set<T>(
    key: string,
    storeSlug: string,
    value: T,
    ttlMs: number = CACHE_CONFIG.DEFAULT_TTL_MS,
  ): { value: T; serializedBuf: Buffer; etag: string } {
    if (this.entries.size >= CACHE_CONFIG.MAX_ENTRIES) {
      const oldestKey = this.entries.keys().next().value;
      if (oldestKey) this.entries.delete(oldestKey);
    }
    const serialized = JSON.stringify(value);
    const serializedBuf = Buffer.from(serialized, 'utf-8');
    const hash = crypto.createHash('sha1').update(serializedBuf).digest('base64url').slice(0, 16);
    const etag = `W/"v${this.version}-${hash}"`;
    this.entries.set(key, {
      value,
      serializedBuf,
      etag,
      expiresAt: Date.now() + ttlMs,
      storeSlug,
    });
    return { value, serializedBuf, etag };
  }

  invalidateStore(storeSlug: string): void {
    for (const [key, entry] of this.entries.entries()) {
      if (entry.storeSlug === storeSlug || entry.storeSlug === CACHE_CONFIG.PUBLIC_LIST_SENTINEL) {
        this.entries.delete(key);
      }
    }
  }

  invalidateAll(): void {
    this.version += 1;
    this.entries.clear();
  }

  size(): number {
    return this.entries.size;
  }
}
