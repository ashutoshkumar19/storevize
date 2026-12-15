import {
  Activity,
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  BookOpen,
  Calculator,
  CheckCircle2,
  ClipboardList,
  Copy,
  Download,
  ExternalLink,
  IndianRupee,
  Link2,
  Package,
  Printer,
  RefreshCw,
  Search,
  Settings2,
  ShieldCheck,
  Store as StoreIcon,
  Truck,
  Webhook,
  XCircle,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { EmptyState, Modal, SectionHeader, StatTile, StatusText } from '../../components/ui/Primitives';
import { VaultSecretEditor } from '../../components/ui/VaultSecretEditor';
import { apiRequest } from '../../lib/api';
import { formatMoney } from '../../../../shared/commerce-engine';
import { APP_IDENTITY, LOGISTICS_DEFAULTS } from '../../../../shared/constants';
import type {
  CarrierRateQuote,
  ConnectorDefinition,
  MarketplaceSettlementLedger,
} from '../../../../shared/connector-catalog';
import type {
  CodRemittanceRecord,
  ConnectorConfigRecord,
  ConnectorProviderId,
  ConnectorSyncLog,
  LogisticsManifestRecord,
  LogisticsProviderId,
  LogisticsShipmentRecord,
  MarketplaceListingMapping,
  MarketplaceProviderId,
  Product,
  Store,
  Warehouse,
} from '../../../../shared/types';
import { useAppStore } from '../../store/useAppStore';

interface EnvVarStatus {
  key: string;
  description: string;
  requiredForLive: boolean;
  configured: boolean;
}

interface EnrichedConnector extends ConnectorConfigRecord {
  meta: ConnectorDefinition;
  envStatus: EnvVarStatus[];
  credentialsConfigured: boolean;
  circuitBreaker: { state: 'closed' | 'open'; failures: number; retryAfterSec?: number };
  webhookUrlPath: string;
}

interface ShippableOrderSummary {
  id: string;
  orderNumber: string;
  customerName: string;
  status: string;
  fulfillmentStatus: string;
  paymentProvider: string;
  total: number;
  currency: string;
  shippingAddress: {
    line1: string;
    city: string;
    region: string;
    postalCode: string;
    country: string;
  };
  trackingNumber?: string;
  carrier?: string;
}

interface ConnectorsDashboardPayload {
  vaultEnabled?: boolean;
  connectors: EnrichedConnector[];
  summary: {
    totalConnectors: number;
    marketplaceCount: number;
    logisticsCount: number;
    activeConnectors: number;
  };
  listings: MarketplaceListingMapping[];
  shipments: LogisticsShipmentRecord[];
  manifests: LogisticsManifestRecord[];
  codRemittances: CodRemittanceRecord[];
  syncLogs: ConnectorSyncLog[];
  settlements: MarketplaceSettlementLedger[];
  warehouses: Warehouse[];
  shippableOrders: ShippableOrderSummary[];
}

type HubTab = 'marketplaces' | 'logistics' | 'rates' | 'shipments' | 'ndr_cod' | 'webhooks';

function shipmentStatusTone(status: LogisticsShipmentRecord['status']): 'success' | 'warning' | 'danger' | 'info' | 'neutral' {
  if (status === 'delivered') return 'success';
  if (status === 'cancelled' || status === 'rto_initiated' || status === 'rto_delivered') return 'danger';
  if (status === 'ndr_pending') return 'warning';
  if (status === 'in_transit' || status === 'out_for_delivery' || status === 'picked_up') return 'info';
  return 'neutral';
}

export function ConnectorsHubSection({ store }: { store: Store }) {
  const { pushToast } = useAppStore();
  const [data, setData] = useState<ConnectorsDashboardPayload | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [tab, setTab] = useState<HubTab>('marketplaces');

  // Marketplace filters
  const [mpSearch, setMpSearch] = useState('');
  const [mpRegion, setMpRegion] = useState<'all' | 'India' | 'Global'>('all');

  // Logistics filters
  const [logFilter, setLogFilter] = useState<'all' | 'aggregator' | 'domestic' | 'international'>('all');

  // Modals
  const [guideConnector, setGuideConnector] = useState<EnrichedConnector | null>(null);
  const [configConnector, setConfigConnector] = useState<EnrichedConnector | null>(null);
  const [mappingProvider, setMappingProvider] = useState<MarketplaceProviderId | null>(null);
  const [labelShipment, setLabelShipment] = useState<LogisticsShipmentRecord | null>(null);
  const [trackShipment, setTrackShipment] = useState<LogisticsShipmentRecord | null>(null);
  const [ndrModalShipment, setNdrModalShipment] = useState<LogisticsShipmentRecord | null>(null);

  // Configure form state
  const [cfgFulfillment, setCfgFulfillment] = useState('');
  const [cfgMarkup, setCfgMarkup] = useState('0');
  const [cfgBuffer, setCfgBuffer] = useState(String(LOGISTICS_DEFAULTS.DEFAULT_INVENTORY_BUFFER));
  const [cfgPickupPin, setCfgPickupPin] = useState<string>(LOGISTICS_DEFAULTS.ORIGIN_PINCODE);
  const [cfgSellerId, setCfgSellerId] = useState('');
  const [cfgAutoSync, setCfgAutoSync] = useState(true);
  const [cfgAutoImport, setCfgAutoImport] = useState(true);
  const [cfgCod, setCfgCod] = useState(true);
  const [cfgReverse, setCfgReverse] = useState(true);
  const [cfgServiceType, setCfgServiceType] = useState<ConnectorConfigRecord['defaultServiceType']>('surface');

  // SKU Mapping form state
  const [mapProductId, setMapProductId] = useState('');
  const [mapExternalId, setMapExternalId] = useState('');
  const [mapCategoryCode, setMapCategoryCode] = useState('');
  const [mapChannelPrice, setMapChannelPrice] = useState('');
  const [mapStock, setMapStock] = useState('');

  // Rate calculator & AWB booking state
  const [rateOrderId, setRateOrderId] = useState('');
  const [originPincode, setOriginPincode] = useState<string>(LOGISTICS_DEFAULTS.ORIGIN_PINCODE);
  const [destPincode, setDestPincode] = useState<string>(LOGISTICS_DEFAULTS.DESTINATION_PINCODE);
  const [destCountry, setDestCountry] = useState<string>(LOGISTICS_DEFAULTS.COUNTRY_IN);
  const [deadWeightKg, setDeadWeightKg] = useState(String(LOGISTICS_DEFAULTS.DEFAULT_WEIGHT_KG));
  const [lengthCm, setLengthCm] = useState(String(LOGISTICS_DEFAULTS.DEFAULT_DIMS_CM.length));
  const [breadthCm, setBreadthCm] = useState(String(LOGISTICS_DEFAULTS.DEFAULT_DIMS_CM.breadth));
  const [heightCm, setHeightCm] = useState(String(LOGISTICS_DEFAULTS.DEFAULT_DIMS_CM.height));
  const [paymentMode, setPaymentMode] = useState<'prepaid' | 'cod'>('prepaid');
  const [shipDirection, setShipDirection] = useState<'forward' | 'reverse_qc'>('forward');
  const [customsHsCode, setCustomsHsCode] = useState<string>(LOGISTICS_DEFAULTS.DEFAULT_HSN_CODE);
  const [quotes, setQuotes] = useState<CarrierRateQuote[]>([]);
  const [volumetricWeightKg, setVolumetricWeightKg] = useState<number | null>(null);

  // Manifest form state
  const [manifestProvider, setManifestProvider] = useState<LogisticsProviderId>('shiprocket');

  // NDR update address form
  const [ndrPhone, setNdrPhone] = useState('+91-9876500123');
  const [ndrAddress, setNdrAddress] = useState('');

  // Webhook simulator state
  const [simProvider, setSimProvider] = useState<ConnectorProviderId>('delhivery');
  const [simEvent, setSimEvent] = useState('shipment.in_transit');
  const [lastWebhookResult, setLastWebhookResult] = useState<{
    endpoint: string;
    signaturePreview: string;
    verified: boolean;
    eventId: string;
  } | null>(null);

  const load = useCallback(async () => {
    try {
      const [dashboard, cat] = await Promise.all([
        apiRequest<ConnectorsDashboardPayload>(`/stores/${store.id}/connectors`),
        apiRequest<{ products: Product[] }>(`/stores/${store.id}/catalog/products`),
      ]);
      setData(dashboard);
      setProducts(cat.products || []);
      if (!rateOrderId && dashboard.shippableOrders.length > 0) {
        const first = dashboard.shippableOrders[0];
        setRateOrderId(first.id);
        if (first.shippingAddress.postalCode) setDestPincode(first.shippingAddress.postalCode);
        if (first.shippingAddress.country) setDestCountry(first.shippingAddress.country);
      }
      if (!mapProductId && (cat.products || []).length > 0) {
        setMapProductId(cat.products[0].id);
      }
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to load connectors.');
    } finally {
      setLoading(false);
    }
  }, [store.id, pushToast, rateOrderId, mapProductId]);

  useEffect(() => {
    void load();
  }, [load]);

  const marketplaces = useMemo(
    () => (data?.connectors || []).filter((c) => c.kind === 'marketplace'),
    [data],
  );
  const logistics = useMemo(
    () => (data?.connectors || []).filter((c) => c.kind !== 'marketplace'),
    [data],
  );

  const filteredMarketplaces = useMemo(() => {
    const q = mpSearch.trim().toLowerCase();
    return marketplaces.filter((c) => {
      if (mpRegion !== 'all' && c.meta.region !== mpRegion) return false;
      if (!q) return true;
      return (
        c.meta.name.toLowerCase().includes(q) ||
        c.meta.protocol.toLowerCase().includes(q) ||
        c.meta.capabilities.some((cap) => cap.toLowerCase().includes(q))
      );
    });
  }, [marketplaces, mpSearch, mpRegion]);

  const filteredLogistics = useMemo(() => {
    return logistics.filter((c) => {
      if (logFilter === 'all') return true;
      if (logFilter === 'aggregator') return c.kind === 'logistics_aggregator';
      if (logFilter === 'domestic') return c.meta.region === 'India';
      if (logFilter === 'international') return c.meta.supportsInternational;
      return true;
    });
  }, [logistics, logFilter]);

  const openConfigModal = (c: EnrichedConnector) => {
    setConfigConnector(c);
    setCfgFulfillment(c.fulfillmentModel || c.meta.fulfillmentModels[0] || '');
    setCfgMarkup(String(c.priceMarkupPercent ?? 0));
    setCfgBuffer(String(c.inventoryBuffer ?? LOGISTICS_DEFAULTS.DEFAULT_INVENTORY_BUFFER));
    setCfgPickupPin(c.pickupPincode || LOGISTICS_DEFAULTS.ORIGIN_PINCODE);
    setCfgSellerId(c.sellerAccountId || '');
    setCfgAutoSync(Boolean(c.autoSyncInventory));
    setCfgAutoImport(Boolean(c.autoImportOrders));
    setCfgCod(Boolean(c.codEnabled));
    setCfgReverse(Boolean(c.reversePickupEnabled));
    setCfgServiceType(c.defaultServiceType || 'surface');
  };

  const handleToggleEnabled = async (c: EnrichedConnector) => {
    setBusyKey(`toggle:${c.provider}`);
    try {
      await apiRequest(`/stores/${store.id}/connectors/${c.provider}`, {
        method: 'PATCH',
        body: JSON.stringify({ enabled: !c.enabled }),
      });
      pushToast('success', `${c.meta.shortName} ${!c.enabled ? 'enabled' : 'paused'}.`);
      await load();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to update connector.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleModeChange = async (c: EnrichedConnector, mode: 'sandbox' | 'live') => {
    if (c.mode === mode) return;
    setBusyKey(`mode:${c.provider}`);
    try {
      await apiRequest(`/stores/${store.id}/connectors/${c.provider}`, {
        method: 'PATCH',
        body: JSON.stringify({ mode }),
      });
      pushToast('success', `${c.meta.shortName} switched to ${mode.toUpperCase()} mode.`);
      await load();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to switch connector mode.');
      if (mode === 'live') setGuideConnector(c);
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!configConnector) return;
    setBusyKey(`cfg:${configConnector.provider}`);
    try {
      await apiRequest(`/stores/${store.id}/connectors/${configConnector.provider}`, {
        method: 'PATCH',
        body: JSON.stringify({
          fulfillmentModel: cfgFulfillment || undefined,
          priceMarkupPercent: Number(cfgMarkup) || 0,
          inventoryBuffer: Math.max(0, parseInt(cfgBuffer, 10) || 0),
          pickupPincode: cfgPickupPin.trim() || undefined,
          sellerAccountId: cfgSellerId.trim() || undefined,
          autoSyncInventory: cfgAutoSync,
          autoImportOrders: cfgAutoImport,
          codEnabled: cfgCod,
          reversePickupEnabled: cfgReverse,
          defaultServiceType: cfgServiceType,
        }),
      });
      pushToast('success', `${configConnector.meta.shortName} settings saved.`);
      setConfigConnector(null);
      await load();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleHealthCheck = async (c: EnrichedConnector) => {
    setBusyKey(`health:${c.provider}`);
    try {
      const res = await apiRequest<{ ok: boolean; latencyMs: number; detail: string }>(
        `/stores/${store.id}/connectors/${c.provider}/health`,
        { method: 'POST' },
      );
      pushToast(res.ok ? 'success' : 'error', `${c.meta.shortName}: ${res.detail} (${res.latencyMs}ms)`);
      await load();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Health check failed.');
    } finally {
      setBusyKey(null);
    }
  };

  const handlePushCatalog = async (c: EnrichedConnector) => {
    setBusyKey(`push:${c.provider}`);
    try {
      const res = await apiRequest<{ pushed: number }>(`/stores/${store.id}/connectors/marketplaces/${c.provider}/push-catalog`, {
        method: 'POST',
      });
      pushToast('success', `Pushed ${res.pushed} active SKUs to ${c.meta.shortName}.`);
      await load();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Catalog push failed.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleSyncInventory = async (c: EnrichedConnector) => {
    setBusyKey(`inv:${c.provider}`);
    try {
      const res = await apiRequest<{ updated: number }>(`/stores/${store.id}/connectors/marketplaces/${c.provider}/sync-inventory`, {
        method: 'POST',
      });
      pushToast('success', `Synced real-time ATP stock for ${res.updated} ${c.meta.shortName} listings.`);
      await load();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Inventory sync failed.');
    } finally {
      setBusyKey(null);
    }
  };

  const handlePullOrders = async (c: EnrichedConnector) => {
    setBusyKey(`pull:${c.provider}`);
    try {
      const res = await apiRequest<{
        kind: 'order' | 'b2b_lead';
        order?: { orderNumber: string };
        quote?: { quoteNumber: string };
      }>(`/stores/${store.id}/connectors/marketplaces/${c.provider}/pull-orders`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      if (res.kind === 'b2b_lead' && res.quote) {
        pushToast('success', `Pulled IndiaMART B2B BuyLead ${res.quote.quoteNumber} into B2B Quotes.`);
      } else if (res.order) {
        pushToast('success', `Pulled ${c.meta.shortName} order ${res.order.orderNumber} with atomic stock deduction.`);
      }
      await load();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Order pull failed.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleDownloadFeed = async (c: EnrichedConnector) => {
    setBusyKey(`feed:${c.provider}`);
    try {
      const res = await apiRequest<{ filename: string; rowCount: number; csv: string }>(
        `/stores/${store.id}/connectors/marketplaces/${c.provider}/feed`,
      );
      const blob = new Blob([res.csv], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = res.filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      pushToast('success', `Exported ${res.rowCount} SKUs as ${res.filename}.`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Feed export failed.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveMapping = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mappingProvider || !mapProductId || !mapExternalId.trim()) return;
    setBusyKey('save_map');
    try {
      await apiRequest(`/stores/${store.id}/connectors/marketplaces/${mappingProvider}/mappings`, {
        method: 'PUT',
        body: JSON.stringify({
          productId: mapProductId,
          externalListingId: mapExternalId.trim(),
          externalCategoryCode: mapCategoryCode.trim() || undefined,
          channelPrice: mapChannelPrice ? Number(mapChannelPrice) : undefined,
          allocatedStock: mapStock ? parseInt(mapStock, 10) : undefined,
        }),
      });
      pushToast('success', `Saved SKU mapping ${mapExternalId.trim()} on ${mappingProvider}.`);
      setMapExternalId('');
      setMapCategoryCode('');
      setMapChannelPrice('');
      setMapStock('');
      await load();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to save mapping.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleCompareRates = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setBusyKey('rates');
    try {
      const selectedOrder = data?.shippableOrders.find((o) => o.id === rateOrderId);
      const res = await apiRequest<{ volumetricWeightKg: number; quotes: CarrierRateQuote[] }>(
        `/stores/${store.id}/connectors/logistics/rates`,
        {
          method: 'POST',
          body: JSON.stringify({
            originPincode: originPincode.trim(),
            destinationPincode: destPincode.trim(),
            destinationCountry: destCountry.trim().toUpperCase(),
            deadWeightKg: Number(deadWeightKg) || 0.5,
            lengthCm: Number(lengthCm) || 20,
            breadthCm: Number(breadthCm) || 15,
            heightCm: Number(heightCm) || 10,
            paymentMode,
            declaredValue: selectedOrder?.total ?? 2500,
          }),
        },
      );
      setQuotes(res.quotes);
      setVolumetricWeightKg(res.volumetricWeightKg);
      const serviceableCount = res.quotes.filter((q) => q.serviceable).length;
      pushToast('info', `Compared ${res.quotes.length} carriers (${serviceableCount} serviceable).`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Rate comparison failed.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleBookAwb = async (quote: CarrierRateQuote) => {
    if (!rateOrderId) {
      pushToast('error', 'Select an order before booking an AWB.');
      return;
    }
    setBusyKey(`book:${quote.provider}:${quote.serviceType}`);
    try {
      const idemKey = `ui_${rateOrderId}_${quote.provider}_${Date.now()}`;
      const res = await apiRequest<{ shipment: LogisticsShipmentRecord }>(
        `/stores/${store.id}/connectors/logistics/shipments`,
        {
          method: 'POST',
          headers: { 'Idempotency-Key': idemKey },
          body: JSON.stringify({
            orderId: rateOrderId,
            provider: quote.provider,
            courierPartnerName: quote.courierPartnerName,
            direction: shipDirection,
            serviceType: quote.serviceType,
            originPincode: originPincode.trim(),
            destinationPincode: destPincode.trim(),
            destinationCountry: destCountry.trim().toUpperCase(),
            deadWeightKg: Number(deadWeightKg) || 0.8,
            lengthCm: Number(lengthCm) || 24,
            breadthCm: Number(breadthCm) || 18,
            heightCm: Number(heightCm) || 12,
            paymentMode,
            customsHsCode: destCountry !== 'IN' ? customsHsCode.trim() : undefined,
          }),
        },
      );
      pushToast('success', `Booked AWB ${res.shipment.awbNumber} via ${res.shipment.courierPartnerName}.`);
      await load();
      setTab('shipments');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'AWB booking failed.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleSchedulePickup = async (shp: LogisticsShipmentRecord) => {
    setBusyKey(`pickup:${shp.id}`);
    try {
      await apiRequest(`/stores/${store.id}/connectors/logistics/shipments/${shp.id}/schedule-pickup`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      pushToast('success', `Pickup scheduled for AWB ${shp.awbNumber}.`);
      await load();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Pickup scheduling failed.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleSyncTracking = async (shp: LogisticsShipmentRecord) => {
    setBusyKey(`track:${shp.id}`);
    try {
      const res = await apiRequest<{ shipment: LogisticsShipmentRecord }>(
        `/stores/${store.id}/connectors/logistics/shipments/${shp.id}/track`,
        { method: 'POST' },
      );
      pushToast('success', `AWB ${shp.awbNumber} updated to "${res.shipment.status.replace(/_/g, ' ')}".`);
      await load();
      if (trackShipment?.id === shp.id) setTrackShipment(res.shipment);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Tracking sync failed.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleCancelShipment = async (shp: LogisticsShipmentRecord) => {
    setBusyKey(`cancel:${shp.id}`);
    try {
      await apiRequest(`/stores/${store.id}/connectors/logistics/shipments/${shp.id}/cancel`, { method: 'POST' });
      pushToast('info', `Cancelled AWB ${shp.awbNumber}.`);
      await load();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Cancellation failed.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleGenerateManifest = async () => {
    setBusyKey('manifest');
    try {
      const res = await apiRequest<{ manifest: LogisticsManifestRecord }>(
        `/stores/${store.id}/connectors/logistics/manifests`,
        {
          method: 'POST',
          body: JSON.stringify({ provider: manifestProvider }),
        },
      );
      pushToast(
        'success',
        `Manifest ${res.manifest.manifestNumber} generated for ${res.manifest.awbNumbers.length} AWB(s).`,
      );
      await load();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Manifest generation failed.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleNdrAction = async (
    shp: LogisticsShipmentRecord,
    action: 'trigger_ndr' | 'reattempt' | 'update_address' | 'initiate_rto',
    extra?: { updatedPhone?: string; updatedAddress?: string },
  ) => {
    setBusyKey(`ndr:${shp.id}:${action}`);
    try {
      await apiRequest(`/stores/${store.id}/connectors/logistics/shipments/${shp.id}/ndr`, {
        method: 'POST',
        body: JSON.stringify({ action, ...extra }),
      });
      pushToast('success', `Applied NDR action (${action.replace(/_/g, ' ')}) on AWB ${shp.awbNumber}.`);
      setNdrModalShipment(null);
      await load();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'NDR action failed.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleSettleCod = async (rec: CodRemittanceRecord) => {
    setBusyKey(`cod:${rec.id}`);
    try {
      const res = await apiRequest<{ remittance: CodRemittanceRecord }>(
        `/stores/${store.id}/connectors/logistics/cod/${rec.id}/settle`,
        { method: 'POST', body: JSON.stringify({}) },
      );
      pushToast('success', `Settled COD ${rec.awbNumber} with UTR ${res.remittance.utrReference}.`);
      await load();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'COD settlement failed.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleSimulateWebhook = async () => {
    setBusyKey('sim_wh');
    try {
      const matchingAwb = data?.shipments.find((s) => s.provider === simProvider)?.awbNumber;
      const res = await apiRequest<{
        verified: boolean;
        endpoint: string;
        signaturePreview: string;
        payload: { eventId: string };
      }>(`/stores/${store.id}/connectors/webhooks/simulate`, {
        method: 'POST',
        body: JSON.stringify({
          provider: simProvider,
          eventType: simEvent,
          awbNumber: matchingAwb,
        }),
      });
      setLastWebhookResult({
        endpoint: res.endpoint,
        signaturePreview: res.signaturePreview,
        verified: res.verified,
        eventId: res.payload.eventId,
      });
      pushToast('success', `Verified HMAC-SHA256 webhook signature (${res.payload.eventId}).`);
      await load();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Webhook verification failed.');
    } finally {
      setBusyKey(null);
    }
  };

  const copyText = (text: string, label: string) => {
    navigator.clipboard?.writeText(text).catch(() => undefined);
    pushToast('info', `${label} copied to clipboard.`);
  };

  if (loading || !data) {
    return (
      <div role="status" className="py-12 text-center text-sm text-[#5C6B7A] dark:text-slate-400">
        Loading 22 marketplace & logistics connectors…
      </div>
    );
  }

  const totalGrossSettlement = data.settlements.reduce((s, r) => s + r.grossSales, 0);
  const totalNetSettlement = data.settlements.reduce((s, r) => s + r.netPayable, 0);
  const pendingCodTotal = data.codRemittances
    .filter((r) => r.status !== 'remitted')
    .reduce((s, r) => s + r.netPayableAmount, 0);
  const remittedCodTotal = data.codRemittances
    .filter((r) => r.status === 'remitted')
    .reduce((s, r) => s + r.netPayableAmount, 0);

  const providerListings = mappingProvider
    ? data.listings.filter((l) => l.provider === mappingProvider)
    : [];

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Marketplaces & Logistics Hub"
        description="Connect 12 global & Indian e-commerce marketplaces plus 10 delivery aggregators and couriers with live rate comparison, AWB labels, manifests, NDR/RTO, COD ledger, and signed webhooks."
        actions={
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md border border-[#DCE3EC] dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-[#F4F6F9] dark:hover:bg-slate-800 text-[#1C2532] dark:text-slate-100"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            Refresh State
          </button>
        }
      />

      {/* KPI Summary Bar */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatTile
          label="Native Connectors"
          value={`${data.summary.totalConnectors}`}
          sublabel={`${data.summary.marketplaceCount} marketplaces · ${data.summary.logisticsCount} carriers`}
        />
        <StatTile
          label="Active Connectors"
          value={`${data.summary.activeConnectors}`}
          sublabel={`${data.listings.length} mapped SKU listings`}
        />
        <StatTile
          label="Booked Shipments"
          value={`${data.shipments.length}`}
          sublabel={`${data.manifests.length} handover manifests`}
        />
        <StatTile
          label="COD Remittance"
          value={formatMoney(pendingCodTotal + remittedCodTotal, data.codRemittances[0]?.currency || 'INR')}
          sublabel={`Pending ${formatMoney(pendingCodTotal, data.codRemittances[0]?.currency || 'INR')} · Settled ${formatMoney(remittedCodTotal, data.codRemittances[0]?.currency || 'INR')}`}
        />
      </div>

      {/* Horizontal Tab Bar */}
      <div
        role="tablist"
        aria-label="Connector Hub sections"
        className="flex gap-1 overflow-x-auto border-b border-[#DCE3EC] dark:border-slate-800 pb-px"
      >
        {(
          [
            { id: 'marketplaces', label: `Marketplaces (${marketplaces.length})`, icon: StoreIcon },
            { id: 'logistics', label: `Couriers (${logistics.length})`, icon: Truck },
            { id: 'rates', label: 'Rate & Book AWB', icon: Calculator },
            { id: 'shipments', label: `Shipments (${data.shipments.length})`, icon: Package },
            { id: 'ndr_cod', label: 'NDR & COD Ledger', icon: IndianRupee },
            { id: 'webhooks', label: 'Sync & Webhooks', icon: Webhook },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-semibold whitespace-nowrap border-b-2 transition-colors ${
                active
                  ? 'border-[#1875F0] text-[#1875F0]'
                  : 'border-transparent text-[#5C6B7A] dark:text-slate-400 hover:text-[#1C2532] dark:hover:text-slate-100'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* ==================== TAB 1: MARKETPLACES (12) ==================== */}
      {tab === 'marketplaces' && (
        <div className="space-y-5">
          {/* Filter + Settlement Bar */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-[#DCE3EC] dark:border-slate-800 rounded-md p-3.5">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                <input
                  type="search"
                  aria-label="Search marketplaces"
                  value={mpSearch}
                  onChange={(e) => setMpSearch(e.target.value)}
                  placeholder="Search Amazon, Flipkart, Nykaa, IndiaMART…"
                  className="pl-8 pr-3 py-1.5 text-xs rounded-md border border-[#DCE3EC] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-950 w-64 max-w-full"
                />
              </div>
              <div className="inline-flex rounded-md border border-[#DCE3EC] dark:border-slate-700 overflow-hidden text-xs">
                {(['all', 'India', 'Global'] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setMpRegion(r)}
                    className={`px-3 py-1.5 font-medium ${
                      mpRegion === r
                        ? 'bg-[#1875F0] text-white'
                        : 'bg-white dark:bg-slate-900 text-[#5C6B7A] dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {r === 'all' ? 'All Regions' : r}
                  </button>
                ))}
              </div>
            </div>
            <div className="text-xs text-[#5C6B7A] dark:text-slate-400 flex items-center gap-4 flex-wrap">
              <span>
                Marketplace GMV:{' '}
                <strong className="font-mono-tabular text-[#1C2532] dark:text-white">
                  {formatMoney(totalGrossSettlement, 'INR')}
                </strong>
              </span>
              <span>
                Net Payout (after comm. & 1% TCS):{' '}
                <strong className="font-mono-tabular text-[#008A4B] dark:text-emerald-400">
                  {formatMoney(totalNetSettlement, 'INR')}
                </strong>
              </span>
            </div>
          </div>

          {/* 12 Marketplace Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {filteredMarketplaces.map((c) => {
              const settlement = data.settlements.find((s) => s.provider === c.provider);
              const mappedCount = data.listings.filter((l) => l.provider === c.provider).length;
              return (
                <div
                  key={c.provider}
                  className="bg-white dark:bg-slate-900 border border-[#DCE3EC] dark:border-slate-800 rounded-md p-4 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <div
                          className={`w-10 h-10 rounded-md flex items-center justify-center font-display font-bold text-sm shrink-0 ${c.meta.accentClass}`}
                        >
                          {c.meta.monogram}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-sm font-bold text-[#1C2532] dark:text-white truncate">{c.meta.name}</h3>
                            <span className="text-[11px] font-mono-tabular text-[#5C6B7A] dark:text-slate-400">
                              {c.meta.region} · {c.meta.currency}
                            </span>
                          </div>
                          <p className="text-xs text-[#5C6B7A] dark:text-slate-400 mt-0.5 line-clamp-2">
                            {c.meta.protocol} · {c.meta.capabilities.slice(0, 2).join(' · ')}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={busyKey === `toggle:${c.provider}`}
                        onClick={() => void handleToggleEnabled(c)}
                        className={`px-2.5 py-1 text-xs font-semibold rounded border shrink-0 ${
                          c.enabled
                            ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                            : 'border-[#DCE3EC] dark:border-slate-700 text-[#5C6B7A] dark:text-slate-400'
                        }`}
                      >
                        {c.enabled ? 'Connected' : 'Paused'}
                      </button>
                    </div>

                    {/* Protocol, Mode & Metrics Strip */}
                    <div className="grid grid-cols-3 gap-2 p-2.5 rounded bg-[#F8FAFC] dark:bg-slate-800/60 border border-[#E5ECF3] dark:border-slate-800 text-xs">
                      <div>
                        <p className="text-[11px] text-[#5C6B7A] dark:text-slate-400">Listings / Buffer</p>
                        <p className="font-mono-tabular font-semibold text-[#1C2532] dark:text-white mt-0.5">
                          {mappedCount} SKUs · -{c.inventoryBuffer}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-[#5C6B7A] dark:text-slate-400">
                          {c.provider === 'indiamart' ? 'B2B BuyLeads' : 'Imported Orders'}
                        </p>
                        <p className="font-mono-tabular font-semibold text-[#1C2532] dark:text-white mt-0.5">
                          {c.importedOrderCount}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-[#5C6B7A] dark:text-slate-400">Mode & Net Payout</p>
                        <p className="font-mono-tabular font-semibold text-[#1C2532] dark:text-white mt-0.5 truncate">
                          {c.mode.toUpperCase()} · {settlement ? formatMoney(settlement.netPayable, c.meta.currency) : '—'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-[11px] text-[#5C6B7A] dark:text-slate-400 flex-wrap">
                      <span>
                        Fulfillment: <strong className="text-[#1C2532] dark:text-slate-200">{c.fulfillmentModel || c.meta.fulfillmentModels[0]}</strong> · Markup:{' '}
                        <strong className="font-mono-tabular">{c.priceMarkupPercent}%</strong>
                      </span>
                      <div className="inline-flex rounded border border-[#DCE3EC] dark:border-slate-700 overflow-hidden">
                        <button
                          type="button"
                          onClick={() => void handleModeChange(c, 'sandbox')}
                          className={`px-2 py-0.5 font-medium ${
                            c.mode === 'sandbox'
                              ? 'bg-[#1F2A37] text-white'
                              : 'bg-white dark:bg-slate-900 text-[#5C6B7A] dark:text-slate-400'
                          }`}
                        >
                          Sandbox
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleModeChange(c, 'live')}
                          className={`px-2 py-0.5 font-medium ${
                            c.mode === 'live'
                              ? 'bg-[#008A4B] text-white'
                              : 'bg-white dark:bg-slate-900 text-[#5C6B7A] dark:text-slate-400'
                          }`}
                        >
                          Live
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Operational Action Row */}
                  <div className="flex flex-wrap items-center gap-1.5 pt-3 border-t border-[#E5ECF3] dark:border-slate-800">
                    <button
                      type="button"
                      disabled={busyKey === `push:${c.provider}`}
                      onClick={() => void handlePushCatalog(c)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded bg-[#1875F0] hover:bg-[#1261C9] text-white disabled:opacity-50"
                    >
                      <ArrowUpFromLine className="w-3.5 h-3.5" aria-hidden="true" />
                      Push Catalog
                    </button>
                    <button
                      type="button"
                      disabled={busyKey === `inv:${c.provider}`}
                      onClick={() => void handleSyncInventory(c)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded border border-[#DCE3EC] dark:border-slate-700 hover:bg-[#F4F6F9] dark:hover:bg-slate-800 text-[#1C2532] dark:text-slate-200 disabled:opacity-50"
                    >
                      <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                      Sync Stock
                    </button>
                    <button
                      type="button"
                      disabled={busyKey === `pull:${c.provider}`}
                      onClick={() => void handlePullOrders(c)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded border border-[#DCE3EC] dark:border-slate-700 hover:bg-[#F4F6F9] dark:hover:bg-slate-800 text-[#1C2532] dark:text-slate-200 disabled:opacity-50"
                    >
                      <ArrowDownToLine className="w-3.5 h-3.5" aria-hidden="true" />
                      {c.provider === 'indiamart' ? 'Pull BuyLead' : 'Pull Order'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setMappingProvider(c.provider as MarketplaceProviderId)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded border border-[#DCE3EC] dark:border-slate-700 hover:bg-[#F4F6F9] dark:hover:bg-slate-800 text-[#1C2532] dark:text-slate-200"
                    >
                      <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                      SKU Map
                    </button>
                    <button
                      type="button"
                      disabled={busyKey === `feed:${c.provider}`}
                      onClick={() => void handleDownloadFeed(c)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded border border-[#DCE3EC] dark:border-slate-700 hover:bg-[#F4F6F9] dark:hover:bg-slate-800 text-[#1C2532] dark:text-slate-200"
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      CSV Feed
                    </button>
                    <button
                      type="button"
                      disabled={busyKey === `health:${c.provider}`}
                      onClick={() => void handleHealthCheck(c)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded border border-[#DCE3EC] dark:border-slate-700 hover:bg-[#F4F6F9] dark:hover:bg-slate-800 text-[#1C2532] dark:text-slate-200"
                    >
                      <Activity className="w-3.5 h-3.5" aria-hidden="true" />
                      Test
                    </button>
                    <button
                      type="button"
                      onClick={() => openConfigModal(c)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded border border-[#DCE3EC] dark:border-slate-700 hover:bg-[#F4F6F9] dark:hover:bg-slate-800 text-[#1C2532] dark:text-slate-200"
                    >
                      <Settings2 className="w-3.5 h-3.5" aria-hidden="true" />
                      Configure
                    </button>
                    <button
                      type="button"
                      onClick={() => setGuideConnector(c)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded border border-[#DCE3EC] dark:border-slate-700 hover:bg-[#F4F6F9] dark:hover:bg-slate-800 text-[#1875F0]"
                    >
                      <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                      Setup Guide
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ==================== TAB 2: SHIPPING & COURIERS (10) ==================== */}
      {tab === 'logistics' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-[#DCE3EC] dark:border-slate-800 rounded-md p-3.5">
            <div className="inline-flex rounded-md border border-[#DCE3EC] dark:border-slate-700 overflow-hidden text-xs">
              {(
                [
                  { id: 'all', label: `All Carriers (${logistics.length})` },
                  { id: 'aggregator', label: 'Aggregators (Shiprocket)' },
                  { id: 'domestic', label: 'India Domestic' },
                  { id: 'international', label: 'International Express' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setLogFilter(f.id)}
                  className={`px-3 py-1.5 font-medium ${
                    logFilter === f.id
                      ? 'bg-[#1875F0] text-white'
                      : 'bg-white dark:bg-slate-900 text-[#5C6B7A] dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setTab('rates')}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md bg-[#1875F0] hover:bg-[#1261C9] text-white"
            >
              <Calculator className="w-3.5 h-3.5" aria-hidden="true" />
              Compare Rates & Book AWB
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {filteredLogistics.map((c) => (
              <div
                key={c.provider}
                className="bg-white dark:bg-slate-900 border border-[#DCE3EC] dark:border-slate-800 rounded-md p-4 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-md flex items-center justify-center font-display font-bold text-sm shrink-0 ${c.meta.accentClass}`}
                      >
                        {c.meta.monogram}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-sm font-bold text-[#1C2532] dark:text-white">{c.meta.name}</h3>
                          <span className="text-[11px] font-medium text-[#1875F0]">
                            {c.kind === 'logistics_aggregator' ? 'Multi-Courier Aggregator' : 'Direct Carrier'}
                          </span>
                        </div>
                        <p className="text-xs text-[#5C6B7A] dark:text-slate-400 mt-0.5">
                          {c.meta.capabilities.slice(0, 2).join(' · ')}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busyKey === `toggle:${c.provider}`}
                      onClick={() => void handleToggleEnabled(c)}
                      className={`px-2.5 py-1 text-xs font-semibold rounded border shrink-0 ${
                        c.enabled
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                          : 'border-[#DCE3EC] dark:border-slate-700 text-[#5C6B7A] dark:text-slate-400'
                      }`}
                    >
                      {c.enabled ? 'Active' : 'Paused'}
                    </button>
                  </div>

                  <div className="grid grid-cols-4 gap-2 p-2.5 rounded bg-[#F8FAFC] dark:bg-slate-800/60 border border-[#E5ECF3] dark:border-slate-800 text-xs">
                    <div>
                      <p className="text-[11px] text-[#5C6B7A] dark:text-slate-400">COD</p>
                      <p className="font-semibold mt-0.5">{c.meta.supportsCod ? 'Yes' : 'Prepaid'}</p>
                    </div>
                    <div>
                      <p className="text-[11px] text-[#5C6B7A] dark:text-slate-400">Reverse QC</p>
                      <p className="font-semibold mt-0.5">{c.meta.supportsReverseQc ? 'Yes' : 'No'}</p>
                    </div>
                    <div>
                      <p className="text-[11px] text-[#5C6B7A] dark:text-slate-400">Cross-Border</p>
                      <p className="font-semibold mt-0.5">{c.meta.supportsInternational ? 'Global' : 'Domestic'}</p>
                    </div>
                    <div>
                      <p className="text-[11px] text-[#5C6B7A] dark:text-slate-400">AWBs Booked</p>
                      <p className="font-mono-tabular font-semibold mt-0.5">{c.shipmentsBookedCount}</p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-[11px] text-[#5C6B7A] dark:text-slate-400 flex-wrap">
                    <span>
                      Origin Pin: <strong className="font-mono-tabular text-[#1C2532] dark:text-slate-200">{c.pickupPincode || LOGISTICS_DEFAULTS.ORIGIN_PINCODE}</strong> ·{' '}
                      <strong>{c.meta.protocol}</strong>
                    </span>
                    <div className="inline-flex rounded border border-[#DCE3EC] dark:border-slate-700 overflow-hidden">
                      <button
                        type="button"
                        onClick={() => void handleModeChange(c, 'sandbox')}
                        className={`px-2 py-0.5 font-medium ${
                          c.mode === 'sandbox'
                            ? 'bg-[#1F2A37] text-white'
                            : 'bg-white dark:bg-slate-900 text-[#5C6B7A] dark:text-slate-400'
                        }`}
                      >
                        Sandbox
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleModeChange(c, 'live')}
                        className={`px-2 py-0.5 font-medium ${
                          c.mode === 'live'
                            ? 'bg-[#008A4B] text-white'
                            : 'bg-white dark:bg-slate-900 text-[#5C6B7A] dark:text-slate-400'
                        }`}
                      >
                        Live
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 pt-3 border-t border-[#E5ECF3] dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      setTab('rates');
                      void handleCompareRates();
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded bg-[#1875F0] hover:bg-[#1261C9] text-white"
                  >
                    <Calculator className="w-3.5 h-3.5" aria-hidden="true" />
                    Rate & Book AWB
                  </button>
                  <button
                    type="button"
                    disabled={busyKey === `health:${c.provider}`}
                    onClick={() => void handleHealthCheck(c)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded border border-[#DCE3EC] dark:border-slate-700 hover:bg-[#F4F6F9] dark:hover:bg-slate-800 text-[#1C2532] dark:text-slate-200"
                  >
                    <Activity className="w-3.5 h-3.5" aria-hidden="true" />
                    Test API
                  </button>
                  <button
                    type="button"
                    onClick={() => openConfigModal(c)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded border border-[#DCE3EC] dark:border-slate-700 hover:bg-[#F4F6F9] dark:hover:bg-slate-800 text-[#1C2532] dark:text-slate-200"
                  >
                    <Settings2 className="w-3.5 h-3.5" aria-hidden="true" />
                    Configure
                  </button>
                  <button
                    type="button"
                    onClick={() => setGuideConnector(c)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded border border-[#DCE3EC] dark:border-slate-700 hover:bg-[#F4F6F9] dark:hover:bg-slate-800 text-[#1875F0]"
                  >
                    <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                    Setup Guide
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ==================== TAB 3: RATE CALCULATOR & BOOK AWB ==================== */}
      {tab === 'rates' && (
        <div className="space-y-5">
          <form
            onSubmit={handleCompareRates}
            className="bg-white dark:bg-slate-900 border border-[#DCE3EC] dark:border-slate-800 rounded-md p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <h2 className="text-sm font-bold text-[#1C2532] dark:text-white">
                  Multi-Carrier Serviceability, Volumetric Weight & Live Rate Comparison
                </h2>
                <p className="text-xs text-[#5C6B7A] dark:text-slate-400 mt-0.5">
                  Compare Shiprocket, Delhivery, Blue Dart, DHL, FedEx, Xpressbees, Shadowfax, India Post, DTDC & Ecom Express side-by-side and book an AWB in one click.
                </p>
              </div>
              {volumetricWeightKg !== null && (
                <div className="text-xs font-mono-tabular px-3 py-1.5 rounded bg-[#EEF5FF] dark:bg-blue-950/40 text-[#1875F0] dark:text-blue-300 font-semibold">
                  Volumetric Weight: {volumetricWeightKg} kg · Chargeable: {Math.max(volumetricWeightKg, Number(deadWeightKg) || 0.5)} kg
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <label className="space-y-1">
                <span className="font-semibold text-[#3B4859] dark:text-slate-300">Order to Fulfill</span>
                <select
                  value={rateOrderId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setRateOrderId(id);
                    const ord = data.shippableOrders.find((o) => o.id === id);
                    if (ord?.shippingAddress.postalCode) setDestPincode(ord.shippingAddress.postalCode);
                    if (ord?.shippingAddress.country) setDestCountry(ord.shippingAddress.country);
                  }}
                  className="w-full px-2.5 py-2 rounded border border-[#DCE3EC] dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {data.shippableOrders.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.orderNumber} — {o.customerName} ({formatMoney(o.total, o.currency)})
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="font-semibold text-[#3B4859] dark:text-slate-300">Origin Pincode</span>
                <input
                  required
                  value={originPincode}
                  onChange={(e) => setOriginPincode(e.target.value)}
                  className="w-full px-2.5 py-2 font-mono-tabular rounded border border-[#DCE3EC] dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </label>

              <label className="space-y-1">
                <span className="font-semibold text-[#3B4859] dark:text-slate-300">Destination Pincode</span>
                <input
                  required
                  value={destPincode}
                  onChange={(e) => setDestPincode(e.target.value)}
                  className="w-full px-2.5 py-2 font-mono-tabular rounded border border-[#DCE3EC] dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </label>

              <label className="space-y-1">
                <span className="font-semibold text-[#3B4859] dark:text-slate-300">Destination Country</span>
                <select
                  value={destCountry}
                  onChange={(e) => setDestCountry(e.target.value)}
                  className="w-full px-2.5 py-2 rounded border border-[#DCE3EC] dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="IN">India (IN)</option>
                  <option value="US">United States (US)</option>
                  <option value="GB">United Kingdom (GB)</option>
                  <option value="DE">Germany (DE)</option>
                  <option value="AE">UAE (AE)</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="font-semibold text-[#3B4859] dark:text-slate-300">Dead Weight (kg)</span>
                <input
                  type="number"
                  step="0.1"
                  min="0.1"
                  value={deadWeightKg}
                  onChange={(e) => setDeadWeightKg(e.target.value)}
                  className="w-full px-2.5 py-2 font-mono-tabular rounded border border-[#DCE3EC] dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </label>

              <div className="space-y-1">
                <span className="font-semibold text-[#3B4859] dark:text-slate-300">Dimensions L × B × H (cm)</span>
                <div className="grid grid-cols-3 gap-1.5">
                  <input
                    aria-label="Length cm"
                    type="number"
                    min="1"
                    value={lengthCm}
                    onChange={(e) => setLengthCm(e.target.value)}
                    className="px-2 py-2 font-mono-tabular rounded border border-[#DCE3EC] dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                  <input
                    aria-label="Breadth cm"
                    type="number"
                    min="1"
                    value={breadthCm}
                    onChange={(e) => setBreadthCm(e.target.value)}
                    className="px-2 py-2 font-mono-tabular rounded border border-[#DCE3EC] dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                  <input
                    aria-label="Height cm"
                    type="number"
                    min="1"
                    value={heightCm}
                    onChange={(e) => setHeightCm(e.target.value)}
                    className="px-2 py-2 font-mono-tabular rounded border border-[#DCE3EC] dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>

              <label className="space-y-1">
                <span className="font-semibold text-[#3B4859] dark:text-slate-300">Payment Mode</span>
                <select
                  value={paymentMode}
                  onChange={(e) => setPaymentMode(e.target.value as 'prepaid' | 'cod')}
                  className="w-full px-2.5 py-2 rounded border border-[#DCE3EC] dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="prepaid">Prepaid</option>
                  <option value="cod">Cash on Delivery (COD)</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="font-semibold text-[#3B4859] dark:text-slate-300">Shipment Direction</span>
                <select
                  value={shipDirection}
                  onChange={(e) => setShipDirection(e.target.value as 'forward' | 'reverse_qc')}
                  className="w-full px-2.5 py-2 rounded border border-[#DCE3EC] dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="forward">Forward Dispatch</option>
                  <option value="reverse_qc">Reverse QC Pickup</option>
                </select>
              </label>
            </div>

            {destCountry !== 'IN' && (
              <div className="max-w-xs text-xs space-y-1">
                <label className="font-semibold text-[#3B4859] dark:text-slate-300 block">
                  Customs HS Code (Export Commercial Invoice)
                </label>
                <input
                  value={customsHsCode}
                  onChange={(e) => setCustomsHsCode(e.target.value)}
                  className="w-full px-2.5 py-2 font-mono-tabular rounded border border-[#DCE3EC] dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={busyKey === 'rates'}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-[#1875F0] hover:bg-[#1261C9] text-white disabled:opacity-50"
              >
                <Calculator className="w-4 h-4" aria-hidden="true" />
                {busyKey === 'rates' ? 'Calculating Rates…' : 'Check Serviceability & Compare Rates'}
              </button>
            </div>
          </form>

          {quotes.length > 0 && (
            <div className="bg-white dark:bg-slate-900 border border-[#DCE3EC] dark:border-slate-800 rounded-md overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F8FAFC] dark:bg-slate-800/70 border-b border-[#DCE3EC] dark:border-slate-800 text-[#5C6B7A] dark:text-slate-400">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Carrier & Service</th>
                      <th className="px-4 py-3 font-semibold">Zone / ETA</th>
                      <th className="px-4 py-3 font-semibold">Chargeable Wt</th>
                      <th className="px-4 py-3 font-semibold">Freight + Fuel + COD + GST</th>
                      <th className="px-4 py-3 font-semibold">Total Rate</th>
                      <th className="px-4 py-3 font-semibold text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF2F7] dark:divide-slate-800">
                    {quotes.map((q) => (
                      <tr key={`${q.provider}-${q.serviceType}`} className="hover:bg-[#F8FAFC] dark:hover:bg-slate-800/40">
                        <td className="px-4 py-3">
                          <div className="font-semibold text-[#1C2532] dark:text-white flex items-center gap-1.5 flex-wrap">
                            <span>{q.courierPartnerName}</span>
                            {q.badges.map((badge) => (
                              <span
                                key={badge}
                                className="px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide rounded bg-[#EEF5FF] dark:bg-blue-950/60 text-[#1875F0] dark:text-blue-300"
                              >
                                {badge}
                              </span>
                            ))}
                          </div>
                          <p className="text-[11px] text-[#5C6B7A] dark:text-slate-400 capitalize mt-0.5">
                            {q.serviceType} · Rating {q.rating}/5
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="capitalize font-medium">{q.zone.replace(/_/g, ' ')}</p>
                          <p className="text-[11px] text-[#5C6B7A] dark:text-slate-400">
                            {q.serviceable ? q.estimatedDays : 'Not serviceable'}
                          </p>
                        </td>
                        <td className="px-4 py-3 font-mono-tabular">{q.chargeableWeightKg} kg</td>
                        <td className="px-4 py-3 font-mono-tabular text-[#5C6B7A] dark:text-slate-400">
                          {q.serviceable
                            ? `₹${q.baseFreight} + ₹${q.fuelSurcharge} + ₹${q.codFee} + ₹${q.gstAmount}`
                            : q.reasonIfUnavailable}
                        </td>
                        <td className="px-4 py-3 font-mono-tabular font-bold text-[#1C2532] dark:text-white">
                          {q.serviceable ? `₹${q.totalRate.toFixed(2)}` : '—'}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {q.serviceable ? (
                            <button
                              type="button"
                              disabled={busyKey === `book:${q.provider}:${q.serviceType}`}
                              onClick={() => void handleBookAwb(q)}
                              className="px-3 py-1.5 rounded bg-[#1875F0] hover:bg-[#1261C9] text-white font-semibold disabled:opacity-50 whitespace-nowrap"
                            >
                              Book AWB
                            </button>
                          ) : (
                            <span className="text-[#D92D20] font-medium">Unavailable</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 4: SHIPMENTS, LABELS & MANIFESTS ==================== */}
      {tab === 'shipments' && (
        <div className="space-y-5">
          {/* Batch Manifest Bar */}
          <div className="bg-white dark:bg-slate-900 border border-[#DCE3EC] dark:border-slate-800 rounded-md p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-[#1C2532] dark:text-white">Batch Handover Manifest Generator</h3>
              <p className="text-xs text-[#5C6B7A] dark:text-slate-400">
                Bundle all active AWBs for a carrier into a signed courier pickup manifest.
              </p>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <select
                aria-label="Carrier for batch manifest"
                value={manifestProvider}
                onChange={(e) => setManifestProvider(e.target.value as LogisticsProviderId)}
                className="px-3 py-1.5 text-xs rounded border border-[#DCE3EC] dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {logistics.map((c) => (
                  <option key={c.provider} value={c.provider}>
                    {c.meta.shortName}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={busyKey === 'manifest'}
                onClick={() => void handleGenerateManifest()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded bg-[#1875F0] hover:bg-[#1261C9] text-white disabled:opacity-50"
              >
                <ClipboardList className="w-3.5 h-3.5" aria-hidden="true" />
                Generate Manifest
              </button>
            </div>
          </div>

          {data.shipments.length === 0 ? (
            <EmptyState
              title="No AWBs booked yet"
              description="Use the Rate Calculator to compare all 10 carriers and book your first forward or reverse QC shipment."
              actionLabel="Open Rate Calculator"
              onAction={() => setTab('rates')}
            />
          ) : (
            <div className="bg-white dark:bg-slate-900 border border-[#DCE3EC] dark:border-slate-800 rounded-md overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F8FAFC] dark:bg-slate-800/70 border-b border-[#DCE3EC] dark:border-slate-800 text-[#5C6B7A] dark:text-slate-400">
                    <tr>
                      <th className="px-4 py-3 font-semibold">AWB & Order</th>
                      <th className="px-4 py-3 font-semibold">Carrier / Mode</th>
                      <th className="px-4 py-3 font-semibold">Route & Wt</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                      <th className="px-4 py-3 font-semibold">Cost</th>
                      <th className="px-4 py-3 font-semibold text-right">Operations</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF2F7] dark:divide-slate-800">
                    {data.shipments.map((s) => (
                      <tr key={s.id} className="hover:bg-[#F8FAFC] dark:hover:bg-slate-800/40">
                        <td className="px-4 py-3">
                          <p className="font-mono-tabular font-bold text-[#1C2532] dark:text-white">{s.awbNumber}</p>
                          <p className="text-[11px] text-[#5C6B7A] dark:text-slate-400">
                            {s.orderNumber} · {s.recipientName}
                          </p>
                          {s.manifestId && (
                            <p className="text-[10px] font-mono-tabular text-[#1875F0] mt-0.5">
                              Manifest: {s.manifestId}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-semibold">{s.courierPartnerName}</p>
                          <p className="text-[11px] text-[#5C6B7A] dark:text-slate-400 uppercase">
                            {s.paymentMode} · {s.direction.replace(/_/g, ' ')}
                          </p>
                        </td>
                        <td className="px-4 py-3 font-mono-tabular">
                          <p>
                            {s.originPincode} → {s.destinationPincode} ({s.destinationCountry})
                          </p>
                          <p className="text-[11px] text-[#5C6B7A] dark:text-slate-400">{s.chargeableWeightKg} kg</p>
                        </td>
                        <td className="px-4 py-3">
                          <StatusText label={s.status} tone={shipmentStatusTone(s.status)} />
                          {s.pickupScheduledAt && (
                            <p className="text-[11px] text-[#5C6B7A] dark:text-slate-400">Pickup: {s.pickupScheduledAt}</p>
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono-tabular font-semibold">₹{s.shippingCost.toFixed(2)}</td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1.5 flex-wrap">
                            <button
                              type="button"
                              onClick={() => setLabelShipment(s)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#DCE3EC] dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              <Printer className="w-3 h-3" aria-hidden="true" />
                              4×6 Label
                            </button>
                            <button
                              type="button"
                              onClick={() => setTrackShipment(s)}
                              className="px-2 py-1 rounded border border-[#DCE3EC] dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              Track
                            </button>
                            {s.status === 'manifested' && (
                              <button
                                type="button"
                                disabled={busyKey === `pickup:${s.id}`}
                                onClick={() => void handleSchedulePickup(s)}
                                className="px-2 py-1 rounded bg-[#1875F0] text-white font-medium"
                              >
                                Schedule Pickup
                              </button>
                            )}
                            {!['delivered', 'cancelled', 'rto_delivered'].includes(s.status) && (
                              <button
                                type="button"
                                disabled={busyKey === `track:${s.id}`}
                                onClick={() => void handleSyncTracking(s)}
                                className="px-2 py-1 rounded border border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 font-medium"
                              >
                                Sync Milestone
                              </button>
                            )}
                            {['manifested', 'pickup_scheduled'].includes(s.status) && (
                              <button
                                type="button"
                                disabled={busyKey === `cancel:${s.id}`}
                                onClick={() => void handleCancelShipment(s)}
                                className="px-2 py-1 rounded border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300"
                              >
                                Cancel
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {data.manifests.length > 0 && (
            <div className="bg-white dark:bg-slate-900 border border-[#DCE3EC] dark:border-slate-800 rounded-md p-4 space-y-2.5">
              <h3 className="text-sm font-bold text-[#1C2532] dark:text-white">Generated Handover Manifests</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                {data.manifests.map((m) => (
                  <div
                    key={m.id}
                    className="p-3 rounded border border-[#E5ECF3] dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-800/50 flex items-center justify-between gap-2"
                  >
                    <div>
                      <p className="font-mono-tabular font-bold text-[#1C2532] dark:text-white">{m.manifestNumber}</p>
                      <p className="text-[#5C6B7A] dark:text-slate-400">
                        {m.provider.toUpperCase()} · {m.awbNumbers.length} AWB(s) · Pickup {m.pickupDate} ({m.pickupPincode})
                      </p>
                    </div>
                    <StatusText label={m.status} tone="success" />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 5: NDR, RETURNS & COD LEDGER ==================== */}
      {tab === 'ndr_cod' && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
          {/* NDR & RTO Resolution Center */}
          <div className="bg-white dark:bg-slate-900 border border-[#DCE3EC] dark:border-slate-800 rounded-md p-4 space-y-3">
            <div>
              <h3 className="text-sm font-bold text-[#1C2532] dark:text-white flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-600" aria-hidden="true" />
                NDR & RTO Resolution Center
              </h3>
              <p className="text-xs text-[#5C6B7A] dark:text-slate-400 mt-0.5">
                Manage non-delivery exceptions, push updated consignee phone/address to couriers, request re-attempt, or initiate RTO.
              </p>
            </div>

            {data.shipments.filter((s) => s.status !== 'cancelled').length === 0 ? (
              <p className="text-xs text-[#5C6B7A] dark:text-slate-400 py-6 text-center">
                No active shipments to manage NDR/RTO yet.
              </p>
            ) : (
              <div className="space-y-2.5">
                {data.shipments
                  .filter((s) => s.status !== 'cancelled')
                  .slice(0, 10)
                  .map((s) => (
                    <div
                      key={s.id}
                      className="p-3 rounded border border-[#E5ECF3] dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-800/50 space-y-2 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <span className="font-mono-tabular font-bold text-[#1C2532] dark:text-white">
                            {s.awbNumber}
                          </span>{' '}
                          <span className="text-[#5C6B7A] dark:text-slate-400">
                            · {s.courierPartnerName} · {s.recipientName}
                          </span>
                        </div>
                        <StatusText label={s.status} tone={shipmentStatusTone(s.status)} />
                      </div>
                      {s.ndrReason && (
                        <p className="text-amber-700 dark:text-amber-400">
                          Attempt #{s.ndrAttempts}: {s.ndrReason}
                        </p>
                      )}
                      {s.status !== 'delivered' && s.status !== 'rto_delivered' && (
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleNdrAction(s, 'trigger_ndr')}
                            className="px-2 py-1 rounded border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300"
                          >
                            Log NDR
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleNdrAction(s, 'reattempt')}
                            className="px-2 py-1 rounded bg-[#1875F0] text-white font-medium"
                          >
                            Re-attempt
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setNdrModalShipment(s);
                              setNdrPhone(s.recipientPhone);
                              setNdrAddress(s.recipientAddress);
                            }}
                            className="px-2 py-1 rounded border border-[#DCE3EC] dark:border-slate-700"
                          >
                            Update Address
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleNdrAction(s, 'initiate_rto')}
                            className="px-2 py-1 rounded border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300"
                          >
                            Initiate RTO
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
              </div>
            )}
          </div>

          {/* COD Remittance & UTR Ledger */}
          <div className="bg-white dark:bg-slate-900 border border-[#DCE3EC] dark:border-slate-800 rounded-md p-4 space-y-3">
            <div>
              <h3 className="text-sm font-bold text-[#1C2532] dark:text-white flex items-center gap-1.5">
                <IndianRupee className="w-4 h-4 text-[#008A4B]" aria-hidden="true" />
                COD Remittance & Bank UTR Ledger
              </h3>
              <p className="text-xs text-[#5C6B7A] dark:text-slate-400 mt-0.5">
                Track Cash-on-Delivery collections from couriers, net freight deductions, and UTR settlement references.
              </p>
            </div>

            {data.codRemittances.length === 0 ? (
              <p className="text-xs text-[#5C6B7A] dark:text-slate-400 py-6 text-center">
                No COD shipments booked yet. Book a COD shipment in the Rate Calculator to track COD payouts here.
              </p>
            ) : (
              <div className="space-y-2.5">
                {data.codRemittances.map((rec) => (
                  <div
                    key={rec.id}
                    className="p-3 rounded border border-[#E5ECF3] dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-800/50 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <p className="font-mono-tabular font-bold text-[#1C2532] dark:text-white">
                        {rec.awbNumber} · {rec.orderNumber}
                      </p>
                      <p className="text-[#5C6B7A] dark:text-slate-400">
                        Collected {formatMoney(rec.codCollectedAmount, rec.currency)} − Freight ₹{rec.freightAndCodCharges.toFixed(2)} ={' '}
                        <strong className="text-[#1C2532] dark:text-white">
                          Net {formatMoney(rec.netPayableAmount, rec.currency)}
                        </strong>
                      </p>
                      {rec.utrReference && (
                        <p className="font-mono-tabular text-[11px] text-[#008A4B] dark:text-emerald-400">
                          UTR: {rec.utrReference}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <StatusText
                        label={rec.status}
                        tone={rec.status === 'remitted' ? 'success' : rec.status === 'ready_for_remittance' ? 'info' : 'warning'}
                      />
                      {rec.status !== 'remitted' && (
                        <button
                          type="button"
                          disabled={busyKey === `cod:${rec.id}`}
                          onClick={() => void handleSettleCod(rec)}
                          className="px-2.5 py-1 rounded bg-[#008A4B] hover:bg-emerald-700 text-white font-semibold"
                        >
                          Settle UTR
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== TAB 6: SYNC LOGS & SIGNED WEBHOOKS ==================== */}
      {tab === 'webhooks' && (
        <div className="space-y-5">
          <div className="bg-white dark:bg-slate-900 border border-[#DCE3EC] dark:border-slate-800 rounded-md p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-[#1C2532] dark:text-white flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#008A4B]" aria-hidden="true" />
                  Signed Inbound Connector Webhooks (HMAC-SHA256)
                </h3>
                <p className="text-xs text-[#5C6B7A] dark:text-slate-400 mt-0.5">
                  Every inbound webhook requires a valid <code className="font-mono-tabular">X-StoreVize-Signature</code> HMAC-SHA256 digest and deduplicates replayed events automatically.
                </p>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <select
                  aria-label="Webhook provider"
                  value={simProvider}
                  onChange={(e) => setSimProvider(e.target.value as ConnectorProviderId)}
                  className="px-2.5 py-1.5 text-xs rounded border border-[#DCE3EC] dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {data.connectors.map((c) => (
                    <option key={c.provider} value={c.provider}>
                      {c.meta.shortName}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Webhook event type"
                  value={simEvent}
                  onChange={(e) => setSimEvent(e.target.value)}
                  className="px-2.5 py-1.5 text-xs rounded border border-[#DCE3EC] dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="shipment.in_transit">shipment.in_transit</option>
                  <option value="shipment.delivered">shipment.delivered</option>
                  <option value="shipment.ndr">shipment.ndr</option>
                  <option value="order.updated">order.updated</option>
                </select>
                <button
                  type="button"
                  disabled={busyKey === 'sim_wh'}
                  onClick={() => void handleSimulateWebhook()}
                  className="px-3.5 py-1.5 text-xs font-semibold rounded bg-[#1875F0] hover:bg-[#1261C9] text-white"
                >
                  Test Signed Webhook
                </button>
              </div>
            </div>

            <div className="p-3 rounded bg-[#F8FAFC] dark:bg-slate-800/60 border border-[#E5ECF3] dark:border-slate-800 flex items-center justify-between gap-2 text-xs font-mono-tabular">
              <span className="truncate">
                POST {window.location.origin}{APP_IDENTITY.API_BASE_PATH}/webhooks/connectors/{store.slug}/{simProvider}
              </span>
              <button
                type="button"
                onClick={() =>
                  copyText(
                    `${window.location.origin}${APP_IDENTITY.API_BASE_PATH}/webhooks/connectors/${store.slug}/${simProvider}`,
                    'Webhook URL',
                  )
                }
                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#DCE3EC] dark:border-slate-700 bg-white dark:bg-slate-900 shrink-0"
              >
                <Copy className="w-3 h-3" aria-hidden="true" />
                Copy
              </button>
            </div>

            {lastWebhookResult && (
              <div className="p-3 rounded bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs flex items-center justify-between gap-2 flex-wrap">
                <span className="font-medium text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  Signature verified ({lastWebhookResult.eventId}) · {lastWebhookResult.signaturePreview}
                </span>
                <span className="font-mono-tabular text-[11px] text-emerald-700 dark:text-emerald-400">
                  {lastWebhookResult.endpoint}
                </span>
              </div>
            )}
          </div>

          {/* Sync Audit Feed */}
          <div className="bg-white dark:bg-slate-900 border border-[#DCE3EC] dark:border-slate-800 rounded-md overflow-hidden">
            <div className="px-4 py-3 border-b border-[#DCE3EC] dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#1C2532] dark:text-white">
                Connector Sync & Telemetry Audit Log ({data.syncLogs.length})
              </h3>
            </div>
            {data.syncLogs.length === 0 ? (
              <p className="p-8 text-center text-xs text-[#5C6B7A] dark:text-slate-400">
                No connector operations logged yet. Push a catalog, pull an order, or book an AWB to see live sync logs.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F8FAFC] dark:bg-slate-800/70 border-b border-[#DCE3EC] dark:border-slate-800 text-[#5C6B7A] dark:text-slate-400">
                    <tr>
                      <th className="px-4 py-2.5 font-semibold">Time</th>
                      <th className="px-4 py-2.5 font-semibold">Provider</th>
                      <th className="px-4 py-2.5 font-semibold">Operation</th>
                      <th className="px-4 py-2.5 font-semibold">Status / Latency</th>
                      <th className="px-4 py-2.5 font-semibold">Detail</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF2F7] dark:divide-slate-800">
                    {data.syncLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="px-4 py-2.5 font-mono-tabular whitespace-nowrap text-[#5C6B7A] dark:text-slate-400">
                          {log.at.slice(0, 19).replace('T', ' ')}
                        </td>
                        <td className="px-4 py-2.5 font-semibold uppercase">{log.provider.replace(/_/g, ' ')}</td>
                        <td className="px-4 py-2.5 font-mono-tabular">{log.operation}</td>
                        <td className="px-4 py-2.5 whitespace-nowrap">
                          <StatusText
                            label={log.status}
                            tone={log.status === 'success' ? 'success' : 'danger'}
                          />{' '}
                          <span className="font-mono-tabular text-[11px] text-[#5C6B7A]">({log.durationMs}ms)</span>
                        </td>
                        <td className="px-4 py-2.5 text-[#3B4859] dark:text-slate-300">{log.detail}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== MODAL: SETUP & ENV GUIDE ==================== */}
      <Modal
        open={Boolean(guideConnector)}
        title={guideConnector ? `${guideConnector.meta.name} — Live Setup & Environment Guide` : 'Setup Guide'}
        onClose={() => setGuideConnector(null)}
        maxWidth="max-w-2xl"
      >
        {guideConnector && (
          <div className="space-y-4 text-xs">
            <div className="p-3 rounded bg-[#EEF5FF] dark:bg-blue-950/30 border border-[#C6DEFF] dark:border-blue-900 text-[#1C2532] dark:text-slate-200">
              <p className="font-semibold">Zero-Browser-Secret Security Architecture</p>
              <p className="mt-1 text-[#4A5B6E] dark:text-slate-300">
                API secrets are never stored in browser storage or database records. Configure the environment variables below on your StoreVize server (or in <code className="font-mono-tabular">.env</code>) to activate Live mode.
              </p>
            </div>

            <div>
              <h4 className="font-semibold text-[#1C2532] dark:text-white mb-2">Required Server Environment Variables</h4>
              <div className="space-y-2">
                {guideConnector.envStatus.map((env) => (
                  <div
                    key={env.key}
                    className="p-2.5 rounded border border-[#E5ECF3] dark:border-slate-800 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="font-mono-tabular font-bold text-[#1C2532] dark:text-white">{env.key}</p>
                      <p className="text-[#5C6B7A] dark:text-slate-400">{env.description}</p>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 font-semibold shrink-0 ${
                        env.configured ? 'text-[#008A4B]' : 'text-amber-600'
                      }`}
                    >
                      {env.configured ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" /> Set
                        </>
                      ) : (
                        <>
                          <XCircle className="w-3.5 h-3.5" aria-hidden="true" /> Missing
                        </>
                      )}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {data?.vaultEnabled && guideConnector.envStatus.length > 0 && (
              <VaultSecretEditor
                storeId={store.id}
                category="connectors"
                provider={guideConnector.provider}
                title={`${guideConnector.meta.name} — Store Credentials in HashiCorp Vault`}
                fields={guideConnector.envStatus.map((e) => ({
                  key: e.key,
                  description: e.description,
                  secret: true,
                }))}
                onSaved={() => void load()}
              />
            )}

            <div>
              <h4 className="font-semibold text-[#1C2532] dark:text-white mb-2">Step-by-Step Activation</h4>
              <ol className="list-decimal pl-5 space-y-1.5 text-[#3B4859] dark:text-slate-300">
                {guideConnector.meta.setupSteps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
            </div>

            <div className="p-2.5 rounded bg-[#F8FAFC] dark:bg-slate-800/60 border border-[#E5ECF3] dark:border-slate-800">
              <p className="font-semibold text-[#1C2532] dark:text-white">Allowlisted Outbound HTTPS Hosts</p>
              <p className="font-mono-tabular text-[#5C6B7A] dark:text-slate-400 mt-1">
                {guideConnector.meta.allowedHosts.join(', ')}
              </p>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-[#E5ECF3] dark:border-slate-800">
              <a
                href={guideConnector.meta.docsUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-[#1875F0] hover:underline"
              >
                Official {guideConnector.meta.shortName} Developer Portal
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
              <button
                type="button"
                onClick={() => setGuideConnector(null)}
                className="px-3.5 py-1.5 rounded bg-[#1875F0] text-white font-semibold"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* ==================== MODAL: CONFIGURE CONNECTOR ==================== */}
      <Modal
        open={Boolean(configConnector)}
        title={configConnector ? `Configure ${configConnector.meta.name}` : 'Configure Connector'}
        onClose={() => setConfigConnector(null)}
      >
        {configConnector && (
          <form onSubmit={handleSaveConfig} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="font-semibold">Seller / Account ID</span>
                <input
                  value={cfgSellerId}
                  onChange={(e) => setCfgSellerId(e.target.value)}
                  placeholder="e.g. A1SELLER9982"
                  className="w-full px-2.5 py-2 font-mono-tabular rounded border border-[#DCE3EC] dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </label>

              {configConnector.kind === 'marketplace' ? (
                <>
                  <label className="space-y-1">
                    <span className="font-semibold">Fulfillment Model</span>
                    <select
                      value={cfgFulfillment}
                      onChange={(e) => setCfgFulfillment(e.target.value)}
                      className="w-full px-2.5 py-2 rounded border border-[#DCE3EC] dark:border-slate-700 bg-white dark:bg-slate-950"
                    >
                      {configConnector.meta.fulfillmentModels.map((fm) => (
                        <option key={fm} value={fm}>
                          {fm}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="font-semibold">Channel Price Markup (%)</span>
                    <input
                      type="number"
                      step="0.5"
                      value={cfgMarkup}
                      onChange={(e) => setCfgMarkup(e.target.value)}
                      className="w-full px-2.5 py-2 font-mono-tabular rounded border border-[#DCE3EC] dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-semibold">Inventory Safety Buffer</span>
                    <input
                      type="number"
                      min="0"
                      value={cfgBuffer}
                      onChange={(e) => setCfgBuffer(e.target.value)}
                      className="w-full px-2.5 py-2 font-mono-tabular rounded border border-[#DCE3EC] dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </label>
                </>
              ) : (
                <>
                  <label className="space-y-1">
                    <span className="font-semibold">Warehouse Pickup Pincode</span>
                    <input
                      value={cfgPickupPin}
                      onChange={(e) => setCfgPickupPin(e.target.value)}
                      className="w-full px-2.5 py-2 font-mono-tabular rounded border border-[#DCE3EC] dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-semibold">Default Service Tier</span>
                    <select
                      value={cfgServiceType || 'surface'}
                      onChange={(e) =>
                        setCfgServiceType(e.target.value as ConnectorConfigRecord['defaultServiceType'])
                      }
                      className="w-full px-2.5 py-2 rounded border border-[#DCE3EC] dark:border-slate-700 bg-white dark:bg-slate-950"
                    >
                      <option value="surface">Surface</option>
                      <option value="air">Air</option>
                      <option value="express">Express</option>
                      <option value="hyperlocal">Hyperlocal</option>
                      <option value="international">International</option>
                    </select>
                  </label>
                </>
              )}
            </div>

            <div className="space-y-2 pt-1">
              {configConnector.kind === 'marketplace' ? (
                <>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={cfgAutoSync}
                      onChange={(e) => setCfgAutoSync(e.target.checked)}
                    />
                    <span>Automatically sync ATP inventory changes across warehouses</span>
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={cfgAutoImport}
                      onChange={(e) => setCfgAutoImport(e.target.checked)}
                    />
                    <span>Automatically import marketplace orders & deduct stock</span>
                  </label>
                </>
              ) : (
                <>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      disabled={!configConnector.meta.supportsCod}
                      checked={cfgCod && configConnector.meta.supportsCod}
                      onChange={(e) => setCfgCod(e.target.checked)}
                    />
                    <span>Enable Cash on Delivery (COD) bookings</span>
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      disabled={!configConnector.meta.supportsReverseQc}
                      checked={cfgReverse && configConnector.meta.supportsReverseQc}
                      onChange={(e) => setCfgReverse(e.target.checked)}
                    />
                    <span>Enable Reverse QC doorstep return pickups</span>
                  </label>
                </>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-[#E5ECF3] dark:border-slate-800">
              <button
                type="button"
                onClick={() => setConfigConnector(null)}
                className="px-3.5 py-1.5 rounded border border-[#DCE3EC] dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyKey === `cfg:${configConnector.provider}`}
                className="px-4 py-1.5 rounded bg-[#1875F0] hover:bg-[#1261C9] text-white font-semibold"
              >
                Save Configuration
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* ==================== MODAL: SKU MAPPING ==================== */}
      <Modal
        open={Boolean(mappingProvider)}
        title={mappingProvider ? `SKU ↔ External Listing ID Mapping (${mappingProvider.toUpperCase()})` : 'SKU Mapping'}
        onClose={() => setMappingProvider(null)}
        maxWidth="max-w-2xl"
      >
        {mappingProvider && (
          <div className="space-y-4 text-xs">
            <form onSubmit={handleSaveMapping} className="p-3.5 rounded bg-[#F8FAFC] dark:bg-slate-800/60 border border-[#E5ECF3] dark:border-slate-800 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label className="space-y-1">
                  <span className="font-semibold">StoreVize Product</span>
                  <select
                    value={mapProductId}
                    onChange={(e) => setMapProductId(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded border border-[#DCE3EC] dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.sku} — {p.title}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="font-semibold">External ID (ASIN / FSN / SUPC / Style ID)</span>
                  <input
                    required
                    value={mapExternalId}
                    onChange={(e) => setMapExternalId(e.target.value)}
                    placeholder="e.g. B09STOREVIZE1 or FSN882910"
                    className="w-full px-2.5 py-1.5 font-mono-tabular rounded border border-[#DCE3EC] dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold">Channel Price Override (optional)</span>
                  <input
                    type="number"
                    step="0.01"
                    value={mapChannelPrice}
                    onChange={(e) => setMapChannelPrice(e.target.value)}
                    placeholder="Leave blank for auto markup"
                    className="w-full px-2.5 py-1.5 font-mono-tabular rounded border border-[#DCE3EC] dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold">Allocated Stock (optional)</span>
                  <input
                    type="number"
                    min="0"
                    value={mapStock}
                    onChange={(e) => setMapStock(e.target.value)}
                    placeholder="Leave blank for live ATP"
                    className="w-full px-2.5 py-1.5 font-mono-tabular rounded border border-[#DCE3EC] dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </label>
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={busyKey === 'save_map'}
                  className="px-3.5 py-1.5 rounded bg-[#1875F0] text-white font-semibold"
                >
                  Save SKU Mapping
                </button>
              </div>
            </form>

            <div className="space-y-1.5">
              <p className="font-semibold text-[#1C2532] dark:text-white">
                Mapped Listings ({providerListings.length})
              </p>
              {providerListings.length === 0 ? (
                <p className="text-[#5C6B7A] dark:text-slate-400 py-4 text-center">
                  No listings mapped yet. Click “Push Catalog” or add a manual mapping above.
                </p>
              ) : (
                <div className="divide-y divide-[#EEF2F7] dark:divide-slate-800 border border-[#DCE3EC] dark:border-slate-800 rounded">
                  {providerListings.map((l) => (
                    <div key={l.id} className="px-3 py-2 flex items-center justify-between gap-2">
                      <div>
                        <p className="font-mono-tabular font-semibold">
                          {l.localSku} → {l.externalListingId}
                        </p>
                        <p className="text-[11px] text-[#5C6B7A] dark:text-slate-400">
                          {formatMoney(l.channelPrice, l.channelCurrency)} · Stock: {l.allocatedStock}
                        </p>
                      </div>
                      <StatusText label={l.listingStatus} tone={l.listingStatus === 'active' ? 'success' : 'warning'} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* ==================== MODAL: PRINTABLE 4x6 SHIPPING LABEL ==================== */}
      <Modal
        open={Boolean(labelShipment)}
        title={labelShipment ? `4×6 Thermal Shipping Label — ${labelShipment.awbNumber}` : 'Shipping Label'}
        onClose={() => setLabelShipment(null)}
        maxWidth="max-w-lg"
      >
        {labelShipment && (
          <div className="space-y-4">
            <div className="border-2 border-slate-900 dark:border-slate-200 rounded p-4 bg-white text-slate-950 font-sans text-xs space-y-3">
              <div className="flex items-start justify-between border-b-2 border-slate-900 pb-2.5">
                <div>
                  <p className="text-base font-extrabold tracking-tight uppercase">{labelShipment.courierPartnerName}</p>
                  <p className="font-mono-tabular font-bold text-sm mt-0.5">{labelShipment.routingCode}</p>
                </div>
                <div className="text-right">
                  <span className="inline-block px-2 py-0.5 border-2 border-slate-900 font-extrabold uppercase">
                    {labelShipment.paymentMode === 'cod'
                      ? `COD ₹${labelShipment.codAmount.toFixed(2)}`
                      : 'PREPAID'}
                  </span>
                  <p className="font-mono-tabular text-[11px] mt-1">{labelShipment.chargeableWeightKg} KG</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 border-b border-slate-300 pb-2.5">
                <div>
                  <p className="text-[10px] font-bold uppercase text-slate-500">Ship To (Consignee)</p>
                  <p className="font-bold text-sm mt-0.5">{labelShipment.recipientName}</p>
                  <p className="mt-0.5 leading-snug">{labelShipment.recipientAddress}</p>
                  <p className="font-mono-tabular mt-1">PIN: {labelShipment.destinationPincode} ({labelShipment.destinationCountry})</p>
                  <p className="font-mono-tabular">Ph: {labelShipment.recipientPhone}</p>
                </div>
                <div className="border-l border-slate-300 pl-3">
                  <p className="text-[10px] font-bold uppercase text-slate-500">Ship From (Origin)</p>
                  <p className="font-bold mt-0.5">{store.name}</p>
                  <p className="font-mono-tabular mt-0.5">Origin PIN: {labelShipment.originPincode}</p>
                  <p className="font-mono-tabular mt-1">Order: {labelShipment.orderNumber}</p>
                  <p className="font-mono-tabular">
                    Dim: {labelShipment.dimensionsCm.length}×{labelShipment.dimensionsCm.breadth}×{labelShipment.dimensionsCm.height} cm
                  </p>
                  {labelShipment.customsHsCode && (
                    <p className="font-mono-tabular">HS Code: {labelShipment.customsHsCode}</p>
                  )}
                </div>
              </div>

              {/* Crisp SVG Barcode representation for AWB */}
              <div className="text-center pt-1">
                <svg
                  viewBox="0 0 280 48"
                  className="w-full max-w-[280px] h-12 mx-auto"
                  role="img"
                  aria-label={`Barcode for AWB ${labelShipment.awbNumber}`}
                >
                  {labelShipment.awbNumber.split('').map((ch, idx) => {
                    const code = ch.charCodeAt(0);
                    const x = 10 + idx * 16;
                    const w1 = (code % 3) + 2;
                    const w2 = ((code >> 2) % 3) + 1;
                    return (
                      <g key={`${ch}-${idx}`}>
                        <rect x={x} y={2} width={w1} height={44} fill="#0f172a" />
                        <rect x={x + w1 + 2} y={2} width={w2} height={44} fill="#0f172a" />
                        <rect x={x + w1 + w2 + 5} y={2} width={2} height={44} fill="#0f172a" />
                      </g>
                    );
                  })}
                </svg>
                <p className="font-mono-tabular font-bold text-sm tracking-widest mt-1">{labelShipment.awbNumber}</p>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setLabelShipment(null)}
                className="px-3.5 py-1.5 text-xs rounded border border-[#DCE3EC] dark:border-slate-700"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold rounded bg-[#1875F0] text-white"
              >
                <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                Print 4×6 Label
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* ==================== MODAL: LIVE TRACKING TIMELINE ==================== */}
      <Modal
        open={Boolean(trackShipment)}
        title={trackShipment ? `Tracking Timeline — ${trackShipment.awbNumber}` : 'Tracking Timeline'}
        onClose={() => setTrackShipment(null)}
      >
        {trackShipment && (
          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-between gap-2 p-3 rounded bg-[#F8FAFC] dark:bg-slate-800/60 border border-[#E5ECF3] dark:border-slate-800">
              <div>
                <p className="font-bold text-[#1C2532] dark:text-white">{trackShipment.courierPartnerName}</p>
                <p className="text-[#5C6B7A] dark:text-slate-400">
                  {trackShipment.originPincode} → {trackShipment.destinationPincode} · ETA {trackShipment.estimatedDays}
                </p>
              </div>
              <StatusText label={trackShipment.status} tone={shipmentStatusTone(trackShipment.status)} />
            </div>

            <ol className="space-y-3 border-l-2 border-[#DCE3EC] dark:border-slate-700 pl-4 ml-2">
              {trackShipment.events.map((ev, idx) => (
                <li key={`${ev.at}-${idx}`} className="relative">
                  <span
                    className={`w-2.5 h-2.5 rounded-full absolute -left-[21px] top-1 ${
                      idx === 0 ? 'bg-[#1875F0]' : 'bg-slate-400'
                    }`}
                  />
                  <p className="font-semibold text-[#1C2532] dark:text-white">{ev.activity}</p>
                  <p className="text-[#5C6B7A] dark:text-slate-400">
                    {ev.location} · {ev.at.slice(0, 19).replace('T', ' ')} ({ev.source})
                  </p>
                </li>
              ))}
            </ol>

            {!['delivered', 'cancelled', 'rto_delivered'].includes(trackShipment.status) && (
              <div className="flex justify-end pt-2 border-t border-[#E5ECF3] dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => void handleSyncTracking(trackShipment)}
                  className="px-3.5 py-1.5 rounded bg-[#1875F0] text-white font-semibold"
                >
                  Sync Latest Carrier Scan
                </button>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* ==================== MODAL: NDR ADDRESS / PHONE UPDATE ==================== */}
      <Modal
        open={Boolean(ndrModalShipment)}
        title={ndrModalShipment ? `Update Consignee Details — ${ndrModalShipment.awbNumber}` : 'Update Consignee'}
        onClose={() => setNdrModalShipment(null)}
      >
        {ndrModalShipment && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleNdrAction(ndrModalShipment, 'update_address', {
                updatedPhone: ndrPhone,
                updatedAddress: ndrAddress,
              });
            }}
            className="space-y-3 text-xs"
          >
            <label className="block space-y-1">
              <span className="font-semibold">Updated Consignee Phone</span>
              <input
                required
                value={ndrPhone}
                onChange={(e) => setNdrPhone(e.target.value)}
                className="w-full px-2.5 py-2 font-mono-tabular rounded border border-[#DCE3EC] dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-semibold">Updated Delivery Address</span>
              <textarea
                required
                rows={3}
                value={ndrAddress}
                onChange={(e) => setNdrAddress(e.target.value)}
                className="w-full px-2.5 py-2 rounded border border-[#DCE3EC] dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setNdrModalShipment(null)}
                className="px-3 py-1.5 rounded border border-[#DCE3EC] dark:border-slate-700"
              >
                Cancel
              </button>
              <button type="submit" className="px-4 py-1.5 rounded bg-[#1875F0] text-white font-semibold">
                Transmit Update & Re-attempt
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
