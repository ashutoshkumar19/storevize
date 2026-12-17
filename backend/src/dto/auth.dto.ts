import { z } from 'zod';
import { CURRENCY_DEFAULTS } from '../../../shared/constants';
import { VALID_THEME_IDS } from '../../../shared/theme-catalog';
import { isValidUiLibraryId } from '../../../shared/ui-libraries';
import type { MerchantUser, StoreRole, ThemeId, UiLibraryId } from '../../../shared/types';
import { AUTH_CONFIG } from '../config/backend.config';

export interface AuthTokenPayload {
  jti: string;
  userId: string;
  tenantId: string;
  email: string;
  platformRole: MerchantUser['platformRole'];
  iat: number;
  exp: number;
}

export const registerSchema = z.object({
  name: z.string().min(2).max(100),
  email: z.string().email().max(160),
  password: z
    .string()
    .min(AUTH_CONFIG.MIN_PASSWORD_LENGTH, `Password must be at least ${AUTH_CONFIG.MIN_PASSWORD_LENGTH} characters long.`)
    .max(AUTH_CONFIG.MAX_PASSWORD_LENGTH)
    .regex(/[A-Za-z]/, 'Password must contain at least one letter.')
    .regex(/[0-9]/, 'Password must contain at least one number.'),
  businessName: z.string().min(2).max(120),
});

export type RegisterDto = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1).max(AUTH_CONFIG.MAX_PASSWORD_LENGTH),
});

export type LoginDto = z.infer<typeof loginSchema>;

export interface DemoLoginDto {
  tenant?: 'alder' | 'solstice';
}

export interface PasswordResetDto {
  email?: string;
}

export const createStoreSchema = z.object({
  name: z.string().min(2).max(100),
  slug: z.string().min(2).max(60).regex(/^[a-z0-9-]+$/),
  tagline: z.string().max(180).optional(),
  country: z.string().min(2).max(3).default(CURRENCY_DEFAULTS.DEFAULT_COUNTRY),
  defaultCurrency: z.string().min(3).max(3).default(CURRENCY_DEFAULTS.BASE_CURRENCY),
  defaultLocale: z.string().min(2).max(10).default(CURRENCY_DEFAULTS.DEFAULT_LOCALE),
  timezone: z.string().min(2).max(60).default(CURRENCY_DEFAULTS.DEFAULT_TIMEZONE),
  activeThemeId: z
    .string()
    .refine((v): v is ThemeId => VALID_THEME_IDS.includes(v as ThemeId), 'Unknown theme identifier')
    .default(CURRENCY_DEFAULTS.DEFAULT_THEME_ID),
  uiLibrary: z
    .string()
    .refine((v): v is UiLibraryId => isValidUiLibraryId(v), 'Unknown UI component library identifier')
    .default('native'),
  industryId: z.string().max(64).default('general-retail'),
  seedCategories: z.boolean().default(true),
  customIndustryDefinition: z
    .object({
      name: z.string().min(2).max(80),
      tagline: z.string().max(160).optional(),
      baseBlueprintId: z.string().max(64).optional(),
    })
    .optional(),
});

export type CreateStoreDto = z.infer<typeof createStoreSchema>;

const socialLoginProviderConfigSchema = z.object({
  enabled: z.boolean(),
  clientId: z.string().trim().max(240).optional(),
  clientSecret: z.string().trim().max(4000).optional(),
});

export const updateStoreSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  tagline: z.string().max(180).optional(),
  logoText: z.string().max(100).optional(),
  email: z.string().email().max(160).optional(),
  phone: z.string().max(40).optional(),
  address: z.string().max(240).optional(),
  country: z.string().min(2).max(3).optional(),
  defaultCurrency: z.string().min(3).max(3).optional(),
  supportedCurrencies: z.array(z.string().min(3).max(3)).max(20).optional(),
  defaultLocale: z.string().min(2).max(10).optional(),
  supportedLocales: z.array(z.string().min(2).max(12)).max(40).optional(),
  supportedCountries: z.array(z.string().min(2).max(3)).max(60).optional(),
  showRegionSelector: z.boolean().optional(),
  socialLogins: z
    .object({
      google: socialLoginProviderConfigSchema.optional(),
      facebook: socialLoginProviderConfigSchema.optional(),
      instagram: socialLoginProviderConfigSchema.optional(),
      x: socialLoginProviderConfigSchema.optional(),
      apple: socialLoginProviderConfigSchema.optional(),
    })
    .optional(),
  timezone: z.string().min(2).max(60).optional(),
  customDomain: z
    .string()
    .max(120)
    .refine((v) => v === '' || /^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(v), 'Invalid custom domain format.')
    .optional(),
  published: z.boolean().optional(),
  seoTitle: z.string().max(160).optional(),
  seoDescription: z.string().max(320).optional(),
  taxInclusivePricing: z.boolean().optional(),
  guestCheckoutEnabled: z.boolean().optional(),
  analyticsGaId: z.string().max(40).optional(),
  metaPixelId: z.string().max(40).optional(),
});

export type UpdateStoreDto = z.infer<typeof updateStoreSchema>;

export interface InviteTeamMemberDto {
  name?: string;
  email?: string;
  role?: StoreRole;
}
