import { BadRequestException } from '@nestjs/common';
import crypto from 'node:crypto';
import type { z } from 'zod';
import { CURRENCY_DEFAULTS, PAGINATION_DEFAULTS } from '../../../shared/constants';
import type { CurrencyRate } from '../../../shared/types';

/**
 * Parses and validates an incoming payload against a Zod schema,
 * throwing a standardized NestJS BadRequestException on failure.
 */
export function parseDto<T>(schema: z.ZodType<T>, body: unknown, fallbackMessage = 'Invalid request payload.'): T {
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new BadRequestException(parsed.error.issues[0]?.message || fallbackMessage);
  }
  return parsed.data;
}

/**
 * Generates a collision-resistant identifier with a standardized prefix.
 */
export function makeId(prefix: string, hexLength = 8): string {
  return `${prefix}${crypto.randomUUID().replace(/-/g, '').slice(0, hexLength)}`;
}

/**
 * Generates a cryptographically secure random numeric code (replaces Math.random).
 */
export function makeNumericCode(prefix: string, min: number, maxExclusive: number): string {
  return `${prefix}${crypto.randomInt(min, maxExclusive)}`;
}

/**
 * Converts arbitrary user input into a URL-safe lowercase slug.
 */
export function slugify(input: string, fallbackPrefix = 'item'): string {
  const cleaned = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  return cleaned || `${fallbackPrefix}-${crypto.randomBytes(2).toString('hex')}`;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

/**
 * Standardized pagination helper used across catalog, orders, and customers endpoints.
 */
export function paginateItems<T>(
  allItems: T[],
  pageRaw?: string,
  limitRaw?: string,
): PaginatedResult<T> {
  const total = allItems.length;
  const limit = limitRaw
    ? Math.max(1, Math.min(PAGINATION_DEFAULTS.MAX_LIMIT, Math.floor(Number(limitRaw) || PAGINATION_DEFAULTS.DEFAULT_LIMIT)))
    : Math.max(PAGINATION_DEFAULTS.DEFAULT_LIMIT, total || PAGINATION_DEFAULTS.DEFAULT_LIMIT);
  const page = pageRaw
    ? Math.max(PAGINATION_DEFAULTS.DEFAULT_PAGE, Math.floor(Number(pageRaw) || PAGINATION_DEFAULTS.DEFAULT_PAGE))
    : PAGINATION_DEFAULTS.DEFAULT_PAGE;
  const start = (page - 1) * limit;
  return {
    items: pageRaw || limitRaw ? allItems.slice(start, start + limit) : allItems,
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
}

/**
 * Resolves a currency exchange rate from the store/platform currency table with a safe centralized fallback.
 */
export function resolveCurrencyRate(
  currencies: CurrencyRate[],
  code: string,
  fallback: number = CURRENCY_DEFAULTS.DEFAULT_INR_RATE,
): number {
  const target = code.toUpperCase();
  return currencies.find((c) => c.code === target)?.rateFromBase ?? fallback;
}

/**
 * Returns an ISO date string (YYYY-MM-DD) offset by `daysFromNow` from today.
 */
export function futureIsoDate(daysFromNow: number): string {
  return new Date(Date.now() + daysFromNow * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}
