import { z } from 'zod';

const attributeValidationSchema = z.object({
  required: z.boolean().optional(),
  min: z.coerce.number().optional(),
  max: z.coerce.number().optional(),
  pattern: z.string().max(200).optional(),
  patternMessage: z.string().max(200).optional(),
});

export const attributeGroupSchema = z.object({
  id: z.string().min(1).max(64),
  label: z.string().min(1).max(80),
  description: z.string().max(200).optional(),
  enabled: z.boolean().default(true),
  sortOrder: z.coerce.number().int().default(0),
});

export const attributeFieldSchema = z.object({
  key: z.string().min(1).max(64).regex(/^[a-z0-9_]+$/i, 'Attribute key must be alphanumeric/underscore.'),
  label: z.string().min(1).max(80),
  groupId: z.string().min(1).max(64),
  type: z.enum(['text', 'number', 'select', 'multiselect', 'boolean', 'date', 'dimensions', 'range', 'compatibility', 'rich_text']),
  enabled: z.boolean().default(true),
  placeholder: z.string().max(120).optional(),
  helpText: z.string().max(200).optional(),
  unit: z.string().max(24).optional(),
  options: z.array(z.string().max(80)).max(100).optional(),
  validation: attributeValidationSchema.optional(),
  filterable: z.boolean().optional(),
  sortable: z.boolean().optional(),
  searchable: z.boolean().optional(),
  showOnCard: z.boolean().optional(),
  showOnPdp: z.boolean().optional(),
  showInPos: z.boolean().optional(),
  sortOrder: z.coerce.number().int().default(0),
});

export const searchFacetSchema = z.object({
  key: z.string().min(1).max(64),
  label: z.string().min(1).max(80),
  type: z.enum(['checkbox', 'swatch', 'range', 'compatibility', 'boolean']),
  attributeKey: z.string().min(1).max(64),
  enabled: z.boolean().default(true),
  sortOrder: z.coerce.number().int().default(0),
});

export const sortOptionSchema = z.object({
  id: z.string().min(1).max(64),
  label: z.string().min(1).max(80),
  field: z.string().min(1).max(80),
  direction: z.enum(['asc', 'desc']),
  enabled: z.boolean().default(true),
});

export const createCustomBlueprintSchema = z.object({
  name: z.string().min(2).max(80),
  tagline: z.string().max(160).optional(),
  description: z.string().max(400).optional(),
  icon: z.string().max(40).optional(),
  baseBlueprintId: z.string().max(64).optional(),
  attributeGroups: z.array(attributeGroupSchema).optional(),
  attributeDefinitions: z.array(attributeFieldSchema).optional(),
  searchFacets: z.array(searchFacetSchema).optional(),
});

export const updateStoreIndustryConfigSchema = z.object({
  industryId: z.string().max(64).optional(),
  industryName: z.string().min(2).max(80).optional(),
  attributeGroups: z.array(attributeGroupSchema).optional(),
  attributeDefinitions: z.array(attributeFieldSchema).optional(),
  variantPresets: z.array(z.any()).optional(),
  searchFacets: z.array(searchFacetSchema).optional(),
  sortOptions: z.array(sortOptionSchema).optional(),
  inventoryProfile: z.record(z.string(), z.any()).optional(),
  posProfile: z.record(z.string(), z.any()).optional(),
  storefrontProfile: z.record(z.string(), z.any()).optional(),
  applyBlueprintDefaults: z.boolean().optional(),
});

export type CreateCustomBlueprintDto = z.infer<typeof createCustomBlueprintSchema>;
export type UpdateStoreIndustryConfigDto = z.infer<typeof updateStoreIndustryConfigSchema>;
