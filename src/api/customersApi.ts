import apiClient from "./apiClient";
import { exportOrderCustomers, type ExportResult } from "./exportApi";
import type { Order } from "./ordersApi";
import { calculateCustomerCategory, CUSTOMER_CATEGORY_CONFIG, type CustomerCategoryInfo } from "../utils/customerUtils";
import { tr } from "../i18n/tr";

/**
 * ملخص بيانات العميل
 */
export interface CustomerSummary {
  id: string;
  name: string;
  email: string;
  phone?: string;
  orders: Order[];
  totalOrdersCount: number;
  totalSpent: number;
  currency: string;
  firstOrderDate: string;
  lastOrderDate: string;
  category: CustomerCategoryInfo;
  deletedAt?: string | null;
  status?: string;
  isBlocked?: boolean;
}

export type CustomerTier = "NEW" | "REGULAR" | "VIP";

export interface GetCustomersParams {
  page?: number;
  limit?: number;
  search?: string;
  tier?: CustomerTier | "all";
  isBlocked?: boolean;
}

/**
 * الواجهة القادمة من الباك إند
 */
export interface BackendCustomer {
  id: string;
  firstName?: string;
  lastName?: string;
  name?: string;
  email: string;
  phone?: string;
  tier?: string;
  category?: string;
  status?: string;
  isBlocked?: boolean;
  totalOrdersCount?: number;
  ordersCount?: number;
  totalSpent?: number;
  currency?: string;
  firstOrderDate?: string;
  lastOrderDate?: string;
  createdAt?: string;
  updatedAt?: string;
  deletedAt?: string | null;
  orders?: Order[];
}

/**
 * تحويل عنصر العميل القادم من الباك إند إلى CustomerSummary
 */
export const normalizeBackendCustomer = (raw: BackendCustomer, fetchedOrders: Order[] = []): CustomerSummary => {
  const customerOrders = raw.orders && raw.orders.length > 0 ? raw.orders : fetchedOrders;

  const sortedOrders = [...customerOrders].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
  );

  const calculatedTotalSpent =
    raw.totalSpent ?? customerOrders.reduce((acc, curr) => acc + (Number(curr.totalAmount) || 0), 0);

  const totalOrdersCount = raw.totalOrdersCount ?? raw.ordersCount ?? customerOrders.length;

  const currency = raw.currency || customerOrders[0]?.currency || tr("auto.5c54bb48");

  const firstOrderDate = raw.firstOrderDate || sortedOrders[0]?.createdAt || raw.createdAt || new Date().toISOString();

  const lastOrderDate =
    raw.lastOrderDate ||
    sortedOrders[sortedOrders.length - 1]?.createdAt ||
    raw.updatedAt ||
    raw.createdAt ||
    new Date().toISOString();

  // تحديد تصنيف العميل
  let categoryInfo: CustomerCategoryInfo;
  const rawTier = (raw.tier || raw.category || "").toUpperCase();
  if (rawTier === "VIP") {
    categoryInfo = CUSTOMER_CATEGORY_CONFIG.vip;
  } else if (rawTier === "NEW") {
    categoryInfo = CUSTOMER_CATEGORY_CONFIG.new;
  } else if (rawTier === "REGULAR") {
    categoryInfo = CUSTOMER_CATEGORY_CONFIG.regular;
  } else if (customerOrders.length > 0) {
    categoryInfo = calculateCustomerCategory(customerOrders);
  } else {
    categoryInfo = CUSTOMER_CATEGORY_CONFIG.regular;
  }

  let isBlocked: boolean | undefined = undefined;
  if (typeof raw.isBlocked === "boolean") {
    isBlocked = raw.isBlocked;
  } else if (raw.status === "BLOCKED" || raw.status === "blocked") {
    isBlocked = true;
  }

  const composedName = [raw.firstName, raw.lastName].filter(Boolean).join(" ").trim();

  return {
    id: raw.id || raw.email,
    name: composedName || raw.name || raw.email.split("@")[0],
    email: raw.email,
    phone: raw.phone,
    orders: customerOrders,
    totalOrdersCount,
    totalSpent: calculatedTotalSpent,
    currency,
    firstOrderDate,
    lastOrderDate,
    category: categoryInfo,
    deletedAt: raw.deletedAt,
    status: raw.status,
    isBlocked,
  };
};

/**
 * جلب قائمة العملاء من نقطة النهاية: GET /api/v1/admin/customers
 * query: search?, status?, page?, limit?
 */
export interface GetCustomersListResponse {
  customers: CustomerSummary[];
  meta?: {
    total?: number;
    page?: number;
    limit?: number;
    totalPages?: number;
  };
}

const unwrapCustomerItems = (
  rawData: unknown,
): { items: BackendCustomer[]; meta?: GetCustomersListResponse["meta"] } => {
  if (Array.isArray(rawData)) return { items: rawData };
  if (rawData && typeof rawData === "object") {
    const record = rawData as Record<string, unknown>;
    if (Array.isArray(record.items))
      return {
        items: record.items as BackendCustomer[],
        meta: record.meta as GetCustomersListResponse["meta"],
      };
    if (Array.isArray(record.customers))
      return {
        items: record.customers as BackendCustomer[],
        meta: record.meta as GetCustomersListResponse["meta"],
      };
    if (Array.isArray(record.data))
      return {
        items: record.data as BackendCustomer[],
        meta: record.meta as GetCustomersListResponse["meta"],
      };
  }
  return { items: [] };
};

/**
 * جلب قائمة العملاء من نقطة النهاية: GET /api/v1/admin/customers
 * query: page?, limit?, search?, tier?, isBlocked?
 */
export const getCustomersList = async (params: GetCustomersParams = {}): Promise<CustomerSummary[]> => {
  const { page, limit, search = "", tier, isBlocked } = params;

  const queryParams: Record<string, unknown> = {};
  if (page) queryParams.page = page;
  if (limit) queryParams.limit = limit;
  if (search.trim()) queryParams.search = search.trim();
  if (tier && tier !== "all") queryParams.tier = tier;
  if (typeof isBlocked === "boolean") queryParams.isBlocked = isBlocked;

  const response = await apiClient.get("/api/v1/admin/customers", {
    params: queryParams,
  });

  const { items } = unwrapCustomerItems(response.data);
  return items.filter((item) => !item.deletedAt).map((item) => normalizeBackendCustomer(item));
};

/**
 * جلب بيانات عميل بالمعرّف: GET /api/v1/admin/customers/:id
 */
export const getCustomerById = async (id: string): Promise<CustomerSummary> => {
  const encodedId = encodeURIComponent(id);
  const response = await apiClient.get(`/api/v1/admin/customers/${encodedId}`);
  const rawCustomer: BackendCustomer = response.data?.customer || response.data?.data || response.data;

  if (!rawCustomer || (!rawCustomer.id && !rawCustomer.email)) {
    throw new Error(tr("auto.9c1e815e", { v0: id }));
  }

  let customerOrders: Order[];
  try {
    customerOrders = await getCustomerOrders(rawCustomer.id || id);
  } catch {
    customerOrders = rawCustomer.orders || [];
  }

  return normalizeBackendCustomer(rawCustomer, customerOrders);
};

/**
 * جلب بيانات عميل محدد بالبريد الإلكتروني عبر البحث في قائمة العملاء ثم جلب التفاصيل بالمعرّف
 */
export const getCustomerByEmail = async (email: string): Promise<CustomerSummary> => {
  const normalizedEmail = email.trim().toLowerCase();
  const matches = await getCustomersList({ search: normalizedEmail, page: 1, limit: 10 });
  const match = matches.find((customer) => customer.email.toLowerCase() === normalizedEmail) || matches[0];

  if (!match?.id) {
    throw new Error(tr("auto.a0875383", { v0: email }));
  }

  return getCustomerById(match.id);
};

/**
 * جلب طلبات عميل محدد من نقطة النهاية: GET /api/v1/admin/customers/:id/orders
 */
export const getCustomerOrders = async (customerId: string): Promise<Order[]> => {
  const encodedId = encodeURIComponent(customerId);
  const response = await apiClient.get(`/api/v1/admin/customers/${encodedId}/orders`);

  const rawData = response.data;
  if (Array.isArray(rawData)) {
    return rawData;
  }
  if (rawData && Array.isArray(rawData.orders)) {
    return rawData.orders;
  }
  if (rawData && Array.isArray(rawData.data)) {
    return rawData.data;
  }

  return [];
};

/**
 * حظر عميل (PATCH /api/v1/admin/customers/:id/block)
 */
export const blockCustomer = async (id: string): Promise<void> => {
  const encodedId = encodeURIComponent(id);
  await apiClient.patch(`/api/v1/admin/customers/${encodedId}/block`);
};

/**
 * إلغاء حظر عميل (PATCH /api/v1/admin/customers/:id/unblock)
 */
export const unblockCustomer = async (id: string): Promise<void> => {
  const encodedId = encodeURIComponent(id);
  await apiClient.patch(`/api/v1/admin/customers/${encodedId}/unblock`);
};

/**
 * حذف عميل (DELETE /api/v1/admin/customers/:id)
 */
export const deleteCustomer = async (id: string): Promise<void> => {
  const encodedId = encodeURIComponent(id);
  await apiClient.delete(`/api/v1/admin/customers/${encodedId}`);
};

export type CustomerExportTier = "NEW" | "REGULAR" | "VIP";

export interface CustomerExportFilters {
  search?: string;
  /** 'all' (the screen's "every tier") means no tier filter. */
  tier?: CustomerExportTier | "all";
}

/** Thrown when "export filtered customers" is asked with no filter at all: that is "export all customers". */
export class CustomerExportNoFiltersError extends Error {
  constructor() {
    super("No search or tier filter is set");
    this.name = "CustomerExportNoFiltersError";
  }
}

/** The query the filtered export sends: only what is really set, trimmed. */
export const buildFilteredCustomersExportParams = (filters: CustomerExportFilters): Record<string, string> => {
  const params: Record<string, string> = {};
  const search = filters.search?.trim();
  if (search) params.search = search;
  if (filters.tier && filters.tier !== "all") params.tier = filters.tier;
  return params;
};

/**
 * Export the customers that match the search and tier set on the screen: GET /api/v1/admin/customers/export?search=&tier=
 * The server applies the same rules as the list and returns every match (up to its row cap), not one page.
 * A filter that matches nothing makes no file (result.empty). With no filter set it refuses to run:
 * that request is "export all customers".
 */
export const exportFilteredCustomers = async (
  filters: CustomerExportFilters,
  format: "csv" | "xlsx" = "csv",
): Promise<ExportResult> => {
  const params = buildFilteredCustomersExportParams(filters);
  if (Object.keys(params).length === 0) throw new CustomerExportNoFiltersError();
  return exportOrderCustomers(params, format, { skipWhenEmpty: true });
};

/** Export every customer, whatever search or tier is set on the screen: no filter is ever sent. */
export const exportAllCustomers = async (format: "csv" | "xlsx" = "csv"): Promise<ExportResult> =>
  exportOrderCustomers({}, format);

/**
 * @deprecated use exportAllCustomers or exportFilteredCustomers (kept so older callers keep working).
 */
export const exportCustomers = async (
  params: Record<string, unknown> = {},
  format: "csv" | "xlsx" = "csv",
): Promise<void> => {
  await exportOrderCustomers(params, format);
};

/**
 * إرسال بريد إلكتروني لعميل (POST /api/v1/admin/customers/:id/email)
 */
export interface SendCustomerEmailPayload {
  subject: string;
  message: string;
}

export const sendCustomerEmail = async (
  customerId: string,
  payload: SendCustomerEmailPayload,
): Promise<{ success: boolean }> => {
  const encodedId = encodeURIComponent(customerId);
  const response = await apiClient.post(`/api/v1/admin/customers/${encodedId}/email`, {
    subject: payload.subject.trim(),
    message: payload.message.trim(),
  });
  return response.data || { success: true };
};

export interface CustomerActivityItem {
  id: string;
  type: string;
  title: string;
  date: string;
  details?: Record<string, unknown>;
}

/** RIV-REV-018: the timeline is read with a cursor (newest first); there is no total or page count. */
export interface CustomerActivityMeta {
  limit: number;
  hasMore: boolean;
  nextCursor: string | null;
}

export interface CustomerActivityResponse {
  data: CustomerActivityItem[];
  meta: CustomerActivityMeta;
}

type RawCustomerActivity = Record<string, unknown>;

/**
 * جلب سجل نشاط العميل (GET /api/v1/admin/customers/:id/activity?limit&cursor)
 * Pass the previous response's meta.nextCursor to get the next (older) page.
 */
export const getCustomerActivity = async (
  customerId: string,
  cursor: string | null = null,
  limit = 10,
): Promise<CustomerActivityResponse> => {
  const encodedId = encodeURIComponent(customerId);
  const response = await apiClient.get(`/api/v1/admin/customers/${encodedId}/activity`, {
    params: { limit, ...(cursor ? { cursor } : {}) },
  });

  const resData = response.data;
  const itemsList: RawCustomerActivity[] = Array.isArray(resData?.data) ? resData.data : [];
  const rawMeta = (resData && typeof resData === "object" ? resData.meta : null) as Record<string, unknown> | null;
  const nextCursor = typeof rawMeta?.nextCursor === "string" ? rawMeta.nextCursor : null;
  const meta: CustomerActivityMeta = {
    limit: Number(rawMeta?.limit ?? limit),
    hasMore: rawMeta?.hasMore === true && nextCursor !== null,
    nextCursor,
  };

  const sanitizedItems: CustomerActivityItem[] = itemsList.map((item, index) => ({
    id: String(item.id || item.activityId || `act-${index}`),
    type: String(item.type || item.actionType || "GENERIC"),
    title: String(item.title || item.action || item.type || tr("auto.dc725786")),
    date: String(item.date || item.createdAt || item.timestamp || new Date().toISOString()),
    details: item.details && typeof item.details === "object" ? (item.details as Record<string, unknown>) : undefined,
  }));

  return { data: sanitizedItems, meta };
};

export default {
  getCustomersList,
  getCustomerById,
  getCustomerByEmail,
  getCustomerOrders,
  blockCustomer,
  unblockCustomer,
  deleteCustomer,
  exportCustomers,
  exportAllCustomers,
  exportFilteredCustomers,
  sendCustomerEmail,
  getCustomerActivity,
};
