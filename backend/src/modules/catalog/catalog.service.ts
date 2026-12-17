import { BadRequestException, Inject, Injectable, Optional } from '@nestjs/common';
import crypto from 'node:crypto';
import { sanitizeUrl } from '../../../../shared/commerce-engine';
import { ID_PREFIXES, RBAC_ROLES } from '../../../../shared/constants';
import { validateProductAttributesAgainstConfig } from '../../../../shared/industry-blueprints';
import type { Category, MerchantUser, Product, ProductCompatibilityRecord } from '../../../../shared/types';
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
import { IndustryRepository } from '../industry/industry.repository';
import { CatalogRepository } from './catalog.repository';

@Injectable()
export class CatalogService {
  constructor(
    @Inject(CatalogRepository) private readonly catalogRepo: CatalogRepository,
    @Inject(AuthService) private readonly auth: AuthService,
    @Optional() @Inject(IndustryRepository) private readonly industryRepo?: IndustryRepository,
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
        const attrText = Object.values(p.attributes ?? {}).join(' ');
        const customText = Object.values(p.customFields ?? {}).join(' ');
        const compatText = (p.compatibility ?? []).map((c) => `${c.make} ${c.model} ${c.trim ?? ''}`).join(' ');
        const hay = `${p.title} ${p.sku} ${p.barcode} ${p.tags.join(' ')} ${p.description} ${attrText} ${customText} ${compatText}`.toLowerCase();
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
    const store = this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_MANAGERS);
    const d = parseDto(productSchema, body, 'Invalid product fields.');
    const industryConfig = this.industryRepo?.resolveOrBuildStoreConfig(store);
    const attrCheck = validateProductAttributesAgainstConfig(d.attributes, industryConfig, {
      strictRequired: d.status === 'active' && Object.keys(d.attributes ?? {}).length > 0,
    });
    if (!attrCheck.valid) {
      throw new BadRequestException(attrCheck.errors.join(' '));
    }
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
        lowStockThreshold: d.lowStockThreshold ?? industryConfig?.inventoryProfile.lowStockDefaultThreshold ?? 5,
        weightKg: d.weightKg,
        dimensionsCm: d.dimensionsCm,
        images: safeImages,
        videos: Array.isArray(d.videos) ? d.videos.map((v) => sanitizeUrl(v)).filter(Boolean) : undefined,
        videoUrl: d.videoUrl ? sanitizeUrl(d.videoUrl) : Array.isArray(d.videos) && d.videos[0] ? sanitizeUrl(d.videos[0]) : undefined,
        downloadUrl: d.downloadUrl ? sanitizeUrl(d.downloadUrl) : undefined,
        variants: Array.isArray(d.variants) ? d.variants : [],
        productOptions: Array.isArray(d.productOptions) ? d.productOptions : [],
        attributes: attrCheck.normalized,
        customFields: d.customFields ?? {},
        compatibility: Array.isArray(d.compatibility) ? d.compatibility : undefined,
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
      if (Array.isArray(d.compatibility) && d.compatibility.length > 0) {
        draft.productCompatibility = draft.productCompatibility ?? [];
        for (const c of d.compatibility) {
          draft.productCompatibility.push({
            id: makeId(ID_PREFIXES.COMPATIBILITY),
            storeId,
            tenantId: user.tenantId,
            productId: next.id,
            dimensionType: c.dimensionType ?? 'vehicle',
            make: c.make,
            model: c.model,
            yearFrom: c.yearFrom,
            yearTo: c.yearTo,
            trim: c.trim,
            notes: c.notes,
          });
        }
      }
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
    const store = this.auth.assertStoreAccess(user, storeId, RBAC_ROLES.STORE_MANAGERS);
    const valid = parseDto(productUpdateSchema, body, 'Invalid product update fields.');
    const industryConfig = this.industryRepo?.resolveOrBuildStoreConfig(store);
    if (valid.attributes) {
      const attrCheck = validateProductAttributesAgainstConfig(valid.attributes, industryConfig, { strictRequired: false });
      if (!attrCheck.valid) {
        throw new BadRequestException(attrCheck.errors.join(' '));
      }
      valid.attributes = attrCheck.normalized;
    }
    const updated = await this.catalogRepo.runTransaction((draft) => {
      const product = draft.products.find((p) => p.id === productId && p.storeId === storeId && p.tenantId === user.tenantId);
      if (!product) throw new BadRequestException('Product not found.');

      const allowed: (keyof Product)[] = [
        'title', 'description', 'type', 'status', 'featured', 'categoryId', 'tags',
        'sku', 'barcode', 'price', 'compareAtPrice', 'costPrice', 'stock',
        'lowStockThreshold', 'weightKg', 'dimensionsCm', 'seoTitle', 'seoDescription',
        'taxable', 'variants', 'productOptions', 'attributes', 'customFields', 'compatibility', 'volumeTiers',
        'bundleItems', 'subscriptionInterval', 'subscriptionDiscountPercent', 'translations',
      ];
      for (const key of allowed) {
        const val = (valid as Record<string, unknown>)[key];
        if (val !== undefined) {
          (product as unknown as Record<string, unknown>)[key] = val;
        }
      }
      if (Array.isArray(valid.compatibility)) {
        draft.productCompatibility = (draft.productCompatibility ?? []).filter((c) => c.productId !== product.id);
        for (const c of valid.compatibility) {
          const rec: ProductCompatibilityRecord = {
            id: makeId(ID_PREFIXES.COMPATIBILITY),
            storeId,
            tenantId: user.tenantId,
            productId: product.id,
            dimensionType: c.dimensionType ?? 'vehicle',
            make: c.make,
            model: c.model,
            yearFrom: c.yearFrom,
            yearTo: c.yearTo,
            trim: c.trim,
            notes: c.notes,
          };
          draft.productCompatibility.push(rec);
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
      const headers = lines[0].split(',').map((h) => h.trim().replace(/^"|"$/g, '').toLowerCase());
      const idxOf = (name: string) => headers.indexOf(name);
      const titleIdx = idxOf('title') >= 0 ? idxOf('title') : 0;
      const skuIdx = idxOf('sku') >= 0 ? idxOf('sku') : 1;
      const priceIdx = idxOf('price') >= 0 ? idxOf('price') : 2;
      const stockIdx = idxOf('stock') >= 0 ? idxOf('stock') : 3;
      const typeIdx = idxOf('type') >= 0 ? idxOf('type') : 4;
      const reservedCols = new Set(['title', 'sku', 'price', 'stock', 'type', 'barcode', 'description']);

      for (const row of lines.slice(1, COMMERCE_DEFAULTS.MAX_CSV_IMPORT_ROWS + 1)) {
        const cols = row.split(',').map((s) => s.trim().replace(/^"|"$/g, ''));
        const title = sanitizeCsvCell(cols[titleIdx] || '').slice(0, 160);
        const sku = sanitizeCsvCell(cols[skuIdx] || '').slice(0, 60);
        if (!title || !sku) continue;
        const price = Math.max(0, Number(cols[priceIdx]) || 0);
        const stock = Math.max(0, Math.floor(Number(cols[stockIdx]) || 0));
        const typeRaw = cols[typeIdx] || '';
        const safeType = VALID_PRODUCT_TYPE_SET.has(typeRaw) ? (typeRaw as Product['type']) : 'physical';
        const attributes: Record<string, string> = {};
        headers.forEach((hdr, i) => {
          const val = sanitizeCsvCell(cols[i] || '').trim();
          if (!val || reservedCols.has(hdr)) return;
          const attrKey = hdr.startsWith('attr:') ? hdr.slice(5) : hdr;
          if (attrKey) attributes[attrKey] = val;
        });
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
          attributes,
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
