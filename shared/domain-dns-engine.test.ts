import assert from 'node:assert/strict';
import test from 'node:test';
import {
  evaluateDnsVerification,
  generateBindZoneFile,
  generateCaddyDomainConfig,
  generateNginxDomainConfig,
  generateRequiredDnsRecords,
  validateCustomDnsZoneRecord,
  validateCustomHostname,
} from './domain-dns-engine';
import type { CustomDomainRecord } from './types';

test('Domain & DNS Engine', async (t) => {
  await t.test('validates apex, subdomain, multi-part TLD, and blocks invalid/private hosts', () => {
    const sub = validateCustomHostname('https://Shop.AlderAndLoom.com/');
    assert.equal(sub.valid, true);
    assert.equal(sub.hostname, 'shop.alderandloom.com');
    assert.equal(sub.domainType, 'subdomain');
    assert.equal(sub.rootDomain, 'alderandloom.com');
    assert.equal(sub.subdomainLabel, 'shop');

    const apexIn = validateCustomHostname('mybrand.co.in');
    assert.equal(apexIn.valid, true);
    assert.equal(apexIn.domainType, 'apex');
    assert.equal(apexIn.rootDomain, 'mybrand.co.in');
    assert.equal(apexIn.subdomainLabel, '@');

    assert.equal(validateCustomHostname('localhost').valid, false);
    assert.equal(validateCustomHostname('127.0.0.1').valid, false);
    assert.equal(validateCustomHostname('shop.example.com/path').valid, false);
    assert.equal(validateCustomHostname('metadata.google.internal').valid, false);
  });

  await t.test('generates required DNS records and evaluates live DNS verification', () => {
    const required = generateRequiredDnsRecords({
      hostname: 'shop.mybrand.com',
      rootDomain: 'mybrand.com',
      subdomainLabel: 'shop',
      domainType: 'subdomain',
      verificationToken: 'tok_123456',
      emailAuthEnabled: true,
    });
    assert.ok(required.some((r) => r.type === 'CNAME' && r.purpose === 'routing'));
    assert.ok(required.some((r) => r.type === 'TXT' && r.purpose === 'ownership'));
    assert.ok(required.some((r) => r.purpose === 'email_spf'));
    assert.ok(required.some((r) => r.purpose === 'email_dkim'));
    assert.ok(required.some((r) => r.purpose === 'email_dmarc'));

    const verified = evaluateDnsVerification(required, {
      cname: ['shops.storevize.store'],
      txt: {
        '_storevize-verify.shop.mybrand.com': ['storevize-verify=tok_123456'],
      },
    });
    assert.equal(verified.overallStatus, 'verified');

    const mismatch = evaluateDnsVerification(required, {
      cname: ['wrong.example.net'],
      txt: {
        '_storevize-verify.shop.mybrand.com': ['storevize-verify=tok_123456'],
      },
    });
    assert.equal(mismatch.overallStatus, 'mismatch');
  });

  await t.test('validates custom DNS zone records and exports BIND, Nginx, and Caddy configs', () => {
    assert.equal(validateCustomDnsZoneRecord({ type: 'A', name: '@', value: '76.76.21.21', ttl: 3600 }).valid, true);
    assert.equal(validateCustomDnsZoneRecord({ type: 'A', name: '@', value: '999.1.1.1', ttl: 3600 }).valid, false);
    assert.equal(validateCustomDnsZoneRecord({ type: 'MX', name: '@', value: 'smtp.google.com', priority: 10 }).valid, true);

    const domain: CustomDomainRecord = {
      id: 'dom_1',
      storeId: 'store_1',
      tenantId: 'tenant_1',
      hostname: 'mybrand.com',
      rootDomain: 'mybrand.com',
      subdomainLabel: '@',
      domainType: 'apex',
      isPrimary: true,
      verificationStatus: 'verified',
      verificationToken: 'tok_abc',
      sslStatus: 'active',
      sslProvider: 'letsencrypt_auto',
      forceHttps: true,
      hstsEnabled: true,
      redirectMode: 'www_to_apex',
      emailAuthEnabled: false,
      requiredRecords: generateRequiredDnsRecords({
        hostname: 'mybrand.com',
        rootDomain: 'mybrand.com',
        subdomainLabel: '@',
        domainType: 'apex',
        verificationToken: 'tok_abc',
      }),
      customDnsRecords: [
        {
          id: 'dns_1',
          type: 'MX',
          name: '@',
          value: 'smtp.google.com',
          ttl: 3600,
          priority: 1,
          createdAt: '2026-12-01T00:00:00Z',
          updatedAt: '2026-12-01T00:00:00Z',
        },
      ],
      createdAt: '2026-12-01T00:00:00Z',
      updatedAt: '2026-12-01T00:00:00Z',
    };

    const bind = generateBindZoneFile(domain);
    assert.ok(bind.includes('$ORIGIN mybrand.com.'));
    assert.ok(bind.includes('smtp.google.com.'));

    const nginx = generateNginxDomainConfig(domain);
    assert.ok(nginx.includes('server_name mybrand.com www.mybrand.com;'));
    assert.ok(nginx.includes('Strict-Transport-Security'));

    const caddy = generateCaddyDomainConfig(domain);
    assert.ok(caddy.includes('redir https://mybrand.com{uri} permanent'));
  });
});
