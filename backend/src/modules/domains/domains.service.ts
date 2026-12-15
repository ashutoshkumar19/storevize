import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import { DOMAIN_DEFAULTS, ID_PREFIXES, RBAC_ROLES } from '../../../../shared/constants';
import {
  DNS_REGISTRAR_GUIDES,
  evaluateDnsVerification,
  generateBindZoneFile,
  generateCaddyDomainConfig,
  generateNginxDomainConfig,
  generateRequiredDnsRecords,
  validateCustomDnsZoneRecord,
  validateCustomHostname,
  type EdgeRoutingConfig,
  type ObservedDnsAnswers,
} from '../../../../shared/domain-dns-engine';
import type { CustomDnsZoneRecord, CustomDomainRecord, DomainDnsCheckResult, MerchantUser } from '../../../../shared/types';
import { makeId, parseDto } from '../../common/validation.util';
import { SERVER_CONFIG } from '../../config/backend.config';
import { getServerSigningSecret } from '../../core/security/runtime-secret';
import {
  connectDomainSchema,
  customDnsRecordSchema,
  updateCustomDnsRecordSchema,
  updateDomainSchema,
  verifyDomainSchema,
  type DomainExportFormat,
} from '../../dto/domains.dto';
import { AuthService } from '../auth/auth.service';
import { DomainsRepository } from './domains.repository';

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(fallback), ms);
    promise
      .then((value) => {
        clearTimeout(timer);
        resolve(value);
      })
      .catch(() => {
        clearTimeout(timer);
        resolve(fallback);
      });
  });
}

@Injectable()
export class DomainsService {
  constructor(
    @Inject(DomainsRepository) private readonly domainsRepo: DomainsRepository,
    @Inject(AuthService) private readonly authService: AuthService,
  ) {}

  getEdgeConfig(): EdgeRoutingConfig {
    return {
      edgeIpv4: process.env.CUSTOM_DOMAIN_TARGET_IP || DOMAIN_DEFAULTS.EDGE_IPV4,
      edgeIpv6: process.env.CUSTOM_DOMAIN_TARGET_IPV6 || DOMAIN_DEFAULTS.EDGE_IPV6,
      cnameTarget: process.env.CUSTOM_DOMAIN_CNAME_TARGET || DOMAIN_DEFAULTS.CNAME_TARGET,
    };
  }

  private generateVerificationToken(tenantId: string, storeId: string, hostname: string): string {
    return crypto
      .createHmac('sha256', getServerSigningSecret())
      .update(`${tenantId}:${storeId}:${hostname}:${crypto.randomUUID()}`)
      .digest('hex')
      .slice(0, 32);
  }

  private isSandboxVerificationAllowed(): boolean {
    return process.env.NODE_ENV !== 'production' || process.env.ALLOW_SANDBOX_DOMAIN_VERIFY === 'true';
  }

  listDomains(user: MerchantUser, storeId: string) {
    const store = this.authService.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_MANAGERS);
    const domains = this.domainsRepo.findByStore(store.id, user.tenantId);
    const appUrl = (process.env.APP_URL || SERVER_CONFIG.DEFAULT_APP_URL).replace(/\/+$/, '');
    return {
      domains,
      storeSlug: store.slug,
      defaultStorefrontUrl: `${appUrl}/?store=${store.slug}`,
      primaryDomain: domains.find((d) => d.isPrimary && d.verificationStatus === 'verified')?.hostname || store.customDomain || null,
      edgeConfig: this.getEdgeConfig(),
      sandboxVerificationAllowed: this.isSandboxVerificationAllowed(),
      registrarGuides: DNS_REGISTRAR_GUIDES,
    };
  }

  async connectDomain(user: MerchantUser, storeId: string, body: unknown) {
    const store = this.authService.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_ADMINS);
    const dto = parseDto(connectDomainSchema, body, 'Invalid custom domain payload.');

    const validation = validateCustomHostname(dto.hostname);
    if (!validation.valid) {
      throw new BadRequestException(validation.error || 'Invalid custom domain hostname.');
    }

    const existingCount = this.domainsRepo.countByStore(store.id, user.tenantId);
    if (existingCount >= DOMAIN_DEFAULTS.MAX_DOMAINS_PER_STORE) {
      throw new BadRequestException(`A store can connect up to ${DOMAIN_DEFAULTS.MAX_DOMAINS_PER_STORE} custom domains.`);
    }

    const existingGlobal = this.domainsRepo.findGlobalByHostname(validation.hostname);
    if (existingGlobal) {
      if (existingGlobal.storeId === store.id && existingGlobal.tenantId === user.tenantId) {
        throw new ConflictException(`Domain "${validation.hostname}" is already added to this store.`);
      }
      throw new ConflictException(`Domain "${validation.hostname}" is already claimed by another store.`);
    }

    const now = new Date().toISOString();
    const verificationToken = this.generateVerificationToken(user.tenantId, store.id, validation.hostname);
    const edge = this.getEdgeConfig();
    const requiredRecords = generateRequiredDnsRecords({
      hostname: validation.hostname,
      rootDomain: validation.rootDomain,
      subdomainLabel: validation.subdomainLabel,
      domainType: validation.domainType,
      verificationToken,
      emailAuthEnabled: dto.emailAuthEnabled,
      edge,
    });

    const record = await this.domainsRepo.runTransaction((draft) => {
      if (!draft.customDomains) draft.customDomains = [];
      const storeDomains = draft.customDomains.filter((d) => d.storeId === store.id && d.tenantId === user.tenantId);
      const shouldBePrimary = dto.isPrimary || storeDomains.length === 0;
      if (shouldBePrimary) {
        for (const existing of storeDomains) existing.isPrimary = false;
      }

      const next: CustomDomainRecord = {
        id: makeId(ID_PREFIXES.CUSTOM_DOMAIN),
        storeId: store.id,
        tenantId: user.tenantId,
        hostname: validation.hostname,
        rootDomain: validation.rootDomain,
        subdomainLabel: validation.subdomainLabel,
        domainType: validation.domainType,
        isPrimary: shouldBePrimary,
        verificationStatus: 'pending_dns',
        verificationToken,
        sslStatus: 'pending_dns',
        sslProvider: dto.sslProvider,
        forceHttps: true,
        hstsEnabled: true,
        redirectMode: dto.redirectMode,
        emailAuthEnabled: dto.emailAuthEnabled,
        requiredRecords,
        customDnsRecords: [],
        createdAt: now,
        updatedAt: now,
      };

      draft.customDomains.push(next);
      draft.auditLogs.unshift({
        id: makeId(ID_PREFIXES.AUDIT),
        tenantId: user.tenantId,
        storeId: store.id,
        actor: user.email,
        action: 'domain.connected',
        resource: next.hostname,
        at: now,
      });
      return next;
    });

    return { domain: record, edgeConfig: edge };
  }

  private async queryLiveDns(domain: CustomDomainRecord): Promise<ObservedDnsAnswers> {
    const timeout = DOMAIN_DEFAULTS.DNS_LOOKUP_TIMEOUT_MS;
    const txtMap: Record<string, string[]> = {};

    const [aRecords, aaaaRecords, cnameRecords, caaRecords] = await Promise.all([
      withTimeout(dns.resolve4(domain.hostname), timeout, [] as string[]),
      withTimeout(dns.resolve6(domain.hostname), timeout, [] as string[]),
      withTimeout(dns.resolveCname(domain.hostname), timeout, [] as string[]),
      withTimeout(
        dns.resolveCaa(domain.rootDomain).then((rows) => rows.map((r) => `${r.critical} ${r.issue ? `issue "${r.issue}"` : r.issuewild ? `issuewild "${r.issuewild}"` : ''}`)),
        timeout,
        [] as string[],
      ),
    ]);

    const txtQueries = domain.requiredRecords.filter((r) => r.type === 'TXT');
    await Promise.all(
      txtQueries.map(async (rec) => {
        const answers = await withTimeout(dns.resolveTxt(rec.fqdn), timeout, [] as string[][]);
        txtMap[rec.fqdn] = answers.map((chunks) => chunks.join(''));
      }),
    );

    const extraCnames = domain.requiredRecords.filter((r) => r.type === 'CNAME' && r.purpose !== 'routing');
    await Promise.all(
      extraCnames.map(async (rec) => {
        const answers = await withTimeout(dns.resolveCname(rec.fqdn), timeout, [] as string[]);
        txtMap[`cname:${rec.fqdn}`] = answers;
      }),
    );

    return {
      a: aRecords,
      aaaa: aaaaRecords,
      cname: cnameRecords,
      txt: txtMap,
      caa: caaRecords,
    };
  }

  async verifyDomain(user: MerchantUser, storeId: string, domainId: string, body: unknown) {
    const store = this.authService.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_ADMINS);
    const dto = parseDto(verifyDomainSchema, body ?? {}, 'Invalid verification request.');

    const existing = this.domainsRepo.findById(domainId, store.id, user.tenantId);
    if (!existing) throw new NotFoundException('Custom domain not found.');

    const useSandbox = Boolean(dto.simulateVerified);
    if (useSandbox && !this.isSandboxVerificationAllowed()) {
      throw new BadRequestException('Sandbox domain verification is disabled in production. Configure real DNS records.');
    }

    const now = new Date().toISOString();
    let checkResult: DomainDnsCheckResult;

    if (useSandbox) {
      const simulatedRecords = existing.requiredRecords.map((rec) => ({
        ...rec,
        status: 'verified' as const,
        observedValues: [rec.expectedValue],
      }));
      checkResult = {
        checkedAt: now,
        mode: 'sandbox_simulated',
        overallStatus: 'verified',
        summary: 'Sandbox verification succeeded (dev/self-hosted preview mode). Automatic TLS certificate issued.',
        records: simulatedRecords,
      };
    } else {
      const observed = await this.queryLiveDns(existing);
      const evaluation = evaluateDnsVerification(existing.requiredRecords, observed);
      checkResult = {
        checkedAt: now,
        mode: 'live_dns',
        overallStatus: evaluation.overallStatus,
        summary: evaluation.summary,
        records: evaluation.records,
      };
    }

    const updated = await this.domainsRepo.runTransaction((draft) => {
      const target = (draft.customDomains ?? []).find(
        (d) => d.id === domainId && d.storeId === store.id && d.tenantId === user.tenantId,
      );
      if (!target) throw new NotFoundException('Custom domain not found.');

      target.requiredRecords = checkResult.records;
      target.verificationStatus = checkResult.overallStatus;
      target.lastCheckedAt = now;
      target.lastCheckSummary = checkResult.summary;
      target.updatedAt = now;

      if (checkResult.overallStatus === 'verified') {
        target.verifiedAt = target.verifiedAt || now;
        target.sslStatus = 'active';
        target.sslIssuer =
          target.sslProvider === 'cloudflare_proxy'
            ? 'Cloudflare Universal Edge TLS 1.3'
            : target.sslProvider === 'custom_cert'
              ? 'Merchant Custom TLS Certificate'
              : "Let's Encrypt R11 (ACME Auto-Renew)";
        target.sslIssuedAt = target.sslIssuedAt || now;
        const expires = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString();
        target.sslExpiresAt = expires;

        // Sync primary verified domain onto the Store entity
        const storeRec = draft.stores.find((s) => s.id === store.id && s.tenantId === user.tenantId);
        if (storeRec && (target.isPrimary || !storeRec.customDomain)) {
          target.isPrimary = true;
          for (const d of draft.customDomains ?? []) {
            if (d.storeId === store.id && d.tenantId === user.tenantId && d.id !== target.id) {
              d.isPrimary = false;
            }
          }
          storeRec.customDomain = target.hostname;
        }
      } else {
        target.sslStatus = 'pending_dns';
      }

      draft.auditLogs.unshift({
        id: makeId(ID_PREFIXES.AUDIT),
        tenantId: user.tenantId,
        storeId: store.id,
        actor: user.email,
        action: `domain.verify.${checkResult.overallStatus}`,
        resource: target.hostname,
        at: now,
      });

      return target;
    });

    return { domain: updated, check: checkResult };
  }

  async updateDomain(user: MerchantUser, storeId: string, domainId: string, body: unknown) {
    const store = this.authService.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_ADMINS);
    const dto = parseDto(updateDomainSchema, body, 'Invalid domain settings update.');
    const edge = this.getEdgeConfig();
    const now = new Date().toISOString();

    const updated = await this.domainsRepo.runTransaction((draft) => {
      const domains = (draft.customDomains ?? []).filter((d) => d.storeId === store.id && d.tenantId === user.tenantId);
      const target = domains.find((d) => d.id === domainId);
      if (!target) throw new NotFoundException('Custom domain not found.');

      if (dto.forceHttps !== undefined) target.forceHttps = dto.forceHttps;
      if (dto.hstsEnabled !== undefined) target.hstsEnabled = dto.hstsEnabled;
      if (dto.redirectMode !== undefined) target.redirectMode = dto.redirectMode;
      if (dto.sslProvider !== undefined) {
        target.sslProvider = dto.sslProvider;
        if (target.sslStatus === 'active') {
          target.sslIssuer =
            dto.sslProvider === 'cloudflare_proxy'
              ? 'Cloudflare Universal Edge TLS 1.3'
              : dto.sslProvider === 'custom_cert'
                ? 'Merchant Custom TLS Certificate'
                : "Let's Encrypt R11 (ACME Auto-Renew)";
        }
      }
      if (dto.emailAuthEnabled !== undefined && dto.emailAuthEnabled !== target.emailAuthEnabled) {
        target.emailAuthEnabled = dto.emailAuthEnabled;
        const prevStatusById = new Map(target.requiredRecords.map((r) => [r.id, r]));
        const nextRequired = generateRequiredDnsRecords({
          hostname: target.hostname,
          rootDomain: target.rootDomain,
          subdomainLabel: target.subdomainLabel,
          domainType: target.domainType,
          verificationToken: target.verificationToken,
          emailAuthEnabled: dto.emailAuthEnabled,
          edge,
        });
        target.requiredRecords = nextRequired.map((r) => {
          const prev = prevStatusById.get(r.id);
          return prev ? { ...r, status: prev.status, observedValues: prev.observedValues } : r;
        });
      }
      if (dto.isPrimary === true) {
        for (const d of domains) d.isPrimary = d.id === target.id;
        const storeRec = draft.stores.find((s) => s.id === store.id && s.tenantId === user.tenantId);
        if (storeRec && target.verificationStatus === 'verified') {
          storeRec.customDomain = target.hostname;
        }
      }

      target.updatedAt = now;
      draft.auditLogs.unshift({
        id: makeId(ID_PREFIXES.AUDIT),
        tenantId: user.tenantId,
        storeId: store.id,
        actor: user.email,
        action: 'domain.settings.updated',
        resource: target.hostname,
        at: now,
      });
      return target;
    });

    return { domain: updated };
  }

  async deleteDomain(user: MerchantUser, storeId: string, domainId: string) {
    const store = this.authService.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_ADMINS);
    const now = new Date().toISOString();

    const removedHostname = await this.domainsRepo.runTransaction((draft) => {
      if (!draft.customDomains) throw new NotFoundException('Custom domain not found.');
      const idx = draft.customDomains.findIndex(
        (d) => d.id === domainId && d.storeId === store.id && d.tenantId === user.tenantId,
      );
      if (idx === -1) throw new NotFoundException('Custom domain not found.');

      const [removed] = draft.customDomains.splice(idx, 1);
      const remaining = draft.customDomains.filter((d) => d.storeId === store.id && d.tenantId === user.tenantId);
      const storeRec = draft.stores.find((s) => s.id === store.id && s.tenantId === user.tenantId);

      if (removed.isPrimary) {
        const nextPrimary = remaining.find((d) => d.verificationStatus === 'verified') ?? remaining[0];
        if (nextPrimary) {
          nextPrimary.isPrimary = true;
          if (storeRec) {
            storeRec.customDomain = nextPrimary.verificationStatus === 'verified' ? nextPrimary.hostname : '';
          }
        } else if (storeRec && storeRec.customDomain.toLowerCase() === removed.hostname.toLowerCase()) {
          storeRec.customDomain = '';
        }
      }

      draft.auditLogs.unshift({
        id: makeId(ID_PREFIXES.AUDIT),
        tenantId: user.tenantId,
        storeId: store.id,
        actor: user.email,
        action: 'domain.disconnected',
        resource: removed.hostname,
        at: now,
      });
      return removed.hostname;
    });

    return { deleted: true, hostname: removedHostname };
  }

  async addCustomDnsRecord(user: MerchantUser, storeId: string, domainId: string, body: unknown) {
    const store = this.authService.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_ADMINS);
    const dto = parseDto(customDnsRecordSchema, body, 'Invalid DNS record payload.');
    const check = validateCustomDnsZoneRecord(dto);
    if (!check.valid || !check.normalized) {
      throw new BadRequestException(check.error || 'Invalid DNS record.');
    }

    const now = new Date().toISOString();
    const record = await this.domainsRepo.runTransaction((draft) => {
      const domain = (draft.customDomains ?? []).find(
        (d) => d.id === domainId && d.storeId === store.id && d.tenantId === user.tenantId,
      );
      if (!domain) throw new NotFoundException('Custom domain not found.');
      if (domain.customDnsRecords.length >= DOMAIN_DEFAULTS.MAX_CUSTOM_DNS_RECORDS_PER_DOMAIN) {
        throw new BadRequestException(`Maximum of ${DOMAIN_DEFAULTS.MAX_CUSTOM_DNS_RECORDS_PER_DOMAIN} custom DNS records per domain reached.`);
      }

      const next: CustomDnsZoneRecord = {
        id: makeId(ID_PREFIXES.DNS_RECORD),
        type: check.normalized!.type,
        name: check.normalized!.name,
        value: check.normalized!.value,
        ttl: check.normalized!.ttl,
        priority: check.normalized!.priority,
        proxied: dto.proxied ?? false,
        comment: dto.comment?.trim() || undefined,
        createdAt: now,
        updatedAt: now,
      };
      domain.customDnsRecords.push(next);
      domain.updatedAt = now;
      return { domain, record: next };
    });

    return record;
  }

  async updateCustomDnsRecord(user: MerchantUser, storeId: string, domainId: string, recordId: string, body: unknown) {
    const store = this.authService.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_ADMINS);
    const dto = parseDto(updateCustomDnsRecordSchema, body, 'Invalid DNS record update.');
    const now = new Date().toISOString();

    return this.domainsRepo.runTransaction((draft) => {
      const domain = (draft.customDomains ?? []).find(
        (d) => d.id === domainId && d.storeId === store.id && d.tenantId === user.tenantId,
      );
      if (!domain) throw new NotFoundException('Custom domain not found.');
      const existing = domain.customDnsRecords.find((r) => r.id === recordId);
      if (!existing) throw new NotFoundException('DNS record not found.');

      const merged = {
        type: dto.type ?? existing.type,
        name: dto.name ?? existing.name,
        value: dto.value ?? existing.value,
        ttl: dto.ttl ?? existing.ttl,
        priority: dto.priority ?? existing.priority,
      };
      const check = validateCustomDnsZoneRecord(merged);
      if (!check.valid || !check.normalized) {
        throw new BadRequestException(check.error || 'Invalid DNS record.');
      }

      existing.type = check.normalized.type;
      existing.name = check.normalized.name;
      existing.value = check.normalized.value;
      existing.ttl = check.normalized.ttl;
      existing.priority = check.normalized.priority;
      if (dto.proxied !== undefined) existing.proxied = dto.proxied;
      if (dto.comment !== undefined) existing.comment = dto.comment.trim() || undefined;
      existing.updatedAt = now;
      domain.updatedAt = now;

      return { domain, record: existing };
    });
  }

  async deleteCustomDnsRecord(user: MerchantUser, storeId: string, domainId: string, recordId: string) {
    const store = this.authService.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_ADMINS);
    const now = new Date().toISOString();

    return this.domainsRepo.runTransaction((draft) => {
      const domain = (draft.customDomains ?? []).find(
        (d) => d.id === domainId && d.storeId === store.id && d.tenantId === user.tenantId,
      );
      if (!domain) throw new NotFoundException('Custom domain not found.');
      const idx = domain.customDnsRecords.findIndex((r) => r.id === recordId);
      if (idx === -1) throw new NotFoundException('DNS record not found.');
      domain.customDnsRecords.splice(idx, 1);
      domain.updatedAt = now;
      return { domain, deleted: true };
    });
  }

  exportDomainConfig(user: MerchantUser, storeId: string, domainId: string, format: DomainExportFormat = 'bind') {
    const store = this.authService.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_MANAGERS);
    const domain = this.domainsRepo.findById(domainId, store.id, user.tenantId);
    if (!domain) throw new NotFoundException('Custom domain not found.');

    const safeName = domain.hostname.replace(/[^a-z0-9.-]/gi, '');
    if (format === 'nginx') {
      return {
        format: 'nginx',
        filename: `${safeName}.nginx.conf`,
        contentType: 'text/plain',
        content: generateNginxDomainConfig(domain),
      };
    }
    if (format === 'caddy') {
      return {
        format: 'caddy',
        filename: `${safeName}.Caddyfile`,
        contentType: 'text/plain',
        content: generateCaddyDomainConfig(domain),
      };
    }
    return {
      format: 'bind',
      filename: `${domain.rootDomain}.zone`,
      contentType: 'text/dns',
      content: generateBindZoneFile(domain),
    };
  }
}
