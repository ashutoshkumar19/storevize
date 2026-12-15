import { BadRequestException, Injectable, ServiceUnavailableException } from '@nestjs/common';

export type VaultSecretCategory = 'payments' | 'connectors' | 'integrations';

export interface VaultSecretMetadata {
  configuredKeys: string[];
  maskedPreviews: Record<string, string>;
  updatedAt?: string;
}

interface CacheEntry {
  data: Record<string, string>;
  updatedAt?: string;
  expiresAt: number;
}

const SAFE_SEGMENT_RE = /^[a-zA-Z0-9_-]{1,80}$/;
const CACHE_TTL_MS = 60_000;
const VAULT_HTTP_TIMEOUT_MS = 5_000;

function assertSafeSegment(value: string, label: string): string {
  const clean = (value || '').trim();
  if (!SAFE_SEGMENT_RE.test(clean)) {
    throw new BadRequestException(`Invalid Vault ${label} identifier.`);
  }
  return clean;
}

function maskSecretValue(val: string): string {
  const trimmed = val.trim();
  if (!trimmed) return '';
  if (trimmed.length <= 6) return '••••••';
  return `${trimmed.slice(0, 3)}••••${trimmed.slice(-3)}`;
}

@Injectable()
export class VaultService {
  private readonly cache = new Map<string, CacheEntry>();

  isEnabled(): boolean {
    return process.env.ENABLE_VAULT === 'true';
  }

  private getAddr(): string {
    return (process.env.VAULT_ADDR || 'http://127.0.0.1:8200').replace(/\/+$/, '');
  }

  private getToken(): string {
    return (process.env.VAULT_TOKEN || '').trim();
  }

  private getMount(): string {
    return (process.env.VAULT_KV_MOUNT || 'secret').replace(/^\/+|\/+$/g, '');
  }

  private buildPath(tenantId: string, storeId: string, category: VaultSecretCategory, provider: string): string {
    const t = assertSafeSegment(tenantId, 'tenant');
    const s = assertSafeSegment(storeId, 'store');
    const c = assertSafeSegment(category, 'category');
    const p = assertSafeSegment(provider, 'provider');
    return `tenants/${t}/stores/${s}/${c}/${p}`;
  }

  private buildHeaders(): Record<string, string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    const token = this.getToken();
    if (token) {
      headers['X-Vault-Token'] = token;
    }
    const ns = (process.env.VAULT_NAMESPACE || '').trim();
    if (ns) {
      headers['X-Vault-Namespace'] = ns;
    }
    return headers;
  }

  private assertConfigured(): void {
    if (!this.isEnabled()) {
      throw new BadRequestException('HashiCorp Vault is disabled (ENABLE_VAULT=false).');
    }
    if (!this.getToken()) {
      throw new ServiceUnavailableException('VAULT_TOKEN is not configured on the server.');
    }
  }

  async checkHealth(): Promise<{ enabled: boolean; connected: boolean; kvMount: string }> {
    if (!this.isEnabled()) {
      return { enabled: false, connected: false, kvMount: this.getMount() };
    }
    try {
      const res = await fetch(`${this.getAddr()}/v1/sys/health`, {
        method: 'GET',
        headers: this.buildHeaders(),
        signal: AbortSignal.timeout(3_000),
      });
      // Vault returns 200 (initialized, unsealed, active), 429 (standby), 472/473 (DR/perf standby)
      const ok = res.status === 200 || res.status === 429 || res.status === 472 || res.status === 473;
      return { enabled: true, connected: ok, kvMount: this.getMount() };
    } catch {
      return { enabled: true, connected: false, kvMount: this.getMount() };
    }
  }

  getCachedSecrets(
    tenantId: string,
    storeId: string,
    category: VaultSecretCategory,
    provider: string,
  ): Record<string, string> {
    if (!this.isEnabled()) return {};
    const path = this.buildPath(tenantId, storeId, category, provider);
    const hit = this.cache.get(path);
    return hit ? hit.data : {};
  }

  async resolveSecrets(
    tenantId: string,
    storeId: string,
    category: VaultSecretCategory,
    provider: string,
  ): Promise<Record<string, string>> {
    if (!this.isEnabled()) return {};
    const path = this.buildPath(tenantId, storeId, category, provider);
    const hit = this.cache.get(path);
    if (hit && hit.expiresAt > Date.now()) {
      return hit.data;
    }

    if (!this.getToken()) return {};

    try {
      const url = `${this.getAddr()}/v1/${this.getMount()}/data/${path}`;
      const res = await fetch(url, {
        method: 'GET',
        headers: this.buildHeaders(),
        signal: AbortSignal.timeout(VAULT_HTTP_TIMEOUT_MS),
      });
      if (res.status === 404) {
        this.cache.set(path, { data: {}, expiresAt: Date.now() + CACHE_TTL_MS });
        return {};
      }
      if (!res.ok) {
        return hit?.data ?? {};
      }
      const json = (await res.json()) as {
        data?: { data?: Record<string, unknown>; metadata?: { created_time?: string } };
      };
      const raw = json?.data?.data ?? {};
      const normalized: Record<string, string> = {};
      for (const [k, v] of Object.entries(raw)) {
        if (typeof v === 'string' && v.trim().length > 0) {
          normalized[k] = v;
        }
      }
      this.cache.set(path, {
        data: normalized,
        updatedAt: json?.data?.metadata?.created_time,
        expiresAt: Date.now() + CACHE_TTL_MS,
      });
      return normalized;
    } catch {
      return hit?.data ?? {};
    }
  }

  async resolveSecretValue(
    tenantId: string,
    storeId: string,
    category: VaultSecretCategory,
    provider: string,
    key: string,
  ): Promise<string> {
    if (this.isEnabled()) {
      const secrets = await this.resolveSecrets(tenantId, storeId, category, provider);
      if (secrets[key]) return secrets[key];
    }
    return process.env[key] || '';
  }

  getCachedOrEnv(
    tenantId: string,
    storeId: string,
    category: VaultSecretCategory,
    provider: string,
    key: string,
  ): string {
    if (this.isEnabled()) {
      const cached = this.getCachedSecrets(tenantId, storeId, category, provider);
      if (cached[key]) return cached[key];
    }
    return process.env[key] || '';
  }

  async getSecretMetadata(
    tenantId: string,
    storeId: string,
    category: VaultSecretCategory,
    provider: string,
  ): Promise<VaultSecretMetadata> {
    if (!this.isEnabled()) {
      return { configuredKeys: [], maskedPreviews: {} };
    }
    const data = await this.resolveSecrets(tenantId, storeId, category, provider);
    const path = this.buildPath(tenantId, storeId, category, provider);
    const hit = this.cache.get(path);
    const configuredKeys = Object.keys(data);
    const maskedPreviews: Record<string, string> = {};
    for (const k of configuredKeys) {
      maskedPreviews[k] = maskSecretValue(data[k]);
    }
    return {
      configuredKeys,
      maskedPreviews,
      updatedAt: hit?.updatedAt,
    };
  }

  async writeSecrets(
    tenantId: string,
    storeId: string,
    category: VaultSecretCategory,
    provider: string,
    incoming: Record<string, string>,
  ): Promise<VaultSecretMetadata> {
    this.assertConfigured();
    const path = this.buildPath(tenantId, storeId, category, provider);
    const existing = await this.resolveSecrets(tenantId, storeId, category, provider);
    const merged: Record<string, string> = { ...existing };

    for (const [k, v] of Object.entries(incoming)) {
      if (!/^[A-Z0-9_]{2,80}$/.test(k)) {
        throw new BadRequestException(`Invalid secret key "${k}". Use uppercase alphanumeric + underscores.`);
      }
      const trimmed = typeof v === 'string' ? v.trim() : '';
      if (trimmed) {
        merged[k] = trimmed;
      }
    }

    const url = `${this.getAddr()}/v1/${this.getMount()}/data/${path}`;
    let res: Response;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: this.buildHeaders(),
        body: JSON.stringify({ data: merged }),
        signal: AbortSignal.timeout(VAULT_HTTP_TIMEOUT_MS),
      });
    } catch (err) {
      throw new ServiceUnavailableException(
        `Unable to reach HashiCorp Vault at ${this.getAddr()}: ${err instanceof Error ? err.message : 'network error'}`,
      );
    }

    if (!res.ok) {
      throw new ServiceUnavailableException(`HashiCorp Vault rejected secret write (HTTP ${res.status}).`);
    }

    const now = new Date().toISOString();
    this.cache.set(path, {
      data: merged,
      updatedAt: now,
      expiresAt: Date.now() + CACHE_TTL_MS,
    });

    const configuredKeys = Object.keys(merged);
    const maskedPreviews: Record<string, string> = {};
    for (const k of configuredKeys) {
      maskedPreviews[k] = maskSecretValue(merged[k]);
    }
    return { configuredKeys, maskedPreviews, updatedAt: now };
  }

  async deleteSecrets(
    tenantId: string,
    storeId: string,
    category: VaultSecretCategory,
    provider: string,
  ): Promise<{ deleted: boolean }> {
    this.assertConfigured();
    const path = this.buildPath(tenantId, storeId, category, provider);
    const url = `${this.getAddr()}/v1/${this.getMount()}/metadata/${path}`;
    try {
      const res = await fetch(url, {
        method: 'DELETE',
        headers: this.buildHeaders(),
        signal: AbortSignal.timeout(VAULT_HTTP_TIMEOUT_MS),
      });
      if (!res.ok && res.status !== 404) {
        throw new ServiceUnavailableException(`HashiCorp Vault rejected secret delete (HTTP ${res.status}).`);
      }
      this.cache.delete(path);
      return { deleted: true };
    } catch (err) {
      if (err instanceof ServiceUnavailableException) throw err;
      throw new ServiceUnavailableException(
        `Unable to reach HashiCorp Vault at ${this.getAddr()}: ${err instanceof Error ? err.message : 'network error'}`,
      );
    }
  }
}
