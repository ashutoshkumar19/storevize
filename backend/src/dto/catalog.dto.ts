import { z } from 'zod';
import { VALID_PRODUCT_TYPES } from '../../../shared/constants';

export const VALID_PRODUCT_TYPE_SET = new Set<string>(VALID_PRODUCT_TYPES);

export const productSchema = z.object({
  title: z.string().min(2).max(160),
  description: z.string().max(4000).default(''),
  type: z.enum(['physical', 'digital', 'downloadable', 'service', 'bundle', 'subscription']).default('physical'),
  status: z.enum(['active', 'draft', 'archived']).default('active'),
  featured: z.boolean().default(false),
  categoryId: z.string().default(''),
  tags: z.array(z.string()).default([]),
  sku: z.string().min(1).max(60),
  barcode: z.string().max(64).default(''),
  price: z.coerce.number().min(0),
  compareAtPrice: z.coerce.number().min(0).optional(),
  costPrice: z.coerce.number().min(0).default(0),
  stock: z.coerce.number().int().min(0).default(0),
  lowStockThreshold: z.coerce.number().int().min(0).default(5),
  weightKg: z.coerce.number().min(0).default(0.5),
  dimensionsCm: z.string().max(80).default(''),
  images: z.array(z.string()).optional(),
  videos: z.array(z.string()).optional(),
  videoUrl: z.string().optional(),
  downloadUrl: z.string().optional(),
  variants: z.array(z.any()).optional(),
  productOptions: z.array(z.any()).optional(),
  attributes: z.record(z.string(), z.string()).optional(),
  customFields: z.record(z.string(), z.string()).optional(),
  compatibility: z
    .array(
      z.object({
        dimensionType: z.enum(['vehicle', 'device', 'universal']).default('vehicle'),
        make: z.string().max(80),
        model: z.string().max(80),
        yearFrom: z.coerce.number().int().min(1900).max(2050).optional(),
        yearTo: z.coerce.number().int().min(1900).max(2050).optional(),
        trim: z.string().max(80).optional(),
        notes: z.string().max(240).optional(),
      }),
    )
    .optional(),
  volumeTiers: z
    .array(z.object({ minQty: z.coerce.number().int().min(1), discountPercent: z.coerce.number().min(0).max(90) }))
    .optional(),
  bundleItems: z
    .array(z.object({ productId: z.string(), title: z.string(), quantity: z.coerce.number().int().min(1) }))
    .optional(),
  subscriptionInterval: z.enum(['weekly', 'monthly', 'quarterly']).optional(),
  subscriptionDiscountPercent: z.coerce.number().min(0).max(80).optional(),
  seoTitle: z.string().max(160).optional(),
  seoDescription: z.string().max(320).optional(),
  taxable: z.boolean().default(true),
});

export type CreateProductDto = z.infer<typeof productSchema>;

export const productUpdateSchema = productSchema.partial().extend({
  translations: z.record(z.string(), z.object({ title: z.string().max(160), description: z.string().max(4000) })).optional(),
});

export type UpdateProductDto = z.infer<typeof productUpdateSchema>;

export interface BulkProductActionDto {
  ids?: string[];
  action?: 'activate' | 'draft' | 'archive' | 'price_adjust';
  percent?: number;
}

export interface ImportCatalogCsvDto {
  csv?: string;
}

export interface UpsertCategoryDto {
  name?: string;
  description?: string;
  parentId?: string | null;
}
