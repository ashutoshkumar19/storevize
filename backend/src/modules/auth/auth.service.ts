import { BadRequestException, ForbiddenException, Inject, Injectable, Optional, UnauthorizedException } from '@nestjs/common';
import crypto from 'node:crypto';
import { APP_IDENTITY, CURRENCY_DEFAULTS, ID_PREFIXES, RBAC_ROLES } from '../../../../shared/constants';
import {
  buildStoreIndustryConfigFromBlueprint,
  createCustomIndustryBlueprint,
  getIndustryBlueprint,
} from '../../../../shared/industry-blueprints';
import type { MerchantUser, Store, StoreRole, ThemeId } from '../../../../shared/types';
import { makeId, parseDto, slugify } from '../../common/validation.util';
import { AUTH_CONFIG, COMMERCE_DEFAULTS, createDefaultPaymentGateways } from '../../config/backend.config';
import { RedisService } from '../../core/cache/redis.service';
import { buildThemePreset, hashPassword } from '../../core/database/seed-data';
import { getEnvironmentMode, getServerSigningSecret } from '../../core/security/runtime-secret';
import {
  createStoreSchema,
  loginSchema,
  registerSchema,
  updateStoreSchema,
  type AuthTokenPayload,
  type DemoLoginDto,
  type InviteTeamMemberDto,
  type PasswordResetDto,
} from '../../dto/auth.dto';
import { checkGatewayEnvConfigured } from '../storefront/payment-gateways.service';
import { AuthRepository } from './auth.repository';

export type { AuthTokenPayload };

@Injectable()
export class AuthService {
  private readonly signingKey: string;
  private readonly revokedTokens = new Map<string, number>();

  constructor(
    @Inject(AuthRepository) private readonly authRepo: AuthRepository,
    @Optional() @Inject(RedisService) private readonly redis?: RedisService,
  ) {
    this.signingKey = getServerSigningSecret();
  }

  signToken(user: MerchantUser): string {
    const now = Date.now();
    const payload: AuthTokenPayload = {
      jti: crypto.randomUUID(),
      userId: user.id,
      tenantId: user.tenantId,
      email: user.email,
      platformRole: user.platformRole,
      iat: now,
      exp: now + AUTH_CONFIG.TOKEN_TTL_MS,
    };
    const encoded = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
    const sig = crypto.createHmac('sha256', this.signingKey).update(encoded).digest('base64url');
    return `${encoded}.${sig}`;
  }

  verifyToken(token: string): AuthTokenPayload {
    const parts = token.split('.');
    if (parts.length !== 2) {
      throw new UnauthorizedException('Malformed authentication token.');
    }
    const [encoded, sig] = parts;
    const expected = crypto.createHmac('sha256', this.signingKey).update(encoded).digest('base64url');
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      throw new UnauthorizedException('Invalid authentication signature.');
    }
    let payload: AuthTokenPayload;
    try {
      payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8')) as AuthTokenPayload;
    } catch {
      throw new UnauthorizedException('Malformed authentication token payload.');
    }
    if (!payload.exp || payload.exp < Date.now()) {
      throw new UnauthorizedException('Session expired. Please sign in again.');
    }
    if (payload.jti && this.revokedTokens.has(payload.jti)) {
      throw new UnauthorizedException('Session has been revoked. Please sign in again.');
    }
    return payload;
  }

  revokeToken(authHeader?: string): boolean {
    if (!authHeader || !authHeader.startsWith(AUTH_CONFIG.BEARER_PREFIX)) return false;
    const token = authHeader.slice(AUTH_CONFIG.BEARER_PREFIX.length).trim();
    if (!token) return false;
    try {
      const payload = this.verifyToken(token);
      if (payload.jti) {
        this.revokedTokens.set(payload.jti, payload.exp);
        this.pruneRevokedTokens();
        const ttlMs = Math.max(1000, payload.exp - Date.now());
        if (this.redis?.isConfigured()) {
          void this.redis.set(`revoked:jti:${payload.jti}`, '1', ttlMs);
        }
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }

  private pruneRevokedTokens(): void {
    const now = Date.now();
    for (const [jti, exp] of this.revokedTokens.entries()) {
      if (exp <= now) this.revokedTokens.delete(jti);
    }
  }

  verifyPassword(password: string, hash: string, salt: string): boolean {
    const candidate = hashPassword(password, salt).hash;
    const a = Buffer.from(candidate, 'hex');
    const b = Buffer.from(hash, 'hex');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  resolveUserFromHeader(authHeader?: string): MerchantUser | null {
    if (!authHeader || !authHeader.startsWith(AUTH_CONFIG.BEARER_PREFIX)) return null;
    const token = authHeader.slice(AUTH_CONFIG.BEARER_PREFIX.length).trim();
    if (!token) return null;
    const payload = this.verifyToken(token);
    return this.authRepo.findUserByIdAndTenant(payload.userId, payload.tenantId) ?? null;
  }

  async resolveUserFromHeaderAsync(authHeader?: string): Promise<MerchantUser | null> {
    if (!authHeader || !authHeader.startsWith(AUTH_CONFIG.BEARER_PREFIX)) return null;
    const token = authHeader.slice(AUTH_CONFIG.BEARER_PREFIX.length).trim();
    if (!token) return null;
    const payload = this.verifyToken(token);
    if (payload.jti && this.redis?.isConfigured()) {
      const revoked = await this.redis.get(`revoked:jti:${payload.jti}`);
      if (revoked) {
        throw new UnauthorizedException('Session has been revoked. Please sign in again.');
      }
    }
    return this.authRepo.findUserByIdAndTenant(payload.userId, payload.tenantId) ?? null;
  }

  sanitizeUser(user: MerchantUser) {
    return {
      id: user.id,
      tenantId: user.tenantId,
      email: user.email,
      name: user.name,
      emailVerified: user.emailVerified,
      platformRole: user.platformRole,
      storeRoles: user.storeRoles,
      createdAt: user.createdAt,
    };
  }

  assertStoreAccess(user: MerchantUser, storeId: string, allowedRoles?: StoreRole[]): Store {
    const store = this.authRepo.findStoreById(storeId);
    if (!store || store.tenantId !== user.tenantId) {
      throw new ForbiddenException('Tenant boundary violation: access to requested store is denied.');
    }
    const role = user.storeRoles[store.id];
    if (!role) {
      throw new ForbiddenException('No role assigned for this store.');
    }
    if (allowedRoles && !allowedRoles.includes(role)) {
      throw new ForbiddenException(`Insufficient store role (${role}) for this action.`);
    }
    return store;
  }

  async registerMerchant(body: unknown) {
    const { name, email, password, businessName } = parseDto(registerSchema, body, 'Invalid registration data.');
    const normalizedEmail = email.trim().toLowerCase();

    if (this.authRepo.findUserByEmail(normalizedEmail)) {
      throw new BadRequestException('An account with this email already exists.');
    }

    const tenantId = makeId(ID_PREFIXES.TENANT);
    const storeId = makeId(ID_PREFIXES.STORE);
    const slugBase = slugify(businessName, 'store');
    const storeSlug = `${slugBase}-${crypto.randomUUID().slice(0, 4)}`;
    const { hash, salt } = hashPassword(password);
    const now = new Date().toISOString();

    const created = await this.authRepo.runTransaction((draft) => {
      draft.tenants.push({
        id: tenantId,
        name: businessName,
        slug: storeSlug,
        plan: 'open-source-self-hosted',
        status: 'active',
        createdAt: now,
      });

      const store: Store = {
        id: storeId,
        tenantId,
        name: businessName,
        slug: storeSlug,
        tagline: `Independent Storefront on ${APP_IDENTITY.NAME}`,
        logoText: businessName,
        email: normalizedEmail,
        phone: '',
        address: '',
        country: CURRENCY_DEFAULTS.DEFAULT_COUNTRY,
        defaultCurrency: CURRENCY_DEFAULTS.BASE_CURRENCY,
        supportedCurrencies: [...CURRENCY_DEFAULTS.DEFAULT_SUPPORTED_CURRENCIES],
        defaultLocale: CURRENCY_DEFAULTS.DEFAULT_LOCALE,
        supportedLocales: [...CURRENCY_DEFAULTS.DEFAULT_LOCALES],
        timezone: CURRENCY_DEFAULTS.DEFAULT_TIMEZONE,
        customDomain: '',
        activeThemeId: CURRENCY_DEFAULTS.DEFAULT_THEME_ID,
        published: true,
        environmentMode: getEnvironmentMode(),
        seoTitle: businessName,
        seoDescription: `Official online store of ${businessName}.`,
        taxInclusivePricing: false,
        guestCheckoutEnabled: true,
        analyticsGaId: '',
        metaPixelId: '',
        createdAt: now,
      };
      draft.stores.push(store);
      draft.themeConfigs.push(buildThemePreset(storeId, tenantId, CURRENCY_DEFAULTS.DEFAULT_THEME_ID, businessName));
      draft.warehouses.push({
        id: makeId(ID_PREFIXES.WAREHOUSE, 6),
        storeId,
        tenantId,
        name: COMMERCE_DEFAULTS.DEFAULT_WAREHOUSE_NAME,
        code: COMMERCE_DEFAULTS.DEFAULT_WAREHOUSE_CODE,
        address: '',
        isPosLocation: true,
        isDefault: true,
      });
      draft.shippingZones.push({
        id: makeId(ID_PREFIXES.SHIPPING_ZONE, 6),
        storeId,
        tenantId,
        name: COMMERCE_DEFAULTS.DEFAULT_SHIPPING_ZONE_NAME,
        countries: ['*'],
        methods: [
          {
            id: makeId(ID_PREFIXES.SHIPPING_METHOD, 6),
            name: COMMERCE_DEFAULTS.DEFAULT_SHIPPING_METHOD_NAME,
            type: 'flat',
            rate: 12,
            freeOver: 150,
            estimatedDays: COMMERCE_DEFAULTS.DEFAULT_SHIPPING_ETA,
          },
        ],
      });
      draft.paymentGateways.push(...createDefaultPaymentGateways(storeId, checkGatewayEnvConfigured));

      const user: MerchantUser = {
        id: makeId(ID_PREFIXES.USER),
        tenantId,
        email: normalizedEmail,
        name,
        passwordHash: hash,
        passwordSalt: salt,
        emailVerified: true,
        platformRole: 'merchant',
        storeRoles: { [storeId]: 'owner' as StoreRole },
        createdAt: now,
      };
      draft.users.push(user);
      draft.auditLogs.unshift({
        id: makeId(ID_PREFIXES.AUDIT),
        tenantId,
        storeId,
        actor: normalizedEmail,
        action: 'merchant.registered',
        resource: storeSlug,
        at: now,
      });
      return { user, store };
    });

    return {
      token: this.signToken(created.user),
      user: this.sanitizeUser(created.user),
      stores: [created.store],
    };
  }

  async login(body: unknown) {
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException('Please provide a valid email and password.');
    }
    const email = parsed.data.email.trim().toLowerCase();
    const user = this.authRepo.findUserByEmail(email);
    if (!user || !this.verifyPassword(parsed.data.password, user.passwordHash, user.passwordSalt)) {
      throw new UnauthorizedException('Invalid email or password.');
    }
    const stores = this.authRepo.findStoresForUser(user);
    return {
      token: this.signToken(user),
      user: this.sanitizeUser(user),
      stores,
    };
  }

  async demoLogin(body: DemoLoginDto = {}) {
    if (getEnvironmentMode() === 'production') {
      throw new UnauthorizedException('Demo login is disabled in production mode.');
    }
    const targetEmail =
      body?.tenant === 'solstice' ? AUTH_CONFIG.DEMO_TENANT_EMAILS.solstice : AUTH_CONFIG.DEMO_TENANT_EMAILS.alder;
    const user = this.authRepo.findUserByEmail(targetEmail) ?? this.authRepo.findFirstUser();
    if (!user) throw new UnauthorizedException('Seed user not found.');
    const stores = this.authRepo.findStoresForUser(user);
    return {
      token: this.signToken(user),
      user: this.sanitizeUser(user),
      stores,
    };
  }

  async requestPasswordReset(body: PasswordResetDto) {
    const email = (body?.email || '').trim().toLowerCase();
    if (!email || !email.includes('@')) {
      throw new BadRequestException('Please enter a valid email address.');
    }
    const existingUser = this.authRepo.findUserByEmail(email);
    if (existingUser) {
      const payload = Buffer.from(
        JSON.stringify({
          purpose: 'password_reset',
          userId: existingUser.id,
          email: existingUser.email,
          exp: Date.now() + 15 * 60 * 1000,
        }),
      ).toString('base64url');
      const sig = crypto.createHmac('sha256', getServerSigningSecret()).update(payload).digest('base64url');
      const resetToken = `${payload}.${sig}`;
      const appUrl = (process.env.APP_URL || 'http://localhost:3000').replace(/\/+$/, '');

      await this.authRepo.runTransaction((draft) => {
        draft.backgroundJobs.unshift({
          id: makeId(ID_PREFIXES.JOB),
          tenantId: existingUser.tenantId,
          queue: 'emails',
          status: 'queued',
          payloadSummary: `Password reset email queued for ${email}`,
          payload: {
            to: email,
            subject: 'Reset your StoreVize password',
            text: `Reset your StoreVize password using this link (valid for 15 minutes): ${appUrl}/?resetToken=${resetToken}`,
          },
          attempts: 0,
          createdAt: new Date().toISOString(),
        });
      });
    }
    return { ok: true, message: 'If an account matches that email, a password reset link has been queued.' };
  }

  private verifyPurposeToken(token: string, expectedPurpose: 'password_reset' | 'email_verify'): { userId: string; email: string } {
    const parts = (token || '').split('.');
    if (parts.length !== 2) throw new BadRequestException('Invalid or malformed token.');
    const [encoded, sig] = parts;
    const expectedSig = crypto.createHmac('sha256', getServerSigningSecret()).update(encoded).digest('base64url');
    const a = Buffer.from(sig, 'utf8');
    const b = Buffer.from(expectedSig, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      throw new BadRequestException('Invalid token signature.');
    }
    const decoded = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
      purpose?: string;
      userId?: string;
      email?: string;
      exp?: number;
    };
    if (decoded.purpose !== expectedPurpose || !decoded.userId || !decoded.email || !decoded.exp || decoded.exp < Date.now()) {
      throw new BadRequestException('Token has expired or is invalid.');
    }
    return { userId: decoded.userId, email: decoded.email };
  }

  async confirmPasswordReset(body: { token?: string; newPassword?: string }) {
    const { userId } = this.verifyPurposeToken(body?.token || '', 'password_reset');
    const newPassword = body?.newPassword || '';
    if (
      newPassword.length < AUTH_CONFIG.MIN_PASSWORD_LENGTH ||
      newPassword.length > AUTH_CONFIG.MAX_PASSWORD_LENGTH ||
      !/[A-Za-z]/.test(newPassword) ||
      !/[0-9]/.test(newPassword)
    ) {
      throw new BadRequestException(
        `Password must be ${AUTH_CONFIG.MIN_PASSWORD_LENGTH}-${AUTH_CONFIG.MAX_PASSWORD_LENGTH} characters and include both letters and numbers.`,
      );
    }

    const { hash, salt } = hashPassword(newPassword);
    await this.authRepo.runTransaction((draft) => {
      const user = draft.users.find((u) => u.id === userId);
      if (!user) throw new BadRequestException('User account not found.');
      user.passwordHash = hash;
      user.passwordSalt = salt;
      draft.auditLogs.unshift({
        id: makeId(ID_PREFIXES.AUDIT),
        tenantId: user.tenantId,
        actor: user.email,
        action: 'auth.password_reset.confirmed',
        resource: user.email,
        at: new Date().toISOString(),
      });
    });

    return { ok: true, message: 'Password has been reset successfully. You can now sign in.' };
  }

  async verifyEmail(body: { token?: string }) {
    const { userId } = this.verifyPurposeToken(body?.token || '', 'email_verify');
    await this.authRepo.runTransaction((draft) => {
      const user = draft.users.find((u) => u.id === userId);
      if (!user) throw new BadRequestException('User account not found.');
      user.emailVerified = true;
    });
    return { ok: true, emailVerified: true };
  }

  getProfile(user: MerchantUser) {
    const stores = this.authRepo.findStoresForUser(user);
    const team = this.authRepo.findTeamByTenant(user.tenantId).map((u) => this.sanitizeUser(u));
    const currencies = this.authRepo.listCurrencies();
    return {
      user: this.sanitizeUser(user),
      stores,
      team,
      currencies,
    };
  }

  async createStore(user: MerchantUser, body: unknown) {
    const data = parseDto(createStoreSchema, body, 'Invalid store details.');
    if (this.authRepo.findStoreBySlug(data.slug)) {
      throw new BadRequestException(`Store slug "${data.slug}" is already taken.`);
    }

    const storeId = makeId(ID_PREFIXES.STORE);
    const now = new Date().toISOString();

    const result = await this.authRepo.runTransaction((draft) => {
      draft.industryBlueprints = draft.industryBlueprints ?? [];
      draft.storeIndustryConfigs = draft.storeIndustryConfigs ?? [];
      const tenantCustomBps = draft.industryBlueprints.filter((b) => !b.tenantId || b.tenantId === user.tenantId);

      let blueprint = getIndustryBlueprint(data.industryId, tenantCustomBps);
      let storeTypeMode: 'preset' | 'custom' = blueprint.isSystem ? 'preset' : 'custom';

      if (data.customIndustryDefinition) {
        const customBp = createCustomIndustryBlueprint({
          id: makeId(ID_PREFIXES.INDUSTRY_BLUEPRINT),
          tenantId: user.tenantId,
          name: data.customIndustryDefinition.name,
          tagline: data.customIndustryDefinition.tagline,
          baseBlueprintId: data.customIndustryDefinition.baseBlueprintId,
        });
        draft.industryBlueprints.unshift(customBp);
        blueprint = customBp;
        storeTypeMode = 'custom';
      }

      const resolvedThemeId = (data.activeThemeId ||
        blueprint.storefrontProfile.recommendedThemeIds[0] ||
        CURRENCY_DEFAULTS.DEFAULT_THEME_ID) as ThemeId;

      const nextStore: Store = {
        id: storeId,
        tenantId: user.tenantId,
        name: data.name,
        slug: data.slug,
        tagline: data.tagline || blueprint.tagline || 'Independent Storefront',
        logoText: data.name,
        email: user.email,
        phone: '',
        address: '',
        country: data.country,
        defaultCurrency: data.defaultCurrency,
        supportedCurrencies: Array.from(new Set([data.defaultCurrency, ...CURRENCY_DEFAULTS.DEFAULT_SUPPORTED_CURRENCIES])),
        defaultLocale: data.defaultLocale,
        supportedLocales: [...CURRENCY_DEFAULTS.DEFAULT_LOCALES, 'es-ES'],
        timezone: data.timezone,
        customDomain: '',
        activeThemeId: resolvedThemeId,
        industryId: blueprint.id,
        storeTypeMode,
        published: true,
        seoTitle: data.name,
        seoDescription: data.tagline || `Shop ${data.name}`,
        taxInclusivePricing: false,
        guestCheckoutEnabled: true,
        analyticsGaId: '',
        metaPixelId: '',
        createdAt: now,
      };
      draft.stores.push(nextStore);

      const storeIndustryConfig = buildStoreIndustryConfigFromBlueprint(
        makeId(ID_PREFIXES.STORE_CONFIG),
        storeId,
        user.tenantId,
        blueprint,
      );
      draft.storeIndustryConfigs.push(storeIndustryConfig);

      const initialTheme = buildThemePreset(storeId, user.tenantId, nextStore.activeThemeId, nextStore.name);
      initialTheme.uiLibrary = data.uiLibrary;
      if (blueprint.storefrontProfile.recommendedHeroLayout) {
        initialTheme.heroLayoutOverride = blueprint.storefrontProfile.recommendedHeroLayout;
      }
      if (blueprint.storefrontProfile.recommendedCardVariant) {
        initialTheme.cardVariantOverride = blueprint.storefrontProfile.recommendedCardVariant;
      }
      draft.themeConfigs.push(initialTheme);

      if (data.seedCategories !== false && blueprint.defaultCategories.length > 0) {
        blueprint.defaultCategories.forEach((catDef, idx) => {
          const parentId = makeId(ID_PREFIXES.CATEGORY, 6);
          draft.categories.push({
            id: parentId,
            storeId,
            tenantId: user.tenantId,
            name: catDef.name,
            slug: `${catDef.slug}-${idx + 1}`,
            parentId: null,
            description: catDef.description,
            sortOrder: idx + 1,
          });
          (catDef.children ?? []).forEach((child, cIdx) => {
            draft.categories.push({
              id: makeId(ID_PREFIXES.CATEGORY, 6),
              storeId,
              tenantId: user.tenantId,
              name: child.name,
              slug: `${child.slug}-${idx + 1}-${cIdx + 1}`,
              parentId,
              description: child.description,
              sortOrder: cIdx + 1,
            });
          });
        });
      }

      draft.warehouses.push({
        id: makeId(ID_PREFIXES.WAREHOUSE, 6),
        storeId,
        tenantId: user.tenantId,
        name: `${data.name} Main Depot`,
        code: `${data.slug.slice(0, 4).toUpperCase()}-01`,
        address: '',
        isPosLocation: true,
        isDefault: true,
      });
      draft.shippingZones.push({
        id: makeId(ID_PREFIXES.SHIPPING_ZONE, 6),
        storeId,
        tenantId: user.tenantId,
        name: 'Standard Worldwide',
        countries: ['*'],
        methods: [
          {
            id: makeId(ID_PREFIXES.SHIPPING_METHOD, 6),
            name: 'Standard Delivery',
            type: 'flat',
            rate: 15,
            freeOver: 200,
            estimatedDays: COMMERCE_DEFAULTS.DEFAULT_SHIPPING_ETA,
          },
        ],
      });
      draft.paymentGateways.push(...createDefaultPaymentGateways(storeId, checkGatewayEnvConfigured));

      const dbUser = draft.users.find((u) => u.id === user.id);
      if (dbUser) dbUser.storeRoles[storeId] = 'owner';

      draft.auditLogs.unshift({
        id: makeId(ID_PREFIXES.AUDIT),
        tenantId: user.tenantId,
        storeId,
        actor: user.email,
        action: 'store.created',
        resource: `${nextStore.slug} [${blueprint.id}]`,
        at: now,
      });
      return { store: nextStore, industryConfig: storeIndustryConfig };
    });

    return result;
  }

  async updateStore(user: MerchantUser, storeId: string, body: unknown) {
    this.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_MANAGERS);
    const valid = parseDto(updateStoreSchema, body, 'Invalid store settings payload.');
    const updated = await this.authRepo.runTransaction((draft) => {
      const store = draft.stores.find((s) => s.id === storeId && s.tenantId === user.tenantId);
      if (!store) throw new BadRequestException('Store not found.');
      for (const [k, v] of Object.entries(valid)) {
        if (v !== undefined) {
          if (k === 'socialLogins' && v && typeof v === 'object') {
            const merged = { ...(store.socialLogins ?? {}) };
            for (const [pid, cfg] of Object.entries(
              v as Record<string, { enabled: boolean; clientId?: string; clientSecret?: string } | undefined>,
            )) {
              if (!cfg) continue;
              const key = pid as keyof typeof merged;
              const prev = merged[key];
              merged[key] = {
                enabled: Boolean(cfg.enabled),
                clientId: cfg.clientId !== undefined ? cfg.clientId.trim() : prev?.clientId,
                clientSecret: cfg.clientSecret !== undefined ? cfg.clientSecret.trim() : prev?.clientSecret,
              };
            }
            store.socialLogins = merged;
          } else {
            (store as unknown as Record<string, unknown>)[k] = v;
          }
        }
      }
      draft.auditLogs.unshift({
        id: makeId(ID_PREFIXES.AUDIT),
        tenantId: user.tenantId,
        storeId,
        actor: user.email,
        action: 'store.settings.updated',
        resource: store.slug,
        at: new Date().toISOString(),
      });
      return store;
    });
    return { store: updated };
  }

  async switchStoreEnvironment(user: MerchantUser, storeId: string, body: { mode?: string }) {
    this.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_ADMINS);
    const mode = body?.mode === 'production' ? 'production' : body?.mode === 'sandbox' ? 'sandbox' : null;
    if (!mode) {
      throw new BadRequestException('Environment mode must be "sandbox" or "production".');
    }
    const targetMode: 'sandbox' | 'live' = mode === 'production' ? 'live' : 'sandbox';

    const updated = await this.authRepo.runTransaction((draft) => {
      const store = draft.stores.find((s) => s.id === storeId && s.tenantId === user.tenantId);
      if (!store) throw new BadRequestException('Store not found.');
      store.environmentMode = mode;

      for (const pg of draft.paymentGateways) {
        if (pg.storeId === storeId) {
          pg.mode = targetMode;
        }
      }
      for (const cfg of draft.connectorConfigs ?? []) {
        if (cfg.storeId === storeId && cfg.tenantId === user.tenantId) {
          cfg.mode = targetMode;
        }
      }

      draft.auditLogs.unshift({
        id: makeId(ID_PREFIXES.AUDIT),
        tenantId: user.tenantId,
        storeId,
        actor: user.email,
        action: 'store.environment.switched',
        resource: `${store.slug}:${mode}`,
        at: new Date().toISOString(),
      });
      return store;
    });

    return { store: updated, mode };
  }

  async inviteTeamMember(user: MerchantUser, storeId: string, body: InviteTeamMemberDto) {
    this.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_ADMINS);
    const email = (body.email || '').trim().toLowerCase();
    const name = (body.name || '').trim();
    const role: StoreRole = body.role && RBAC_ROLES.INVITABLE_ROLES.includes(body.role) ? body.role : 'staff';
    if (!email || !name) throw new BadRequestException('Name and email are required.');

    const member = await this.authRepo.runTransaction((draft) => {
      const existing = draft.users.find((u) => u.email.toLowerCase() === email);
      if (existing) {
        if (existing.tenantId !== user.tenantId) {
          throw new BadRequestException('This email belongs to another tenant.');
        }
        existing.storeRoles[storeId] = role;
        return this.sanitizeUser(existing);
      }
      const { hash, salt } = hashPassword(crypto.randomBytes(12).toString('hex'));
      const newUser: MerchantUser = {
        id: makeId(ID_PREFIXES.USER),
        tenantId: user.tenantId,
        email,
        name,
        passwordHash: hash,
        passwordSalt: salt,
        emailVerified: false,
        platformRole: 'merchant',
        storeRoles: { [storeId]: role },
        createdAt: new Date().toISOString(),
      };
      draft.users.push(newUser);
      draft.backgroundJobs.unshift({
        id: makeId(ID_PREFIXES.JOB),
        tenantId: user.tenantId,
        queue: 'emails',
        status: 'queued',
        payloadSummary: `Team invitation (${role}) queued for ${email}`,
        attempts: 0,
        createdAt: new Date().toISOString(),
      });
      return this.sanitizeUser(newUser);
    });
    return { member };
  }

  async updateCurrencies(
    user: MerchantUser,
    body: { rates?: Array<{ code: string; rateFromBase: number; symbol?: string; name?: string }> },
  ) {
    const rates = Array.isArray(body.rates) ? body.rates : [];
    if (rates.length === 0) throw new BadRequestException('No currency rates provided.');

    const updated = await this.authRepo.runTransaction((draft) => {
      const now = new Date().toISOString();
      for (const r of rates) {
        const code = String(r.code || '').trim().toUpperCase().slice(0, 3);
        const rate = Number(r.rateFromBase);
        if (!code || !Number.isFinite(rate) || rate <= 0) continue;
        const existing = draft.currencies.find((c) => c.code === code);
        if (existing) {
          existing.rateFromBase = Number(rate.toFixed(6));
          existing.updatedAt = now;
          existing.source = 'manual';
        } else {
          draft.currencies.push({
            code,
            symbol: r.symbol || code,
            name: r.name || code,
            rateFromBase: Number(rate.toFixed(6)),
            updatedAt: now,
            source: 'manual',
          });
        }
      }
      draft.auditLogs.unshift({
        id: makeId(ID_PREFIXES.AUDIT),
        tenantId: user.tenantId,
        actor: user.email,
        action: 'currencies.rates.updated',
        resource: rates.map((r) => r.code).join(','),
        at: now,
      });
      return draft.currencies;
    });
    return { currencies: updated };
  }
}
