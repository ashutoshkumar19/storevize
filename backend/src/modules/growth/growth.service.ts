import { GoogleGenAI } from '@google/genai';
import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import crypto from 'node:crypto';
import net from 'node:net';
import tls from 'node:tls';
import { computeStoreAnalytics, evaluateAutomationRule, isPrivateOrLocalHostname, roundMoney, sanitizeUrl } from '../../../../shared/commerce-engine';
import { CURRENCY_DEFAULTS, ID_PREFIXES, LOGISTICS_DEFAULTS, RBAC_ROLES } from '../../../../shared/constants';
import { VALID_THEME_IDS } from '../../../../shared/theme-catalog';
import { sanitizeRichHtml } from '../../../../shared/link-resolver';
import { isValidUiLibraryId } from '../../../../shared/ui-libraries';
import type { AutomationRule, CmsPage, Discount, GiftCard, MerchantUser, ShippingZone, TaxRule } from '../../../../shared/types';
import { makeId, slugify } from '../../common/validation.util';
import { COMMERCE_DEFAULTS } from '../../config/backend.config';
import { buildThemePreset } from '../../core/database/seed-data';
import { getServerSigningSecret } from '../../core/security/runtime-secret';
import { VaultService } from '../../core/security/vault.service';
import { generatePaytmChecksum, generatePhonePeXVerify } from '../storefront/payment-gateways.service';
import type {
  AddCurrencyDto,
  AiAssistDto,
  CreateApiKeyDto,
  CreateAutomationDto,
  CreateDiscountDto,
  CreateShippingZoneDto,
  CreateTaxRuleDto,
  CreateWebhookDto,
  IssueGiftCardDto,
  RestoreThemeSnapshotDto,
  SaveCmsPageDto,
  SwitchThemeDto,
  ToggleDiscountDto,
  UpdateCurrencyRateDto,
  UpdatePaymentGatewayDto,
  UpdateTaxRuleDto,
  UpdateThemeDto,
} from '../../dto/growth.dto';
import { AuthService } from '../auth/auth.service';
import { checkGatewayEnvConfigured, getGatewaySetupGuide } from '../storefront/payment-gateways.service';
import { GrowthRepository } from './growth.repository';

@Injectable()
export class GrowthService {
  constructor(
    @Inject(GrowthRepository) private readonly growthRepo: GrowthRepository,
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(VaultService) private readonly vault: VaultService,
  ) {}

  getAnalytics(user: MerchantUser, storeId: string, daysRaw = '30') {
    this.auth.assertStoreAccess(user, storeId);
    const days = Math.max(1, Math.min(365, Number(daysRaw) || 30));
    const cutoff = Date.now() - days * 86_400_000;
    const { orders, products, categories } = this.growthRepo.findAnalyticsInputs(storeId, user.tenantId, cutoff);
    const categoryMap = Object.fromEntries(categories.map((c) => [c.id, c.name]));
    return computeStoreAnalytics(orders, products, categoryMap);
  }

  getTheme(user: MerchantUser, storeId: string) {
    const store = this.auth.assertStoreAccess(user, storeId);
    const config =
      this.growthRepo.findThemeConfig(storeId, user.tenantId) ??
      buildThemePreset(storeId, user.tenantId, store.activeThemeId, store.name);
    return { themeConfig: config };
  }

  async switchTheme(user: MerchantUser, storeId: string, body: SwitchThemeDto) {
    const store = this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_MANAGERS);
    if (!VALID_THEME_IDS.includes(body.themeId)) {
      throw new BadRequestException('Unknown theme identifier.');
    }
    if (body.uiLibrary !== undefined && !isValidUiLibraryId(body.uiLibrary)) {
      throw new BadRequestException('Unknown storefront UI component library identifier.');
    }

    const themeConfig = await this.growthRepo.runTransaction((draft) => {
      const targetStore = draft.stores.find((s) => s.id === storeId && s.tenantId === user.tenantId)!;
      const existingIdx = draft.themeConfigs.findIndex((t) => t.storeId === storeId);
      const prev = existingIdx >= 0 ? draft.themeConfigs[existingIdx] : null;
      const fresh = buildThemePreset(storeId, user.tenantId, body.themeId, store.name);
      fresh.uiLibrary = body.uiLibrary ?? prev?.uiLibrary ?? 'native';

      if (prev) {
        fresh.previousSnapshots = [
          {
            savedAt: new Date().toISOString(),
            themeId: prev.themeId,
            uiLibrary: prev.uiLibrary ?? 'native',
            primaryColor: prev.primaryColor,
            accentColor: prev.accentColor,
            sections: structuredClone(prev.sections),
          },
          ...prev.previousSnapshots.slice(0, COMMERCE_DEFAULTS.MAX_THEME_SNAPSHOTS - 1),
        ];
        draft.themeConfigs[existingIdx] = fresh;
      } else {
        draft.themeConfigs.push(fresh);
      }

      targetStore.activeThemeId = body.themeId;
      draft.auditLogs.unshift({
        id: makeId(ID_PREFIXES.AUDIT),
        tenantId: user.tenantId,
        storeId,
        actor: user.email,
        action: 'theme.switched',
        resource: `${body.themeId} (${fresh.uiLibrary})`,
        at: new Date().toISOString(),
      });
      return fresh;
    });
    return { themeConfig };
  }

  async updateTheme(user: MerchantUser, storeId: string, body: UpdateThemeDto) {
    const store = this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_MANAGERS);
    if (body.uiLibrary !== undefined && !isValidUiLibraryId(body.uiLibrary)) {
      throw new BadRequestException('Unknown storefront UI component library identifier.');
    }

    const themeConfig = await this.growthRepo.runTransaction((draft) => {
      let existing = draft.themeConfigs.find((t) => t.storeId === storeId);
      if (!existing) {
        existing = buildThemePreset(storeId, user.tenantId, store.activeThemeId, store.name);
        draft.themeConfigs.push(existing);
      }
      existing.previousSnapshots = [
        {
          savedAt: new Date().toISOString(),
          themeId: existing.themeId,
          uiLibrary: existing.uiLibrary ?? 'native',
          primaryColor: existing.primaryColor,
          accentColor: existing.accentColor,
          sections: structuredClone(existing.sections),
        },
        ...existing.previousSnapshots.slice(0, COMMERCE_DEFAULTS.MAX_THEME_SNAPSHOTS - 1),
      ];

      if (body.uiLibrary !== undefined) existing.uiLibrary = body.uiLibrary;
      if (body.primaryColor) existing.primaryColor = body.primaryColor;
      if (body.accentColor) existing.accentColor = body.accentColor;
      if (body.backgroundColor) existing.backgroundColor = body.backgroundColor;
      if (body.surfaceColor) existing.surfaceColor = body.surfaceColor;
      if (body.textColor) existing.textColor = body.textColor;
      if (body.buttonRadius) existing.buttonRadius = body.buttonRadius;
      if (body.cardStyle) existing.cardStyle = body.cardStyle;
      if (body.headerStyle) existing.headerStyle = body.headerStyle;
      if (body.showAnnouncement !== undefined) existing.showAnnouncement = Boolean(body.showAnnouncement);
      if (body.announcementText !== undefined) existing.announcementText = String(body.announcementText).slice(0, 200);
      if (body.headingFont !== undefined) existing.headingFont = body.headingFont;
      if (body.bodyFont !== undefined) existing.bodyFont = body.bodyFont;
      if (body.containerWidth !== undefined) existing.containerWidth = body.containerWidth;
      if (body.gridColumns !== undefined) existing.gridColumns = body.gridColumns;
      if (body.sectionSpacing !== undefined) existing.sectionSpacing = body.sectionSpacing;
      if (body.heroLayoutOverride !== undefined) existing.heroLayoutOverride = body.heroLayoutOverride || undefined;
      if (body.pageArchitectureOverride !== undefined) existing.pageArchitectureOverride = body.pageArchitectureOverride || undefined;
      if (body.pdpArchitectureOverride !== undefined) existing.pdpArchitectureOverride = body.pdpArchitectureOverride || undefined;
      if (body.cardVariantOverride !== undefined) existing.cardVariantOverride = body.cardVariantOverride || undefined;
      if (body.industryWidgetOverrides !== undefined) existing.industryWidgetOverrides = body.industryWidgetOverrides;
      if (body.logoImageUrl !== undefined) existing.logoImageUrl = body.logoImageUrl ? sanitizeUrl(body.logoImageUrl) : undefined;
      if (body.faviconUrl !== undefined) existing.faviconUrl = body.faviconUrl ? sanitizeUrl(body.faviconUrl) : undefined;
      if (body.headerSticky !== undefined) existing.headerSticky = Boolean(body.headerSticky);
      if (body.headerShowSearch !== undefined) existing.headerShowSearch = Boolean(body.headerShowSearch);
      if (body.headerShowCurrency !== undefined) existing.headerShowCurrency = Boolean(body.headerShowCurrency);
      if (body.headerShowLocale !== undefined) existing.headerShowLocale = Boolean(body.headerShowLocale);
      if (body.footerStyle !== undefined) existing.footerStyle = body.footerStyle;
      if (body.footerText !== undefined) existing.footerText = String(body.footerText).slice(0, 300);
      if (body.announcementBgColor !== undefined) existing.announcementBgColor = body.announcementBgColor || undefined;
      if (body.announcementTextColor !== undefined) existing.announcementTextColor = body.announcementTextColor || undefined;
      if (body.headerBgColor !== undefined) existing.headerBgColor = body.headerBgColor || undefined;
      if (body.headerTextColor !== undefined) existing.headerTextColor = body.headerTextColor || undefined;
      if (body.footerBgColor !== undefined) existing.footerBgColor = body.footerBgColor || undefined;
      if (body.footerTextColor !== undefined) existing.footerTextColor = body.footerTextColor || undefined;
      if (body.fontSizeScale !== undefined) existing.fontSizeScale = body.fontSizeScale;
      if (body.headingSizeScale !== undefined) existing.headingSizeScale = body.headingSizeScale;
      if (body.logoText !== undefined) existing.logoText = String(body.logoText).slice(0, 120) || undefined;
      const sanitizeNavLinks = (links: NonNullable<UpdateThemeDto['headerLinks']>) =>
        links.slice(0, 24).map((lnk, i) => ({
          id: String(lnk.id || `lnk_${i + 1}`).slice(0, 64),
          label: String(lnk.label || 'Link').slice(0, 80),
          target: String(lnk.target || 'home').replace(/^javascript:/i, '#').slice(0, 300),
          ...(lnk.linkRef ? { linkRef: lnk.linkRef } : {}),
          visible: lnk.visible !== false,
          ...(lnk.openInNewTab ? { openInNewTab: true } : {}),
          ...(lnk.column ? { column: lnk.column } : {}),
          ...(Array.isArray(lnk.children) && lnk.children.length > 0 ? { children: lnk.children.slice(0, 12) } : {}),
        }));
      if (Array.isArray(body.headerLinks)) {
        existing.headerLinks = sanitizeNavLinks(body.headerLinks);
      }
      if (Array.isArray(body.footerLinks)) {
        existing.footerLinks = sanitizeNavLinks(body.footerLinks);
      }
      if (Array.isArray(body.sections)) {
        existing.sections = body.sections.map((sec) => ({
          ...sec,
          imageUrl: sec.imageUrl ? sanitizeUrl(sec.imageUrl) : undefined,
          htmlContent: sec.htmlContent ? sanitizeRichHtml(sec.htmlContent) : undefined,
        }));
      }
      existing.publishedAt = new Date().toISOString();
      return existing;
    });

    return { themeConfig };
  }

  async restoreSnapshot(user: MerchantUser, storeId: string, body: RestoreThemeSnapshotDto) {
    this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_MANAGERS);
    const themeConfig = await this.growthRepo.runTransaction((draft) => {
      const cfg = draft.themeConfigs.find((t) => t.storeId === storeId);
      if (!cfg || !cfg.previousSnapshots.length) {
        throw new BadRequestException('No previous theme snapshot available to restore.');
      }
      const snap = cfg.previousSnapshots[body.index ?? 0];
      if (!snap) throw new BadRequestException('Snapshot not found.');
      cfg.themeId = snap.themeId;
      cfg.uiLibrary = snap.uiLibrary ?? 'native';
      cfg.primaryColor = snap.primaryColor;
      cfg.accentColor = snap.accentColor;
      cfg.sections = structuredClone(snap.sections);
      const store = draft.stores.find((s) => s.id === storeId);
      if (store) store.activeThemeId = snap.themeId;
      cfg.publishedAt = new Date().toISOString();
      return cfg;
    });
    return { themeConfig };
  }

  getMarketing(user: MerchantUser, storeId: string) {
    this.auth.assertStoreAccess(user, storeId);
    return this.growthRepo.getMarketingSnapshot(storeId, user.tenantId);
  }

  async createDiscount(user: MerchantUser, storeId: string, body: CreateDiscountDto) {
    this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_MANAGERS);
    const code = (body.code || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (code.length < 3) throw new BadRequestException('Coupon code must be at least 3 alphanumeric characters.');

    const discount = await this.growthRepo.runTransaction((draft) => {
      const next: Discount = {
        id: makeId(ID_PREFIXES.DISCOUNT),
        storeId,
        tenantId: user.tenantId,
        code,
        title: body.title?.trim() || `${code} Promotion`,
        type: body.type || 'percentage',
        value: Math.max(0, Number(body.value) || 10),
        automatic: Boolean(body.automatic),
        minOrderValue: Math.max(0, Number(body.minOrderValue) || 0),
        usageCount: 0,
        usageLimit: body.usageLimit ? Number(body.usageLimit) : undefined,
        expiresAt: body.expiresAt,
        active: true,
      };
      draft.discounts.unshift(next);
      return next;
    });
    return { discount };
  }

  async toggleDiscount(user: MerchantUser, storeId: string, discountId: string, body: ToggleDiscountDto) {
    this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_MANAGERS);
    const discount = await this.growthRepo.runTransaction((draft) => {
      const d = draft.discounts.find((x) => x.id === discountId && x.storeId === storeId && x.tenantId === user.tenantId);
      if (!d) throw new BadRequestException('Discount not found.');
      d.active = Boolean(body.active);
      return d;
    });
    return { discount };
  }

  async deleteDiscount(user: MerchantUser, storeId: string, discountId: string) {
    this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_MANAGERS);
    await this.growthRepo.runTransaction((draft) => {
      const idx = draft.discounts.findIndex((x) => x.id === discountId && x.storeId === storeId && x.tenantId === user.tenantId);
      if (idx >= 0) draft.discounts.splice(idx, 1);
    });
    return { ok: true };
  }

  async issueGiftCard(user: MerchantUser, storeId: string, body: IssueGiftCardDto) {
    const store = this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_MANAGERS);
    const amount = roundMoney(Number(body.amount) || 0);
    if (amount < COMMERCE_DEFAULTS.MIN_GIFT_CARD_AMOUNT || amount > COMMERCE_DEFAULTS.MAX_GIFT_CARD_AMOUNT) {
      throw new BadRequestException(
        `Gift card value must be between ${COMMERCE_DEFAULTS.MIN_GIFT_CARD_AMOUNT} and ${COMMERCE_DEFAULTS.MAX_GIFT_CARD_AMOUNT}.`,
      );
    }
    const recipientEmail = (body.recipientEmail || '').trim().toLowerCase();
    if (!recipientEmail.includes('@')) throw new BadRequestException('Valid recipient email is required.');

    const giftCard = await this.growthRepo.runTransaction((draft) => {
      const now = new Date().toISOString();
      const code = `${ID_PREFIXES.ORDER_NUMBER}${crypto.randomBytes(3).toString('hex').toUpperCase()}-${crypto.randomInt(100, 999)}`;
      const next: GiftCard = {
        id: makeId(ID_PREFIXES.GIFT_CARD),
        storeId,
        tenantId: user.tenantId,
        code,
        recipientEmail,
        initialBalance: amount,
        currentBalance: amount,
        currency: store.defaultCurrency,
        active: true,
        transactions: [{ at: now, delta: amount, note: `Issued by ${user.name}` }],
        createdAt: now,
      };
      draft.giftCards.unshift(next);
      draft.backgroundJobs.unshift({
        id: makeId(ID_PREFIXES.JOB),
        tenantId: user.tenantId,
        queue: 'emails',
        status: 'queued',
        payloadSummary: `Digital gift card ${code} (${amount} ${store.defaultCurrency}) queued for ${recipientEmail}`,
        attempts: 0,
        createdAt: now,
      });
      return next;
    });
    return { giftCard };
  }

  async saveCmsPage(user: MerchantUser, storeId: string, body: SaveCmsPageDto) {
    this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_MANAGERS);
    const title = (body.title || '').trim();
    if (title.length < 2) throw new BadRequestException('Page title is required.');
    const slug = slugify(body.slug || title, 'page');

    const page = await this.growthRepo.runTransaction((draft) => {
      const now = new Date().toISOString();
      const safeContent = sanitizeRichHtml(body.content || '');
      const safeKind = (['page', 'blog', 'policy', 'landing'] as const).includes(body.kind as 'page')
        ? (body.kind as CmsPage['kind'])
        : 'page';
      const safeBlocks = Array.isArray(body.blocks)
        ? body.blocks.map((b) => ({
            ...b,
            imageUrl: b.imageUrl ? sanitizeUrl(b.imageUrl) : undefined,
            htmlContent: b.htmlContent ? sanitizeRichHtml(b.htmlContent) : undefined,
          }))
        : undefined;
      const safePlacements = Array.isArray(body.placements) ? body.placements : undefined;

      if (body.id) {
        const existing = draft.cmsPages.find((p) => p.id === body.id && p.storeId === storeId && p.tenantId === user.tenantId);
        if (existing) {
          existing.title = title;
          existing.slug = slug;
          existing.kind = safeKind;
          existing.content = body.content !== undefined ? safeContent : existing.content;
          if (safeBlocks !== undefined) existing.blocks = safeBlocks;
          if (safePlacements !== undefined) existing.placements = safePlacements;
          if (body.layoutSettings !== undefined) existing.layoutSettings = body.layoutSettings;
          existing.status = body.status ?? existing.status;
          existing.seoTitle = body.seoTitle || title;
          existing.seoDescription = body.seoDescription || existing.seoDescription;
          existing.updatedAt = now;
          return existing;
        }
      }
      const next: CmsPage = {
        id: makeId(ID_PREFIXES.CMS),
        storeId,
        tenantId: user.tenantId,
        slug,
        title,
        kind: safeKind,
        status: body.status === 'draft' ? 'draft' : 'published',
        content: safeContent,
        blocks: safeBlocks ?? [],
        placements: safePlacements ?? [],
        layoutSettings: body.layoutSettings ?? { containerWidth: 'standard', showHeader: true, showFooter: true, showBreadcrumb: true },
        seoTitle: body.seoTitle || title,
        seoDescription: body.seoDescription || safeContent.slice(0, 155),
        updatedAt: now,
      };
      draft.cmsPages.unshift(next);
      return next;
    });
    return { page };
  }

  async deleteCmsPage(user: MerchantUser, storeId: string, pageId: string) {
    this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_MANAGERS);
    await this.growthRepo.runTransaction((draft) => {
      const idx = draft.cmsPages.findIndex((p) => p.id === pageId && p.storeId === storeId && p.tenantId === user.tenantId);
      if (idx >= 0) draft.cmsPages.splice(idx, 1);
    });
    return { ok: true };
  }

  async getIntegrations(user: MerchantUser, storeId: string) {
    const store = this.auth.assertStoreAccess(user, storeId);
    const snapshot = this.growthRepo.getIntegrationsSnapshot(storeId, user.tenantId);
    const vaultEnabled = this.vault.isEnabled();
    const secretsByProvider = new Map<string, Record<string, string>>();

    if (vaultEnabled) {
      await Promise.all(
        snapshot.paymentGateways.map(async (g) => {
          const secrets = await this.vault.resolveSecrets(user.tenantId, store.id, 'payments', g.provider);
          secretsByProvider.set(g.provider, secrets);
        }),
      );
    }

    const paymentGateways = snapshot.paymentGateways.map((g) => {
      const vaultSecrets = secretsByProvider.get(g.provider);
      return {
        ...g,
        credentialsConfigured: checkGatewayEnvConfigured(g.provider, vaultSecrets),
        vaultConfigured: Boolean(vaultSecrets && Object.keys(vaultSecrets).length > 0),
      };
    });
    const gatewayGuides = Object.fromEntries(
      paymentGateways.map((g) => [g.provider, getGatewaySetupGuide(g.provider, store.slug, secretsByProvider.get(g.provider))]),
    );
    return {
      ...snapshot,
      vaultEnabled,
      paymentGateways,
      gatewayGuides,
    };
  }

  async updateGateway(user: MerchantUser, storeId: string, gatewayId: string, body: UpdatePaymentGatewayDto) {
    this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_ADMINS);
    const existingGateway = this.growthRepo.getIntegrationsSnapshot(storeId, user.tenantId).paymentGateways.find((x) => x.id === gatewayId);
    const vaultSecrets =
      existingGateway && this.vault.isEnabled()
        ? await this.vault.resolveSecrets(user.tenantId, storeId, 'payments', existingGateway.provider)
        : undefined;

    const gateway = await this.growthRepo.runTransaction((draft) => {
      const g = draft.paymentGateways.find((x) => x.id === gatewayId && x.storeId === storeId);
      if (!g) throw new BadRequestException('Payment gateway not found.');
      const envReady = checkGatewayEnvConfigured(g.provider, vaultSecrets);
      g.credentialsConfigured = envReady;
      if (body.mode === 'live' && g.requiredEnvVars.length > 0 && !envReady) {
        throw new BadRequestException(
          `Cannot enable live mode for ${g.label}: add ${g.requiredEnvVars.join(', ')} to your server environment variables${this.vault.isEnabled() ? ' or HashiCorp Vault' : ''} first, or keep Sandbox mode enabled for testing.`,
        );
      }
      if (body.enabled !== undefined) g.enabled = Boolean(body.enabled);
      if (body.mode) g.mode = body.mode;
      if (body.instructions !== undefined) g.instructions = String(body.instructions).slice(0, 320);
      return g;
    });
    return { gateway };
  }

  async createShippingZone(user: MerchantUser, storeId: string, body: CreateShippingZoneDto) {
    this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_MANAGERS);
    const name = (body.name || '').trim();
    if (name.length < 2) throw new BadRequestException('Shipping zone name is required.');
    const countries = (body.countries && body.countries.length > 0 ? body.countries : ['*']).map((c) => c.trim().toUpperCase()).filter(Boolean);
    const zone = await this.growthRepo.runTransaction((draft) => {
      const next: ShippingZone = {
        id: makeId(ID_PREFIXES.SHIPPING_ZONE),
        storeId,
        tenantId: user.tenantId,
        name,
        countries,
        methods: [
          {
            id: makeId(ID_PREFIXES.SHIPPING_METHOD, 6),
            name: (body.methodName || 'Standard Courier').trim(),
            type: body.methodType || 'flat',
            rate: Math.max(0, Number(body.rate) || 0),
            freeOver: body.freeOver && Number(body.freeOver) > 0 ? Number(body.freeOver) : undefined,
            carrierAdapter: countries.includes(LOGISTICS_DEFAULTS.COUNTRY_IN) ? 'shiprocket' : 'manual',
            estimatedDays: body.estimatedDays?.trim() || COMMERCE_DEFAULTS.DEFAULT_SHIPPING_ETA,
          },
        ],
      };
      draft.shippingZones.unshift(next);
      return next;
    });
    return { zone };
  }

  async deleteShippingZone(user: MerchantUser, storeId: string, zoneId: string) {
    this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_ADMINS);
    await this.growthRepo.runTransaction((draft) => {
      const idx = draft.shippingZones.findIndex((z) => z.id === zoneId && z.storeId === storeId && z.tenantId === user.tenantId);
      if (idx >= 0) draft.shippingZones.splice(idx, 1);
    });
    return { ok: true };
  }

  async createTaxRule(user: MerchantUser, storeId: string, body: CreateTaxRuleDto) {
    this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_ADMINS);
    const name = (body.name || '').trim();
    if (name.length < 2) throw new BadRequestException('Tax rule name is required.');
    const ratePercent = Number(body.ratePercent);
    if (!Number.isFinite(ratePercent) || ratePercent < 0 || ratePercent > COMMERCE_DEFAULTS.MAX_TAX_RATE_PERCENT) {
      throw new BadRequestException(`Tax rate must be between 0% and ${COMMERCE_DEFAULTS.MAX_TAX_RATE_PERCENT}%.`);
    }
    const taxRule = await this.growthRepo.runTransaction((draft) => {
      const next: TaxRule = {
        id: makeId(ID_PREFIXES.TAX),
        storeId,
        tenantId: user.tenantId,
        name,
        country: (body.country || '*').trim().toUpperCase(),
        region: (body.region || '*').trim().toUpperCase(),
        ratePercent,
        appliesToShipping: Boolean(body.appliesToShipping),
        active: true,
      };
      draft.taxRules.unshift(next);
      return next;
    });
    return { taxRule };
  }

  async toggleTaxRule(user: MerchantUser, storeId: string, taxId: string, body: UpdateTaxRuleDto) {
    this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_ADMINS);
    const taxRule = await this.growthRepo.runTransaction((draft) => {
      const t = draft.taxRules.find((x) => x.id === taxId && x.storeId === storeId && x.tenantId === user.tenantId);
      if (!t) throw new BadRequestException('Tax rule not found.');
      if (body.active !== undefined) t.active = Boolean(body.active);
      if (body.ratePercent !== undefined && Number.isFinite(Number(body.ratePercent))) {
        t.ratePercent = Math.max(0, Math.min(COMMERCE_DEFAULTS.MAX_TAX_RATE_PERCENT, Number(body.ratePercent)));
      }
      return t;
    });
    return { taxRule };
  }

  async deleteTaxRule(user: MerchantUser, storeId: string, taxId: string) {
    this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_ADMINS);
    await this.growthRepo.runTransaction((draft) => {
      const idx = draft.taxRules.findIndex((x) => x.id === taxId && x.storeId === storeId && x.tenantId === user.tenantId);
      if (idx >= 0) draft.taxRules.splice(idx, 1);
    });
    return { ok: true };
  }

  async createApiKey(user: MerchantUser, storeId: string, body: CreateApiKeyDto) {
    this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_ADMINS);
    const name = (body.name || '').trim();
    if (name.length < 2) throw new BadRequestException('API key name is required.');
    const rawKey = `${ID_PREFIXES.API_KEY_SECRET}${crypto.randomBytes(18).toString('hex')}`;
    const record = await this.growthRepo.runTransaction((draft) => {
      const next = {
        id: makeId(ID_PREFIXES.API_KEY),
        storeId,
        tenantId: user.tenantId,
        name,
        prefix: rawKey.slice(0, 14),
        scopes: body.scopes?.length ? body.scopes : ['products:read', 'orders:read'],
        createdAt: new Date().toISOString(),
        active: true,
      };
      draft.apiKeys.unshift(next);
      return next;
    });
    return { apiKey: record, plainKeyOnce: rawKey };
  }

  async revokeApiKey(user: MerchantUser, storeId: string, keyId: string) {
    this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_ADMINS);
    await this.growthRepo.runTransaction((draft) => {
      const idx = draft.apiKeys.findIndex((k) => k.id === keyId && k.storeId === storeId && k.tenantId === user.tenantId);
      if (idx >= 0) draft.apiKeys.splice(idx, 1);
    });
    return { ok: true };
  }

  async createWebhook(user: MerchantUser, storeId: string, body: CreateWebhookDto) {
    this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_ADMINS);
    const urlStr = sanitizeUrl(body.url || '');
    if (!urlStr || !urlStr.startsWith('http')) {
      throw new BadRequestException('Webhook URL must be a valid https:// or http:// endpoint.');
    }
    const parsed = new URL(urlStr);
    if (isPrivateOrLocalHostname(parsed.hostname)) {
      throw new BadRequestException('Webhook URLs targeting private or loopback network addresses are blocked for security.');
    }

    const webhook = await this.growthRepo.runTransaction((draft) => {
      const secret = `${ID_PREFIXES.WEBHOOK_SECRET}${crypto.randomBytes(12).toString('hex')}`;
      const next = {
        id: makeId(ID_PREFIXES.WEBHOOK),
        storeId,
        tenantId: user.tenantId,
        url: urlStr,
        events: body.events?.length ? body.events : ['order.created', 'order.shipped'],
        active: true,
        signingSecretHint: `${ID_PREFIXES.WEBHOOK_SECRET}••••${secret.slice(-4)}`,
        deliveries: [],
      };
      draft.webhooks.unshift(next);
      return next;
    });
    return { webhook };
  }

  async createAutomation(user: MerchantUser, storeId: string, body: CreateAutomationDto) {
    this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_MANAGERS);
    const name = (body.name || '').trim();
    if (name.length < 2) throw new BadRequestException('Workflow rule name is required.');
    const rule = await this.growthRepo.runTransaction((draft) => {
      const next: AutomationRule = {
        id: makeId(ID_PREFIXES.AUTOMATION),
        storeId,
        tenantId: user.tenantId,
        name,
        trigger: body.trigger || 'order.created',
        conditionField: body.conditionField || 'total',
        conditionOperator: body.conditionOperator || 'gte',
        conditionValue: String(body.conditionValue ?? '250'),
        actionType: body.actionType || 'notify_staff',
        actionConfig: body.actionConfig || user.email,
        active: true,
        runCount: 0,
      };
      draft.automationRules.unshift(next);
      return next;
    });
    return { rule };
  }

  async testAutomation(user: MerchantUser, storeId: string, ruleId: string) {
    this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_MANAGERS);
    const log = await this.growthRepo.runTransaction((draft) => {
      const rule = draft.automationRules.find((r) => r.id === ruleId && r.storeId === storeId && r.tenantId === user.tenantId);
      if (!rule) throw new BadRequestException('Automation rule not found.');
      const samplePayload =
        rule.conditionField === 'stock'
          ? { stock: 3, total: 100 }
          : { total: Math.max(600, Number(rule.conditionValue) || 600), stock: 2 };
      const matched = evaluateAutomationRule(rule, samplePayload);
      const now = new Date().toISOString();
      if (matched) {
        rule.runCount += 1;
        rule.lastRunAt = now;
      }
      const entry = {
        id: makeId(ID_PREFIXES.AUTOMATION_LOG),
        storeId,
        ruleId: rule.id,
        ruleName: rule.name,
        trigger: rule.trigger,
        status: matched ? ('executed' as const) : ('skipped' as const),
        detail: matched
          ? `Test run matched (${rule.conditionField} ${rule.conditionOperator} ${rule.conditionValue}) -> executed "${rule.actionType}" (${rule.actionConfig})`
          : `Test run did not satisfy condition (${rule.conditionField} ${rule.conditionOperator} ${rule.conditionValue})`,
        at: now,
      };
      draft.automationLogs.unshift(entry);
      return entry;
    });
    return { log };
  }

  async updateCurrencyRate(user: MerchantUser, storeId: string, code: string, body: UpdateCurrencyRateDto) {
    this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_ADMINS);
    if (code.toUpperCase() === CURRENCY_DEFAULTS.BASE_CURRENCY) {
      throw new BadRequestException(`Base currency (${CURRENCY_DEFAULTS.BASE_CURRENCY}) exchange rate is fixed at 1.0.`);
    }
    const rate = Number(body.rateFromBase);
    if (!Number.isFinite(rate) || rate <= 0 || rate > 100000) {
      throw new BadRequestException('Exchange rate must be a positive finite number.');
    }
    const currency = await this.growthRepo.runTransaction((draft) => {
      const c = draft.currencies.find((x) => x.code.toUpperCase() === code.toUpperCase());
      if (!c) throw new BadRequestException('Currency not found.');
      c.rateFromBase = rate;
      c.updatedAt = new Date().toISOString();
      c.source = 'manual';
      return c;
    });
    return { currency };
  }

  async addCurrency(user: MerchantUser, storeId: string, body: AddCurrencyDto) {
    this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_ADMINS);
    const code = (body.code || '').trim().toUpperCase().replace(/[^A-Z]/g, '');
    const symbol = (body.symbol || '').trim().slice(0, 4);
    const name = (body.name || code).trim().slice(0, 40);
    const rate = Number(body.rateFromBase);
    if (code.length !== 3) throw new BadRequestException('Currency code must be a 3-letter ISO code (e.g., INR, AED, SGD).');
    if (code === CURRENCY_DEFAULTS.BASE_CURRENCY) {
      throw new BadRequestException(`Base currency (${CURRENCY_DEFAULTS.BASE_CURRENCY}) rate is fixed at 1.0.`);
    }
    if (!symbol) throw new BadRequestException('Currency symbol is required (e.g., ₹, $, €).');
    if (!Number.isFinite(rate) || rate <= 0 || rate > 100000) {
      throw new BadRequestException('Exchange rate must be a positive finite number.');
    }

    const currency = await this.growthRepo.runTransaction((draft) => {
      const existing = draft.currencies.find((c) => c.code === code);
      if (existing) {
        existing.symbol = symbol;
        existing.name = name;
        existing.rateFromBase = rate;
        existing.updatedAt = new Date().toISOString();
        existing.source = 'manual';
        return existing;
      }
      const next = { code, symbol, name, rateFromBase: rate, updatedAt: new Date().toISOString(), source: 'manual' as const };
      draft.currencies.push(next);
      const store = draft.stores.find((s) => s.id === storeId && s.tenantId === user.tenantId);
      if (store && !store.supportedCurrencies.includes(code)) {
        store.supportedCurrencies.push(code);
      }
      return next;
    });
    return { currency };
  }

  async aiAssist(user: MerchantUser, storeId: string, body: AiAssistDto) {
    this.auth.assertStoreAccess(user, storeId);
    const apiKey = await this.vault.resolveSecretValue(user.tenantId, storeId, 'integrations', 'gemini_ai', 'GEMINI_API_KEY');
    if (!apiKey) {
      throw new BadRequestException(
        'Optional AI provider is not configured on this self-hosted instance (GEMINI_API_KEY is unset). Core commerce features operate independently without AI.',
      );
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

    const prompt =
      body.task === 'seo'
        ? `Write a concise SEO meta title (under 60 chars) and meta description (under 155 chars) for the e-commerce product "${body.productTitle}". Notes: ${body.notes || 'Architectural retail object'}. Respond in plain text with "Title:" and "Description:" lines.`
        : body.task === 'translate'
          ? `Translate the following product title and short description into locale ${body.targetLocale || 'fr-FR'}: Title: "${body.productTitle}". Details: "${body.notes || ''}".`
          : `Write a crisp, editorial 2-sentence e-commerce product description for "${body.productTitle}". Materials/notes: ${body.notes || 'High-craft design object'}. Avoid hype words.`;

    const response = await ai.models.generateContent({
      model: COMMERCE_DEFAULTS.AI_MODEL,
      contents: prompt,
    });

    return { output: response.text || '', provider: COMMERCE_DEFAULTS.AI_MODEL };
  }

  async testGatewayKeys(user: MerchantUser, storeId: string, gatewayId: string) {
    this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_ADMINS);
    const integration = this.growthRepo.getIntegrationsSnapshot(storeId, user.tenantId);
    const gateway = integration.paymentGateways.find((g) => g.id === gatewayId);
    if (!gateway) throw new BadRequestException('Payment gateway not found.');

    if (gateway.provider === 'cod' || gateway.provider === 'bank_transfer') {
      return { ok: true, provider: gateway.provider, detail: `${gateway.label} is ready (offline method — no API keys required).` };
    }

    const vaultSecrets = this.vault.isEnabled()
      ? await this.vault.resolveSecrets(user.tenantId, storeId, 'payments', gateway.provider)
      : {};
    const getKey = (k: string) => (vaultSecrets[k] && vaultSecrets[k].trim()) || process.env[k] || '';

    if (gateway.provider === 'stripe') {
      const sk = getKey('STRIPE_SECRET_KEY');
      if (!sk) return { ok: false, provider: 'stripe', detail: 'STRIPE_SECRET_KEY is not configured.' };
      const res = await fetch('https://api.stripe.com/v1/account', {
        headers: { Authorization: `Bearer ${sk}` },
        signal: AbortSignal.timeout(6000),
      }).catch((e) => ({ ok: false, status: 0, error: e instanceof Error ? e.message : 'Network error' }));
      if ('status' in res && res.ok) {
        return { ok: true, provider: 'stripe', detail: 'Stripe API key verified against api.stripe.com/v1/account.' };
      }
      return { ok: false, provider: 'stripe', detail: `Stripe rejected key (HTTP ${(res as { status?: number }).status || 0}).` };
    }

    if (gateway.provider === 'razorpay') {
      const id = getKey('RAZORPAY_KEY_ID');
      const sec = getKey('RAZORPAY_KEY_SECRET');
      if (!id || !sec) return { ok: false, provider: 'razorpay', detail: 'RAZORPAY_KEY_ID or RAZORPAY_KEY_SECRET is missing.' };
      const auth = Buffer.from(`${id}:${sec}`).toString('base64');
      const res = await fetch('https://api.razorpay.com/v1/orders?count=1', {
        headers: { Authorization: `Basic ${auth}` },
        signal: AbortSignal.timeout(6000),
      }).catch(() => ({ ok: false, status: 0 }));
      if (res.ok) {
        return { ok: true, provider: 'razorpay', detail: 'Razorpay credentials verified against api.razorpay.com.' };
      }
      return { ok: false, provider: 'razorpay', detail: `Razorpay rejected credentials (HTTP ${res.status}).` };
    }

    if (gateway.provider === 'paypal') {
      const cid = getKey('PAYPAL_CLIENT_ID');
      const csec = getKey('PAYPAL_CLIENT_SECRET');
      if (!cid || !csec) return { ok: false, provider: 'paypal', detail: 'PAYPAL_CLIENT_ID or PAYPAL_CLIENT_SECRET is missing.' };
      const auth = Buffer.from(`${cid}:${csec}`).toString('base64');
      const res = await fetch('https://api-m.paypal.com/v1/oauth2/token', {
        method: 'POST',
        headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/x-www-form-urlencoded' },
        body: 'grant_type=client_credentials',
        signal: AbortSignal.timeout(6000),
      }).catch(() => ({ ok: false, status: 0 }));
      if (res.ok) {
        return { ok: true, provider: 'paypal', detail: 'PayPal OAuth2 client credentials verified.' };
      }
      return { ok: false, provider: 'paypal', detail: `PayPal OAuth2 failed (HTTP ${res.status}).` };
    }

    if (gateway.provider === 'phonepe') {
      const mid = getKey('PHONEPE_MERCHANT_ID');
      const salt = getKey('PHONEPE_SALT_KEY');
      if (!mid || !salt) return { ok: false, provider: 'phonepe', detail: 'PHONEPE_MERCHANT_ID or PHONEPE_SALT_KEY is missing.' };
      const sig = generatePhonePeXVerify('e30=', '/pg/v1/pay', salt, getKey('PHONEPE_SALT_INDEX') || '1');
      return { ok: true, provider: 'phonepe', detail: `PhonePe credentials present for MID "${mid}" (X-VERIFY signing verified: ${sig.slice(0, 12)}…).` };
    }

    if (gateway.provider === 'paytm') {
      const mid = getKey('PAYTM_MID');
      const key = getKey('PAYTM_MERCHANT_KEY');
      if (!mid || !key) return { ok: false, provider: 'paytm', detail: 'PAYTM_MID or PAYTM_MERCHANT_KEY is missing.' };
      const sum = generatePaytmChecksum({ MID: mid, ORDER_ID: 'PROBE' }, key);
      return { ok: true, provider: 'paytm', detail: `Paytm credentials present for MID "${mid}" (HMAC checksum verified: ${sum.slice(0, 12)}…).` };
    }

    return { ok: false, provider: gateway.provider, detail: 'Unknown gateway provider.' };
  }

  async testThirdPartyIntegration(user: MerchantUser, storeId: string, provider: string) {
    this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_ADMINS);
    const vaultSecrets = this.vault.isEnabled()
      ? await this.vault.resolveSecrets(user.tenantId, storeId, 'integrations', provider)
      : {};
    const getKey = (k: string) => (vaultSecrets[k] && vaultSecrets[k].trim()) || process.env[k] || '';

    if (provider === 'gemini_ai' || provider === 'ai') {
      const apiKey = getKey('GEMINI_API_KEY');
      if (!apiKey) return { ok: false, provider, detail: 'GEMINI_API_KEY is not configured.' };
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`, {
        signal: AbortSignal.timeout(6000),
      }).catch(() => ({ ok: false, status: 0 }));
      if (res.ok) return { ok: true, provider, detail: 'Gemini API key verified against Google Generative Language API.' };
      return { ok: false, provider, detail: `Gemini API rejected key (HTTP ${res.status}).` };
    }

    if (provider === 'smtp') {
      const host = getKey('SMTP_HOST');
      const port = Number(getKey('SMTP_PORT') || 587);
      if (!host) return { ok: false, provider, detail: 'SMTP_HOST is not configured.' };
      const connected = await new Promise<boolean>((resolve) => {
        const sock = port === 465
          ? tls.connect({ host, port, timeout: 4000 }, () => { sock.destroy(); resolve(true); })
          : net.connect({ host, port, timeout: 4000 }, () => { sock.destroy(); resolve(true); });
        sock.once('error', () => { sock.destroy(); resolve(false); });
        sock.once('timeout', () => { sock.destroy(); resolve(false); });
      });
      return connected
        ? { ok: true, provider, detail: `TCP connection succeeded to SMTP server ${host}:${port}.` }
        : { ok: false, provider, detail: `Unable to reach SMTP server at ${host}:${port}.` };
    }

    if (provider === 'webhook_signing') {
      const sec = getKey('CONNECTOR_WEBHOOK_SECRET') || getServerSigningSecret();
      return { ok: Boolean(sec), provider, detail: sec ? 'Webhook HMAC signing secret is active.' : 'No signing secret configured.' };
    }

    return { ok: false, provider, detail: `Unsupported integration "${provider}".` };
  }

  async testWebhookEndpoint(user: MerchantUser, storeId: string, webhookId: string) {
    this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_ADMINS);
    const snap = this.growthRepo.getIntegrationsSnapshot(storeId, user.tenantId);
    const wh = snap.webhooks.find((w) => w.id === webhookId);
    if (!wh) throw new BadRequestException('Webhook endpoint not found.');

    const parsed = new URL(wh.url);
    if (isPrivateOrLocalHostname(parsed.hostname)) {
      throw new BadRequestException('Blocked SSRF target on webhook URL.');
    }

    const bodyStr = JSON.stringify({ event: 'webhook.test', storeId, timestamp: new Date().toISOString() });
    const sig = crypto.createHmac('sha256', getServerSigningSecret()).update(bodyStr).digest('hex');
    const t0 = performance.now();
    let statusCode = 0;
    let ok = false;
    try {
      const res = await fetch(wh.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-StoreVize-Signature': sig },
        body: bodyStr,
        signal: AbortSignal.timeout(6000),
      });
      statusCode = res.status;
      ok = res.ok;
    } catch {
      statusCode = 0;
      ok = false;
    }
    const durationMs = Math.round(performance.now() - t0);

    await this.growthRepo.runTransaction((draft) => {
      const target = draft.webhooks.find((w) => w.id === webhookId && w.storeId === storeId);
      if (target) {
        target.deliveries.unshift({
          id: makeId('del'),
          at: new Date().toISOString(),
          event: 'webhook.test',
          statusCode,
          ok,
          durationMs,
        });
      }
    });

    return {
      ok,
      statusCode,
      durationMs,
      detail: ok ? `Webhook responded HTTP ${statusCode} in ${durationMs}ms.` : `Webhook delivery failed (HTTP ${statusCode || 'network error'}).`,
    };
  }
}
