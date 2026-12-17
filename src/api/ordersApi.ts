import axios from "axios";
import apiClient from "./apiClient";
import { getApiErrorMessage } from "../utils/apiUtils";
import { tr } from "../i18n/tr";
import type { AdminRefund } from "./refundsApi";
import type { ReturnRequest } from "./returnsApi";
import { logSafe } from "../utils/logSafe";

/**
 * حالات الطلب المدعومة من الباك إند
 */
export type OrderStatus = "pending" | "confirmed" | "processing" | "shipped" | "delivered" | "cancelled" | "refunded";

/**
 * حالات الدفع (Payment Statuses)
 */
export type PaymentStatus = "paid" | "pending" | "failed" | "refunded";

/**
 * تسميات حالات الطلب
 */
export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  get pending() {
    return tr("auto.8aed060f");
  },
  get confirmed() {
    return tr("auto.44048fac");
  },
  get processing() {
    return tr("auto.045cd127");
  },
  get shipped() {
    return tr("auto.f79140d3");
  },
  get delivered() {
    return tr("auto.ea16c0e6");
  },
  get cancelled() {
    return tr("auto.91b1e145");
  },
  get refunded() {
    return tr("auto.425adea9");
  },
};

/**
 * الحصول على تسمية حالة الطلب بالعربية من القيمة (سواء uppercase أو lowercase)
 */
export const getOrderStatusLabel = (status?: string): string => {
  if (!status) return "";
  const lower = status.toLowerCase() as OrderStatus;
  return ORDER_STATUS_LABELS[lower] || status;
};

/**
 * تسميات حالات الدفع
 */
export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  get paid() {
    return tr("auto.a49bd76b");
  },
  get pending() {
    return tr("auto.d6e7dcde");
  },
  get failed() {
    return tr("auto.205b7e1d");
  },
  get refunded() {
    return tr("auto.425adea9");
  },
};

/**
 * قائمة حالات الطلب للفلترة
 */
export const ALL_ORDER_STATUSES: { value: OrderStatus; label: string }[] = [
  {
    value: "pending",
    get label() {
      return tr("auto.8aed060f");
    },
  },
  {
    value: "confirmed",
    get label() {
      return tr("auto.44048fac");
    },
  },
  {
    value: "processing",
    get label() {
      return tr("auto.045cd127");
    },
  },
  {
    value: "shipped",
    get label() {
      return tr("auto.f79140d3");
    },
  },
  {
    value: "delivered",
    get label() {
      return tr("auto.ea16c0e6");
    },
  },
  {
    value: "cancelled",
    get label() {
      return tr("auto.91b1e145");
    },
  },
  {
    value: "refunded",
    get label() {
      return tr("auto.425adea9");
    },
  },
];

/**
 * الانتقالات المسموحة بين حالات الطلب (نفس قواعد السيرفر في orders.service).
 * المفاتيح بأحرف صغيرة؛ 'paid' و'expired' حالات سيرفر لا يضبطها الأدمن يدويًا.
 */
export const ALLOWED_ORDER_TRANSITIONS: Record<string, string[]> = {
  pending: ["confirmed", "paid", "cancelled", "expired"],
  confirmed: ["processing", "paid", "cancelled"],
  processing: ["shipped", "paid", "cancelled"],
  paid: ["confirmed", "processing", "shipped", "refunded"],
  shipped: ["delivered", "refunded"],
  delivered: ["refunded"],
  cancelled: [],
  refunded: [],
  expired: [],
};

/**
 * الحالات التي يمكن اختيارها من الحالة الحالية (تشمل الحالة الحالية نفسها)
 */
export const getSelectableOrderStatuses = (
  current: string,
  payment?: { paymentMethod?: string; paymentStatus?: string },
): { value: OrderStatus; label: string }[] => {
  const allowed = ALLOWED_ORDER_TRANSITIONS[current.toLowerCase()] ?? [];
  return ALL_ORDER_STATUSES.filter(
    (st) =>
      st.value === current ||
      (allowed.includes(st.value) && (st.value !== "refunded" || canMarkRefundedManually(payment))),
  );
};

/** الدفع بالكارت عبر Paymob (يُرد المبلغ فقط من زر الاسترداد، لا من تغيير الحالة) */
export const isCardPayment = (paymentMethod?: string): boolean => {
  const pm = (paymentMethod || "").toLowerCase();
  return pm === "online" || pm === "card" || pm === "paymob" || pm === "credit_card";
};

/**
 * BL-01: "مسترجع" من قائمة الحالة متاح فقط لطلبات الدفع خارج النظام (الدفع عند الاستلام /
 * التحويل) التي تم تحصيل مبلغها؛ السيرفر يطبق نفس القاعدة. طلبات الكارت تُسترد بزر الاسترداد.
 * بدون معلومات الدفع لا نعرض الخيار (الأكثر أمانًا).
 */
export const canMarkRefundedManually = (payment?: { paymentMethod?: string; paymentStatus?: string }): boolean =>
  Boolean(payment?.paymentMethod) &&
  !isCardPayment(payment?.paymentMethod) &&
  (payment?.paymentStatus || "").toLowerCase() === "paid";

/**
 * متغير أو منتج داخل الطلب
 */
export interface ProductVariantInfo {
  id?: string;
  sku?: string;
  size?: string;
  colorHex?: string;
  price?: number | string;
  product?: {
    id?: string;
    name?: string;
    slug?: string;
  };
}

/**
 * منتج داخل الطلب
 */
export interface OrderItem {
  id: string;
  quantity: number;
  unitPrice: number | string;
  totalPrice: number | string;
  productVariant?: ProductVariantInfo;
  name?: string;
  price?: number | string;
  image?: string;
  sku?: string;
}

/**
 * بيانات العميل (كائن اختياري للتوافق)
 */
export interface CustomerInfo {
  name?: string;
  email?: string;
  phone?: string;
}

/**
 * عنوان الشحن (كائن اختياري للتوافق)
 */
export interface ShippingAddressInfo {
  street?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  country?: string;
  notes?: string;
}

/**
 * الملاحظة الداخلية
 */
export interface InternalNote {
  id: string;
  entityType?: string;
  entityId?: string;
  note?: string;
  notes?: string;
  content?: string;
  createdBy?: string | { id?: string; name?: string; fullName?: string };
  createdAt?: string;
  updatedAt?: string;
}

/**
 * سجل تغيير حالة الطلب
 */
export interface StatusHistoryItem {
  id: string;
  status: OrderStatus;
  statusLabel: string;
  timestamp: string;
  note?: string;
  notes?: string;
  changedBy?: string;
}

/** The backend's answer to "can this card order be refunded now?" (Phase 4C). */
export interface RefundEligibility {
  allowed: boolean;
  code:
    | null
    | "REFUND_ALREADY_REFUNDED"
    | "REFUND_IN_PROGRESS"
    | "REFUND_OUTCOME_UNKNOWN"
    | "REFUND_NOT_ALLOWED"
    | "REFUND_REQUIRES_APPROVED_RETURN";
  returnId: string | null;
}

/**
 * نموذج الطلب الخطي (Flat Order)
 */
export interface Order {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  /** Every refund attempt of the order (admin order detail, Phase 4B) */
  refunds?: AdminRefund[];
  /** Return / exchange requests of this order, newest first (Phase 4C) */
  returns?: ReturnRequest[];
  /**
   * Whether the Refund action can be used now, decided by the backend (Phase 4C). null: not a card
   * payment. Missing: this admin cannot refund or the server is older.
   */
  refundEligibility?: RefundEligibility | null;
  paymentStatus?: PaymentStatus;
  paymentMethod?: string;
  /** إنستا باي / فودافون كاش: صورة التحويل اللي الزبونة بعتتها */
  paymentProofUrl?: string | null;
  paymentProofAt?: string | null;
  reservationExpiresAt?: string | null;
  codFee?: number | string;
  subtotal?: number | string;
  discount?: number | string;
  shippingFee?: number | string;
  totalAmount: number | string;
  customerName?: string;
  customerEmail?: string;
  shippingAddress?: string | ShippingAddressInfo;
  shippingCity?: string;
  shippingCountry?: string;
  shippingPhone?: string;
  shippingZipCode?: string;
  carrier?: string;
  trackingNumber?: string;
  trackingUrl?: string;
  notes?: string;
  couponCode?: string;
  createdAt: string;
  updatedAt: string;
  items: OrderItem[];

  // الحقول الفرعية المساندة للحفاظ على أمان الوصول
  customer?: CustomerInfo;
  history?: StatusHistoryItem[];
  paymobTransactionId?: string;
  paymobOrderId?: string;
  stripePaymentIntentId?: string;
  refundId?: string;
  refundedAt?: string;
  deletedAt?: string | null;
  currency?: string;
  shippingCompany?: string;
  internalNotes?: string;
}

/**
 * معايير البحث عن الطلبات (البارامترات المقبولة من الباك إند فقط)
 */
export interface GetOrdersParams {
  page?: number;
  limit?: number;
  search?: string;
  status?: OrderStatus | "all";
  paymentStatus?: PaymentStatus | "all";
  startDate?: string;
  endDate?: string;
}

export interface PaginationMeta {
  total?: number;
  totalItems?: number;
  totalCount?: number;
  page?: number;
  limit?: number;
  totalPages?: number;
}

/**
 * استجابة قائمة الطلبات
 */
export interface GetOrdersResponse {
  orders: Order[];
  totalCount: number;
  page: number;
  totalPages: number;
  meta?: PaginationMeta;
  isFallback?: boolean;
}

const toValidOrderStatus = (status?: string): OrderStatus => {
  const normalized = String(status || "PENDING").toLowerCase();
  return normalized in ORDER_STATUS_LABELS ? (normalized as OrderStatus) : "pending";
};

/**
 * توحيد استجابة الطلب وتحويل الحالات إلى حروف صغيرة للعرض
 */
export const normalizeOrder = (order: Order): Order => {
  if (!order) return order;
  const statusLower = toValidOrderStatus(order.status);

  const items = Array.isArray(order.items)
    ? order.items.map((item) => {
        const uPrice = Number(item.unitPrice ?? item.price ?? 0);
        const qty = Number(item.quantity ?? 0);
        const tPrice = Number(item.totalPrice ?? uPrice * qty);
        const name = item.productVariant?.product?.name || item.name || "-";
        const sku = item.productVariant?.sku || item.sku || "-";
        return {
          ...item,
          quantity: qty,
          unitPrice: uPrice,
          totalPrice: tPrice,
          price: uPrice,
          name,
          sku,
        };
      })
    : [];

  const custName = order.customerName || order.customer?.name || "";
  const custEmail = order.customerEmail || order.customer?.email || "";
  const custPhone = order.shippingPhone || order.customer?.phone || "";

  const shipStreet =
    typeof order.shippingAddress === "string" ? order.shippingAddress : order.shippingAddress?.street || "";

  return {
    ...order,
    status: statusLower,
    paymentStatus: order.paymentStatus ? (order.paymentStatus.toLowerCase() as PaymentStatus) : undefined,
    subtotal: Number(order.subtotal ?? 0),
    discount: Number(order.discount ?? 0),
    shippingFee: Number(order.shippingFee ?? 0),
    codFee: Number(order.codFee ?? 0),
    totalAmount: Number(order.totalAmount ?? 0),
    customerName: custName,
    customerEmail: custEmail,
    shippingPhone: custPhone,
    customer: {
      name: custName,
      email: custEmail,
      phone: custPhone,
    },
    shippingAddress:
      typeof order.shippingAddress === "string"
        ? order.shippingAddress
        : {
            street: shipStreet,
            city: order.shippingCity || order.shippingAddress?.city || "",
            country: order.shippingCountry || order.shippingAddress?.country || "",
            postalCode: order.shippingZipCode || order.shippingAddress?.postalCode || "",
          },
    items,
    history: Array.isArray(order.history)
      ? order.history.map((h) => {
          const historyStatus = toValidOrderStatus(h.status);
          return {
            ...h,
            status: historyStatus,
            statusLabel: h.statusLabel || getOrderStatusLabel(historyStatus),
          };
        })
      : [],
  };
};

/**
 * الحصول على مسار Endpoint الطلبات
 */
export const getOrdersEndpoint = (): string => {
  return import.meta.env.VITE_ORDERS_ENDPOINT || "/api/v1/admin/orders";
};

const unwrapOrderList = (data: unknown): { items: Order[]; meta?: PaginationMeta } => {
  if (Array.isArray(data)) return { items: data as Order[] };
  if (data && typeof data === "object") {
    const record = data as Record<string, unknown>;
    if (Array.isArray(record.items))
      return { items: record.items as Order[], meta: record.meta as PaginationMeta | undefined };
    if (Array.isArray(record.orders))
      return { items: record.orders as Order[], meta: record.meta as PaginationMeta | undefined };
    if (Array.isArray(record.data))
      return { items: record.data as Order[], meta: record.meta as PaginationMeta | undefined };
  }
  return { items: [] };
};

/**
 * جلب قائمة الطلبات مع الفلترة والترقيم (GET /api/v1/admin/orders)
 */
export const getOrders = async (params: GetOrdersParams = {}): Promise<GetOrdersResponse> => {
  const { page = 1, limit = 10, search = "", status = "all", paymentStatus = "all", startDate, endDate } = params;
  const endpoint = getOrdersEndpoint();

  const mappedStatus = status !== "all" ? status.toUpperCase() : undefined;
  const mappedPaymentStatus = paymentStatus !== "all" ? paymentStatus.toUpperCase() : undefined;

  const queryParams: Record<string, unknown> = {
    page,
    limit: Math.min(limit, 100),
  };
  if (mappedStatus) queryParams.status = mappedStatus;
  if (mappedPaymentStatus) queryParams.paymentStatus = mappedPaymentStatus;
  if (search && search.trim()) queryParams.search = search.trim();
  if (startDate) queryParams.startDate = startDate;
  if (endDate) queryParams.endDate = endDate;

  try {
    const response = await apiClient.get(endpoint, {
      params: queryParams,
    });

    const { items, meta } = unwrapOrderList(response.data);
    const orders = items.filter((o) => !o.deletedAt).map((o) => normalizeOrder(o));
    const totalCount = Number(meta?.total ?? meta?.totalItems ?? meta?.totalCount ?? orders.length);
    const currentPage = Number(meta?.page ?? page);
    const pageLimit = Number(meta?.limit ?? limit);

    return {
      orders,
      totalCount,
      page: currentPage,
      totalPages: Number((meta?.totalPages ?? (pageLimit > 0 ? Math.ceil(totalCount / pageLimit) : 1)) || 1),
      meta,
      isFallback: false,
    };
  } catch (error: unknown) {
    console.error("تعذر جلب الطلبات من الـ API:", logSafe(error));
    throw new Error(getApiErrorMessage(error, tr("auto.fe9fe2e0")), { cause: error });
  }
};

/** RIV-REV-021: payment totals over ALL orders, computed by the server (GET /api/v1/admin/orders/payments-summary). */
export interface PaymentsSummary {
  byStatus: Record<"PENDING" | "PAID" | "FAILED" | "REFUNDED", { count: number; totalAmount: string }>;
  paid: { count: number; totalAmount: string; withTransactionId: number; withoutTransactionId: number };
  generatedAt: string;
}

const SUMMARY_STATUSES = ["PENDING", "PAID", "FAILED", "REFUNDED"] as const;

const isCount = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0;

/** A summary is used only when every field the page reads is present and well-formed; anything else is an error, never zeros. */
export const parsePaymentsSummary = (data: unknown): PaymentsSummary => {
  const d = data as Partial<PaymentsSummary> | null | undefined;
  const ok =
    d != null &&
    typeof d === "object" &&
    typeof d.generatedAt === "string" &&
    d.paid != null &&
    isCount(d.paid.count) &&
    isCount(d.paid.withTransactionId) &&
    isCount(d.paid.withoutTransactionId) &&
    !Number.isNaN(Number(d.paid.totalAmount)) &&
    d.byStatus != null &&
    SUMMARY_STATUSES.every(
      (s) =>
        d.byStatus?.[s] != null && isCount(d.byStatus[s].count) && !Number.isNaN(Number(d.byStatus[s].totalAmount)),
    );
  if (!ok) throw new Error("payments summary response is malformed");
  return d as PaymentsSummary;
};

export const getPaymentsSummary = async (): Promise<PaymentsSummary> => {
  try {
    const response = await apiClient.get(`${getOrdersEndpoint()}/payments-summary`);
    return parsePaymentsSummary(response.data);
  } catch (error: unknown) {
    throw new Error(getApiErrorMessage(error, tr("auto.fe9fe2e0")), { cause: error });
  }
};

/**
 * جلب تفاصيل طلب محدد (GET /api/v1/admin/orders/:id)
 */
export const getOrderById = async (orderId: string): Promise<Order> => {
  const endpoint = `${getOrdersEndpoint()}/${encodeURIComponent(orderId)}`;

  try {
    const response = await apiClient.get(endpoint);
    if (response.data?.order) {
      return normalizeOrder(response.data.order);
    } else if (response.data?.data) {
      return normalizeOrder(response.data.data);
    } else if (response.data?.id) {
      return normalizeOrder(response.data);
    }
    throw new Error(tr("auto.c24cdde9", { v0: orderId }));
  } catch (error: unknown) {
    console.error(`تعذر جلب تفاصيل الطلب ${orderId} من السيرفر:`, logSafe(error));
    throw new Error(getApiErrorMessage(error, tr("auto.ab614465", { v0: orderId })), { cause: error });
  }
};

/**
 * تحديث بيانات الشحن للطلب (PATCH /api/v1/admin/orders/:id/shipping)
 */
export const updateOrderShippingInfo = async (
  orderId: string,
  shippingData: {
    trackingNumber?: string;
    carrier?: string;
    shippingAddress?: string;
    shippingCity?: string;
    shippingPhone?: string;
  },
): Promise<Order> => {
  const endpoint = `${getOrdersEndpoint()}/${encodeURIComponent(orderId)}/shipping`;
  const payload: Record<string, string> = {};
  if (shippingData.trackingNumber !== undefined) payload.trackingNumber = shippingData.trackingNumber;
  if (shippingData.carrier !== undefined) payload.carrier = shippingData.carrier;
  if (shippingData.shippingAddress !== undefined) payload.shippingAddress = shippingData.shippingAddress;
  if (shippingData.shippingCity !== undefined) payload.shippingCity = shippingData.shippingCity;
  if (shippingData.shippingPhone !== undefined) payload.shippingPhone = shippingData.shippingPhone;

  try {
    const response = await apiClient.patch(endpoint, payload);
    if (response.data?.order) {
      return normalizeOrder(response.data.order);
    } else if (response.data?.data) {
      return normalizeOrder(response.data.data);
    } else if (response.data?.id) {
      return normalizeOrder(response.data);
    }
    throw new Error(tr("auto.3b7f53ce"));
  } catch (error: unknown) {
    const errorMsg = getApiErrorMessage(error, tr("auto.6bad5dec"));
    console.error(`تعذر تحديث بيانات الشحن للطلب ${orderId}:`, logSafe(error));
    throw new Error(errorMsg, { cause: error });
  }
};

/**
 * جلب الملاحظات الداخلية لكيان معين (GET /api/v1/admin/internal-notes?entityType=order&entityId=)
 */
export const getInternalNotes = async (
  entityType: "Order" | "User" | string = "Order",
  entityId: string,
): Promise<InternalNote[]> => {
  try {
    const formattedEntityType = entityType.toLowerCase() === "user" ? "User" : "Order";
    const response = await apiClient.get("/api/v1/admin/internal-notes", {
      params: { entityType: formattedEntityType, entityId },
    });
    const data = response.data;
    let list: InternalNote[] = [];
    if (Array.isArray(data)) {
      list = data;
    } else if (data && typeof data === "object") {
      if (Array.isArray(data.internalNotes)) list = data.internalNotes;
      else if (Array.isArray(data.notes)) list = data.notes;
      else if (Array.isArray(data.data)) list = data.data;
      else if (Array.isArray(data.items)) list = data.items;
    }
    return list.sort((a, b) => {
      const dateA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const dateB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return dateB - dateA;
    });
  } catch (error) {
    // P2d-19: a failed load is an error, not "no notes"; callers decide how to tell the user
    console.warn("تعذر جلب الملاحظات الداخلية من السيرفر:", logSafe(error));
    throw error;
  }
};

/**
 * إنشاء ملاحظة داخلية (POST /api/v1/admin/internal-notes)
 * body ONLY { content*, entityType* ("Order" or "User"), entityId* }
 */
export const createInternalNote = async (
  entityType: "Order" | "User" | string = "Order",
  entityId: string,
  noteText: string,
): Promise<InternalNote> => {
  const formattedEntityType = entityType.toLowerCase() === "user" ? "User" : "Order";
  const response = await apiClient.post("/api/v1/admin/internal-notes", {
    content: noteText.trim(),
    entityType: formattedEntityType,
    entityId,
  });
  return response.data?.note || response.data?.internalNote || response.data?.data || response.data;
};

/**
 * تعديل ملاحظة داخلية (PATCH /api/v1/admin/internal-notes/:id)
 * body ONLY { content }
 */
export const updateInternalNote = async (id: string, noteText: string): Promise<InternalNote> => {
  const response = await apiClient.patch(`/api/v1/admin/internal-notes/${encodeURIComponent(id)}`, {
    content: noteText.trim(),
  });
  return response.data?.note || response.data?.internalNote || response.data?.data || response.data;
};

/**
 * حذف ملاحظة داخلية (DELETE /api/v1/admin/internal-notes/:id)
 */
export const deleteInternalNote = async (id: string): Promise<void> => {
  await apiClient.delete(`/api/v1/admin/internal-notes/${encodeURIComponent(id)}`);
};

/**
 * تحديث الملاحظات الداخلية للطلب (تتوافق مع الاستخدامات السابقة)
 */
export const updateOrderInternalNotes = async (orderId: string, internalNotes: string): Promise<Order> => {
  try {
    await createInternalNote("order", orderId, internalNotes);
    const currentOrder = await getOrderById(orderId);
    return {
      ...currentOrder,
      internalNotes,
    };
  } catch (error: unknown) {
    const errorMsg = getApiErrorMessage(error, tr("auto.242e713c"));
    console.error(`تعذر تحديث الملاحظات الداخلية للطلب ${orderId}:`, logSafe(error));
    throw new Error(errorMsg, { cause: error });
  }
};

/**
 * تحديث حالة الطلب (PATCH /api/v1/admin/orders/:id/status {status})
 */
export const updateOrderStatus = async (orderId: string, newStatus: OrderStatus | string): Promise<Order> => {
  const endpoint = `${getOrdersEndpoint()}/${encodeURIComponent(orderId)}/status`;
  const formattedStatus = newStatus.toUpperCase();

  try {
    const response = await apiClient.patch(endpoint, {
      status: formattedStatus,
    });
    if (response.data?.order) {
      return normalizeOrder(response.data.order);
    } else if (response.data?.data) {
      return normalizeOrder(response.data.data);
    } else if (response.data?.id) {
      return normalizeOrder(response.data);
    }
    throw new Error(tr("auto.85430c02"));
  } catch (error: unknown) {
    const errorMsg = getApiErrorMessage(error, tr("auto.4284c8f1"));
    console.error(`تعذر تحديث حالة الطلب ${orderId}:`, logSafe(error));
    throw new Error(errorMsg, { cause: error });
  }
};

/**
 * تحصيل مبلغ الدفع عند الاستلام (PATCH /api/v1/admin/orders/:id/cod-collected)
 */
/** طلب بالتحويل (إنستا باي / فودافون كاش) */
export const isTransferPayment = (method?: string | null): boolean =>
  ["INSTAPAY", "VODAFONE_CASH"].includes(String(method ?? "").toUpperCase());

/**
 * تأكيد إن فلوس التحويل وصلت (PATCH /admin/orders/:id/confirm-transfer): الطلب بيبقى مدفوع.
 */
export const confirmTransferPayment = async (orderId: string): Promise<Order> => {
  const endpoint = `${getOrdersEndpoint()}/${encodeURIComponent(orderId)}/confirm-transfer`;
  try {
    const response = await apiClient.patch(endpoint);
    const data = response.data?.order ?? response.data?.data ?? response.data;
    if (data?.id) return normalizeOrder(data);
    throw new Error(tr("transferPayments.confirm"));
  } catch (error: unknown) {
    throw new Error(getApiErrorMessage(error, tr("common.error")), { cause: error });
  }
};

export const markCodCollected = async (orderId: string): Promise<Order> => {
  const endpoint = `${getOrdersEndpoint()}/${encodeURIComponent(orderId)}/cod-collected`;

  try {
    const response = await apiClient.patch(endpoint);
    if (response.data?.order) {
      return normalizeOrder(response.data.order);
    } else if (response.data?.data) {
      return normalizeOrder(response.data.data);
    } else if (response.data?.id) {
      return normalizeOrder(response.data);
    }
    throw new Error(tr("auto.7981f35c"));
  } catch (error: unknown) {
    const errorMsg = getApiErrorMessage(error, tr("auto.d6782bfb"));
    console.error(`تعذر تحصيل مبلغ COD للطلب ${orderId}:`, logSafe(error));
    throw new Error(errorMsg, { cause: error });
  }
};

/**
 * حذف طلب نهائيًا (DELETE /api/v1/admin/orders/:id)
 * الكمية اللي الطلب لسه حاجزها بترجع للمخزون في الباك اند
 */
export const deleteOrder = async (orderId: string): Promise<void> => {
  try {
    await apiClient.delete(`${getOrdersEndpoint()}/${encodeURIComponent(orderId)}`);
  } catch (error: unknown) {
    throw new Error(getApiErrorMessage(error, tr("orders.deleteFailed")), { cause: error });
  }
};

/**
 * نتيجة طلب الاسترداد كما يحددها السيرفر (ADM-01). لا تُعتبر العملية ناجحة إلا إذا
 * أكد السيرفر أن Paymob أعاد المبلغ (status = CONFIRMED). أي نتيجة غير مؤكدة
 * (UNKNOWN / قيد التنفيذ / انقطاع الاتصال) تعني: تحقق قبل إعادة المحاولة.
 *
 * - confirmed:        Paymob أعاد المبلغ.
 * - failed:           Paymob رفض الاسترداد؛ لم يُرد أي مبلغ ويمكن إعادة المحاولة.
 * - unknown:          لم يتأكد السيرفر من النتيجة؛ راجع لوحة Paymob قبل أي محاولة.
 * - in_progress:      يوجد استرداد قيد التنفيذ لهذا الطلب.
 * - already_refunded: الطلب مسترد بالفعل.
 * - rejected:         رفض السيرفر الطلب قبل التواصل مع Paymob (بيانات/صلاحيات)؛ لم يتحرك أي مبلغ.
 * - key_reused:       مفتاح Idempotency مستخدم لاسترداد آخر؛ لم يُرسل شيء لـ Paymob. يُعاد تحميل الطلب
 *                     ويُستخدم مفتاح جديد في المحاولة التالية (لا إعادة إرسال تلقائية).
 * - ambiguous:        لم تصل نتيجة واضحة (انقطاع، مهلة، خطأ خادم، رد غير متوقع).
 */
export type RefundOutcomeKind =
  "confirmed" | "failed" | "unknown" | "in_progress" | "already_refunded" | "rejected" | "key_reused" | "ambiguous";

export interface RefundOutcome {
  kind: RefundOutcomeKind;
  /** رسالة السيرفر (إن وُجدت) */
  message?: string;
  refundId?: string;
  refundedAmount?: number;
  /** true إذا أعاد السيرفر نتيجة محفوظة لنفس Idempotency-Key */
  replayed?: boolean;
  httpStatus?: number;
}

/** المهلة أطول من مهلة السيرفر مع Paymob (30 ثانية) حتى لا نقطع طلبًا ما زال يعمل. */
export const REFUND_REQUEST_TIMEOUT_MS = 60_000;

/** الأكواد التي يرسلها السيرفر مع أخطاء الاسترداد */
const REFUND_ERROR_CODES: Record<string, RefundOutcomeKind> = {
  REFUND_FAILED: "failed",
  REFUND_OUTCOME_UNKNOWN: "unknown",
  REFUND_IN_PROGRESS: "in_progress",
  REFUND_ALREADY_REFUNDED: "already_refunded",
  REFUND_KEY_REUSED: "key_reused",
  // Phase 4C: refused before Paymob (no money moved): the return is not approved yet.
  REFUND_REQUIRES_APPROVED_RETURN: "rejected",
  // The order is not in a state that can be refunded (or changed under the request). The server
  // refuses this before it calls Paymob, so it is a clear rejection, never "outcome unknown".
  REFUND_NOT_ALLOWED: "rejected",
  // Batch 3.2 (P2-A-003): a refund after shipping is the value of the approved return's items, decided by the
  // server. These are all refused before Paymob is called (no money moved).
  REFUND_AMOUNT_MISMATCH: "rejected",
  REFUND_RETURN_ITEMS_INVALID: "rejected",
  REFUND_EXCEEDS_ORDER_TOTAL: "rejected",
};

/** حالة صف الاسترداد في رد ناجح (2xx) */
const REFUND_ROW_STATUS: Record<string, RefundOutcomeKind> = {
  CONFIRMED: "confirmed",
  FAILED: "failed",
  UNKNOWN: "unknown",
  PENDING: "in_progress",
  PROCESSING: "in_progress",
};

/** Thrown when the browser cannot give secure random numbers: no refund key is made (and no refund sent). */
export class SecureRandomUnavailableError extends Error {
  constructor() {
    super("Secure randomness is not available in this browser");
    this.name = "SecureRandomUnavailableError";
  }
}

/** A version 4 UUID built from 16 secure random bytes. */
const uuidV4FromBytes = (bytes: Uint8Array): string => {
  const b = Uint8Array.from(bytes);
  b[6] = (b[6] & 0x0f) | 0x40; // version 4
  b[8] = (b[8] & 0x3f) | 0x80; // RFC 4122 variant
  const hex = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
};

/**
 * مفتاح فريد لكل نية استرداد؛ يُعاد استخدامه عند إعادة المحاولة بعد نتيجة غير مؤكدة.
 * Secure randomness only (randomUUID, else getRandomValues). Never Math.random: a guessable or repeated
 * key could replay or collide with another refund. Throws SecureRandomUnavailableError when neither exists.
 */
/** The part of the Web Crypto object this needs (also what tests pass in). */
export type SecureRandomSource = Partial<Pick<typeof globalThis.crypto, "randomUUID" | "getRandomValues">>;

export const createRefundIdempotencyKey = (
  cryptoSource: SecureRandomSource | null | undefined = globalThis.crypto,
): string => {
  if (cryptoSource && typeof cryptoSource.randomUUID === "function") {
    return `admin-refund-${cryptoSource.randomUUID()}`;
  }
  if (cryptoSource && typeof cryptoSource.getRandomValues === "function") {
    return `admin-refund-${uuidV4FromBytes(cryptoSource.getRandomValues(new Uint8Array(16)))}`;
  }
  throw new SecureRandomUnavailableError();
};

/** يحوّل رد السيرفر الناجح (2xx) إلى نتيجة، دون افتراض أن كل 2xx تعني نجاح الاسترداد. */
export const classifyRefundResponse = (data: unknown, httpStatus?: number): RefundOutcome => {
  const body = (data && typeof data === "object" ? data : {}) as Record<string, unknown>;
  const status = typeof body.status === "string" ? body.status.toUpperCase() : undefined;
  const base: RefundOutcome = {
    kind: "ambiguous",
    httpStatus,
    refundId: typeof body.refundId === "string" ? body.refundId : undefined,
    refundedAmount:
      body.refundedAmount !== undefined && body.refundedAmount !== null ? Number(body.refundedAmount) : undefined,
    replayed: body.replayed === true ? true : undefined,
  };
  if (status) {
    return { ...base, kind: REFUND_ROW_STATUS[status] ?? "ambiguous" };
  }
  // سيرفر أقدم بدون حقل status: كان يرد success:true فقط بعد موافقة Paymob.
  if (body.success === true) return { ...base, kind: "confirmed" };
  return base;
};

/** يحوّل خطأ طلب الاسترداد إلى نتيجة آمنة. */
export const classifyRefundError = (error: unknown): RefundOutcome => {
  if (!axios.isAxiosError(error) || !error.response) {
    // انقطاع الاتصال / انتهاء المهلة / إلغاء: لا نعرف إن كان السيرفر نفّذ الطلب.
    return { kind: "ambiguous" };
  }
  const httpStatus = error.response.status;
  const data = (error.response.data ?? {}) as { code?: unknown; error?: unknown; message?: unknown };
  const serverMessage =
    typeof data.error === "string" ? data.error : typeof data.message === "string" ? data.message : undefined;
  const code = typeof data.code === "string" ? data.code : undefined;
  // F-01: the backend refuses a refund below the order total. The dashboard only ever sends the full
  // amount, so this means a stale page or a direct call; nothing was sent to Paymob.
  if (code === "REFUND_PARTIAL_NOT_SUPPORTED") {
    return { kind: "rejected", message: tr("refundOutcome.partialNotSupported"), httpStatus };
  }
  if (code && REFUND_ERROR_CODES[code]) {
    return { kind: REFUND_ERROR_CODES[code], message: serverMessage, httpStatus };
  }
  // سيرفر أقدم بدون code: نفس الرسائل الثابتة.
  if (serverMessage?.startsWith("Could not confirm")) return { kind: "unknown", message: serverMessage, httpStatus };
  if (serverMessage === "Failed to process refund with Paymob")
    return { kind: "failed", message: serverMessage, httpStatus };
  if (serverMessage === "Order has already been refunded")
    return { kind: "already_refunded", message: serverMessage, httpStatus };
  if (httpStatus === 409 || httpStatus >= 500) {
    // تعارض أو خطأ خادم: قد يكون الاسترداد قد بدأ.
    return { kind: "ambiguous", message: serverMessage, httpStatus };
  }
  // 400/401/403/404/422 بدون code: رفض قبل التواصل مع Paymob (لم يتحرك أي مبلغ).
  return { kind: "rejected", message: getApiErrorMessage(error, tr("refundOutcome.rejected")), httpStatus };
};

/**
 * إجراء عملية استرجاع للمبلغ (Refund) للطلب (POST /api/v1/admin/orders/:id/refund {amount})
 * مع Idempotency-Key: إرسال نفس المفتاح مرة أخرى لا يستدعي Paymob مرتين.
 * لا يرمي أخطاء: يعيد نتيجة صريحة، ولا يعيد إرسال الطلب تلقائيًا أبدًا.
 */
export const refundOrder = async (
  orderId: string,
  amount: number | undefined,
  idempotencyKey: string,
): Promise<RefundOutcome> => {
  const endpoint = `${getOrdersEndpoint()}/${encodeURIComponent(orderId)}/refund`;
  const payload: { amount?: number } = {};
  if (amount !== undefined && amount !== null) payload.amount = Number(amount);

  try {
    const response = await apiClient.post(endpoint, payload, {
      headers: { "Idempotency-Key": idempotencyKey },
      timeout: REFUND_REQUEST_TIMEOUT_MS,
    });
    return classifyRefundResponse(response.data, response.status);
  } catch (error: unknown) {
    console.error(`تعذر تأكيد استرجاع المبلغ للطلب ${orderId}:`, logSafe(error));
    return classifyRefundError(error);
  }
};

export default {
  getOrders,
  getPaymentsSummary,
  getOrderById,
  updateOrderShippingInfo,
  updateOrderInternalNotes,
  getInternalNotes,
  createInternalNote,
  updateInternalNote,
  deleteInternalNote,
  updateOrderStatus,
  markCodCollected,
  refundOrder,
  getOrderStatusLabel,
  getOrdersEndpoint,
};

export type ManualOrderChannel = "WHATSAPP" | "INSTAGRAM" | "FACEBOOK" | "TIKTOK" | "PHONE" | "STORE" | "OTHER";

export interface CreateManualOrderInput {
  channel: ManualOrderChannel;
  customerName: string;
  shippingPhone: string;
  shippingAddress?: string;
  shippingCity?: string;
  shippingFee?: number;
  discount?: number;
  paid?: boolean;
  notes?: string;
  items: { productVariantId: string; quantity: number }[];
}

/**
 * تسجيل طلب يدوي لبيع تم خارج الموقع (POST /api/v1/admin/orders/manual)
 */
export const createManualOrder = async (input: CreateManualOrderInput): Promise<Order> => {
  try {
    const response = await apiClient.post(`${getOrdersEndpoint()}/manual`, input);
    return normalizeOrder(response.data?.order ?? response.data?.data ?? response.data);
  } catch (error: unknown) {
    throw new Error(getApiErrorMessage(error, "تعذر تسجيل الطلب"), { cause: error });
  }
};
