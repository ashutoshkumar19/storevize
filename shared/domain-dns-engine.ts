import { DOMAIN_DEFAULTS } from './constants';
import type {
  CustomDnsZoneRecord,
  CustomDomainRecord,
  CustomDomainType,
  DnsRecordType,
  DomainVerificationStatus,
  RequiredDnsInstruction,
} from './types';

export interface HostnameValidationResult {
  valid: boolean;
  hostname: string;
  domainType: CustomDomainType;
  rootDomain: string;
  subdomainLabel: string;
  error?: string;
}

export interface EdgeRoutingConfig {
  edgeIpv4: string;
  edgeIpv6: string;
  cnameTarget: string;
}

export interface ObservedDnsAnswers {
  a?: string[];
  aaaa?: string[];
  cname?: string[];
  txt?: Record<string, string[]>;
  caa?: string[];
}

export interface RegistrarGuide {
  id: string;
  name: string;
  dnsPanelPath: string;
  propagationWindow: string;
  proxyNote: string;
  steps: string[];
}

const MULTI_PART_TLDS = new Set([
  'co.uk',
  'org.uk',
  'ac.uk',
  'gov.uk',
  'co.in',
  'org.in',
  'net.in',
  'firm.in',
  'ind.in',
  'com.au',
  'net.au',
  'org.au',
  'co.nz',
  'co.jp',
  'ne.jp',
  'or.jp',
  'com.br',
  'com.sg',
  'com.mx',
  'co.za',
  'com.tr',
  'com.hk',
]);

const RESERVED_SUFFIXES = [
  '.localhost',
  '.local',
  '.internal',
  '.lan',
  '.home.arpa',
  '.localdomain',
  '.arpa',
  '.example',
  '.invalid',
  '.test',
];

const RESERVED_HOSTS = new Set(['localhost', 'localhost.localdomain', 'metadata.google.internal', 'metadata']);

const IPV4_REGEX = /^(?:\d{1,3}\.){3}\d{1,3}$/;
const IPV6_REGEX = /^[0-9a-fA-F:]+$/;
const LABEL_REGEX = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const TLD_REGEX = /^[a-z]{2,24}$|^xn--[a-z0-9-]{2,59}$/;

export function normalizeHostname(raw: string): string {
  let s = (raw || '').trim().toLowerCase();
  s = s.replace(/^https?:\/\//i, '');
  s = s.split('/')[0] ?? '';
  s = s.split('?')[0] ?? '';
  s = s.split('#')[0] ?? '';
  // Strip port only if there is a single colon (IPv6 literals will be caught later)
  const colonCount = (s.match(/:/g) || []).length;
  if (colonCount === 1) {
    s = s.split(':')[0] ?? '';
  }
  s = s.replace(/\.+$/, '');
  return s.trim();
}

export function validateCustomHostname(raw: string): HostnameValidationResult {
  const trimmed = (raw || '').trim();
  if (!trimmed) {
    return { valid: false, hostname: '', domainType: 'subdomain', rootDomain: '', subdomainLabel: '', error: 'Domain name is required.' };
  }
  if (/\s/.test(trimmed)) {
    return { valid: false, hostname: '', domainType: 'subdomain', rootDomain: '', subdomainLabel: '', error: 'Domain name must not contain spaces.' };
  }
  if (trimmed.includes('@') || trimmed.includes('\\')) {
    return { valid: false, hostname: '', domainType: 'subdomain', rootDomain: '', subdomainLabel: '', error: 'Invalid characters in hostname.' };
  }
  // Reject explicit ports or paths when user passes them accidentally
  const withoutProto = trimmed.replace(/^https?:\/\//i, '').replace(/\/+$/, '');
  if (withoutProto.includes('/') || withoutProto.includes('?') || withoutProto.includes('#')) {
    return { valid: false, hostname: '', domainType: 'subdomain', rootDomain: '', subdomainLabel: '', error: 'Enter only a domain or subdomain without URL paths (e.g. shop.example.com).' };
  }
  if (withoutProto.includes(':')) {
    return { valid: false, hostname: '', domainType: 'subdomain', rootDomain: '', subdomainLabel: '', error: 'IPv6 addresses and port numbers are not allowed as custom domains.' };
  }

  const hostname = normalizeHostname(trimmed);

  if (!hostname || hostname.length > 253) {
    return { valid: false, hostname, domainType: 'subdomain', rootDomain: '', subdomainLabel: '', error: 'Hostname must be between 3 and 253 characters.' };
  }
  if (IPV4_REGEX.test(hostname) || (hostname.includes(':') && IPV6_REGEX.test(hostname))) {
    return { valid: false, hostname, domainType: 'subdomain', rootDomain: '', subdomainLabel: '', error: 'Raw IP addresses cannot be connected as custom domains.' };
  }
  if (RESERVED_HOSTS.has(hostname) || RESERVED_SUFFIXES.some((sfx) => hostname.endsWith(sfx))) {
    return { valid: false, hostname, domainType: 'subdomain', rootDomain: '', subdomainLabel: '', error: 'Local, internal, or reserved hostnames cannot be connected.' };
  }
  if (hostname.startsWith('169.254.') || hostname.startsWith('127.') || hostname.startsWith('10.') || hostname.startsWith('192.168.')) {
    return { valid: false, hostname, domainType: 'subdomain', rootDomain: '', subdomainLabel: '', error: 'Private or link-local addresses are not permitted.' };
  }

  const labels = hostname.split('.');
  if (labels.length < 2) {
    return { valid: false, hostname, domainType: 'subdomain', rootDomain: '', subdomainLabel: '', error: 'Please include a valid top-level domain (e.g. shop.yourbrand.com).' };
  }

  for (const label of labels) {
    if (!LABEL_REGEX.test(label)) {
      return {
        valid: false,
        hostname,
        domainType: 'subdomain',
        rootDomain: '',
        subdomainLabel: '',
        error: `Invalid DNS label "${label}". Labels must start/end with alphanumeric characters and use only a-z, 0-9, or hyphens.`,
      };
    }
  }

  const tld = labels[labels.length - 1];
  if (!TLD_REGEX.test(tld)) {
    return { valid: false, hostname, domainType: 'subdomain', rootDomain: '', subdomainLabel: '', error: `Unsupported or invalid top-level domain ".${tld}".` };
  }

  const lastTwo = labels.slice(-2).join('.');
  const isMultiPartTld = MULTI_PART_TLDS.has(lastTwo);
  const rootPartsCount = isMultiPartTld ? 3 : 2;

  if (labels.length < rootPartsCount) {
    return { valid: false, hostname, domainType: 'apex', rootDomain: hostname, subdomainLabel: '@', error: `".${lastTwo}" requires a registrable domain name before it.` };
  }

  const rootDomain = labels.slice(-rootPartsCount).join('.');
  const subParts = labels.slice(0, labels.length - rootPartsCount);
  const domainType: CustomDomainType = subParts.length === 0 ? 'apex' : 'subdomain';
  const subdomainLabel = subParts.length === 0 ? '@' : subParts.join('.');

  return {
    valid: true,
    hostname,
    domainType,
    rootDomain,
    subdomainLabel,
  };
}

export function generateRequiredDnsRecords(params: {
  hostname: string;
  rootDomain: string;
  subdomainLabel: string;
  domainType: CustomDomainType;
  verificationToken: string;
  emailAuthEnabled?: boolean;
  edge?: Partial<EdgeRoutingConfig>;
}): RequiredDnsInstruction[] {
  const edgeIpv4 = params.edge?.edgeIpv4 || DOMAIN_DEFAULTS.EDGE_IPV4;
  const cnameTarget = params.edge?.cnameTarget || DOMAIN_DEFAULTS.CNAME_TARGET;
  const ttl = DOMAIN_DEFAULTS.DEFAULT_TTL;
  const verifyValue = `${DOMAIN_DEFAULTS.VERIFICATION_TXT_KEY}=${params.verificationToken}`;
  const records: RequiredDnsInstruction[] = [];

  if (params.domainType === 'apex') {
    records.push({
      id: 'req_routing_a',
      purpose: 'routing',
      type: 'A',
      host: '@',
      fqdn: params.hostname,
      expectedValue: edgeIpv4,
      ttl,
      required: true,
      status: 'pending',
      observedValues: [],
      note: 'Points your root (apex) domain directly to the StoreVize storefront edge.',
    });
    records.push({
      id: 'req_www_cname',
      purpose: 'www_alias',
      type: 'CNAME',
      host: 'www',
      fqdn: `www.${params.rootDomain}`,
      expectedValue: cnameTarget,
      ttl,
      required: false,
      status: 'pending',
      observedValues: [],
      note: 'Optional: routes www traffic cleanly and supports apex ↔ www canonical redirects.',
    });
    records.push({
      id: 'req_ownership_txt',
      purpose: 'ownership',
      type: 'TXT',
      host: DOMAIN_DEFAULTS.VERIFICATION_TXT_PREFIX,
      fqdn: `${DOMAIN_DEFAULTS.VERIFICATION_TXT_PREFIX}.${params.rootDomain}`,
      expectedValue: verifyValue,
      ttl: 300,
      required: true,
      status: 'pending',
      observedValues: [],
      note: 'Cryptographic ownership verification record preventing cross-tenant domain hijacking.',
    });
    records.push({
      id: 'req_ssl_caa',
      purpose: 'ssl_caa',
      type: 'CAA',
      host: '@',
      fqdn: params.rootDomain,
      expectedValue: `0 issue "${DOMAIN_DEFAULTS.CAA_ISSUER}"`,
      ttl,
      required: false,
      status: 'pending',
      observedValues: [],
      note: 'Recommended if your DNS zone uses CAA policies, authorizing Let’s Encrypt TLS issuance.',
    });
  } else {
    records.push({
      id: 'req_routing_cname',
      purpose: 'routing',
      type: 'CNAME',
      host: params.subdomainLabel,
      fqdn: params.hostname,
      expectedValue: cnameTarget,
      ttl,
      required: true,
      status: 'pending',
      observedValues: [],
      note: 'Routes your custom storefront subdomain to the StoreVize edge ingress.',
    });
    records.push({
      id: 'req_ownership_txt',
      purpose: 'ownership',
      type: 'TXT',
      host: `${DOMAIN_DEFAULTS.VERIFICATION_TXT_PREFIX}.${params.subdomainLabel}`,
      fqdn: `${DOMAIN_DEFAULTS.VERIFICATION_TXT_PREFIX}.${params.hostname}`,
      expectedValue: verifyValue,
      ttl: 300,
      required: true,
      status: 'pending',
      observedValues: [],
      note: 'Cryptographic ownership verification record for this subdomain.',
    });
  }

  if (params.emailAuthEnabled) {
    records.push(
      {
        id: 'req_email_spf',
        purpose: 'email_spf',
        type: 'TXT',
        host: '@',
        fqdn: params.rootDomain,
        expectedValue: `v=spf1 ${DOMAIN_DEFAULTS.SPF_INCLUDE} ~all`,
        ttl,
        required: false,
        status: 'pending',
        observedValues: [],
        note: 'Authorizes transactional order confirmation & shipping notification emails (SPF).',
      },
      {
        id: 'req_email_dkim',
        purpose: 'email_dkim',
        type: 'CNAME',
        host: DOMAIN_DEFAULTS.DKIM_SELECTOR,
        fqdn: `${DOMAIN_DEFAULTS.DKIM_SELECTOR}.${params.rootDomain}`,
        expectedValue: DOMAIN_DEFAULTS.DKIM_TARGET,
        ttl,
        required: false,
        status: 'pending',
        observedValues: [],
        note: 'Cryptographic DKIM email signing key delegation for high inbox deliverability.',
      },
      {
        id: 'req_email_dmarc',
        purpose: 'email_dmarc',
        type: 'TXT',
        host: '_dmarc',
        fqdn: `_dmarc.${params.rootDomain}`,
        expectedValue: `v=DMARC1; p=quarantine; rua=mailto:postmaster@${params.rootDomain}`,
        ttl,
        required: false,
        status: 'pending',
        observedValues: [],
        note: 'DMARC enforcement policy protecting your storefront brand from spoofing.',
      },
    );
  }

  return records;
}

function cleanTarget(v: string): string {
  return v.trim().toLowerCase().replace(/\.+$/, '');
}

export function evaluateDnsVerification(
  requiredRecords: RequiredDnsInstruction[],
  observed: ObservedDnsAnswers,
): {
  overallStatus: DomainVerificationStatus;
  summary: string;
  records: RequiredDnsInstruction[];
} {
  const evaluated = requiredRecords.map((rec): RequiredDnsInstruction => {
    let observedValues: string[] = [];
    let matched = false;

    if (rec.type === 'A') {
      observedValues = (observed.a || []).map((v) => v.trim());
      matched = observedValues.some((v) => v === rec.expectedValue.trim());
    } else if (rec.type === 'AAAA') {
      observedValues = (observed.aaaa || []).map((v) => v.trim().toLowerCase());
      matched = observedValues.some((v) => v === rec.expectedValue.trim().toLowerCase());
    } else if (rec.type === 'CNAME') {
      const targetList =
        rec.purpose === 'routing'
          ? observed.cname || []
          : observed.txt?.[`cname:${rec.fqdn}`] || [];
      observedValues = targetList.map(cleanTarget);
      matched = observedValues.some((v) => v === cleanTarget(rec.expectedValue));
    } else if (rec.type === 'TXT') {
      observedValues = (observed.txt?.[rec.fqdn] || []).map((v) => v.trim());
      matched = observedValues.some((v) => v.includes(rec.expectedValue));
    } else if (rec.type === 'CAA') {
      observedValues = (observed.caa || []).map((v) => v.trim());
      matched = observedValues.length === 0 || observedValues.some((v) => v.toLowerCase().includes(DOMAIN_DEFAULTS.CAA_ISSUER));
    }

    const status: RequiredDnsInstruction['status'] = matched
      ? 'verified'
      : observedValues.length > 0
        ? 'mismatch'
        : 'pending';

    return {
      ...rec,
      status,
      observedValues,
    };
  });

  const mandatory = evaluated.filter((r) => r.required);
  const allMandatoryVerified = mandatory.every((r) => r.status === 'verified');
  const anyMismatch = mandatory.some((r) => r.status === 'mismatch');

  if (allMandatoryVerified) {
    return {
      overallStatus: 'verified',
      summary: 'All required routing and ownership DNS records are verified. TLS certificate is active.',
      records: evaluated,
    };
  }
  if (anyMismatch) {
    const mismatchedHosts = mandatory.filter((r) => r.status === 'mismatch').map((r) => `${r.type} ${r.host}`);
    return {
      overallStatus: 'mismatch',
      summary: `Conflicting DNS values detected on ${mismatchedHosts.join(', ')}. Update your DNS provider records to match the expected targets.`,
      records: evaluated,
    };
  }
  const missingHosts = mandatory.filter((r) => r.status !== 'verified').map((r) => `${r.type} ${r.host}`);
  return {
    overallStatus: 'pending_dns',
    summary: `Waiting for DNS propagation on ${missingHosts.join(', ')}. Changes typically propagate within 5–30 minutes.`,
    records: evaluated,
  };
}

const VALID_DNS_TYPES: readonly DnsRecordType[] = ['A', 'AAAA', 'CNAME', 'TXT', 'MX', 'CAA', 'SRV'];

export function validateCustomDnsZoneRecord(input: {
  type: string;
  name: string;
  value: string;
  ttl?: number;
  priority?: number;
}): { valid: boolean; error?: string; normalized?: { type: DnsRecordType; name: string; value: string; ttl: number; priority?: number } } {
  const type = (input.type || '').toUpperCase() as DnsRecordType;
  if (!VALID_DNS_TYPES.includes(type)) {
    return { valid: false, error: `Unsupported DNS record type "${input.type}". Allowed: ${VALID_DNS_TYPES.join(', ')}.` };
  }

  const name = (input.name || '').trim().toLowerCase().replace(/\.+$/, '');
  if (!name || name.length > 180) {
    return { valid: false, error: 'Record host/name is required (use "@" for root domain).' };
  }
  if (name !== '@' && name !== '*' && !/^[a-z0-9_*.-]+$/.test(name)) {
    return { valid: false, error: 'Record name may only contain letters, numbers, dots, underscores, asterisks, or hyphens.' };
  }

  const value = (input.value || '').trim();
  if (!value || value.length > 512) {
    return { valid: false, error: 'Record value is required and must be under 512 characters.' };
  }
  if (/[\r\n]/.test(value)) {
    return { valid: false, error: 'Record value must not contain newline characters.' };
  }

  if (type === 'A') {
    const octets = value.split('.');
    const ok = octets.length === 4 && octets.every((o) => /^\d+$/.test(o) && Number(o) >= 0 && Number(o) <= 255);
    if (!ok) return { valid: false, error: 'A record value must be a valid IPv4 address (e.g. 76.76.21.21).' };
  } else if (type === 'AAAA') {
    if (!value.includes(':') || !IPV6_REGEX.test(value)) {
      return { valid: false, error: 'AAAA record value must be a valid IPv6 address.' };
    }
  } else if (type === 'CNAME' || type === 'MX') {
    const cleanTargetVal = value.replace(/\.+$/, '');
    if (!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(cleanTargetVal)) {
      return { valid: false, error: `${type} target must be a valid domain hostname (e.g. mail.example.com).` };
    }
  }

  const ttlRaw = input.ttl !== undefined ? Math.floor(Number(input.ttl)) : DOMAIN_DEFAULTS.DEFAULT_TTL;
  const ttl = Number.isFinite(ttlRaw)
    ? Math.max(DOMAIN_DEFAULTS.MIN_TTL, Math.min(DOMAIN_DEFAULTS.MAX_TTL, ttlRaw))
    : DOMAIN_DEFAULTS.DEFAULT_TTL;

  let priority: number | undefined;
  if (type === 'MX' || type === 'SRV') {
    const p = input.priority !== undefined ? Math.floor(Number(input.priority)) : 10;
    if (!Number.isFinite(p) || p < 0 || p > 65535) {
      return { valid: false, error: `${type} priority must be between 0 and 65535.` };
    }
    priority = p;
  }

  return {
    valid: true,
    normalized: { type, name, value, ttl, priority },
  };
}

export function generateBindZoneFile(domain: CustomDomainRecord): string {
  const origin = `${domain.rootDomain}.`;
  const serial = new Date().toISOString().replace(/[-:TZ.]/g, '').slice(0, 10);
  const lines: string[] = [
    `; BIND Zone File exported by StoreVize for ${domain.hostname}`,
    `; Generated: ${new Date().toISOString()}`,
    `$ORIGIN ${origin}`,
    `$TTL ${DOMAIN_DEFAULTS.DEFAULT_TTL}`,
    `@   IN  SOA ns1.storevize.store. hostmaster.${origin} (`,
    `        ${serial} ; Serial`,
    `        7200       ; Refresh`,
    `        1800       ; Retry`,
    `        1209600    ; Expire`,
    `        300 )      ; Minimum TTL`,
    ``,
    `; --- Required Storefront Routing & Ownership Records ---`,
  ];

  for (const r of domain.requiredRecords) {
    const hostPad = r.host.padEnd(24, ' ');
    const val =
      r.type === 'TXT'
        ? `"${r.expectedValue.replace(/"/g, '\\"')}"`
        : r.type === 'CNAME'
          ? `${r.expectedValue.replace(/\.+$/, '')}.`
          : r.expectedValue;
    lines.push(`${hostPad} ${String(r.ttl).padEnd(6, ' ')} IN  ${r.type.padEnd(6, ' ')} ${val}`);
  }

  if (domain.customDnsRecords.length > 0) {
    lines.push('', '; --- Custom Merchant DNS Zone Records ---');
    for (const c of domain.customDnsRecords) {
      const hostPad = c.name.padEnd(24, ' ');
      const prio = c.priority !== undefined ? `${c.priority} ` : '';
      const val =
        c.type === 'TXT'
          ? `"${c.value.replace(/"/g, '\\"')}"`
          : c.type === 'CNAME' || c.type === 'MX'
            ? `${c.value.replace(/\.+$/, '')}.`
            : c.value;
      lines.push(`${hostPad} ${String(c.ttl).padEnd(6, ' ')} IN  ${c.type.padEnd(6, ' ')} ${prio}${val}`);
    }
  }

  return `${lines.join('\n')}\n`;
}

export function generateNginxDomainConfig(domain: CustomDomainRecord, upstream = 'http://127.0.0.1:3000'): string {
  const safeHost = domain.hostname.replace(/[^a-z0-9.-]/gi, '');
  const wwwHost = domain.domainType === 'apex' ? ` www.${safeHost}` : '';
  const hstsLine = domain.hstsEnabled
    ? `    add_header Strict-Transport-Security "max-age=63072000; includeSubDomains; preload" always;`
    : `    # HSTS disabled in StoreVize domain settings`;

  return `# Nginx Virtual Host exported by StoreVize for ${safeHost}
# Place in /etc/nginx/sites-available/${safeHost}.conf and reload Nginx

server {
    listen 80;
    listen [::]:80;
    server_name ${safeHost}${wwwHost};
    ${domain.forceHttps ? 'return 301 https://$host$request_uri;' : `location / {\n        proxy_pass ${upstream};\n        proxy_set_header Host $host;\n        proxy_set_header X-Forwarded-Host $host;\n        proxy_set_header X-Forwarded-Proto $scheme;\n    }`}
}

server {
    listen 443 ssl http2;
    listen [::]:443 ssl http2;
    server_name ${safeHost}${wwwHost};

    ssl_certificate     /etc/letsencrypt/live/${safeHost}/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/${safeHost}/privkey.pem;
    ssl_protocols       TLSv1.2 TLSv1.3;
    ssl_prefer_server_ciphers on;
${hstsLine}

    location / {
        proxy_pass ${upstream};
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto https;
    }
}
`;
}

export function generateCaddyDomainConfig(domain: CustomDomainRecord, upstream = 'storevize-backend:3000'): string {
  const safeHost = domain.hostname.replace(/[^a-z0-9.-]/gi, '');
  const redirectBlock =
    domain.domainType === 'apex' && domain.redirectMode === 'www_to_apex'
      ? `www.${safeHost} {\n    redir https://${safeHost}{uri} permanent\n}\n\n`
      : domain.domainType === 'apex' && domain.redirectMode === 'apex_to_www'
        ? `${safeHost} {\n    redir https://www.${safeHost}{uri} permanent\n}\n\nwww.`
        : '';

  return `# Caddyfile exported by StoreVize for ${safeHost}
# Automatic Let's Encrypt HTTPS with zero manual certificate renewals

${redirectBlock}${safeHost} {
    encode zstd gzip
${domain.hstsEnabled ? '    header Strict-Transport-Security "max-age=63072000; includeSubDomains; preload"\n' : ''}    reverse_proxy ${upstream} {
        header_up Host {host}
        header_up X-Forwarded-Host {host}
        header_up X-Forwarded-Proto {scheme}
    }
}
`;
}

export const DNS_REGISTRAR_GUIDES: RegistrarGuide[] = [
  {
    id: 'cloudflare',
    name: 'Cloudflare',
    dnsPanelPath: 'Dashboard → Select Domain → DNS → Records',
    propagationWindow: '1–5 minutes',
    proxyNote: 'Set Proxy Status to "DNS only" (grey cloud) while verifying initial ACME/TLS issuance, then optionally enable orange-cloud proxying with Full (Strict) SSL.',
    steps: [
      'Log in to Cloudflare and select your domain zone.',
      'Open DNS → Records and click "Add record".',
      'Add the A or CNAME routing record shown above (keep Proxy set to DNS Only during verification).',
      'Add the _storevize-verify TXT record with the exact storevize-verify=... token.',
      'Return to StoreVize and click "Verify Live DNS".',
    ],
  },
  {
    id: 'godaddy',
    name: 'GoDaddy',
    dnsPanelPath: 'My Products → Domains → Manage DNS → DNS Records',
    propagationWindow: '10–30 minutes',
    proxyNote: 'If an existing "@" Parked A record exists, edit or delete it so only the StoreVize A record remains.',
    steps: [
      'Sign in to GoDaddy Domain Portfolio and select your domain.',
      'Click DNS → DNS Records → Add New Record.',
      'Enter the Type, Name (@ or subdomain), Value, and TTL (600 seconds recommended).',
      'Add the _storevize-verify TXT record and save changes.',
      'Wait a few minutes and click "Verify Live DNS" in StoreVize.',
    ],
  },
  {
    id: 'namecheap',
    name: 'Namecheap',
    dnsPanelPath: 'Domain List → Manage → Advanced DNS → Host Records',
    propagationWindow: '5–30 minutes',
    proxyNote: 'Remove any default URL Redirect or Parking Page records on "@" before adding your storefront A record.',
    steps: [
      'Open Namecheap Dashboard → Domain List → Manage.',
      'Switch to the Advanced DNS tab and click "Add New Record".',
      'Create the A / CNAME routing record and the TXT ownership record.',
      'Save each row with the green checkmark icon.',
      'Return to StoreVize and trigger live verification.',
    ],
  },
  {
    id: 'route53',
    name: 'AWS Route 53',
    dnsPanelPath: 'Route 53 Console → Hosted zones → Select Domain → Create record',
    propagationWindow: '1–5 minutes',
    proxyNote: 'Wrap TXT values in double quotes ("storevize-verify=...") in Route 53.',
    steps: [
      'Open the AWS Route 53 Console and choose your Public Hosted Zone.',
      'Click "Create record" using Simple routing.',
      'Add the A or CNAME record pointing to the StoreVize edge target.',
      'Create a TXT record for _storevize-verify wrapped in double quotes.',
      'Verify in StoreVize once status shows INSYNC.',
    ],
  },
  {
    id: 'gcp_dns',
    name: 'Google Cloud DNS',
    dnsPanelPath: 'Cloud Console → Network Services → Cloud DNS → Zone Details',
    propagationWindow: '1–5 minutes',
    proxyNote: 'Ensure CNAME targets include a trailing dot in Cloud DNS (e.g. shops.storevize.store.).',
    steps: [
      'Open Google Cloud Console → Network Services → Cloud DNS.',
      'Select your managed zone and click "Add Standard".',
      'Add the A / CNAME routing record and TXT verification record.',
      'Commit changes and click "Verify Live DNS" in StoreVize.',
    ],
  },
  {
    id: 'porkbun',
    name: 'Porkbun',
    dnsPanelPath: 'Domain Management → Details → DNS Records → Edit',
    propagationWindow: '2–10 minutes',
    proxyNote: 'Delete Porkbun’s default ALIAS/CNAME parking records before adding your storefront routing record.',
    steps: [
      'Log in to Porkbun and click "DNS" next to your domain.',
      'Remove conflicting default ALIAS/A records for your chosen host.',
      'Add the A or CNAME record and the _storevize-verify TXT record.',
      'Click "Verify Live DNS" inside StoreVize to activate SSL.',
    ],
  },
];
