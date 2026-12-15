import { z } from 'zod';
import { LOGISTICS_DEFAULTS } from '../../../shared/constants';

export interface ConnectorEnvStatusItem {
  key: string;
  description: string;
  requiredForLive: boolean;
  configured: boolean;
}

export interface LiveDispatchResult {
  ok: boolean;
  statusCode: number;
  durationMs: number;
  body?: unknown;
  error?: string;
}

export const UpdateConnectorSchema = z.object({
  enabled: z.boolean().optional(),
  mode: z.enum(['sandbox', 'live']).optional(),
  fulfillmentModel: z.string().trim().min(1).max(80).optional(),
  pickupPincode: z.string().trim().regex(/^[A-Za-z0-9\-\s]{4,12}$/, 'Invalid pickup pincode').optional(),
  warehouseId: z.string().trim().min(1).max(64).optional(),
  sellerAccountId: z.string().trim().min(1).max(80).optional(),
  priceMarkupPercent: z.number().min(-50).max(200).optional(),
  inventoryBuffer: z.number().int().min(0).max(1000).optional(),
  autoSyncInventory: z.boolean().optional(),
  autoImportOrders: z.boolean().optional(),
  codEnabled: z.boolean().optional(),
  reversePickupEnabled: z.boolean().optional(),
  defaultServiceType: z.enum(['surface', 'air', 'express', 'hyperlocal', 'international']).optional(),
});

export type UpdateConnectorDto = z.infer<typeof UpdateConnectorSchema>;

export const MappingSchema = z.object({
  productId: z.string().trim().min(1),
  externalListingId: z.string().trim().min(2).max(64),
  externalCategoryCode: z.string().trim().min(1).max(80).optional(),
  channelPrice: z.number().positive().optional(),
  allocatedStock: z.number().int().min(0).max(100000).optional(),
});

export type ConnectorMappingDto = z.infer<typeof MappingSchema>;

export const RateQuoteSchema = z.object({
  originPincode: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9\-\s]{4,12}$/, 'Invalid origin pincode')
    .default(LOGISTICS_DEFAULTS.ORIGIN_PINCODE),
  destinationPincode: z.string().trim().regex(/^[A-Za-z0-9\-\s]{4,12}$/, 'Invalid destination pincode'),
  destinationCountry: z.string().trim().min(2).max(4).default(LOGISTICS_DEFAULTS.COUNTRY_IN),
  deadWeightKg: z.number().min(0.1).max(500).default(0.5),
  lengthCm: z.number().min(1).max(300).default(20),
  breadthCm: z.number().min(1).max(300).default(15),
  heightCm: z.number().min(1).max(300).default(10),
  paymentMode: z.enum(['prepaid', 'cod']).default('prepaid'),
  declaredValue: z.number().min(0).max(10000000).default(2500),
  onlyEnabled: z.boolean().optional(),
});

export type RateQuoteDto = z.infer<typeof RateQuoteSchema>;

export const BookShipmentSchema = z.object({
  orderId: z.string().trim().min(1),
  provider: z.string().trim().min(1),
  courierPartnerName: z.string().trim().max(120).optional(),
  direction: z.enum(['forward', 'reverse_qc']).default('forward'),
  serviceType: z.enum(['surface', 'air', 'express', 'hyperlocal', 'international']).default('surface'),
  originPincode: z.string().trim().regex(/^[A-Za-z0-9\-\s]{4,12}$/).optional(),
  destinationPincode: z.string().trim().regex(/^[A-Za-z0-9\-\s]{4,12}$/).optional(),
  destinationCountry: z.string().trim().min(2).max(4).optional(),
  deadWeightKg: z.number().min(0.1).max(500).default(LOGISTICS_DEFAULTS.DEFAULT_WEIGHT_KG),
  lengthCm: z.number().min(1).max(300).default(LOGISTICS_DEFAULTS.DEFAULT_DIMS_CM.length),
  breadthCm: z.number().min(1).max(300).default(LOGISTICS_DEFAULTS.DEFAULT_DIMS_CM.breadth),
  heightCm: z.number().min(1).max(300).default(LOGISTICS_DEFAULTS.DEFAULT_DIMS_CM.height),
  paymentMode: z.enum(['prepaid', 'cod']).optional(),
  customsHsCode: z.string().trim().max(20).optional(),
});

export type BookShipmentDto = z.infer<typeof BookShipmentSchema>;

export const NdrActionSchema = z.object({
  action: z.enum(['trigger_ndr', 'reattempt', 'update_address', 'initiate_rto']),
  reason: z.string().trim().max(160).optional(),
  updatedPhone: z.string().trim().max(24).optional(),
  updatedAddress: z.string().trim().max(240).optional(),
});

export type NdrActionDto = z.infer<typeof NdrActionSchema>;

export const PullOrdersSchema = z.object({
  externalOrderId: z.string().trim().min(2).max(64).optional(),
  buyerName: z.string().trim().min(1).max(120).optional(),
  buyerEmail: z.string().trim().email().max(160).optional(),
  quantity: z.number().int().min(1).max(10).optional(),
});

export type PullOrdersDto = z.infer<typeof PullOrdersSchema>;

export const SchedulePickupSchema = z.object({
  pickupDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'pickupDate must be YYYY-MM-DD').optional(),
  pickupSlot: z.string().trim().min(3).max(60).optional(),
});

export type SchedulePickupDto = z.infer<typeof SchedulePickupSchema>;

export const ManifestSchema = z.object({
  provider: z.string().trim().min(1).max(40),
  shipmentIds: z.array(z.string().trim().min(1).max(64)).max(200).optional(),
});

export type CreateManifestDto = z.infer<typeof ManifestSchema>;

export const SettleCodSchema = z.object({
  utrReference: z
    .string()
    .trim()
    .min(4)
    .max(40)
    .regex(/^[A-Za-z0-9\-_]+$/, 'Invalid UTR reference')
    .optional(),
});

export type SettleCodDto = z.infer<typeof SettleCodSchema>;

export const SimulateWebhookSchema = z.object({
  provider: z.string().trim().min(1).max(40),
  eventType: z
    .string()
    .trim()
    .min(2)
    .max(80)
    .regex(/^[a-zA-Z0-9._-]+$/, 'Invalid eventType')
    .optional(),
  awbNumber: z.string().trim().min(4).max(64).optional(),
});

export type SimulateWebhookDto = z.infer<typeof SimulateWebhookSchema>;
