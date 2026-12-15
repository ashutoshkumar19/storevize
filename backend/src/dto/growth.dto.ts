import type { AutomationRule, CmsPage, Discount, ShippingMethod, ThemeConfig, ThemeId, UiLibraryId } from '../../../shared/types';

export interface SwitchThemeDto {
  themeId: ThemeId;
  uiLibrary?: UiLibraryId;
}

export type UpdateThemeDto = Partial<ThemeConfig>;

export interface RestoreThemeSnapshotDto {
  index?: number;
}

export type CreateDiscountDto = Partial<Discount>;

export interface ToggleDiscountDto {
  active: boolean;
}

export interface IssueGiftCardDto {
  recipientEmail?: string;
  amount?: number;
}

export type SaveCmsPageDto = Partial<CmsPage>;

export interface UpdatePaymentGatewayDto {
  enabled?: boolean;
  mode?: 'sandbox' | 'live';
  instructions?: string;
}

export interface CreateShippingZoneDto {
  name?: string;
  countries?: string[];
  methodName?: string;
  methodType?: ShippingMethod['type'];
  rate?: number;
  freeOver?: number;
  estimatedDays?: string;
}

export interface CreateTaxRuleDto {
  name?: string;
  country?: string;
  region?: string;
  ratePercent?: number;
  appliesToShipping?: boolean;
}

export interface UpdateTaxRuleDto {
  active?: boolean;
  ratePercent?: number;
}

export interface CreateApiKeyDto {
  name?: string;
  scopes?: string[];
}

export interface CreateWebhookDto {
  url?: string;
  events?: string[];
}

export type CreateAutomationDto = Partial<AutomationRule>;

export interface UpdateCurrencyRateDto {
  rateFromBase: number;
}

export interface AddCurrencyDto {
  code?: string;
  symbol?: string;
  name?: string;
  rateFromBase?: number;
}

export interface AiAssistDto {
  task: 'description' | 'seo' | 'translate';
  productTitle: string;
  notes?: string;
  targetLocale?: string;
}
