import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import crypto from 'node:crypto';
import { sanitizeUrl } from '../../../../shared/commerce-engine';
import { ID_PREFIXES, RBAC_ROLES } from '../../../../shared/constants';
import type { Category, MerchantUser, Product } from '../../../../shared/types';
import { makeId, paginateItems, parseDto, slugify } from '../../common/validation.util';
import { COMMERCE_DEFAULTS } from '../../config/backend.config';
import { GENERATED_IMAGES } from '../../core/database/seed-data';
import { sanitizeCsvCell } from '../../core/security/runtime-secret';
import {
  VALID_PRODUCT_TYPE_SET,
  productSchema,
  productUpdateSchema,
  type BulkProductActionDto,
  type ImportCatalogCsvDto,
  type UpsertCategoryDto,
} from '../../dto/catalog.dto';
import { AuthService } from '../auth/auth.service';
import { CatalogRepository } from './catalog.repository';

@Injectable()
export class CatalogService {
  constructor(
    @Inject(CatalogRepository) private readonly catalogRepo: CatalogRepository,
    @Inject(AuthService) private readonly auth: AuthService,
  ) {}

  listProducts(
    user: MerchantUser,
    storeId: string,
    query: { search?: string; status?: string; categoryId?: string; type?: string; page?: string; limit?: string },
  ) {
    this.auth.assertStoreAccess(user, storeId);
    const q = (query.search || '').trim().toLowerCase();
    const status = query.status || 'all';
    const categoryId = query.categoryId || 'all';
    const type = query.type || 'all';

    const filtered = this.catalogRepo.findProductsByStore(storeId, user.tenantId).filter((p) => {
      if (status !== 'all' && p.status !== status) return false;
      if (categoryId !== 'all' && p.categoryId !== categoryId) return false;
      if (type !== 'all' && p.type !== type) return false;
      if (q) {
        const hay = `${p.title} ${p.sku} ${p.barcode} ${p.tags.join(' ')} ${p.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const { items: products, page, limit, total, totalPages } = paginateItems(filtered, query.page, query.limit);
    const categories = this.catalogRepo.findCategoriesByStore(storeId, user.tenantId);
    return {
      products,
      categories,
      pagination: { page, limit, total, totalPages },
    };
  }

  async createProduct(user: MerchantUser, storeId: string, body: unknown) {
    this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_MANAGERS);
    const d = parseDto(productSchema, body, 'Invalid product fields.');
    const now = new Date().toISOString();
    const slug = `${slugify(d.title, 'product')}-${crypto.randomUUID().slice(0, 4)}`;
    const safeImages = d.images && d.images.length > 0 ? d.images.map(sanitizeUrl).filter(Boolean) : [GENERATED_IMAGES.ceramicVessel];

    const product = await this.catalogRepo.runTransaction((draft) => {
      const next: Product = {
        id: makeId(ID_PREFIXES.PRODUCT),
        storeId,
        tenantId: user.tenantId,
        title: d.title,
        slug,
        description: d.description,
        type: d.type,
        status: d.status,
        featured: d.featured,
        categoryId: d.categoryId || draft.categories.find((c) => c.storeId === storeId)?.id || '',
        tags: d.tags,
        sku: d.sku,
        barcode: d.barcode,
        price: d.price,
        compareAtPrice: d.compareAtPrice,
        costPrice: d.costPrice,
        stock: d.stock,
        reservedStock: 0,
        lowStockThreshold: d.lowStockThreshold,
        weightKg: d.weightKg,
        dimensionsCm: d.dimensionsCm,
        images: safeImages,
        videos: Array.isArray(d.videos) ? d.videos.map((v) => sanitizeUrl(v)).filter(Boolean) : undefined,
        videoUrl: d.videoUrl ? sanitizeUrl(d.videoUrl) : Array.isArray(d.videos) && d.videos[0] ? sanitizeUrl(d.videos[0]) : undefined,
        downloadUrl: d.downloadUrl ? sanitizeUrl(d.downloadUrl) : undefined,
        variants: Array.isArray(d.variants) ? d.variants : [],
        productOptions: Array.isArray(d.productOptions) ? d.productOptions : [],
        attributes: d.attributes ?? {},
        customFields: d.customFields ?? {},
        volumeTiers: d.volumeTiers ?? [],
        bundleItems: d.bundleItems ?? [],
        subscriptionInterval: d.subscriptionInterval,
        subscriptionDiscountPercent: d.subscriptionDiscountPercent,
        seoTitle: d.seoTitle || d.title,
        seoDescription: d.seoDescription || d.description.slice(0, 155),
        taxable: d.taxable,
        rating: 5.0,
        reviewCount: 0,
        translations: {},
        createdAt: now,
        updatedAt: now,
      };
      draft.products.unshift(next);
      const defaultWh = draft.warehouses.find((w) => w.storeId === storeId && w.isDefault) ?? draft.warehouses.find((w) => w.storeId === storeId);
      if (defaultWh) {
        draft.warehouseStocks.push({
          warehouseId: defaultWh.id,
          productId: next.id,
          onHand: next.stock,
          reserved: 0,
          incoming: 0,
          reorderPoint: next.lowStockThreshold,
        });
      }
      draft.auditLogs.unshift({
        id: makeId(ID_PREFIXES.AUDIT),
        tenantId: user.tenantId,
        storeId,
        actor: user.email,
        action: 'product.created',
        resource: next.sku,
        at: now,
      });
      return next;
    });

    return { product };
  }

  async updateProduct(user: MerchantUser, storeId: string, productId: string, body: unknown) {
    this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_MANAGERS);
    const valid = parseDto(productUpdateSchema, body, 'Invalid product update fields.');
    const updated = await this.catalogRepo.runTransaction((draft) => {
      const product = draft.products.find((p) => p.id === productId && p.storeId === storeId && p.tenantId === user.tenantId);
      if (!product) throw new BadRequestException('Product not found.');

      const allowed: (keyof Product)[] = [
        'title', 'description', 'type', 'status', 'featured', 'categoryId', 'tags',
        'sku', 'barcode', 'price', 'compareAtPrice', 'costPrice', 'stock',
        'lowStockThreshold', 'weightKg', 'dimensionsCm', 'seoTitle', 'seoDescription',
        'taxable', 'variants', 'productOptions', 'attributes', 'customFields', 'volumeTiers',
        'bundleItems', 'subscriptionInterval', 'subscriptionDiscountPercent', 'translations',
      ];
      for (const key of allowed) {
        const val = (valid as Record<string, unknown>)[key];
        if (val !== undefined) {
          (product as unknown as Record<string, unknown>)[key] = val;
        }
      }
      if (valid.videoUrl !== undefined) {
        product.videoUrl = valid.videoUrl ? sanitizeUrl(valid.videoUrl) : undefined;
      }
      if (valid.downloadUrl !== undefined) {
        product.downloadUrl = valid.downloadUrl ? sanitizeUrl(valid.downloadUrl) : undefined;
      }
      if (Array.isArray(valid.images)) {
        const cleaned = valid.images.map(sanitizeUrl).filter(Boolean);
        if (cleaned.length > 0) product.images = cleaned;
      }
      if (Array.isArray(valid.videos)) {
        const cleanedVideos = valid.videos.map(sanitizeUrl).filter(Boolean);
        product.videos = cleanedVideos;
        if (!product.videoUrl && cleanedVideos[0]) {
          product.videoUrl = cleanedVideos[0];
        }
      }
      product.updatedAt = new Date().toISOString();
      return product;
    });
    return { product: updated };
  }

  async duplicateProduct(user: MerchantUser, storeId: string, productId: string) {
    this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_MANAGERS);
    const copy = await this.catalogRepo.runTransaction((draft) => {
      const source = draft.products.find((p) => p.id === productId && p.storeId === storeId && p.tenantId === user.tenantId);
      if (!source) throw new BadRequestException('Product not found.');
      const suffix = crypto.randomUUID().slice(0, 4).toUpperCase();
      const now = new Date().toISOString();
      const cloned: Product = {
        ...structuredClone(source),
        id: makeId(ID_PREFIXES.PRODUCT),
        title: `${source.title} (Copy)`,
        slug: `${source.slug}-copy-${suffix.toLowerCase()}`,
        sku: `${source.sku}-${suffix}`,
        status: 'draft',
        createdAt: now,
        updatedAt: now,
      };
      draft.products.unshift(cloned);
      return cloned;
    });
    return { product: copy };
  }

  async deleteProduct(user: MerchantUser, storeId: string, productId: string) {
    this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_ADMINS);
    await this.catalogRepo.runTransaction((draft) => {
      const idx = draft.products.findIndex((p) => p.id === productId && p.storeId === storeId && p.tenantId === user.tenantId);
      if (idx === -1) throw new BadRequestException('Product not found.');
      draft.products.splice(idx, 1);
    });
    return { ok: true };
  }

  async bulkAction(user: MerchantUser, storeId: string, body: BulkProductActionDto) {
    this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_MANAGERS);
    const ids = new Set(body.ids ?? []);
    if (ids.size === 0) throw new BadRequestException('Select at least one product.');

    const updatedCount = await this.catalogRepo.runTransaction((draft) => {
      let count = 0;
      for (const p of draft.products) {
        if (p.storeId !== storeId || p.tenantId !== user.tenantId || !ids.has(p.id)) continue;
        if (body.action === 'activate') p.status = 'active';
        else if (body.action === 'draft') p.status = 'draft';
        else if (body.action === 'archive') p.status = 'archived';
        else if (body.action === 'price_adjust' && Number.isFinite(body.percent)) {
          p.price = Math.max(0, Math.round(p.price * (1 + body.percent! / 100) * 100) / 100);
        }
        p.updatedAt = new Date().toISOString();
        count++;
      }
      return count;
    });
    return { updatedCount };
  }

  async importCsv(user: MerchantUser, storeId: string, body: ImportCatalogCsvDto) {
    this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_MANAGERS);
    const lines = (body.csv || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (lines.length < 2) throw new BadRequestException('CSV must include a header row (title,sku,price,stock) and at least one product row.');

    const imported = await this.catalogRepo.runTransaction((draft) => {
      const created: Product[] = [];
      const defaultCat = draft.categories.find((c) => c.storeId === storeId)?.id || '';
      const now = new Date().toISOString();
      for (const row of lines.slice(1, COMMERCE_DEFAULTS.MAX_CSV_IMPORT_ROWS + 1)) {
        const [titleRaw, skuRaw, priceRaw, stockRaw, typeRaw] = row.split(',').map((s) => s.trim().replace(/^"|"$/g, ''));
        const title = sanitizeCsvCell(titleRaw || '').slice(0, 160);
        const sku = sanitizeCsvCell(skuRaw || '').slice(0, 60);
        if (!title || !sku) continue;
        const price = Math.max(0, Number(priceRaw) || 0);
        const stock = Math.max(0, Math.floor(Number(stockRaw) || 0));
        const safeType = VALID_PRODUCT_TYPE_SET.has(typeRaw) ? (typeRaw as Product['type']) : 'physical';
        const prod: Product = {
          id: makeId(ID_PREFIXES.PRODUCT),
          storeId,
          tenantId: user.tenantId,
          title,
          slug: `${slugify(title, 'product')}-${crypto.randomUUID().slice(0, 4)}`,
          description: `Imported via CSV catalog pipeline (${sku}).`,
          type: safeType,
          status: 'active',
          featured: false,
          categoryId: defaultCat,
          tags: ['csv-import'],
          sku,
          barcode: '',
          price,
          costPrice: Math.round(price * 0.45 * 100) / 100,
          stock,
          reservedStock: 0,
          lowStockThreshold: 5,
          weightKg: 1,
          dimensionsCm: '',
          images: [GENERATED_IMAGES.ceramicVessel],
          variants: [],
          attributes: {},
          customFields: {},
          volumeTiers: [],
          bundleItems: [],
          seoTitle: title,
          seoDescription: title,
          taxable: true,
          rating: 5,
          reviewCount: 0,
          translations: {},
          createdAt: now,
          updatedAt: now,
        };
        draft.products.unshift(prod);
        created.push(prod);
      }
      draft.backgroundJobs.unshift({
        id: makeId(ID_PREFIXES.JOB),
        tenantId: user.tenantId,
        queue: 'imports',
        status: 'completed',
        payloadSummary: `CSV imported ${created.length} products into ${storeId}`,
        attempts: 1,
        createdAt: now,
        completedAt: now,
      });
      return created;
    });
    return { importedCount: imported.length, products: imported };
  }

  async createCategory(user: MerchantUser, storeId: string, body: UpsertCategoryDto) {
    this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_MANAGERS);
    const name = (body.name || '').trim();
    if (name.length < 2) throw new BadRequestException('Category name is required.');
    const category = await this.catalogRepo.runTransaction((draft) => {
      const next: Category = {
        id: makeId(ID_PREFIXES.CATEGORY),
        storeId,
        tenantId: user.tenantId,
        name,
        slug: slugify(name, 'category'),
        parentId: body.parentId ?? null,
        description: body.description || '',
        sortOrder: draft.categories.filter((c) => c.storeId === storeId).length + 1,
      };
      draft.categories.push(next);
      return next;
    });
    return { category };
  }

  async updateCategory(user: MerchantUser, storeId: string, categoryId: string, body: UpsertCategoryDto) {
    this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_MANAGERS);
    const category = await this.catalogRepo.runTransaction((draft) => {
      const cat = draft.categories.find((c) => c.id === categoryId && c.storeId === storeId && c.tenantId === user.tenantId);
      if (!cat) throw new BadRequestException('Category not found.');
      if (body.name?.trim()) {
        cat.name = body.name.trim();
        cat.slug = slugify(cat.name, 'category');
      }
      if (body.description !== undefined) cat.description = body.description;
      if (body.parentId !== undefined) cat.parentId = body.parentId;
      return cat;
    });
    return { category };
  }

  async deleteCategory(user: MerchantUser, storeId: string, categoryId: string) {
    this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_ADMINS);
    await this.catalogRepo.runTransaction((draft) => {
      const idx = draft.categories.findIndex((c) => c.id === categoryId && c.storeId === storeId && c.tenantId === user.tenantId);
      if (idx === -1) throw new BadRequestException('Category not found.');
      draft.categories.splice(idx, 1);
      for (const p of draft.products) {
        if (p.storeId === storeId && p.categoryId === categoryId) p.categoryId = '';
      }
    });
    return { ok: true };
  }
}
