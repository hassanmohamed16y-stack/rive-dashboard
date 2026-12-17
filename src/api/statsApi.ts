import apiClient from "./apiClient";
import { getApiErrorMessage } from "../utils/apiUtils";
import { tr } from "../i18n/tr";

export type DashboardPeriod = "7d" | "30d" | "90d" | "1y";

export interface DashboardOverview {
  totalSales: number;
  revenue: number;
  ordersCount: number;
  customersCount: number;
  productsCount: number;
  lowStockProductsCount: number;
  pendingOrdersCount: number;
  discounts: number;
  totalRevenue?: number;
  totalOrders?: number;
  totalCustomers?: number;
  averageOrderValue?: number;
  revenueChangePct?: number;
  ordersChangePct?: number;
  customersChangePct?: number;
  [key: string]: unknown;
}

export interface RevenueChartPoint {
  date: string;
  revenue: number;
}

export interface OrdersChartPoint {
  date: string;
  orders: number;
}

export interface DashboardChartsData {
  revenueChart: RevenueChartPoint[];
  ordersChart: OrdersChartPoint[];
}

export interface SalesReportData extends DashboardChartsData {
  period?: DashboardPeriod;
  totalRevenue?: number;
  orderCount?: number;
  averageOrderValue?: number;
  chartData?: Array<{ date: string; sales: number; orders?: number }>;
}

export interface TopProductStat {
  variantId?: string | null;
  productName?: string;
  sku?: string;
  totalQuantitySold: number;
  totalRevenue: number;
  id?: string;
  productId?: string;
  name?: string;
  productTitle?: string;
  quantitySold?: number;
  totalSold?: number;
  revenue?: number;
  estimatedProfit?: number;
  imageUrl?: string;
  [key: string]: unknown;
}

export interface InventoryAlertStat {
  productId: string;
  productTitle: string;
  variantId?: string | null;
  variantName?: string | null;
  stock: number;
}

export type LowStockProduct = InventoryAlertStat;

export interface RecentOrderStat {
  id: string;
  orderNumber?: string;
  customerName?: string;
  customerEmail?: string;
  totalAmount?: number;
  total?: number;
  status: string;
  createdAt: string;
  [key: string]: unknown;
}

const unwrapObject = <T>(data: unknown, keys: string[] = []): T => {
  if (data && typeof data === "object") {
    const record = data as Record<string, unknown>;
    for (const key of keys) {
      if (record[key] && typeof record[key] === "object") return record[key] as T;
    }
    if (record.data && typeof record.data === "object" && !Array.isArray(record.data)) return record.data as T;
  }
  return (data || {}) as T;
};

export type KpiPeriod = "today" | "7d" | "30d" | "90d" | "custom";
export type KpiKey = "revenue" | "orders" | "averageOrderValue" | "newCustomers" | "cancelledRate" | "lowStock";

export interface KpiMetric {
  current: number | null;
  previous: number | null;
  /** percent with one decimal; null = nothing to compare with (previous period is 0 or unknown) */
  changePct: number | null;
  series: Array<{ date: string; value: number | null }>;
}

export interface DashboardKpis {
  timeZone: string;
  period: KpiPeriod;
  from: string;
  to: string;
  days: number;
  /** `until` (Cairo "HH:MM:SS") is set for "today": yesterday is counted only up to the same time of day */
  previous: { from: string; to: string; until?: string };
  metrics: Record<KpiKey, KpiMetric>;
}

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

const toMetric = (raw: unknown): KpiMetric => {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const series = Array.isArray(r.series) ? r.series : [];
  return {
    current: num(r.current),
    previous: num(r.previous),
    changePct: num(r.changePct),
    series: series.map((p) => {
      const o = (p && typeof p === "object" ? p : {}) as Record<string, unknown>;
      return { date: String(o.date ?? ""), value: num(o.value) };
    }),
  };
};

/** GET /api/v1/admin/dashboard/kpis: value, previous-period value, % change and a daily series per card. */
export const getDashboardKpis = async (
  period: KpiPeriod = "30d",
  custom?: { from: string; to: string },
): Promise<DashboardKpis> => {
  try {
    const response = await apiClient.get("/api/v1/admin/dashboard/kpis", {
      params: period === "custom" && custom ? { period, from: custom.from, to: custom.to } : { period },
    });
    const raw = (response.data ?? {}) as Record<string, unknown>;
    const m = (raw.metrics ?? {}) as Record<string, unknown>;
    const prev = (raw.previous ?? {}) as Record<string, unknown>;
    const keys: KpiKey[] = ["revenue", "orders", "averageOrderValue", "newCustomers", "cancelledRate", "lowStock"];
    return {
      timeZone: String(raw.timeZone ?? "Africa/Cairo"),
      period: (raw.period as KpiPeriod) ?? period,
      from: String(raw.from ?? ""),
      to: String(raw.to ?? ""),
      days: Number(raw.days ?? 0),
      previous: {
        from: String(prev.from ?? ""),
        to: String(prev.to ?? ""),
        ...(typeof prev.until === "string" ? { until: prev.until } : {}),
      },
      metrics: Object.fromEntries(keys.map((k) => [k, toMetric(m[k])])) as Record<KpiKey, KpiMetric>,
    };
  } catch (err: unknown) {
    throw new Error(getApiErrorMessage(err, tr("stats.cards.loadFailed")), { cause: err });
  }
};

export type VisitKey = "visitors" | "pageViews" | "conversionRate";
export interface DashboardVisits {
  period: KpiPeriod;
  from: string;
  to: string;
  days: number;
  /** null for "today": visit counts cannot be cut at the same hour */
  previous: { from: string; to: string } | null;
  /** below this many counted visitors there is no conversion rate */
  minVisitorsForRate: number;
  enoughData: boolean;
  metrics: Record<VisitKey, KpiMetric>;
}

/** GET /api/v1/admin/dashboard/visits: counted (consenting) visitors, page views and conversion rate with the same comparison and trend. */
export const getDashboardVisits = async (period: KpiPeriod = "30d"): Promise<DashboardVisits> => {
  try {
    const response = await apiClient.get("/api/v1/admin/dashboard/visits", { params: { period } });
    const raw = (response.data ?? {}) as Record<string, unknown>;
    const m = (raw.metrics ?? {}) as Record<string, unknown>;
    const prev = raw.previous && typeof raw.previous === "object" ? (raw.previous as Record<string, unknown>) : null;
    const keys: VisitKey[] = ["visitors", "pageViews", "conversionRate"];
    return {
      period: (raw.period as KpiPeriod) ?? period,
      from: String(raw.from ?? ""),
      to: String(raw.to ?? ""),
      days: Number(raw.days ?? 0),
      previous: prev ? { from: String(prev.from ?? ""), to: String(prev.to ?? "") } : null,
      minVisitorsForRate: Number(raw.minVisitorsForRate ?? 100),
      enoughData: raw.enoughData === true,
      metrics: Object.fromEntries(keys.map((k) => [k, toMetric(m[k])])) as Record<VisitKey, KpiMetric>,
    };
  } catch (err: unknown) {
    throw new Error(getApiErrorMessage(err, tr("stats.cards.loadFailed")), { cause: err });
  }
};

export interface BreakdownItem {
  key: string;
  label: string;
  current: number;
  previous: number;
  changePct: number | null;
  /** share of the total, percent (payment split only) */
  sharePct?: number;
}
export interface DashboardBreakdowns {
  period: KpiPeriod;
  previous: { from: string; to: string; until?: string };
  topProducts: BreakdownItem[];
  topCities: BreakdownItem[];
  paymentSplit: BreakdownItem[];
  today: { day: string; revenue: number; orders: number; lastOrderAt: string | null };
}

const toItems = (raw: unknown): BreakdownItem[] =>
  (Array.isArray(raw) ? raw : []).map((x) => {
    const o = (x && typeof x === "object" ? x : {}) as Record<string, unknown>;
    return {
      key: String(o.key ?? ""),
      label: String(o.label ?? ""),
      current: num(o.current) ?? 0,
      previous: num(o.previous) ?? 0,
      changePct: num(o.changePct),
      ...(num(o.sharePct) !== null ? { sharePct: num(o.sharePct) as number } : {}),
    };
  });

/** GET /api/v1/admin/dashboard/breakdowns: top products / cities / payment split with the previous period, and today at a glance. */
export const getDashboardBreakdowns = async (period: KpiPeriod = "30d"): Promise<DashboardBreakdowns> => {
  try {
    const response = await apiClient.get("/api/v1/admin/dashboard/breakdowns", { params: { period } });
    const raw = (response.data ?? {}) as Record<string, unknown>;
    const prev = (raw.previous ?? {}) as Record<string, unknown>;
    const t = (raw.today ?? {}) as Record<string, unknown>;
    return {
      period: (raw.period as KpiPeriod) ?? period,
      previous: {
        from: String(prev.from ?? ""),
        to: String(prev.to ?? ""),
        ...(typeof prev.until === "string" ? { until: prev.until } : {}),
      },
      topProducts: toItems(raw.topProducts),
      topCities: toItems(raw.topCities),
      paymentSplit: toItems(raw.paymentSplit),
      today: {
        day: String(t.day ?? ""),
        revenue: num(t.revenue) ?? 0,
        orders: num(t.orders) ?? 0,
        lastOrderAt: typeof t.lastOrderAt === "string" ? t.lastOrderAt : null,
      },
    };
  } catch (err: unknown) {
    throw new Error(getApiErrorMessage(err, tr("stats.cards.loadFailed")), { cause: err });
  }
};

export interface AttentionItem {
  key: string;
  count: number;
  url: string;
  oldestAt?: string | null;
}
export interface DashboardAttention {
  items: AttentionItem[];
  total: number;
}

/** GET /api/v1/admin/dashboard/attention: counts of what needs a person now (only the groups this role may open). */
export const getDashboardAttention = async (): Promise<DashboardAttention> => {
  const response = await apiClient.get("/api/v1/admin/dashboard/attention");
  const raw = (response.data ?? {}) as Record<string, unknown>;
  const items = Array.isArray(raw.items) ? raw.items : [];
  const clean = items
    .map((i) => (i && typeof i === "object" ? (i as Record<string, unknown>) : {}))
    .filter((i) => typeof i.key === "string" && typeof i.url === "string")
    .map((i) => ({
      key: String(i.key),
      count: Number.isFinite(Number(i.count)) ? Number(i.count) : 0,
      url: String(i.url),
      oldestAt: typeof i.oldestAt === "string" ? i.oldestAt : null,
    }));
  return { items: clean, total: clean.reduce((n, i) => n + i.count, 0) };
};

const unwrapArray = <T>(data: unknown, keys: string[] = []): T[] => {
  if (Array.isArray(data)) return data as T[];
  if (data && typeof data === "object") {
    const record = data as Record<string, unknown>;
    for (const key of keys) {
      if (Array.isArray(record[key])) return record[key] as T[];
    }
    if (Array.isArray(record.data)) return record.data as T[];
    if (Array.isArray(record.items)) return record.items as T[];
  }
  return [];
};

/**
 * GET /api/v1/admin/dashboard/overview
 * Returns { totalSales, revenue, ordersCount, customersCount, productsCount, lowStockProductsCount, pendingOrdersCount, discounts }
 */
export const getDashboardOverview = async (): Promise<DashboardOverview> => {
  try {
    const response = await apiClient.get("/api/v1/admin/dashboard/overview");
    const raw = unwrapObject<Record<string, unknown>>(response.data, ["overview", "kpis", "data"]);

    const revenueVal = Number(raw.revenue ?? raw.totalSales ?? raw.totalRevenue ?? 0);
    const totalSalesVal = Number(raw.totalSales ?? raw.revenue ?? raw.totalRevenue ?? 0);
    const ordersCountVal = Number(raw.ordersCount ?? raw.totalOrders ?? 0);
    const customersCountVal = Number(raw.customersCount ?? raw.totalCustomers ?? 0);
    const productsCountVal = Number(raw.productsCount ?? 0);
    const lowStockVal = Number(raw.lowStockProductsCount ?? raw.lowStockCount ?? 0);
    const pendingVal = Number(raw.pendingOrdersCount ?? 0);
    const discountsVal = Number(raw.discounts ?? 0);

    return {
      totalSales: totalSalesVal,
      revenue: revenueVal,
      ordersCount: ordersCountVal,
      customersCount: customersCountVal,
      productsCount: productsCountVal,
      lowStockProductsCount: lowStockVal,
      pendingOrdersCount: pendingVal,
      discounts: discountsVal,
      totalRevenue: revenueVal,
      totalOrders: ordersCountVal,
      totalCustomers: customersCountVal,
      averageOrderValue: ordersCountVal > 0 ? revenueVal / ordersCountVal : 0,
      revenueChangePct: typeof raw.revenueChangePct === "number" ? raw.revenueChangePct : undefined,
      ordersChangePct: typeof raw.ordersChangePct === "number" ? raw.ordersChangePct : undefined,
    };
  } catch (err: unknown) {
    throw new Error(getApiErrorMessage(err, tr("auto.20fcd1f2")), { cause: err });
  }
};

export const getSalesReport = async (days = 30): Promise<SalesReportData> => {
  try {
    const response = await apiClient.get("/api/v1/admin/dashboard/sales-report", {
      params: { days },
    });
    const data = response.data;
    if (data && typeof data === "object") {
      const chartData = Array.isArray(data.chartData) ? data.chartData : Array.isArray(data.sales) ? data.sales : [];
      return {
        period: days <= 7 ? "7d" : days <= 30 ? "30d" : days <= 90 ? "90d" : "1y",
        revenueChart: chartData.map((d: { date: string; sales?: number; revenue?: number }) => ({
          date: d.date,
          revenue: Number(d.sales ?? d.revenue ?? 0),
        })),
        ordersChart: chartData.map((d: { date: string; orders?: number }) => ({
          date: d.date,
          orders: Number(d.orders ?? 0),
        })),
        chartData,
        totalRevenue: Number(data.totalRevenue ?? 0),
        orderCount: Number(data.orderCount ?? data.ordersCount ?? 0),
      };
    }
  } catch (err: unknown) {
    throw new Error(getApiErrorMessage(err, tr("stats.salesReportFailed")), { cause: err });
  }

  return {
    period: days <= 7 ? "7d" : days <= 30 ? "30d" : days <= 90 ? "90d" : "1y",
    revenueChart: [],
    ordersChart: [],
    chartData: [],
    totalRevenue: 0,
    orderCount: 0,
  };
};

/**
 * GET /api/v1/admin/dashboard/top-products?limit
 * Returns [{ variantId, productName, sku, totalQuantitySold, totalRevenue }]
 */
export const getTopProductsStats = async (limit = 5): Promise<TopProductStat[]> => {
  try {
    const response = await apiClient.get("/api/v1/admin/dashboard/top-products", {
      params: { limit },
    });
    const items = unwrapArray<Record<string, unknown>>(response.data, ["topProducts", "products"]);

    return items.map((item) => {
      const pName = String(item.productName || item.name || item.productTitle || tr("auto.5401798d"));
      const qty = Number(item.totalQuantitySold ?? item.quantitySold ?? item.totalSold ?? 0);
      const rev = Number(item.totalRevenue ?? item.revenue ?? 0);

      return {
        variantId: item.variantId ? String(item.variantId) : null,
        productName: pName,
        name: pName,
        productTitle: pName,
        sku: item.sku ? String(item.sku) : undefined,
        totalQuantitySold: qty,
        quantitySold: qty,
        totalSold: qty,
        totalRevenue: rev,
        revenue: rev,
        id: item.id ? String(item.id) : item.productId ? String(item.productId) : undefined,
        productId: item.productId ? String(item.productId) : undefined,
      };
    });
  } catch (err: unknown) {
    throw new Error(getApiErrorMessage(err, tr("auto.af5dbc5b")), { cause: err });
  }
};

export const getInventoryAlerts = async (threshold?: number): Promise<InventoryAlertStat[]> => {
  try {
    const params: Record<string, unknown> = {};
    if (threshold !== undefined) params.threshold = threshold;
    const response = await apiClient.get("/api/v1/admin/dashboard/low-stock", { params });
    return unwrapArray<InventoryAlertStat>(response.data, ["lowStock", "inventoryAlerts", "alerts"]);
  } catch (err: unknown) {
    throw new Error(getApiErrorMessage(err, tr("stats.lowStockFailed")), { cause: err });
  }
};

export const getLowStockProductsStats = async (threshold?: number): Promise<LowStockProduct[]> => {
  return getInventoryAlerts(threshold);
};

export const getRecentOrdersStats = async (limit = 5): Promise<RecentOrderStat[]> => {
  try {
    const response = await apiClient.get("/api/v1/admin/dashboard/recent-orders", {
      params: { limit },
    });
    return unwrapArray<RecentOrderStat>(response.data, ["recentOrders", "orders"]);
  } catch (err: unknown) {
    throw new Error(getApiErrorMessage(err, tr("auto.07ad9f7d")), { cause: err });
  }
};

export default {
  getDashboardKpis,
  getDashboardAttention,
  getDashboardOverview,
  getSalesReport,
  getTopProductsStats,
  getInventoryAlerts,
  getLowStockProductsStats,
  getRecentOrdersStats,
};
