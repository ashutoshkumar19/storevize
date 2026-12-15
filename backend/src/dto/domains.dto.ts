import { z } from 'zod';
import { DOMAIN_DEFAULTS } from '../../../shared/constants';
import type { DnsRecordType, DomainRedirectMode, SslProviderMode } from '../../../shared/types';

export const connectDomainSchema = z.object({
  hostname: z.string().min(3).max(255),
  isPrimary: z.boolean().optional().default(false),
  redirectMode: z
    .enum(['none', 'apex_to_www', 'www_to_apex', 'redirect_to_primary'])
    .optional()
    .default('none'),
  sslProvider: z
    .enum(['letsencrypt_auto', 'cloudflare_proxy', 'custom_cert'])
    .optional()
    .default('letsencrypt_auto'),
  emailAuthEnabled: z.boolean().optional().default(false),
});

export type ConnectDomainDto = z.infer<typeof connectDomainSchema>;

export const verifyDomainSchema = z.object({
  simulateVerified: z.boolean().optional().default(false),
});

export type VerifyDomainDto = z.infer<typeof verifyDomainSchema>;

export const updateDomainSchema = z.object({
  isPrimary: z.boolean().optional(),
  forceHttps: z.boolean().optional(),
  hstsEnabled: z.boolean().optional(),
  redirectMode: z.enum(['none', 'apex_to_www', 'www_to_apex', 'redirect_to_primary']).optional(),
  sslProvider: z.enum(['letsencrypt_auto', 'cloudflare_proxy', 'custom_cert']).optional(),
  emailAuthEnabled: z.boolean().optional(),
});

export type UpdateDomainDto = z.infer<typeof updateDomainSchema>;

export const customDnsRecordSchema = z.object({
  type: z.enum(['A', 'AAAA', 'CNAME', 'TXT', 'MX', 'CAA', 'SRV']),
  name: z.string().min(1).max(180),
  value: z.string().min(1).max(512),
  ttl: z.coerce.number().int().min(DOMAIN_DEFAULTS.MIN_TTL).max(DOMAIN_DEFAULTS.MAX_TTL).optional().default(DOMAIN_DEFAULTS.DEFAULT_TTL),
  priority: z.coerce.number().int().min(0).max(65535).optional(),
  proxied: z.boolean().optional().default(false),
  comment: z.string().max(200).optional(),
});

export type CreateCustomDnsRecordDto = z.infer<typeof customDnsRecordSchema>;

export const updateCustomDnsRecordSchema = customDnsRecordSchema.partial();
export type UpdateCustomDnsRecordDto = z.infer<typeof updateCustomDnsRecordSchema>;

export type DomainExportFormat = 'bind' | 'nginx' | 'caddy';

export interface DomainSettingsPatch {
  isPrimary?: boolean;
  forceHttps?: boolean;
  hstsEnabled?: boolean;
  redirectMode?: DomainRedirectMode;
  sslProvider?: SslProviderMode;
  emailAuthEnabled?: boolean;
}

export interface CustomDnsRecordInput {
  type: DnsRecordType;
  name: string;
  value: string;
  ttl?: number;
  priority?: number;
  proxied?: boolean;
  comment?: string;
}
