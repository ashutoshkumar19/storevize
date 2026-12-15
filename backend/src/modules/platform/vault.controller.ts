import { BadRequestException, Body, Controller, Delete, Get, Inject, Param, Put, Req, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import { ID_PREFIXES, RBAC_ROLES } from '../../../../shared/constants';
import { type AuthedRequest, MerchantAuthGuard } from '../../common/guards/auth.guard';
import { makeId, parseDto } from '../../common/validation.util';
import { BaseRepository } from '../../core/repositories/base.repository';
import { VaultService, type VaultSecretCategory } from '../../core/security/vault.service';
import { AuthService } from '../auth/auth.service';

const writeVaultSecretsSchema = z.object({
  secrets: z.record(z.string(), z.string()),
});

const VALID_CATEGORIES = new Set<VaultSecretCategory>(['payments', 'connectors', 'integrations']);

function parseCategory(raw: string): VaultSecretCategory {
  if (!VALID_CATEGORIES.has(raw as VaultSecretCategory)) {
    throw new BadRequestException('Invalid Vault secret category. Allowed: payments, connectors, integrations.');
  }
  return raw as VaultSecretCategory;
}

export const THIRD_PARTY_INTEGRATION_DEFINITIONS = [
  {
    id: 'gemini_ai',
    label: 'Google Gemini AI Assistant',
    description: 'Powers AI product copy, SEO meta tags, and catalog enrichment.',
    keys: [
      { key: 'GEMINI_API_KEY', label: 'Gemini API Key', secret: true },
    ],
  },
  {
    id: 'smtp',
    label: 'Transactional Email (SMTP)',
    description: 'Sends order confirmations, shipping updates, and password reset emails.',
    keys: [
      { key: 'SMTP_HOST', label: 'SMTP Host', secret: false },
      { key: 'SMTP_PORT', label: 'SMTP Port', secret: false },
      { key: 'SMTP_USER', label: 'SMTP Username', secret: false },
      { key: 'SMTP_PASS', label: 'SMTP Password', secret: true },
      { key: 'SMTP_FROM', label: 'Sender Email (From)', secret: false },
    ],
  },
  {
    id: 'connector_webhook',
    label: 'Inbound Connector Webhook Signing',
    description: 'HMAC-SHA256 secret used to verify marketplace and carrier webhook callbacks.',
    keys: [
      { key: 'CONNECTOR_WEBHOOK_SECRET', label: 'Webhook Signing Secret', secret: true },
    ],
  },
] as const;

@Controller('stores/:storeId/vault')
@UseGuards(MerchantAuthGuard)
export class VaultController {
  constructor(
    @Inject(VaultService) private readonly vault: VaultService,
    @Inject(AuthService) private readonly authService: AuthService,
    @Inject(BaseRepository) private readonly baseRepo: BaseRepository,
  ) {}

  @Get('status')
  async getStatus(@Req() req: AuthedRequest, @Param('storeId') storeId: string) {
    const user = req.merchantUser!;
    const store = this.authService.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_ADMINS);
    const health = await this.vault.checkHealth();

    const thirdPartyIntegrations = await Promise.all(
      THIRD_PARTY_INTEGRATION_DEFINITIONS.map(async (def) => {
        const meta = health.enabled
          ? await this.vault.getSecretMetadata(user.tenantId, store.id, 'integrations', def.id)
          : { configuredKeys: [], maskedPreviews: {} };
        const vaultSet = new Set(meta.configuredKeys);
        return {
          id: def.id,
          label: def.label,
          description: def.description,
          vaultConfigured: meta.configuredKeys.length > 0,
          maskedPreviews: meta.maskedPreviews,
          keys: def.keys.map((k) => ({
            ...k,
            configuredInVault: vaultSet.has(k.key),
            configuredInEnv: Boolean(process.env[k.key] && process.env[k.key]!.trim().length > 0),
          })),
        };
      }),
    );

    return {
      ...health,
      tenantId: user.tenantId,
      storeId: store.id,
      thirdPartyIntegrations,
    };
  }

  @Get('secrets/:category/:provider')
  async getProviderSecrets(
    @Req() req: AuthedRequest,
    @Param('storeId') storeId: string,
    @Param('category') categoryRaw: string,
    @Param('provider') provider: string,
  ) {
    const user = req.merchantUser!;
    const store = this.authService.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_ADMINS);
    const category = parseCategory(categoryRaw);
    const meta = await this.vault.getSecretMetadata(user.tenantId, store.id, category, provider);
    return {
      enabled: this.vault.isEnabled(),
      category,
      provider,
      ...meta,
    };
  }

  @Put('secrets/:category/:provider')
  async writeProviderSecrets(
    @Req() req: AuthedRequest,
    @Param('storeId') storeId: string,
    @Param('category') categoryRaw: string,
    @Param('provider') provider: string,
    @Body() body: unknown,
  ) {
    const user = req.merchantUser!;
    const store = this.authService.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_ADMINS);
    const category = parseCategory(categoryRaw);
    const dto = parseDto(writeVaultSecretsSchema, body, 'Invalid Vault secrets payload.');

    const meta = await this.vault.writeSecrets(user.tenantId, store.id, category, provider, dto.secrets);

    await this.baseRepo.create(
      'auditLogs',
      {
        id: makeId(ID_PREFIXES.AUDIT),
        tenantId: user.tenantId,
        storeId: store.id,
        actor: user.email,
        action: 'vault.secret.written',
        resource: `${category}/${provider} (${meta.configuredKeys.length} keys)`,
        at: new Date().toISOString(),
      },
      { prepend: true },
    );

    return {
      enabled: true,
      category,
      provider,
      ...meta,
    };
  }

  @Delete('secrets/:category/:provider')
  async deleteProviderSecrets(
    @Req() req: AuthedRequest,
    @Param('storeId') storeId: string,
    @Param('category') categoryRaw: string,
    @Param('provider') provider: string,
  ) {
    const user = req.merchantUser!;
    const store = this.authService.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_ADMINS);
    const category = parseCategory(categoryRaw);

    const res = await this.vault.deleteSecrets(user.tenantId, store.id, category, provider);
    await this.baseRepo.create(
      'auditLogs',
      {
        id: makeId(ID_PREFIXES.AUDIT),
        tenantId: user.tenantId,
        storeId: store.id,
        actor: user.email,
        action: 'vault.secret.deleted',
        resource: `${category}/${provider}`,
        at: new Date().toISOString(),
      },
      { prepend: true },
    );
    return res;
  }
}
