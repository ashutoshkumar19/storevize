export interface CountryMarketMeta {
  code: string;
  name: string;
  flag: string;
  locales: string[];
  currency: string;
}

export interface LocaleMeta {
  code: string;
  label: string;
  nativeLabel: string;
  shortCode: string;
}

export interface WorldCurrencyMeta {
  code: string;
  name: string;
  symbol: string;
  defaultRateFromUsd: number;
}

export const WORLD_LOCALES: LocaleMeta[] = [
  { code: 'en-US', label: 'English (US)', nativeLabel: 'English', shortCode: 'EN' },
  { code: 'en-IN', label: 'English (India)', nativeLabel: 'English (India)', shortCode: 'EN' },
  { code: 'en-GB', label: 'English (UK)', nativeLabel: 'English (UK)', shortCode: 'EN' },
  { code: 'hi-IN', label: 'Hindi', nativeLabel: 'हिन्दी (Hindi)', shortCode: 'HI' },
  { code: 'bn-IN', label: 'Bengali', nativeLabel: 'বাংলা (Bengali)', shortCode: 'BN' },
  { code: 'te-IN', label: 'Telugu', nativeLabel: 'తెలుగు (Telugu)', shortCode: 'TE' },
  { code: 'mr-IN', label: 'Marathi', nativeLabel: 'मराठी (Marathi)', shortCode: 'MR' },
  { code: 'ta-IN', label: 'Tamil', nativeLabel: 'தமிழ் (Tamil)', shortCode: 'TA' },
  { code: 'ur-IN', label: 'Urdu', nativeLabel: 'اردو (Urdu)', shortCode: 'UR' },
  { code: 'gu-IN', label: 'Gujarati', nativeLabel: 'ગુજરાતી (Gujarati)', shortCode: 'GU' },
  { code: 'kn-IN', label: 'Kannada', nativeLabel: 'ಕನ್ನಡ (Kannada)', shortCode: 'KN' },
  { code: 'ml-IN', label: 'Malayalam', nativeLabel: 'മലയാളം (Malayalam)', shortCode: 'ML' },
  { code: 'or-IN', label: 'Odia', nativeLabel: 'ଓଡ଼ିଆ (Odia)', shortCode: 'OR' },
  { code: 'pa-IN', label: 'Punjabi', nativeLabel: 'ਪੰਜਾਬੀ (Punjabi)', shortCode: 'PA' },
  { code: 'as-IN', label: 'Assamese', nativeLabel: 'অসমীয়া (Assamese)', shortCode: 'AS' },
  { code: 'mai-IN', label: 'Maithili', nativeLabel: 'मैथिली (Maithili)', shortCode: 'MAI' },
  { code: 'sa-IN', label: 'Sanskrit', nativeLabel: 'संस्कृतम् (Sanskrit)', shortCode: 'SA' },
  { code: 'ks-IN', label: 'Kashmiri', nativeLabel: 'کٲشُر (Kashmiri)', shortCode: 'KS' },
  { code: 'sd-IN', label: 'Sindhi', nativeLabel: 'سنڌي (Sindhi)', shortCode: 'SD' },
  { code: 'kok-IN', label: 'Konkani', nativeLabel: 'कोंकणी (Konkani)', shortCode: 'KOK' },
  { code: 'doi-IN', label: 'Dogri', nativeLabel: 'डोगरी (Dogri)', shortCode: 'DOI' },
  { code: 'mni-IN', label: 'Manipuri (Meitei)', nativeLabel: 'মৈতৈলোন্ (Manipuri)', shortCode: 'MNI' },
  { code: 'brx-IN', label: 'Bodo', nativeLabel: 'बड़ो (Bodo)', shortCode: 'BRX' },
  { code: 'sat-IN', label: 'Santali', nativeLabel: 'ᱥᱟᱱᱛᱟᱲᱤ (Santali)', shortCode: 'SAT' },
  { code: 'ne-IN', label: 'Nepali', nativeLabel: 'नेपाली (Nepali)', shortCode: 'NE' },
  { code: 'es-ES', label: 'Spanish', nativeLabel: 'Español', shortCode: 'ES' },
  { code: 'fr-FR', label: 'French', nativeLabel: 'Français', shortCode: 'FR' },
  { code: 'de-DE', label: 'German', nativeLabel: 'Deutsch', shortCode: 'DE' },
  { code: 'ar-AE', label: 'Arabic', nativeLabel: 'العربية', shortCode: 'AR' },
  { code: 'tr-TR', label: 'Turkish', nativeLabel: 'Türkçe', shortCode: 'TR' },
  { code: 'ja-JP', label: 'Japanese', nativeLabel: '日本語', shortCode: 'JA' },
  { code: 'zh-CN', label: 'Chinese (Simplified)', nativeLabel: '简体中文', shortCode: 'ZH' },
  { code: 'zh-HK', label: 'Chinese (Traditional)', nativeLabel: '繁體中文', shortCode: 'ZH' },
  { code: 'pt-BR', label: 'Portuguese', nativeLabel: 'Português', shortCode: 'PT' },
];

export const INDIAN_LOCALE_CODES = [
  'en-IN', 'hi-IN', 'bn-IN', 'te-IN', 'mr-IN', 'ta-IN', 'ur-IN', 'gu-IN', 'kn-IN', 'ml-IN',
  'or-IN', 'pa-IN', 'as-IN', 'mai-IN', 'sa-IN', 'ks-IN', 'sd-IN', 'kok-IN', 'doi-IN', 'mni-IN',
  'brx-IN', 'sat-IN', 'ne-IN',
];

export const MAJOR_WORLD_LOCALE_CODES = ['en-US', 'es-ES', 'fr-FR', 'de-DE', 'ar-AE'];

export const WORLD_CURRENCIES: WorldCurrencyMeta[] = [
  { code: 'INR', name: 'Indian Rupee', symbol: '₹', defaultRateFromUsd: 83.5 },
  { code: 'USD', name: 'US Dollar', symbol: '$', defaultRateFromUsd: 1 },
  { code: 'EUR', name: 'Euro', symbol: '€', defaultRateFromUsd: 0.92 },
  { code: 'GBP', name: 'British Pound', symbol: '£', defaultRateFromUsd: 0.79 },
  { code: 'AED', name: 'UAE Dirham', symbol: 'د.إ', defaultRateFromUsd: 3.67 },
  { code: 'CAD', name: 'Canadian Dollar', symbol: 'C$', defaultRateFromUsd: 1.36 },
  { code: 'AUD', name: 'Australian Dollar', symbol: 'A$', defaultRateFromUsd: 1.53 },
  { code: 'SGD', name: 'Singapore Dollar', symbol: 'S$', defaultRateFromUsd: 1.34 },
  { code: 'HKD', name: 'Hong Kong Dollar', symbol: 'HK$', defaultRateFromUsd: 7.82 },
  { code: 'JPY', name: 'Japanese Yen', symbol: '¥', defaultRateFromUsd: 154.5 },
  { code: 'CHF', name: 'Swiss Franc', symbol: 'CHF', defaultRateFromUsd: 0.88 },
  { code: 'SAR', name: 'Saudi Riyal', symbol: '﷼', defaultRateFromUsd: 3.75 },
  { code: 'TRY', name: 'Turkish Lira', symbol: '₺', defaultRateFromUsd: 32.5 },
  { code: 'ZAR', name: 'South African Rand', symbol: 'R', defaultRateFromUsd: 18.4 },
  { code: 'BRL', name: 'Brazilian Real', symbol: 'R$', defaultRateFromUsd: 5.15 },
  { code: 'MYR', name: 'Malaysian Ringgit', symbol: 'RM', defaultRateFromUsd: 4.7 },
];

export const MAJOR_WORLD_CURRENCY_CODES = ['USD', 'EUR', 'GBP', 'CAD', 'AUD'];

export const WORLD_COUNTRIES: CountryMarketMeta[] = [
  { code: 'IN', name: 'India', flag: '🇮🇳', locales: INDIAN_LOCALE_CODES, currency: 'INR' },
  { code: 'US', name: 'United States', flag: '🇺🇸', locales: ['en-US', 'es-ES'], currency: 'USD' },
  { code: 'GB', name: 'United Kingdom', flag: '🇬🇧', locales: ['en-GB'], currency: 'GBP' },
  { code: 'AE', name: 'United Arab Emirates', flag: '🇦🇪', locales: ['ar-AE', 'en-US'], currency: 'AED' },
  { code: 'SG', name: 'Singapore', flag: '🇸🇬', locales: ['en-US', 'zh-CN'], currency: 'SGD' },
  { code: 'CA', name: 'Canada', flag: '🇨🇦', locales: ['en-US', 'fr-FR'], currency: 'CAD' },
  { code: 'AU', name: 'Australia', flag: '🇦🇺', locales: ['en-GB', 'en-US'], currency: 'AUD' },
  { code: 'DE', name: 'Germany', flag: '🇩🇪', locales: ['de-DE', 'en-US'], currency: 'EUR' },
  { code: 'FR', name: 'France', flag: '🇫🇷', locales: ['fr-FR', 'en-US'], currency: 'EUR' },
  { code: 'ES', name: 'Spain', flag: '🇪🇸', locales: ['es-ES', 'en-US'], currency: 'EUR' },
  { code: 'IT', name: 'Italy', flag: '🇮🇹', locales: ['en-US', 'fr-FR'], currency: 'EUR' },
  { code: 'NL', name: 'Netherlands', flag: '🇳🇱', locales: ['en-US', 'de-DE'], currency: 'EUR' },
  { code: 'CH', name: 'Switzerland', flag: '🇨🇭', locales: ['de-DE', 'fr-FR'], currency: 'CHF' },
  { code: 'HK', name: 'Hong Kong, China', flag: '🇭🇰', locales: ['zh-HK', 'en-US'], currency: 'HKD' },
  { code: 'JP', name: 'Japan', flag: '🇯🇵', locales: ['ja-JP', 'en-US'], currency: 'JPY' },
  { code: 'CN', name: 'China', flag: '🇨🇳', locales: ['zh-CN', 'en-US'], currency: 'USD' },
  { code: 'SA', name: 'Saudi Arabia', flag: '🇸🇦', locales: ['ar-AE', 'en-US'], currency: 'SAR' },
  { code: 'TR', name: 'Turkey', flag: '🇹🇷', locales: ['tr-TR', 'en-US'], currency: 'TRY' },
  { code: 'ZA', name: 'South Africa', flag: '🇿🇦', locales: ['en-GB', 'en-US'], currency: 'ZAR' },
  { code: 'BR', name: 'Brazil', flag: '🇧🇷', locales: ['pt-BR', 'es-ES'], currency: 'BRL' },
  { code: 'MY', name: 'Malaysia', flag: '🇲🇾', locales: ['en-US', 'zh-CN'], currency: 'MYR' },
];

export function getCountryMeta(code?: string): CountryMarketMeta {
  const norm = (code || 'US').toUpperCase();
  return (
    WORLD_COUNTRIES.find((c) => c.code === norm) ?? {
      code: norm,
      name: norm,
      flag: '🌐',
      locales: ['en-US'],
      currency: 'USD',
    }
  );
}

/**
 * Returns country-specific locales first, followed by up to 5 major world locales,
 * filtered to those allowed by the store.
 */
export function getCountryAndMajorLocales(countryCode?: string, allowedLocales: string[] = []): LocaleMeta[] {
  const safeAllowed = Array.isArray(allowedLocales) ? allowedLocales : [];
  const allowed = new Set(safeAllowed.length > 0 ? safeAllowed : ['en-US']);
  const country = getCountryMeta(countryCode);
  const orderedCodes = Array.from(new Set([...country.locales, ...MAJOR_WORLD_LOCALE_CODES, ...safeAllowed]));
  const result: LocaleMeta[] = [];
  for (const code of orderedCodes) {
    if (!allowed.has(code)) continue;
    const meta = WORLD_LOCALES.find((l) => l.code === code) ?? {
      code,
      label: code,
      nativeLabel: code,
      shortCode: code.slice(0, 2).toUpperCase(),
    };
    result.push(meta);
    if (result.length >= country.locales.length + 5) break;
  }
  if (result.length === 0) {
    const first = safeAllowed[0] || 'en-US';
    result.push(WORLD_LOCALES.find((l) => l.code === first) ?? { code: first, label: first, nativeLabel: first, shortCode: first.slice(0, 2).toUpperCase() });
  }
  return result.sort((a, b) => a.label.localeCompare(b.label));
}

/**
 * Returns the country's primary currency first, followed by major world currencies,
 * filtered to those allowed by the store, sorted alphabetically by currency code.
 */
export function getCountryAndMajorCurrencies(countryCode?: string, allowedCurrencies: string[] = []): WorldCurrencyMeta[] {
  const safeAllowed = Array.isArray(allowedCurrencies) ? allowedCurrencies : [];
  const allowed = new Set(safeAllowed.length > 0 ? safeAllowed : ['USD']);
  const country = getCountryMeta(countryCode);
  const orderedCodes = Array.from(new Set([country.currency, ...MAJOR_WORLD_CURRENCY_CODES, ...safeAllowed]));
  const result: WorldCurrencyMeta[] = [];
  for (const code of orderedCodes) {
    if (!allowed.has(code)) continue;
    const meta = WORLD_CURRENCIES.find((c) => c.code === code) ?? {
      code,
      name: code,
      symbol: code,
      defaultRateFromUsd: 1,
    };
    result.push(meta);
    if (result.length >= 6) break;
  }
  if (result.length === 0) {
    const first = safeAllowed[0] || 'USD';
    result.push(WORLD_CURRENCIES.find((c) => c.code === first) ?? { code: first, name: first, symbol: first, defaultRateFromUsd: 1 });
  }
  return result.sort((a, b) => a.code.localeCompare(b.code));
}

export interface DialCodeOption {
  code: string;
  iso: string;
  flag: string;
  country: string;
}

export const DIAL_CODE_OPTIONS: DialCodeOption[] = [
  { code: '+91', iso: 'IN', flag: '🇮🇳', country: 'India' },
  { code: '+1', iso: 'US', flag: '🇺🇸', country: 'United States / Canada' },
  { code: '+44', iso: 'GB', flag: '🇬🇧', country: 'United Kingdom' },
  { code: '+971', iso: 'AE', flag: '🇦🇪', country: 'United Arab Emirates' },
  { code: '+65', iso: 'SG', flag: '🇸🇬', country: 'Singapore' },
  { code: '+61', iso: 'AU', flag: '🇦🇺', country: 'Australia' },
  { code: '+49', iso: 'DE', flag: '🇩🇪', country: 'Germany' },
  { code: '+33', iso: 'FR', flag: '🇫🇷', country: 'France' },
  { code: '+81', iso: 'JP', flag: '🇯🇵', country: 'Japan' },
  { code: '+82', iso: 'KR', flag: '🇰🇷', country: 'South Korea' },
  { code: '+86', iso: 'CN', flag: '🇨🇳', country: 'China' },
  { code: '+55', iso: 'BR', flag: '🇧🇷', country: 'Brazil' },
  { code: '+52', iso: 'MX', flag: '🇲🇽', country: 'Mexico' },
  { code: '+34', iso: 'ES', flag: '🇪🇸', country: 'Spain' },
  { code: '+39', iso: 'IT', flag: '🇮🇹', country: 'Italy' },
  { code: '+31', iso: 'NL', flag: '🇳🇱', country: 'Netherlands' },
  { code: '+46', iso: 'SE', flag: '🇸🇪', country: 'Sweden' },
  { code: '+41', iso: 'CH', flag: '🇨🇭', country: 'Switzerland' },
  { code: '+966', iso: 'SA', flag: '🇸🇦', country: 'Saudi Arabia' },
  { code: '+60', iso: 'MY', flag: '🇲🇾', country: 'Malaysia' },
  { code: '+62', iso: 'ID', flag: '🇮🇩', country: 'Indonesia' },
  { code: '+66', iso: 'TH', flag: '🇹🇭', country: 'Thailand' },
  { code: '+27', iso: 'ZA', flag: '🇿🇦', country: 'South Africa' },
  { code: '+234', iso: 'NG', flag: '🇳🇬', country: 'Nigeria' },
  { code: '+64', iso: 'NZ', flag: '🇳🇿', country: 'New Zealand' },
];

export const DELIVERY_PARTNERS = [
  { id: 'delhivery', name: 'Delhivery' },
  { id: 'bluedart', name: 'Blue Dart' },
  { id: 'shiprocket', name: 'Shiprocket' },
  { id: 'dtdc', name: 'DTDC' },
  { id: 'xpressbees', name: 'Xpressbees' },
  { id: 'ecom_express', name: 'Ecom Express' },
  { id: 'fedex', name: 'FedEx' },
  { id: 'dhl', name: 'DHL Express' },
  { id: 'ups', name: 'UPS' },
  { id: 'usps', name: 'USPS' },
  { id: 'india_post', name: 'India Post' },
  { id: 'aramex', name: 'Aramex' },
] as const;
