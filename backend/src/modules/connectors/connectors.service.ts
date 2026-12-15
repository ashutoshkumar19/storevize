import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import crypto from 'node:crypto';
import { roundMoney } from '../../../../shared/commerce-engine';
import {
  ALL_CONNECTORS,
  CONNECTOR_MAP,
  VALID_CONNECTOR_PROVIDERS,
  VALID_LOGISTICS_PROVIDERS,
  VALID_MARKETPLACE_PROVIDERS,
  buildCarrierBookingPayload,
  buildMarketplaceProductPayload,
  calculateCarrierQuotes,
  calculateVolumetricWeightKg,
  computeChannelPrice,
  computeMarketplaceSettlement,
  generateExternalListingId,
  generateMarketplaceCatalogFeedCsv,
  generateProviderAwb,
  getNextTrackingMilestone,
  isAllowedConnectorHost,
} from '../../../../shared/connector-catalog';
import {
  APP_IDENTITY,
  CURRENCY_DEFAULTS,
  ID_PREFIXES,
  LOGISTICS_DEFAULTS,
  RBAC_ROLES,
} from '../../../../shared/constants';
import type {
  CodRemittanceRecord,
  ConnectorConfigRecord,
  ConnectorProviderId,
  DatabaseState,
  LogisticsManifestRecord,
  LogisticsProviderId,
  LogisticsShipmentRecord,
  MarketplaceListingMapping,
  MarketplaceProviderId,
  MerchantUser,
  Order,
} from '../../../../shared/types';
import { makeId, parseDto, resolveCurrencyRate } from '../../common/validation.util';
import { CONNECTOR_RUNTIME_CONFIG } from '../../config/backend.config';
import { getEnvironmentMode, getServerSigningSecret } from '../../core/security/runtime-secret';
import {
  BookShipmentSchema,
  ManifestSchema,
  MappingSchema,
  NdrActionSchema,
  PullOrdersSchema,
  RateQuoteSchema,
  SchedulePickupSchema,
  SettleCodSchema,
  SimulateWebhookSchema,
  UpdateConnectorSchema,
  type ConnectorEnvStatusItem,
  type LiveDispatchResult,
} from '../../dto/connectors.dto';
import { VaultService } from '../../core/security/vault.service';
import { AuthService } from '../auth/auth.service';
import { ConnectorsRepository } from './connectors.repository';

export type { ConnectorEnvStatusItem, LiveDispatchResult };

interface CircuitBreakerState {
  failures: number;
  state: 'closed' | 'open' | 'half_open';
  openedAt?: number;
}

function assertValidProvider(provider: string): ConnectorProviderId {
  if (!VALID_CONNECTOR_PROVIDERS.includes(provider as ConnectorProviderId)) {
    throw new BadRequestException(`Unknown connector provider "${provider}".`);
  }
  return provider as ConnectorProviderId;
}

function assertMarketplaceProvider(provider: string): MarketplaceProviderId {
  if (!VALID_MARKETPLACE_PROVIDERS.includes(provider as MarketplaceProviderId)) {
    throw new BadRequestException(`Unknown marketplace connector "${provider}".`);
  }
  return provider as MarketplaceProviderId;
}

function assertLogisticsProvider(provider: string): LogisticsProviderId {
  if (!VALID_LOGISTICS_PROVIDERS.includes(provider as LogisticsProviderId)) {
    throw new BadRequestException(`Unknown logistics connector "${provider}".`);
  }
  return provider as LogisticsProviderId;
}

@Injectable()
export class ConnectorsService {
  private readonly breakers = new Map<ConnectorProviderId, CircuitBreakerState>();
  private readonly oauthTokenCache = new Map<string, { token: string; expiresAt: number }>();

  constructor(
    @Inject(ConnectorsRepository) private readonly connectorsRepo: ConnectorsRepository,
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(VaultService) private readonly vault: VaultService,
  ) {}

  getEnvStatus(
    provider: ConnectorProviderId,
    vaultSecrets?: Record<string, string>,
  ): {
    configured: boolean;
    vars: ConnectorEnvStatusItem[];
  } {
    const def = CONNECTOR_MAP[provider];
    const vars: ConnectorEnvStatusItem[] = def.envVars.map((v) => {
      const val = (vaultSecrets?.[v.key] && vaultSecrets[v.key].trim()) || process.env[v.key] || '';
      return {
        key: v.key,
        description: v.description,
        requiredForLive: v.requiredForLive,
        configured: val.trim().length > 0,
      };
    });
    const requiredVars = vars.filter((v) => v.requiredForLive);
    const configured = requiredVars.length === 0 ? true : requiredVars.every((v) => v.configured);
    return { configured, vars };
  }

  getCircuitBreakerStatus(provider: ConnectorProviderId): {
    state: 'closed' | 'open' | 'half_open';
    failures: number;
  } {
    const entry = this.breakers.get(provider);
    if (!entry) return { state: 'closed', failures: 0 };
    if (entry.state === 'open' && entry.openedAt && Date.now() - entry.openedAt >= CONNECTOR_RUNTIME_CONFIG.CB_COOLDOWN_MS) {
      entry.state = 'half_open';
    }
    return { state: entry.state, failures: entry.failures };
  }

  private recordSuccess(provider: ConnectorProviderId): void {
    this.breakers.set(provider, { failures: 0, state: 'closed' });
  }

  private recordFailure(provider: ConnectorProviderId): void {
    const current = this.breakers.get(provider) ?? { failures: 0, state: 'closed' as const };
    const failures = current.failures + 1;
    if (failures >= CONNECTOR_RUNTIME_CONFIG.CB_FAILURE_THRESHOLD) {
      this.breakers.set(provider, { failures, state: 'open', openedAt: Date.now() });
    } else {
      this.breakers.set(provider, { failures, state: 'closed' });
    }
  }

  private async fetchCachedOAuthToken(
    cacheKey: string,
    fetcher: () => Promise<{ token: string; expiresInSec?: number }>,
  ): Promise<string> {
    const cached = this.oauthTokenCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now() + 30_000) {
      return cached.token;
    }
    const fresh = await fetcher();
    const ttlMs = Math.max(60_000, ((fresh.expiresInSec || 3600) - 30) * 1000);
    this.oauthTokenCache.set(cacheKey, { token: fresh.token, expiresAt: Date.now() + ttlMs });
    return fresh.token;
  }

  private async resolveProviderAuthHeaders(
    provider: ConnectorProviderId,
    vaultSecrets?: Record<string, string>,
    storeId = 'global',
  ): Promise<Record<string, string>> {
    const sec = (key: string): string => (vaultSecrets?.[key] && vaultSecrets[key].trim()) || process.env[key] || '';
    const cacheKey = `${storeId}:${provider}`;

    switch (provider) {
      case 'amazon': {
        const clientId = sec('AMAZON_LWA_CLIENT_ID');
        const clientSecret = sec('AMAZON_LWA_CLIENT_SECRET');
        const refreshToken = sec('AMAZON_REFRESH_TOKEN');
        if (clientId && clientSecret && refreshToken) {
          const accessToken = await this.fetchCachedOAuthToken(cacheKey, async () => {
            const res = await fetch('https://api.amazon.com/auth/o2/token', {
              method: 'POST',
              headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
              body: new URLSearchParams({
                grant_type: 'refresh_token',
                refresh_token: refreshToken,
                client_id: clientId,
                client_secret: clientSecret,
              }).toString(),
              signal: AbortSignal.timeout(6000),
            });
            const json = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number };
            if (!res.ok || !json.access_token) throw new Error('Amazon LWA OAuth token exchange failed');
            return { token: json.access_token, expiresInSec: json.expires_in };
          });
          return { 'x-amz-access-token': accessToken };
        }
        return { 'x-amz-access-token': refreshToken };
      }
      case 'flipkart': {
        const appId = sec('FLIPKART_APP_ID');
        const appSecret = sec('FLIPKART_APP_SECRET');
        if (appId && appSecret) {
          const accessToken = await this.fetchCachedOAuthToken(cacheKey, async () => {
            const auth = Buffer.from(`${appId}:${appSecret}`).toString('base64');
            const res = await fetch(
              'https://api.flipkart.net/oauth-service/oauth/token?grant_type=client_credentials&scope=Seller_Api',
              {
                method: 'POST',
                headers: { Authorization: `Basic ${auth}` },
                signal: AbortSignal.timeout(6000),
              },
            );
            const json = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number };
            if (!res.ok || !json.access_token) throw new Error('Flipkart OAuth token exchange failed');
            return { token: json.access_token, expiresInSec: json.expires_in };
          });
          return { Authorization: `Bearer ${accessToken}` };
        }
        return { Authorization: `Bearer ${appSecret}` };
      }
      case 'snapdeal':
        return {
          'X-Auth-Token': sec('SNAPDEAL_AUTH_TOKEN'),
          ClientId: sec('SNAPDEAL_CLIENT_ID'),
        };
      case 'myntra':
        return {
          'X-Partner-Id': sec('MYNTRA_PARTNER_ID'),
          Authorization: `Bearer ${sec('MYNTRA_API_SECRET')}`,
        };
      case 'nykaa':
        return { Authorization: `Bearer ${sec('NYKAA_API_TOKEN')}` };
      case 'nykaa_fashion':
        return { 'X-Api-Key': sec('NYKAA_FASHION_API_KEY') };
      case 'indiamart':
        return { 'X-IndiaMART-CRM-Key': sec('INDIAMART_CRM_KEY') };
      case 'ebay': {
        const clientId = sec('EBAY_CLIENT_ID');
        const clientSecret = sec('EBAY_CLIENT_SECRET');
        const refreshToken = sec('EBAY_REFRESH_TOKEN');
        if (clientId && clientSecret && refreshToken) {
          const accessToken = await this.fetchCachedOAuthToken(cacheKey, async () => {
            const auth = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
            const res = await fetch('https://api.ebay.com/identity/v1/oauth2/token', {
              method: 'POST',
              headers: {
                Authorization: `Basic ${auth}`,
                'Content-Type': 'application/x-www-form-urlencoded',
              },
              body: new URLSearchParams({
                grant_type: 'refresh_token',
                refresh_token: refreshToken,
              }).toString(),
              signal: AbortSignal.timeout(6000),
            });
            const json = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number };
            if (!res.ok || !json.access_token) throw new Error('eBay OAuth token exchange failed');
            return { token: json.access_token, expiresInSec: json.expires_in };
          });
          return { Authorization: `Bearer ${accessToken}` };
        }
        return { Authorization: `Bearer ${refreshToken}` };
      }
      case 'meesho':
        return { Authorization: `Bearer ${sec('MEESHO_API_TOKEN')}` };
      case 'jiomart':
        return { 'X-Api-Key': sec('JIOMART_API_KEY') };
      case 'walmart': {
        const clientId = sec('WALMART_CLIENT_ID');
        const clientSecret = sec('WALMART_CLIENT_SECRET');
        const correlationId = crypto.randomUUID();
        if (clientId && clientSecret) {
          const accessToken = await this.fetchCachedOAuthToken(cacheKey, async () => {
            const auth = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
            const res = await fetch('https://marketplace.api.walmart.com/v3/token', {
              method: 'POST',
              headers: {
                Authorization: `Basic ${auth}`,
                'WM_QOS.CORRELATION_ID': correlationId,
                Accept: 'application/json',
                'Content-Type': 'application/x-www-form-urlencoded',
              },
              body: 'grant_type=client_credentials',
              signal: AbortSignal.timeout(6000),
            });
            const json = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number };
            if (!res.ok || !json.access_token) throw new Error('Walmart OAuth token exchange failed');
            return { token: json.access_token, expiresInSec: json.expires_in };
          });
          return {
            'WM_QOS.CORRELATION_ID': correlationId,
            'WM_SEC.ACCESS_TOKEN': accessToken,
          };
        }
        return {
          'WM_QOS.CORRELATION_ID': correlationId,
          Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`,
        };
      }
      case 'etsy':
        return {
          'x-api-key': sec('ETSY_API_KEY'),
          ...(sec('ETSY_ACCESS_TOKEN') ? { Authorization: `Bearer ${sec('ETSY_ACCESS_TOKEN')}` } : {}),
        };
      case 'shiprocket': {
        const staticToken = sec('SHIPROCKET_API_TOKEN');
        if (staticToken) return { Authorization: `Bearer ${staticToken}` };
        const email = sec('SHIPROCKET_EMAIL');
        const password = sec('SHIPROCKET_PASSWORD');
        if (email && password) {
          const token = await this.fetchCachedOAuthToken(cacheKey, async () => {
            const res = await fetch('https://apiv2.shiprocket.in/v1/external/auth/login', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ email, password }),
              signal: AbortSignal.timeout(6000),
            });
            const json = (await res.json().catch(() => ({}))) as { token?: string };
            if (!res.ok || !json.token) throw new Error('Shiprocket email/password login failed');
            return { token: json.token, expiresInSec: 8 * 86_400 };
          });
          return { Authorization: `Bearer ${token}` };
        }
        return { Authorization: '' };
      }
      case 'delhivery':
        return { Authorization: `Token ${sec('DELHIVERY_API_TOKEN')}` };
      case 'dhl':
        return {
          Authorization: `Basic ${Buffer.from(`${sec('DHL_API_KEY')}:${sec('DHL_API_SECRET')}`).toString('base64')}`,
        };
      case 'bluedart':
        return {
          JWTToken: sec('BLUEDART_LICENSE_KEY'),
          LoginID: sec('BLUEDART_LOGIN_ID'),
        };
      case 'fedex': {
        const clientId = sec('FEDEX_CLIENT_ID');
        const clientSecret = sec('FEDEX_CLIENT_SECRET');
        if (clientId && clientSecret) {
          const accessToken = await this.fetchCachedOAuthToken(cacheKey, async () => {
            const res = await fetch('https://apis.fedex.com/oauth/token', {
              method: 'POST',
              headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
              body: new URLSearchParams({
                grant_type: 'client_credentials',
                client_id: clientId,
                client_secret: clientSecret,
              }).toString(),
              signal: AbortSignal.timeout(6000),
            });
            const json = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number };
            if (!res.ok || !json.access_token) throw new Error('FedEx OAuth token exchange failed');
            return { token: json.access_token, expiresInSec: json.expires_in };
          });
          return { Authorization: `Bearer ${accessToken}` };
        }
        return { Authorization: `Bearer ${clientSecret}` };
      }
      case 'xpressbees': {
        const staticToken = sec('XPRESSBEES_API_TOKEN');
        if (staticToken) return { Authorization: `Bearer ${staticToken}` };
        const email = sec('XPRESSBEES_EMAIL');
        const password = sec('XPRESSBEES_PASSWORD');
        if (email && password) {
          const token = await this.fetchCachedOAuthToken(cacheKey, async () => {
            const res = await fetch('https://shipment.xpressbees.com/api/users/login', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ email, password }),
              signal: AbortSignal.timeout(6000),
            });
            const json = (await res.json().catch(() => ({}))) as { data?: string };
            if (!res.ok || !json.data) throw new Error('Xpressbees login failed');
            return { token: json.data, expiresInSec: 12 * 3600 };
          });
          return { Authorization: `Bearer ${token}` };
        }
        return { Authorization: '' };
      }
      case 'shadowfax':
        return { Authorization: `Token ${sec('SHADOWFAX_API_TOKEN')}` };
      case 'india_post':
        return {
          'X-API-Key': sec('INDIAPOST_API_KEY'),
          'X-Customer-Id': sec('INDIAPOST_CUSTOMER_ID'),
        };
      case 'dtdc':
        return { 'api-key': sec('DTDC_API_KEY') };
      case 'ecom_express':
        return {
          Authorization: `Basic ${Buffer.from(`${sec('ECOM_EXPRESS_USERNAME')}:${sec('ECOM_EXPRESS_PASSWORD')}`).toString('base64')}`,
        };
    }
  }

  async dispatchLiveRequest(
    provider: ConnectorProviderId,
    relativePath: string,
    options: { method?: 'GET' | 'POST' | 'PUT'; body?: unknown; tenantId?: string; storeId?: string } = {},
  ): Promise<LiveDispatchResult> {
    const def = CONNECTOR_MAP[provider];
    const cleanPath = relativePath.startsWith('/') ? relativePath : `/${relativePath}`;
    const targetUrl = `${def.officialBaseUrl.replace(/\/$/, '')}${cleanPath}`;

    if (!isAllowedConnectorHost(provider, targetUrl)) {
      return {
        ok: false,
        statusCode: 400,
        durationMs: 0,
        error: `Blocked outbound request to non-allowlisted host for ${provider}.`,
      };
    }

    const cb = this.getCircuitBreakerStatus(provider);
    if (cb.state === 'open') {
      return {
        ok: false,
        statusCode: 503,
        durationMs: 0,
        error: `Circuit breaker OPEN for ${def.shortName} after ${cb.failures} consecutive upstream failures. Retrying automatically after cooldown.`,
      };
    }

    const vaultSecrets =
      options.tenantId && options.storeId && this.vault.isEnabled()
        ? await this.vault.resolveSecrets(options.tenantId, options.storeId, 'connectors', provider)
        : undefined;

    let authHeaders: Record<string, string>;
    try {
      authHeaders = await this.resolveProviderAuthHeaders(provider, vaultSecrets, options.storeId);
    } catch (err) {
      this.recordFailure(provider);
      return {
        ok: false,
        statusCode: 401,
        durationMs: 0,
        error: err instanceof Error ? err.message : 'OAuth token exchange failed.',
      };
    }

    const headers: Record<string, string> = {
      Accept: 'application/json',
      'User-Agent': CONNECTOR_RUNTIME_CONFIG.USER_AGENT,
      ...authHeaders,
    };
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }

    const t0 = performance.now();
    let lastError = 'Upstream provider unreachable';
    let lastStatus = 502;

    for (let attempt = 0; attempt <= CONNECTOR_RUNTIME_CONFIG.LIVE_HTTP_MAX_RETRIES; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), CONNECTOR_RUNTIME_CONFIG.LIVE_HTTP_TIMEOUT_MS);
      try {
        const res = await fetch(targetUrl, {
          method: options.method || 'GET',
          headers,
          body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
          signal: controller.signal,
        });
        clearTimeout(timer);
        lastStatus = res.status;
        const text = await res.text();
        let parsed: unknown = text;
        try {
          parsed = text ? JSON.parse(text) : undefined;
        } catch {
          // keep raw text
        }

        if (res.ok) {
          this.recordSuccess(provider);
          return {
            ok: true,
            statusCode: res.status,
            durationMs: Number((performance.now() - t0).toFixed(1)),
            body: parsed,
          };
        }

        lastError = `${def.shortName} returned HTTP ${res.status}`;
        if (res.status < 500 && res.status !== 429) {
          this.recordFailure(provider);
          return {
            ok: false,
            statusCode: res.status,
            durationMs: Number((performance.now() - t0).toFixed(1)),
            body: parsed,
            error: lastError,
          };
        }
      } catch (err) {
        clearTimeout(timer);
        lastError = err instanceof Error ? err.message : 'Network error';
      }

      if (attempt < CONNECTOR_RUNTIME_CONFIG.LIVE_HTTP_MAX_RETRIES) {
        await new Promise((r) => setTimeout(r, CONNECTOR_RUNTIME_CONFIG.RETRY_BASE_DELAY_MS * Math.pow(2, attempt)));
      }
    }

    this.recordFailure(provider);
    return {
      ok: false,
      statusCode: lastStatus,
      durationMs: Number((performance.now() - t0).toFixed(1)),
      error: lastError,
    };
  }

  private async assertLiveSyncSuccess(
    storeId: string,
    tenantId: string,
    provider: ConnectorProviderId,
    operation: string,
    relativePath: string,
    options: { method?: 'GET' | 'POST' | 'PUT'; body?: unknown } = {},
  ): Promise<LiveDispatchResult | null> {
    const cfg = this.connectorsRepo
      .findStoreConnectors(storeId, tenantId)
      .find((c) => c.provider === provider);
    if (!cfg || cfg.mode !== 'live') return null;

    const def = CONNECTOR_MAP[provider];
    const res = await this.dispatchLiveRequest(provider, relativePath, {
      ...options,
      tenantId,
      storeId,
    });
    if (!res.ok) {
      await this.connectorsRepo.runTransaction((draft) => {
        this.ensureStoreConnectors(draft, storeId, tenantId);
        draft.connectorSyncLogs!.unshift({
          id: makeId(ID_PREFIXES.SYNC_LOG),
          storeId,
          tenantId,
          provider,
          kind: def.kind,
          operation,
          mode: 'live',
          status: 'failed',
          recordsAffected: 0,
          durationMs: res.durationMs,
          detail: `Live ${operation} to ${def.shortName} failed (${res.statusCode}): ${res.error || 'Upstream error'}`,
          at: new Date().toISOString(),
        });
      });
      throw new BadRequestException(
        `Live ${def.shortName} ${operation} failed (HTTP ${res.statusCode}): ${res.error || 'Upstream API rejected request.'}`,
      );
    }
    return res;
  }

  signWebhookPayload(storeSlug: string, provider: ConnectorProviderId, rawPayload: string): string {
    const secret = process.env.CONNECTOR_WEBHOOK_SECRET || getServerSigningSecret();
    return crypto
      .createHmac('sha256', secret)
      .update(`${storeSlug}:${provider}:${rawPayload}`)
      .digest('hex');
  }

  verifyWebhookSignature(
    storeSlug: string,
    provider: ConnectorProviderId,
    rawPayload: string,
    receivedSignature: string,
  ): boolean {
    if (!receivedSignature || typeof receivedSignature !== 'string') return false;
    const expected = this.signWebhookPayload(storeSlug, provider, rawPayload);
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(receivedSignature.trim(), 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  ensureStoreConnectors(draft: DatabaseState, storeId: string, tenantId: string): ConnectorConfigRecord[] {
    if (!draft.connectorConfigs) draft.connectorConfigs = [];
    if (!draft.marketplaceListings) draft.marketplaceListings = [];
    if (!draft.logisticsShipments) draft.logisticsShipments = [];
    if (!draft.logisticsManifests) draft.logisticsManifests = [];
    if (!draft.codRemittances) draft.codRemittances = [];
    if (!draft.connectorSyncLogs) draft.connectorSyncLogs = [];

    const existingForStore = draft.connectorConfigs.filter(
      (c) => c.storeId === storeId && c.tenantId === tenantId,
    );
    const existingProviders = new Set(existingForStore.map((c) => c.provider));
    const defaultWh = draft.warehouses.find((w) => w.storeId === storeId && w.tenantId === tenantId);
    const now = new Date().toISOString();
    const defaultEnabled = new Set<string>(CONNECTOR_RUNTIME_CONFIG.DEFAULT_ENABLED_CONNECTORS);

    for (const def of ALL_CONNECTORS) {
      if (existingProviders.has(def.provider)) continue;
      const enabled = defaultEnabled.has(def.provider);
      draft.connectorConfigs.push({
        id: `${ID_PREFIXES.CONNECTOR_CONFIG}${storeId.slice(-5)}_${def.provider}`,
        storeId,
        tenantId,
        provider: def.provider,
        kind: def.kind,
        enabled,
        mode: 'sandbox',
        status: enabled ? 'connected' : 'paused',
        fulfillmentModel: def.fulfillmentModels[0],
        pickupPincode: LOGISTICS_DEFAULTS.ORIGIN_PINCODE,
        warehouseId: defaultWh?.id,
        sellerAccountId: `${def.provider.toUpperCase()}-${storeId.slice(-4).toUpperCase()}`,
        priceMarkupPercent: def.kind === 'marketplace' ? LOGISTICS_DEFAULTS.DEFAULT_MARKUP_PERCENT : 0,
        inventoryBuffer: def.kind === 'marketplace' ? LOGISTICS_DEFAULTS.DEFAULT_INVENTORY_BUFFER : 0,
        autoSyncInventory: def.kind === 'marketplace',
        autoImportOrders: def.kind === 'marketplace',
        codEnabled: def.supportsCod ?? false,
        reversePickupEnabled: def.supportsReverseQc ?? false,
        defaultServiceType:
          def.provider === 'dhl' || def.provider === 'fedex'
            ? 'international'
            : def.provider === 'shadowfax'
              ? 'hyperlocal'
              : def.provider === 'bluedart'
                ? 'air'
                : 'surface',
        syncedProductCount: 0,
        importedOrderCount: 0,
        shipmentsBookedCount: 0,
        updatedAt: now,
      });
    }

    return draft.connectorConfigs.filter((c) => c.storeId === storeId && c.tenantId === tenantId);
  }

  async listConnectors(user: MerchantUser, storeId: string) {
    const store = this.auth.assertStoreAccess(user, storeId);
    const configs = await this.connectorsRepo.runTransaction((draft) =>
      this.ensureStoreConnectors(draft, storeId, user.tenantId),
    );
    const ws = this.connectorsRepo.getStoreConnectorWorkspace(storeId, user.tenantId);

    const vaultEnabled = this.vault.isEnabled();
    const secretsByProvider = new Map<string, Record<string, string>>();
    if (vaultEnabled) {
      await Promise.all(
        configs.map(async (cfg) => {
          const secrets = await this.vault.resolveSecrets(user.tenantId, storeId, 'connectors', cfg.provider);
          secretsByProvider.set(cfg.provider, secrets);
        }),
      );
    }

    const enriched = configs.map((cfg) => {
      const def = CONNECTOR_MAP[cfg.provider];
      const vaultSecrets = secretsByProvider.get(cfg.provider);
      const env = this.getEnvStatus(cfg.provider, vaultSecrets);
      const cb = this.getCircuitBreakerStatus(cfg.provider);
      return {
        ...cfg,
        meta: def,
        envStatus: env.vars,
        credentialsConfigured: env.configured,
        vaultConfigured: Boolean(vaultSecrets && Object.keys(vaultSecrets).length > 0),
        circuitBreaker: cb,
        webhookUrlPath: `${APP_IDENTITY.API_BASE_PATH}/webhooks/connectors/${store.slug}/${cfg.provider}`,
      };
    });

    const settlements = VALID_MARKETPLACE_PROVIDERS.map((mp) =>
      computeMarketplaceSettlement(mp, ws.storeOrders),
    );

    return {
      vaultEnabled,
      connectors: enriched,
      summary: {
        totalConnectors: ALL_CONNECTORS.length,
        marketplaceCount: VALID_MARKETPLACE_PROVIDERS.length,
        logisticsCount: VALID_LOGISTICS_PROVIDERS.length,
        activeConnectors: configs.filter((c) => c.enabled).length,
      },
      listings: ws.listings,
      shipments: ws.shipments,
      manifests: ws.manifests,
      codRemittances: ws.codRemittances,
      syncLogs: ws.syncLogs,
      settlements,
      warehouses: ws.warehouses,
      shippableOrders: ws.storeOrders.slice(0, 40).map((o) => ({
        id: o.id,
        orderNumber: o.orderNumber,
        customerName: o.customerName,
        status: o.status,
        fulfillmentStatus: o.fulfillmentStatus,
        paymentProvider: o.paymentProvider,
        total: o.total,
        currency: o.currency,
        shippingAddress: o.shippingAddress,
        trackingNumber: o.trackingNumber,
        carrier: o.carrier,
      })),
    };
  }

  async updateConnector(user: MerchantUser, storeId: string, providerRaw: string, body: unknown) {
    this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_MANAGERS);
    const provider = assertValidProvider(providerRaw);

    const patch = parseDto(UpdateConnectorSchema, body, 'Invalid connector configuration.');
    const vaultSecrets = this.vault.isEnabled()
      ? await this.vault.resolveSecrets(user.tenantId, storeId, 'connectors', provider)
      : undefined;
    const env = this.getEnvStatus(provider, vaultSecrets);
    if (patch.mode === 'live' && !env.configured) {
      const missing = env.vars.filter((v) => v.requiredForLive && !v.configured).map((v) => v.key);
      throw new BadRequestException(
        `Cannot enable Live mode for ${CONNECTOR_MAP[provider].shortName}: missing server environment secrets (${missing.join(', ')}). Keep Sandbox mode or configure${this.vault.isEnabled() ? ' HashiCorp Vault /' : ''} server secrets first.`,
      );
    }

    const updated = await this.connectorsRepo.runTransaction((draft) => {
      this.ensureStoreConnectors(draft, storeId, user.tenantId);
      const cfg = draft.connectorConfigs!.find(
        (c) => c.storeId === storeId && c.tenantId === user.tenantId && c.provider === provider,
      )!;
      if (patch.enabled !== undefined) {
        cfg.enabled = patch.enabled;
        cfg.status = patch.enabled ? 'connected' : 'paused';
      }
      if (patch.mode !== undefined) cfg.mode = patch.mode;
      if (patch.fulfillmentModel !== undefined) cfg.fulfillmentModel = patch.fulfillmentModel;
      if (patch.pickupPincode !== undefined) cfg.pickupPincode = patch.pickupPincode;
      if (patch.warehouseId !== undefined) {
        const ownedWarehouse = draft.warehouses.some(
          (w) => w.id === patch.warehouseId && w.storeId === storeId && w.tenantId === user.tenantId,
        );
        if (!ownedWarehouse) {
          throw new BadRequestException('Selected warehouse does not belong to this store.');
        }
        cfg.warehouseId = patch.warehouseId;
      }
      if (patch.sellerAccountId !== undefined) cfg.sellerAccountId = patch.sellerAccountId;
      if (patch.priceMarkupPercent !== undefined) cfg.priceMarkupPercent = patch.priceMarkupPercent;
      if (patch.inventoryBuffer !== undefined) cfg.inventoryBuffer = patch.inventoryBuffer;
      if (patch.autoSyncInventory !== undefined) cfg.autoSyncInventory = patch.autoSyncInventory;
      if (patch.autoImportOrders !== undefined) cfg.autoImportOrders = patch.autoImportOrders;
      if (patch.codEnabled !== undefined) cfg.codEnabled = patch.codEnabled;
      if (patch.reversePickupEnabled !== undefined) cfg.reversePickupEnabled = patch.reversePickupEnabled;
      if (patch.defaultServiceType !== undefined) cfg.defaultServiceType = patch.defaultServiceType;
      cfg.updatedAt = new Date().toISOString();

      draft.auditLogs.unshift({
        id: makeId(ID_PREFIXES.AUDIT),
        tenantId: user.tenantId,
        storeId,
        actor: user.email,
        action: 'connector.configured',
        resource: `${provider} (${cfg.mode}, enabled=${cfg.enabled})`,
        at: cfg.updatedAt,
      });
      return cfg;
    });

    return { connector: updated };
  }

  async testConnectorHealth(user: MerchantUser, storeId: string, providerRaw: string) {
    this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_MANAGERS);
    const provider = assertValidProvider(providerRaw);
    const def = CONNECTOR_MAP[provider];
    const t0 = performance.now();

    const configs = await this.connectorsRepo.runTransaction((draft) =>
      this.ensureStoreConnectors(draft, storeId, user.tenantId),
    );
    const cfg = configs.find((c) => c.provider === provider)!;
    const vaultSecrets = this.vault.isEnabled()
      ? await this.vault.resolveSecrets(user.tenantId, storeId, 'connectors', provider)
      : undefined;
    const env = this.getEnvStatus(provider, vaultSecrets);

    let ok = true;
    let detail = `${def.shortName} sandbox protocol verified (${def.protocol}). Ready for catalog, order, and logistics workflows.`;
    let statusCode = 200;

    if (cfg.mode === 'live') {
      if (!env.configured) {
        ok = false;
        statusCode = 412;
        detail = `Missing required live server credentials for ${def.shortName}.`;
      } else {
        const probe = await this.dispatchLiveRequest(provider, '/', { method: 'GET', tenantId: user.tenantId, storeId });
        ok = probe.ok;
        statusCode = probe.statusCode;
        detail = probe.ok
          ? `Live handshake succeeded with ${def.officialBaseUrl} (${probe.durationMs}ms).`
          : probe.error || `Live handshake failed (${probe.statusCode}).`;
      }
    }

    const durationMs = Number((performance.now() - t0).toFixed(1));
    await this.connectorsRepo.runTransaction((draft) => {
      const target = draft.connectorConfigs!.find(
        (c) => c.storeId === storeId && c.tenantId === user.tenantId && c.provider === provider,
      )!;
      target.lastHealthCheckAt = new Date().toISOString();
      target.lastError = ok ? undefined : detail;
      target.status = ok ? (target.enabled ? 'connected' : 'paused') : 'error';
      draft.connectorSyncLogs!.unshift({
        id: makeId(ID_PREFIXES.SYNC_LOG),
        storeId,
        tenantId: user.tenantId,
        provider,
        kind: def.kind,
        operation: 'health_check',
        mode: cfg.mode,
        status: ok ? 'success' : 'failed',
        recordsAffected: 1,
        durationMs,
        detail,
        at: target.lastHealthCheckAt,
      });
    });

    return {
      ok,
      provider,
      mode: cfg.mode,
      statusCode,
      durationMs,
      credentialsConfigured: env.configured,
      circuitBreaker: this.getCircuitBreakerStatus(provider),
      detail,
    };
  }

  async pushMarketplaceCatalog(user: MerchantUser, storeId: string, providerRaw: string) {
    this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_MANAGERS);
    const provider = assertMarketplaceProvider(providerRaw);
    const def = CONNECTOR_MAP[provider];
    const t0 = performance.now();

    await this.assertLiveSyncSuccess(storeId, user.tenantId, provider, 'catalog_push', '/listings', {
      method: 'POST',
      body: { storeId, provider },
    });

    return this.connectorsRepo.runTransaction((draft) => {
      this.ensureStoreConnectors(draft, storeId, user.tenantId);
      const cfg = draft.connectorConfigs!.find(
        (c) => c.storeId === storeId && c.tenantId === user.tenantId && c.provider === provider,
      )!;
      const products = draft.products.filter(
        (p) => p.storeId === storeId && p.tenantId === user.tenantId && p.status === 'active',
      );
      const inrRate = resolveCurrencyRate(draft.currencies, CURRENCY_DEFAULTS.INR_CODE, CURRENCY_DEFAULTS.DEFAULT_INR_RATE);
      const exchangeRate = def.currency === CURRENCY_DEFAULTS.INR_CODE ? inrRate : 1;
      const now = new Date().toISOString();
      const samplePayloads: Record<string, unknown>[] = [];
      let pushedCount = 0;

      for (const product of products) {
        const existing = draft.marketplaceListings!.find(
          (l) => l.storeId === storeId && l.tenantId === user.tenantId && l.provider === provider && l.productId === product.id,
        );
        const totalStock = product.variants.length
          ? product.variants.reduce((s, v) => s + v.stock, 0)
          : product.stock;
        const allocatedStock = Math.max(0, totalStock - cfg.inventoryBuffer);
        const channelPrice = computeChannelPrice(product.price, cfg.priceMarkupPercent, exchangeRate);
        const externalListingId = existing?.externalListingId || generateExternalListingId(provider, product.sku);

        const nativePayload = buildMarketplaceProductPayload(
          provider,
          product,
          externalListingId,
          channelPrice,
          allocatedStock,
          def.currency,
        );
        if (samplePayloads.length < 2) samplePayloads.push(nativePayload);

        if (existing) {
          existing.localSku = product.sku;
          existing.channelPrice = channelPrice;
          existing.channelCurrency = def.currency;
          existing.allocatedStock = allocatedStock;
          existing.listingStatus = allocatedStock > 0 ? 'active' : 'out_of_stock';
          existing.lastPushedAt = now;
        } else {
          const mapping: MarketplaceListingMapping = {
            id: makeId(ID_PREFIXES.LISTING),
            storeId,
            tenantId: user.tenantId,
            provider,
            productId: product.id,
            localSku: product.sku,
            externalListingId,
            externalCategoryCode: product.categoryId || 'GENERAL',
            channelPrice,
            channelCurrency: def.currency,
            allocatedStock,
            listingStatus: allocatedStock > 0 ? 'active' : 'out_of_stock',
            lastPushedAt: now,
          };
          draft.marketplaceListings!.unshift(mapping);
        }
        pushedCount++;
      }

      cfg.enabled = true;
      cfg.status = 'connected';
      cfg.syncedProductCount = pushedCount;
      cfg.lastSyncAt = now;
      cfg.updatedAt = now;

      const durationMs = Number((performance.now() - t0).toFixed(1));
      draft.connectorSyncLogs!.unshift({
        id: makeId(ID_PREFIXES.SYNC_LOG),
        storeId,
        tenantId: user.tenantId,
        provider,
        kind: 'marketplace',
        operation: 'catalog_push',
        mode: cfg.mode,
        status: 'success',
        recordsAffected: pushedCount,
        durationMs,
        detail: `Pushed ${pushedCount} active SKUs to ${def.shortName} (${def.externalIdLabel} feed, markup ${cfg.priceMarkupPercent}%, buffer ${cfg.inventoryBuffer}).`,
        at: now,
      });

      return { pushed: pushedCount, pushedCount, mode: cfg.mode, currency: def.currency, samplePayloads };
    });
  }

  async syncMarketplaceInventory(user: MerchantUser, storeId: string, providerRaw: string) {
    this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_MANAGERS);
    const provider = assertMarketplaceProvider(providerRaw);
    const def = CONNECTOR_MAP[provider];
    const t0 = performance.now();

    await this.assertLiveSyncSuccess(storeId, user.tenantId, provider, 'inventory_sync', '/inventory', {
      method: 'POST',
      body: { storeId, provider },
    });

    return this.connectorsRepo.runTransaction((draft) => {
      this.ensureStoreConnectors(draft, storeId, user.tenantId);
      const cfg = draft.connectorConfigs!.find(
        (c) => c.storeId === storeId && c.tenantId === user.tenantId && c.provider === provider,
      )!;
      const listings = draft.marketplaceListings!.filter(
        (l) => l.storeId === storeId && l.tenantId === user.tenantId && l.provider === provider,
      );
      const now = new Date().toISOString();
      let updated = 0;

      const storeWhIds = new Set(
        draft.warehouses.filter((w) => w.storeId === storeId && w.tenantId === user.tenantId).map((w) => w.id),
      );
      for (const listing of listings) {
        const product = draft.products.find(
          (p) => p.id === listing.productId && p.storeId === storeId && p.tenantId === user.tenantId,
        );
        if (!product) continue;
        const warehouseQty = draft.warehouseStocks
          .filter((ws) => ws.productId === product.id && storeWhIds.has(ws.warehouseId))
          .reduce((sum, ws) => sum + Math.max(0, ws.onHand - ws.reserved), 0);
        const fallbackQty = product.variants.length
          ? product.variants.reduce((s, v) => s + v.stock, 0)
          : product.stock;
        const atp = warehouseQty > 0 ? warehouseQty : fallbackQty;
        listing.allocatedStock = Math.max(0, atp - cfg.inventoryBuffer);
        listing.listingStatus = listing.allocatedStock > 0 ? 'active' : 'out_of_stock';
        listing.lastPushedAt = now;
        updated++;
      }

      cfg.lastSyncAt = now;
      const durationMs = Number((performance.now() - t0).toFixed(1));
      draft.connectorSyncLogs!.unshift({
        id: makeId(ID_PREFIXES.SYNC_LOG),
        storeId,
        tenantId: user.tenantId,
        provider,
        kind: 'marketplace',
        operation: 'inventory_sync',
        mode: cfg.mode,
        status: 'success',
        recordsAffected: updated,
        durationMs,
        detail: `Synced live ATP inventory across ${updated} ${def.shortName} listings (safety buffer: ${cfg.inventoryBuffer}).`,
        at: now,
      });
      return { updated, syncedAt: now };
    });
  }

  async upsertMarketplaceMapping(user: MerchantUser, storeId: string, providerRaw: string, body: unknown) {
    this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_MANAGERS);
    const provider = assertMarketplaceProvider(providerRaw);
    const data = parseDto(MappingSchema, body, 'Invalid SKU mapping payload.');
    const def = CONNECTOR_MAP[provider];

    const mapping = await this.connectorsRepo.runTransaction((draft) => {
      this.ensureStoreConnectors(draft, storeId, user.tenantId);
      const product = draft.products.find(
        (p) => p.id === data.productId && p.storeId === storeId && p.tenantId === user.tenantId,
      );
      if (!product) throw new NotFoundException('Product not found in this store.');
      const now = new Date().toISOString();
      const existing = draft.marketplaceListings!.find(
        (l) => l.storeId === storeId && l.tenantId === user.tenantId && l.provider === provider && l.productId === product.id,
      );
      if (existing) {
        existing.externalListingId = data.externalListingId;
        if (data.externalCategoryCode) existing.externalCategoryCode = data.externalCategoryCode;
        if (data.channelPrice !== undefined) existing.channelPrice = roundMoney(data.channelPrice);
        if (data.allocatedStock !== undefined) {
          existing.allocatedStock = data.allocatedStock;
          existing.listingStatus = data.allocatedStock > 0 ? 'active' : 'out_of_stock';
        }
        existing.lastPushedAt = now;
        return existing;
      }
      const created: MarketplaceListingMapping = {
        id: makeId(ID_PREFIXES.LISTING),
        storeId,
        tenantId: user.tenantId,
        provider,
        productId: product.id,
        localSku: product.sku,
        externalListingId: data.externalListingId,
        externalCategoryCode: data.externalCategoryCode || product.categoryId || 'GENERAL',
        channelPrice: data.channelPrice ?? product.price,
        channelCurrency: def.currency,
        allocatedStock: data.allocatedStock ?? Math.max(0, product.stock),
        listingStatus: (data.allocatedStock ?? product.stock) > 0 ? 'active' : 'out_of_stock',
        lastPushedAt: now,
      };
      draft.marketplaceListings!.unshift(created);
      return created;
    });

    return { mapping };
  }

  async pullMarketplaceOrders(user: MerchantUser, storeId: string, providerRaw: string, rawBody: unknown = {}) {
    this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_MANAGERS);
    const provider = assertMarketplaceProvider(providerRaw);
    const body = parseDto(PullOrdersSchema, rawBody ?? {}, 'Invalid marketplace order pull payload.');
    const def = CONNECTOR_MAP[provider];
    const t0 = performance.now();

    await this.assertLiveSyncSuccess(storeId, user.tenantId, provider, 'order_pull', '/orders', {
      method: 'GET',
    });

    return this.connectorsRepo.runTransaction((draft) => {
      this.ensureStoreConnectors(draft, storeId, user.tenantId);
      const cfg = draft.connectorConfigs!.find(
        (c) => c.storeId === storeId && c.tenantId === user.tenantId && c.provider === provider,
      )!;
      const product = draft.products.find(
        (p) => p.storeId === storeId && p.tenantId === user.tenantId && p.status === 'active' && p.stock > 0,
      );
      if (!product) {
        throw new BadRequestException('No active in-stock products available to fulfill pulled marketplace orders.');
      }

      const now = new Date().toISOString();
      const qty = Math.max(1, Math.min(10, Number(body.quantity) || 1));

      if (provider === 'indiamart') {
        const leadRef = body.externalOrderId || `IM-LEAD-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
        const existingQuote = draft.b2bQuotes.find(
          (q) => q.storeId === storeId && q.tenantId === user.tenantId && q.quoteNumber === leadRef,
        );
        if (existingQuote) {
          return { kind: 'b2b_lead', deduplicated: true, quote: existingQuote };
        }
        let company = draft.b2bCompanies.find((c) => c.storeId === storeId && c.tenantId === user.tenantId);
        if (!company) {
          company = {
            id: makeId(ID_PREFIXES.B2B_COMPANY),
            storeId,
            tenantId: user.tenantId,
            name: body.buyerName || 'Deccan Industrial Traders Pvt. Ltd.',
            taxId: CONNECTOR_RUNTIME_CONFIG.DEFAULT_B2B_COMPANY.TAX_ID,
            taxExempt: false,
            netTermsDays: CONNECTOR_RUNTIME_CONFIG.DEFAULT_B2B_COMPANY.NET_TERMS_DAYS,
            creditLimit: CONNECTOR_RUNTIME_CONFIG.DEFAULT_B2B_COMPANY.CREDIT_LIMIT,
            creditUsed: 0,
            wholesaleDiscountPercent: CONNECTOR_RUNTIME_CONFIG.DEFAULT_B2B_COMPANY.WHOLESALE_DISCOUNT_PERCENT,
            minOrderQty: CONNECTOR_RUNTIME_CONFIG.DEFAULT_B2B_COMPANY.MIN_ORDER_QTY,
            buyers: [
              {
                name: body.buyerName || 'Procurement Desk',
                email: body.buyerEmail || 'procurement@deccantraders.in',
                role: 'approver',
              },
            ],
            approved: true,
          };
          draft.b2bCompanies.unshift(company);
        }
        const bulkQty = Math.max(10, qty * 10);
        const unit = roundMoney(product.price * 0.88);
        const subtotal = roundMoney(unit * bulkQty);
        const quote = {
          id: makeId(ID_PREFIXES.QUOTE),
          storeId,
          tenantId: user.tenantId,
          companyId: company.id,
          companyName: body.buyerName || `${company.name} (IndiaMART BuyLead)`,
          quoteNumber: leadRef,
          status: 'requested' as const,
          items: [{ productId: product.id, title: product.title, quantity: bulkQty, unitPrice: unit }],
          subtotal,
          notes: `Imported automatically from IndiaMART BuyLead ${leadRef}.`,
          createdAt: now,
        };
        draft.b2bQuotes.unshift(quote);
        cfg.importedOrderCount += 1;
        cfg.lastSyncAt = now;
        draft.connectorSyncLogs!.unshift({
          id: makeId(ID_PREFIXES.SYNC_LOG),
          storeId,
          tenantId: user.tenantId,
          provider,
          kind: 'marketplace',
          operation: 'pull_buyleads',
          mode: cfg.mode,
          status: 'success',
          recordsAffected: 1,
          durationMs: Number((performance.now() - t0).toFixed(1)),
          detail: `Imported IndiaMART B2B BuyLead ${leadRef} (${bulkQty}x ${product.sku}) into B2B Quotes.`,
          at: now,
        });
        return { kind: 'b2b_lead', deduplicated: false, quote };
      }

      const externalOrderId =
        body.externalOrderId ||
        `${provider.toUpperCase().slice(0, 4)}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

      const duplicate = draft.orders.find(
        (o) => o.storeId === storeId && o.tenantId === user.tenantId && o.externalOrderId === externalOrderId,
      );
      if (duplicate) {
        return { kind: 'order', deduplicated: true, order: duplicate };
      }

      if (product.stock < qty) {
        throw new BadRequestException(`Insufficient stock for ${product.sku} to import marketplace order.`);
      }
      product.stock -= qty;
      const storeWhIds = new Set(
        draft.warehouses.filter((w) => w.storeId === storeId && w.tenantId === user.tenantId).map((w) => w.id),
      );
      const whStock = draft.warehouseStocks.find(
        (ws) => storeWhIds.has(ws.warehouseId) && ws.productId === product.id && ws.onHand >= qty,
      );
      if (whStock) {
        whStock.onHand -= qty;
        draft.stockMovements.unshift({
          id: makeId(ID_PREFIXES.MOVEMENT),
          storeId,
          tenantId: user.tenantId,
          warehouseId: whStock.warehouseId,
          productId: product.id,
          delta: -qty,
          reason: 'order',
          referenceId: externalOrderId,
          actor: `${def.shortName} Connector`,
          createdAt: now,
        });
      }

      const inrRate = resolveCurrencyRate(draft.currencies, CURRENCY_DEFAULTS.INR_CODE, CURRENCY_DEFAULTS.DEFAULT_INR_RATE);
      const exchangeRate = def.currency === CURRENCY_DEFAULTS.INR_CODE ? inrRate : 1;
      const unitPrice = computeChannelPrice(product.price, cfg.priceMarkupPercent, exchangeRate);
      const subtotal = roundMoney(unitPrice * qty);
      const taxTotal =
        def.currency === CURRENCY_DEFAULTS.INR_CODE
          ? roundMoney(subtotal * LOGISTICS_DEFAULTS.INDIA_GST_RATE)
          : roundMoney(subtotal * LOGISTICS_DEFAULTS.GLOBAL_TAX_RATE);
      const total = roundMoney(subtotal + taxTotal);

      const buyerEmail = body.buyerEmail || `buyer.${externalOrderId.toLowerCase()}@${provider}.marketplace.in`;
      const buyerName = body.buyerName || `${def.shortName} Customer`;
      const orderNumber = `${ID_PREFIXES.MARKETPLACE_ORDER_NUMBER}${def.monogram.toUpperCase()}-${String(draft.orders.length + 1001)}`;

      const order: Order = {
        id: makeId(ID_PREFIXES.ORDER),
        storeId,
        tenantId: user.tenantId,
        orderNumber,
        channel: 'marketplace',
        marketplaceProvider: provider,
        externalOrderId,
        customerName: buyerName,
        customerEmail: buyerEmail,
        currency: def.currency,
        exchangeRateToBase: exchangeRate,
        status: 'confirmed',
        paymentStatus: 'paid',
        fulfillmentStatus: 'unfulfilled',
        paymentProvider: def.currency === CURRENCY_DEFAULTS.INR_CODE ? 'phonepe' : 'stripe',
        paymentReference: externalOrderId,
        items: [
          {
            productId: product.id,
            title: product.title,
            sku: product.sku,
            quantity: qty,
            unitPrice,
            lineTotal: subtotal,
            image: product.images[0],
          },
        ],
        subtotal,
        discountTotal: 0,
        giftCardRedeemed: 0,
        shippingTotal: 0,
        shippingMethod: `${def.shortName} ${cfg.fulfillmentModel || 'Standard'}`,
        taxTotal,
        total,
        refundedTotal: 0,
        shippingAddress:
          def.currency === CURRENCY_DEFAULTS.INR_CODE
            ? { ...CONNECTOR_RUNTIME_CONFIG.DEFAULT_SHIPPING_ADDRESSES.IN }
            : { ...CONNECTOR_RUNTIME_CONFIG.DEFAULT_SHIPPING_ADDRESSES.US },
        notes: `Imported automatically via ${def.name} (${externalOrderId}).`,
        internalComments: [`Channel: ${def.shortName}`, `Fulfillment: ${cfg.fulfillmentModel || 'Standard'}`],
        history: [{ at: now, actor: `${def.shortName} Connector`, event: `Order ${externalOrderId} pulled into ${APP_IDENTITY.NAME}` }],
        createdAt: now,
        updatedAt: now,
      };
      draft.orders.unshift(order);

      cfg.importedOrderCount += 1;
      cfg.lastSyncAt = now;
      cfg.updatedAt = now;

      draft.connectorSyncLogs!.unshift({
        id: makeId(ID_PREFIXES.SYNC_LOG),
        storeId,
        tenantId: user.tenantId,
        provider,
        kind: 'marketplace',
        operation: 'order_pull',
        mode: cfg.mode,
        status: 'success',
        recordsAffected: 1,
        durationMs: Number((performance.now() - t0).toFixed(1)),
        detail: `Imported ${def.shortName} order ${externalOrderId} -> ${orderNumber} (${qty}x ${product.sku}, stock deducted atomically).`,
        at: now,
      });

      return { kind: 'order', deduplicated: false, order };
    });
  }

  async exportMarketplaceFeed(user: MerchantUser, storeId: string, providerRaw: string) {
    this.auth.assertStoreAccess(user, storeId);
    const provider = assertMarketplaceProvider(providerRaw);
    const def = CONNECTOR_MAP[provider];

    const configs = await this.connectorsRepo.runTransaction((draft) =>
      this.ensureStoreConnectors(draft, storeId, user.tenantId),
    );
    const cfg = configs.find((c) => c.provider === provider)!;
    const products = this.connectorsRepo.findActiveProducts(storeId, user.tenantId);
    const currencies = this.connectorsRepo.listCurrencies();
    const inrRate = resolveCurrencyRate(currencies, CURRENCY_DEFAULTS.INR_CODE, CURRENCY_DEFAULTS.DEFAULT_INR_RATE);
    const exchangeRate = def.currency === CURRENCY_DEFAULTS.INR_CODE ? inrRate : 1;
    const csv = generateMarketplaceCatalogFeedCsv(provider, products, cfg.priceMarkupPercent, exchangeRate);

    return {
      provider,
      filename: `storevize-${provider}-catalog-feed.csv`,
      rowCount: products.length,
      currency: def.currency,
      csv,
    };
  }

  async compareCarrierRates(user: MerchantUser, storeId: string, body: unknown) {
    this.auth.assertStoreAccess(user, storeId);
    const quoteInput = parseDto(RateQuoteSchema, body, 'Invalid rate quote parameters.');

    const configs = await this.connectorsRepo.runTransaction((draft) =>
      this.ensureStoreConnectors(draft, storeId, user.tenantId),
    );
    const enabledProviders = quoteInput.onlyEnabled
      ? configs.filter((c) => c.kind !== 'marketplace' && c.enabled).map((c) => c.provider as LogisticsProviderId)
      : undefined;

    const quotes = calculateCarrierQuotes({
      ...quoteInput,
      enabledProviders: enabledProviders && enabledProviders.length > 0 ? enabledProviders : undefined,
    });

    return {
      input: quoteInput,
      volumetricWeightKg: calculateVolumetricWeightKg(
        quoteInput.lengthCm,
        quoteInput.breadthCm,
        quoteInput.heightCm,
      ),
      quotes,
    };
  }

  async bookShipment(user: MerchantUser, storeId: string, idempotencyKey: string | undefined, body: unknown) {
    this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_STAFF);
    const data = parseDto(BookShipmentSchema, body, 'Invalid shipment booking payload.');
    const provider = assertLogisticsProvider(data.provider);
    const def = CONNECTOR_MAP[provider];

    const runBooking = async () => {
      const t0 = performance.now();
      await this.assertLiveSyncSuccess(storeId, user.tenantId, provider, 'shipment_book', '/shipments', {
        method: 'POST',
        body: { orderId: data.orderId, serviceType: data.serviceType },
      });
      return this.connectorsRepo.runTransaction((draft) => {
        this.ensureStoreConnectors(draft, storeId, user.tenantId);
        const cfg = draft.connectorConfigs!.find(
          (c) => c.storeId === storeId && c.tenantId === user.tenantId && c.provider === provider,
        )!;
        const order = draft.orders.find(
          (o) => o.id === data.orderId && o.storeId === storeId && o.tenantId === user.tenantId,
        );
        if (!order) throw new NotFoundException('Order not found in this store.');
        if (order.status === 'cancelled') {
          throw new BadRequestException('Cannot book a shipment for a cancelled order.');
        }

        const originPincode = data.originPincode || cfg.pickupPincode || LOGISTICS_DEFAULTS.ORIGIN_PINCODE;
        const destinationPincode =
          data.destinationPincode || order.shippingAddress.postalCode || LOGISTICS_DEFAULTS.DESTINATION_PINCODE;
        const destinationCountry = (
          data.destinationCountry ||
          order.shippingAddress.country ||
          LOGISTICS_DEFAULTS.COUNTRY_IN
        ).toUpperCase();
        const paymentMode = data.paymentMode ?? (order.paymentProvider === 'cod' ? 'cod' : 'prepaid');

        if (paymentMode === 'cod' && !def.supportsCod) {
          throw new BadRequestException(`${def.shortName} does not support Cash on Delivery (COD) shipments.`);
        }
        if (data.direction === 'reverse_qc' && !def.supportsReverseQc) {
          throw new BadRequestException(`${def.shortName} does not support Reverse QC pickups.`);
        }

        const quotes = calculateCarrierQuotes({
          originPincode,
          destinationPincode,
          destinationCountry,
          deadWeightKg: data.deadWeightKg,
          lengthCm: data.lengthCm,
          breadthCm: data.breadthCm,
          heightCm: data.heightCm,
          paymentMode,
          declaredValue: order.total,
          enabledProviders: [provider],
        });
        const bestQuote = quotes.find((q) => q.serviceable);
        if (!bestQuote) {
          throw new BadRequestException(
            quotes[0]?.reasonIfUnavailable || `${def.shortName} cannot service destination ${destinationPincode} (${destinationCountry}).`,
          );
        }

        const now = new Date().toISOString();
        const suffixHex = crypto.randomBytes(5).toString('hex');
        const awbNumber = generateProviderAwb(provider, suffixHex);
        const routingCode = `${destinationCountry}/${destinationPincode.slice(0, 3)}/${data.serviceType.slice(0, 3).toUpperCase()}`;

        const shipment: LogisticsShipmentRecord = {
          id: makeId(ID_PREFIXES.SHIPMENT),
          storeId,
          tenantId: user.tenantId,
          orderId: order.id,
          orderNumber: order.orderNumber,
          provider,
          courierPartnerName: data.courierPartnerName || bestQuote.courierPartnerName,
          direction: data.direction,
          serviceType: data.serviceType,
          awbNumber,
          externalShipmentId: `${provider.toUpperCase()}-SHP-${suffixHex.slice(0, 6).toUpperCase()}`,
          routingCode,
          status: 'manifested',
          originPincode,
          destinationPincode,
          destinationCountry,
          recipientName: order.customerName,
          recipientPhone: LOGISTICS_DEFAULTS.DEFAULT_RECIPIENT_PHONE,
          recipientAddress: `${order.shippingAddress.line1}, ${order.shippingAddress.city}, ${order.shippingAddress.region} ${destinationPincode}`,
          deadWeightKg: data.deadWeightKg,
          dimensionsCm: { length: data.lengthCm, breadth: data.breadthCm, height: data.heightCm },
          chargeableWeightKg: bestQuote.chargeableWeightKg,
          paymentMode,
          codAmount: paymentMode === 'cod' ? order.total : 0,
          declaredValue: order.total,
          shippingCost: bestQuote.totalRate,
          currency: CURRENCY_DEFAULTS.INR_CODE,
          estimatedDays: bestQuote.estimatedDays,
          ndrAttempts: 0,
          customsHsCode:
            data.customsHsCode || (destinationCountry !== LOGISTICS_DEFAULTS.COUNTRY_IN ? LOGISTICS_DEFAULTS.DEFAULT_HSN_CODE : undefined),
          events: [
            {
              at: now,
              status: 'manifested',
              location: `Origin Warehouse (${originPincode})`,
              activity: `${data.direction === 'reverse_qc' ? 'Reverse QC Pickup' : 'Forward'} AWB ${awbNumber} booked via ${bestQuote.courierPartnerName}`,
              source: 'carrier_api',
            },
          ],
          createdAt: now,
          updatedAt: now,
        };

        const carrierRequestPayload = buildCarrierBookingPayload(provider, shipment);
        draft.logisticsShipments!.unshift(shipment);

        if (data.direction === 'forward') {
          order.trackingNumber = awbNumber;
          order.carrier = shipment.courierPartnerName;
          if (order.status === 'pending' || order.status === 'confirmed' || order.status === 'processing') {
            order.status = 'shipped';
          }
          order.fulfillmentStatus = 'fulfilled';
          order.updatedAt = now;
          order.history.unshift({
            at: now,
            actor: user.email,
            event: `AWB ${awbNumber} generated via ${shipment.courierPartnerName}`,
          });
        }

        if (paymentMode === 'cod' && data.direction === 'forward') {
          const remittance: CodRemittanceRecord = {
            id: makeId(ID_PREFIXES.COD),
            storeId,
            tenantId: user.tenantId,
            provider,
            shipmentId: shipment.id,
            orderNumber: order.orderNumber,
            awbNumber,
            codCollectedAmount: order.total,
            freightAndCodCharges: bestQuote.totalRate,
            netPayableAmount: roundMoney(Math.max(0, order.total - bestQuote.totalRate)),
            currency: order.currency,
            status: 'pending_delivery',
            updatedAt: now,
          };
          draft.codRemittances!.unshift(remittance);
        }

        cfg.enabled = true;
        cfg.status = 'connected';
        cfg.shipmentsBookedCount += 1;
        cfg.lastSyncAt = now;
        cfg.updatedAt = now;

        draft.connectorSyncLogs!.unshift({
          id: makeId(ID_PREFIXES.SYNC_LOG),
          storeId,
          tenantId: user.tenantId,
          provider,
          kind: def.kind,
          operation: data.direction === 'reverse_qc' ? 'book_reverse_qc' : 'book_awb',
          mode: cfg.mode,
          status: 'success',
          recordsAffected: 1,
          durationMs: Number((performance.now() - t0).toFixed(1)),
          detail: `Booked ${def.shortName} AWB ${awbNumber} for ${order.orderNumber} (₹${bestQuote.totalRate}, ${bestQuote.chargeableWeightKg}kg).`,
          at: now,
        });

        draft.auditLogs.unshift({
          id: makeId(ID_PREFIXES.AUDIT),
          tenantId: user.tenantId,
          storeId,
          actor: user.email,
          action: 'logistics.awb_booked',
          resource: `${awbNumber} (${provider})`,
          at: now,
        });

        return { shipment, carrierRequestPayload };
      });
    };

    if (idempotencyKey && idempotencyKey.trim()) {
      const { value, replayed } = await this.connectorsRepo.runIdempotent(`book_awb:${storeId}`, idempotencyKey.trim(), runBooking);
      return { ...value, idempotencyReplayed: replayed };
    }
    const result = await runBooking();
    return { ...result, idempotencyReplayed: false };
  }

  async schedulePickup(user: MerchantUser, storeId: string, shipmentId: string, rawBody: unknown = {}) {
    this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_STAFF);
    const body = parseDto(SchedulePickupSchema, rawBody ?? {}, 'Invalid pickup schedule payload.');
    const existing = this.connectorsRepo.findShipmentById(shipmentId, storeId, user.tenantId);
    if (existing) {
      await this.assertLiveSyncSuccess(storeId, user.tenantId, existing.provider, 'pickup_schedule', '/pickups', {
        method: 'POST',
        body: { awbNumber: existing.awbNumber, pickupDate: body.pickupDate, pickupSlot: body.pickupSlot },
      });
    }

    const shipment = await this.connectorsRepo.runTransaction((draft) => {
      const target = (draft.logisticsShipments || []).find(
        (s) => s.id === shipmentId && s.storeId === storeId && s.tenantId === user.tenantId,
      );
      if (!target) throw new NotFoundException('Shipment not found.');
      if (target.status === 'cancelled' || target.status === 'delivered') {
        throw new BadRequestException(`Cannot schedule pickup for shipment in "${target.status}" state.`);
      }
      const now = new Date().toISOString();
      const pickupDate = body.pickupDate || new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
      const pickupSlot = body.pickupSlot || LOGISTICS_DEFAULTS.DEFAULT_PICKUP_SLOT;
      target.pickupScheduledAt = pickupDate;
      target.pickupSlot = pickupSlot;
      if (target.status === 'manifested') target.status = 'pickup_scheduled';
      target.updatedAt = now;
      target.events.unshift({
        at: now,
        status: 'pickup_scheduled',
        location: `Origin Facility (${target.originPincode})`,
        activity: `Courier pickup scheduled for ${pickupDate} (${pickupSlot})`,
        source: 'carrier_api',
      });
      return target;
    });

    return { shipment };
  }

  async syncShipmentTracking(user: MerchantUser, storeId: string, shipmentId: string) {
    this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_STAFF);
    const existing = this.connectorsRepo.findShipmentById(shipmentId, storeId, user.tenantId);
    if (existing) {
      await this.assertLiveSyncSuccess(
        storeId,
        user.tenantId,
        existing.provider,
        'tracking_sync',
        `/shipments/${encodeURIComponent(existing.awbNumber)}/track`,
        { method: 'GET' },
      );
    }

    const shipment = await this.connectorsRepo.runTransaction((draft) => {
      const target = (draft.logisticsShipments || []).find(
        (s) => s.id === shipmentId && s.storeId === storeId && s.tenantId === user.tenantId,
      );
      if (!target) throw new NotFoundException('Shipment not found.');
      const next = getNextTrackingMilestone(target.status);
      if (!next) return target;

      const now = new Date().toISOString();
      target.status = next.status;
      target.updatedAt = now;
      target.events.unshift({
        at: now,
        status: next.status,
        location: next.locationFn(target.originPincode, target.destinationPincode),
        activity: next.activity,
        source: 'carrier_api',
      });

      const order = draft.orders.find(
        (o) => o.id === target.orderId && o.storeId === storeId && o.tenantId === user.tenantId,
      );
      if (order) {
        if (next.status === 'delivered') {
          order.status = 'delivered';
          order.paymentStatus = 'paid';
          order.updatedAt = now;
          order.history.unshift({ at: now, actor: target.courierPartnerName, event: `Delivered (AWB ${target.awbNumber})` });
        } else if (next.status === 'rto_delivered') {
          order.fulfillmentStatus = 'returned';
          order.updatedAt = now;
          order.history.unshift({ at: now, actor: target.courierPartnerName, event: `RTO Returned to Origin (AWB ${target.awbNumber})` });
        }
      }

      if (next.status === 'delivered' && target.paymentMode === 'cod') {
        const codRec = (draft.codRemittances || []).find(
          (r) => r.shipmentId === target.id && r.storeId === storeId && r.tenantId === user.tenantId,
        );
        if (codRec && codRec.status === 'pending_delivery') {
          codRec.status = 'ready_for_remittance';
          codRec.updatedAt = now;
        }
      }

      return target;
    });

    return { shipment };
  }

  async handleShipmentNdr(user: MerchantUser, storeId: string, shipmentId: string, body: unknown) {
    this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_MANAGERS);
    const data = parseDto(NdrActionSchema, body, 'Invalid NDR action.');

    const shipment = await this.connectorsRepo.runTransaction((draft) => {
      const target = (draft.logisticsShipments || []).find(
        (s) => s.id === shipmentId && s.storeId === storeId && s.tenantId === user.tenantId,
      );
      if (!target) throw new NotFoundException('Shipment not found.');
      if (target.status === 'delivered' || target.status === 'cancelled') {
        throw new BadRequestException(`Cannot apply NDR action to a ${target.status} shipment.`);
      }
      const now = new Date().toISOString();

      if (data.action === 'trigger_ndr') {
        target.status = 'ndr_pending';
        target.ndrAttempts += 1;
        target.ndrReason = data.reason || 'Consignee unavailable at delivery address';
        target.events.unshift({
          at: now,
          status: 'ndr_pending',
          location: `Delivery Hub (${target.destinationPincode})`,
          activity: `NDR Attempt #${target.ndrAttempts}: ${target.ndrReason}`,
          source: 'carrier_api',
        });
      } else if (data.action === 'reattempt') {
        target.status = 'out_for_delivery';
        target.ndrResolution = 'reattempt';
        target.events.unshift({
          at: now,
          status: 'out_for_delivery',
          location: `Delivery Hub (${target.destinationPincode})`,
          activity: `Merchant requested NDR re-attempt delivery`,
          source: 'manual_sync',
        });
      } else if (data.action === 'update_address') {
        if (data.updatedPhone) target.recipientPhone = data.updatedPhone;
        if (data.updatedAddress) target.recipientAddress = data.updatedAddress;
        target.status = 'out_for_delivery';
        target.ndrResolution = 'address_updated';
        target.events.unshift({
          at: now,
          status: 'out_for_delivery',
          location: `Delivery Hub (${target.destinationPincode})`,
          activity: `Updated consignee contact/address transmitted to ${CONNECTOR_MAP[target.provider].shortName} for re-attempt`,
          source: 'manual_sync',
        });
      } else if (data.action === 'initiate_rto') {
        target.status = 'rto_initiated';
        target.ndrResolution = 'rto_requested';
        target.events.unshift({
          at: now,
          status: 'rto_initiated',
          location: `Delivery Hub (${target.destinationPincode})`,
          activity: `RTO (Return to Origin) initiated by merchant`,
          source: 'manual_sync',
        });
      }
      target.updatedAt = now;
      return target;
    });

    return { shipment };
  }

  async cancelShipment(user: MerchantUser, storeId: string, shipmentId: string) {
    this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_MANAGERS);
    const existing = this.connectorsRepo.findShipmentById(shipmentId, storeId, user.tenantId);
    if (existing) {
      await this.assertLiveSyncSuccess(
        storeId,
        user.tenantId,
        existing.provider,
        'shipment_cancel',
        `/shipments/${encodeURIComponent(existing.awbNumber)}/cancel`,
        { method: 'POST' },
      );
    }

    const shipment = await this.connectorsRepo.runTransaction((draft) => {
      const target = (draft.logisticsShipments || []).find(
        (s) => s.id === shipmentId && s.storeId === storeId && s.tenantId === user.tenantId,
      );
      if (!target) throw new NotFoundException('Shipment not found.');
      if (['delivered', 'in_transit', 'out_for_delivery', 'cancelled'].includes(target.status)) {
        throw new BadRequestException(`Shipment in "${target.status}" state cannot be cancelled.`);
      }
      const now = new Date().toISOString();
      target.status = 'cancelled';
      target.updatedAt = now;
      target.events.unshift({
        at: now,
        status: 'cancelled',
        location: `Origin Facility (${target.originPincode})`,
        activity: `AWB ${target.awbNumber} cancelled prior to courier dispatch`,
        source: 'carrier_api',
      });

      const order = draft.orders.find(
        (o) => o.id === target.orderId && o.storeId === storeId && o.tenantId === user.tenantId,
      );
      if (order && order.trackingNumber === target.awbNumber) {
        order.trackingNumber = undefined;
        order.carrier = undefined;
        order.fulfillmentStatus = 'unfulfilled';
        order.status = 'processing';
        order.updatedAt = now;
      }
      return target;
    });

    return { shipment };
  }

  async generateManifest(user: MerchantUser, storeId: string, rawBody: unknown) {
    this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_STAFF);
    const body = parseDto(ManifestSchema, rawBody, 'Invalid manifest payload.');
    const provider = assertLogisticsProvider(body.provider);

    const manifest = await this.connectorsRepo.runTransaction((draft) => {
      const eligible = (draft.logisticsShipments || []).filter(
        (s) =>
          s.storeId === storeId &&
          s.tenantId === user.tenantId &&
          s.provider === provider &&
          s.status !== 'cancelled' &&
          (!body.shipmentIds?.length || body.shipmentIds.includes(s.id)),
      );
      if (eligible.length === 0) {
        throw new BadRequestException(`No active ${CONNECTOR_MAP[provider].shortName} shipments found to manifest.`);
      }
      const now = new Date().toISOString();
      const record: LogisticsManifestRecord = {
        id: makeId(ID_PREFIXES.MANIFEST),
        storeId,
        tenantId: user.tenantId,
        manifestNumber: `${ID_PREFIXES.MANIFEST_NUMBER}${provider.slice(0, 3).toUpperCase()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
        provider,
        shipmentIds: eligible.map((s) => s.id),
        awbNumbers: eligible.map((s) => s.awbNumber),
        pickupPincode: eligible[0].originPincode,
        pickupDate: now.slice(0, 10),
        status: 'generated',
        createdAt: now,
      };
      for (const s of eligible) {
        s.manifestId = record.manifestNumber;
      }
      draft.logisticsManifests!.unshift(record);
      return record;
    });

    return { manifest };
  }

  async settleCodRemittance(user: MerchantUser, storeId: string, remittanceId: string, rawBody: unknown = {}) {
    this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_MANAGERS);
    const body = parseDto(SettleCodSchema, rawBody ?? {}, 'Invalid COD settlement payload.');

    const remittance = await this.connectorsRepo.runTransaction((draft) => {
      const rec = (draft.codRemittances || []).find(
        (r) => r.id === remittanceId && r.storeId === storeId && r.tenantId === user.tenantId,
      );
      if (!rec) throw new NotFoundException('COD remittance record not found.');
      const now = new Date().toISOString();
      rec.status = 'remitted';
      rec.utrReference =
        body.utrReference?.trim() || `${ID_PREFIXES.UTR}${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
      rec.remittedAt = now;
      rec.updatedAt = now;
      return rec;
    });

    return { remittance };
  }

  async simulateSignedWebhook(user: MerchantUser, storeId: string, rawBody: unknown) {
    if (getEnvironmentMode() === 'production') {
      throw new BadRequestException('Simulated webhooks are disabled in production mode.');
    }
    const store = this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_MANAGERS);
    const body = parseDto(SimulateWebhookSchema, rawBody, 'Invalid webhook simulation payload.');
    const provider = assertValidProvider(body.provider);
    const payload = {
      eventId: makeId('evt_', 10),
      eventType: body.eventType || (CONNECTOR_MAP[provider].kind === 'marketplace' ? 'order.updated' : 'shipment.in_transit'),
      awbNumber: body.awbNumber,
      timestamp: new Date().toISOString(),
    };
    const raw = JSON.stringify(payload);
    const signature = this.signWebhookPayload(store.slug, provider, raw);
    const verified = this.verifyWebhookSignature(store.slug, provider, raw, signature);

    await this.connectorsRepo.runTransaction((draft) => {
      this.ensureStoreConnectors(draft, storeId, user.tenantId);
      draft.connectorSyncLogs!.unshift({
        id: makeId(ID_PREFIXES.SYNC_LOG),
        storeId,
        tenantId: user.tenantId,
        provider,
        kind: CONNECTOR_MAP[provider].kind,
        operation: `webhook_verify:${payload.eventType}`,
        mode: 'sandbox',
        status: verified ? 'success' : 'failed',
        recordsAffected: 1,
        durationMs: 1.2,
        detail: `Signed HMAC-SHA256 webhook verified (${payload.eventId}) for ${CONNECTOR_MAP[provider].shortName}.`,
        at: payload.timestamp,
      });
    });

    return {
      verified,
      endpoint: `${APP_IDENTITY.API_BASE_PATH}/webhooks/connectors/${store.slug}/${provider}`,
      signaturePreview: `${signature.slice(0, 18)}…`,
      signature,
      payload,
    };
  }

  async receiveSignedWebhook(
    storeSlug: string,
    providerRaw: string,
    signature: string | undefined,
    body: Record<string, unknown>,
  ) {
    const provider = assertValidProvider(providerRaw);
    const store = this.connectorsRepo.findStoreBySlug(storeSlug);
    if (!store) throw new NotFoundException('Store not found.');

    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      throw new BadRequestException('Webhook payload must be a JSON object.');
    }

    const rawPayload = JSON.stringify(body);
    if (!signature || !this.verifyWebhookSignature(storeSlug, provider, rawPayload, signature)) {
      throw new UnauthorizedException('Invalid or missing X-StoreVize-Signature HMAC header.');
    }

    const eventId = String(body.eventId || crypto.randomUUID()).slice(0, 80);
    const eventType = String(body.eventType || 'generic.event').slice(0, 80);
    const awbNumber = body.awbNumber ? String(body.awbNumber).slice(0, 64) : undefined;

    const { value, replayed } = await this.connectorsRepo.runIdempotent(`connector_wh:${store.id}:${provider}`, eventId, async () =>
      this.connectorsRepo.runTransaction((draft) => {
        this.ensureStoreConnectors(draft, store.id, store.tenantId);
        const now = new Date().toISOString();
        let shipmentUpdated: string | undefined;

        if (awbNumber && CONNECTOR_MAP[provider].kind !== 'marketplace') {
          const shp = (draft.logisticsShipments || []).find(
            (s) =>
              s.storeId === store.id &&
              s.tenantId === store.tenantId &&
              s.provider === provider &&
              s.awbNumber === awbNumber,
          );
          if (shp) {
            const statusMap: Record<string, LogisticsShipmentRecord['status']> = {
              'shipment.picked_up': 'picked_up',
              'shipment.in_transit': 'in_transit',
              'shipment.out_for_delivery': 'out_for_delivery',
              'shipment.delivered': 'delivered',
              'shipment.ndr': 'ndr_pending',
              'shipment.rto': 'rto_initiated',
            };
            const mapped = statusMap[eventType];
            if (mapped) {
              shp.status = mapped;
              shp.updatedAt = now;
              shp.events.unshift({
                at: now,
                status: mapped,
                location: `Carrier Webhook (${CONNECTOR_MAP[provider].shortName})`,
                activity: `Webhook ${eventType} verified and applied`,
                source: 'webhook',
              });
              shipmentUpdated = shp.awbNumber;
              if (mapped === 'delivered') {
                const order = draft.orders.find(
                  (o) => o.id === shp.orderId && o.storeId === store.id && o.tenantId === store.tenantId,
                );
                if (order) {
                  order.status = 'delivered';
                  order.paymentStatus = 'paid';
                  order.updatedAt = now;
                }
                const cod = (draft.codRemittances || []).find(
                  (c) => c.shipmentId === shp.id && c.storeId === store.id && c.tenantId === store.tenantId,
                );
                if (cod && cod.status === 'pending_delivery') {
                  cod.status = 'ready_for_remittance';
                  cod.updatedAt = now;
                }
              }
            }
          }
        }

        draft.connectorSyncLogs!.unshift({
          id: makeId(ID_PREFIXES.SYNC_LOG),
          storeId: store.id,
          tenantId: store.tenantId,
          provider,
          kind: CONNECTOR_MAP[provider].kind,
          operation: `webhook:${eventType}`,
          mode: 'live',
          status: 'success',
          recordsAffected: shipmentUpdated ? 1 : 0,
          durationMs: 1.5,
          detail: `Verified inbound HMAC webhook ${eventType} (${eventId})${shipmentUpdated ? ` -> updated AWB ${shipmentUpdated}` : ''}.`,
          at: now,
        });

        return { ok: true, eventId, eventType, provider, shipmentUpdated };
      }),
    );

    return { ...value, idempotencyReplayed: replayed };
  }
}
