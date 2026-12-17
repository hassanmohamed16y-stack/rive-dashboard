import axios from "axios";
import apiClient from "./apiClient";

export type ExportFormat = "csv" | "xlsx";

export const CUSTOMERS_EXPORT_ENDPOINT = "/api/v1/admin/customers/export";
export const PAYMENTS_EXPORT_ENDPOINT = "/api/v1/admin/payments/export";
export const ORDERS_EXPORT_ENDPOINT = "/api/v1/admin/orders/export";

/**
 * Query keys these export endpoints accept (the backend's ExportCustomersQueryDto and
 * ExportPaymentsQueryDto, without `format`, which exportReport adds). The backend rejects any
 * other key with 400, so a key outside this list is stopped here, with a clear message,
 * instead of failing at the server. The API contract test compares this list with e2e/contract.json.
 */
export const EXPORT_QUERY_KEYS: Readonly<Record<string, readonly string[]>> = {
  [CUSTOMERS_EXPORT_ENDPOINT]: ["search", "tier", "startDate", "from", "endDate", "to"],
  [PAYMENTS_EXPORT_ENDPOINT]: ["paymentStatus", "startDate", "from", "endDate", "to"],
  [ORDERS_EXPORT_ENDPOINT]: ["status", "paymentStatus", "search", "startDate", "from", "endDate", "to"],
};

/** Payment states the backend export accepts (enum PaymentStatus). */
export const BACKEND_PAYMENT_STATUSES = ["PENDING", "PAID", "FAILED", "REFUNDED"] as const;
export type BackendPaymentStatus = (typeof BACKEND_PAYMENT_STATUSES)[number];

/**
 * The payments screen filters with lower-case states ('paid'); the backend wants the enum value
 * ('PAID'). An unknown value throws: sending it would be a 400, and dropping it would export
 * everything while the screen shows a filter.
 */
export const toBackendPaymentStatus = (value: string): BackendPaymentStatus => {
  const upper = value.trim().toUpperCase();
  const known = BACKEND_PAYMENT_STATUSES.find((status) => status === upper);
  if (!known) throw new Error(`Unsupported payment status for export: ${value}`);
  return known;
};

/** Params for the payments export: nothing for "all", the mapped state otherwise. */
export const buildPaymentsExportParams = (filter: string): Record<string, string> =>
  filter === "all" ? {} : { paymentStatus: toBackendPaymentStatus(filter) };

/** Order states the backend orders export accepts (enum OrderStatus). */
export const BACKEND_ORDER_STATUSES = [
  "PENDING",
  "CONFIRMED",
  "PROCESSING",
  "PAID",
  "SHIPPED",
  "DELIVERED",
  "CANCELLED",
  "REFUNDED",
  "EXPIRED",
] as const;

/**
 * RIV-REV-034: the orders screen filters with lower-case states and a search box. The export gets the SAME filters (state and
 * search) in the backend's spelling. An unknown state throws instead of being dropped: dropping it would export every order
 * while the screen shows a filter.
 */
export const buildOrdersExportParams = (filters: { search?: string; status?: string }): Record<string, string> => {
  const params: Record<string, string> = {};
  const search = filters.search?.trim();
  if (search) params.search = search;
  if (filters.status && filters.status !== "all") {
    const upper = filters.status.trim().toUpperCase();
    const known = BACKEND_ORDER_STATUSES.find((st) => st === upper);
    if (!known) throw new Error(`Unsupported order status for export: ${filters.status}`);
    params.status = known;
  }
  return params;
};

const assertSupportedQuery = (endpoint: string, params: Record<string, unknown>) => {
  const allowed = EXPORT_QUERY_KEYS[endpoint];
  if (!allowed) return;
  const unsupported = Object.keys(params).filter((key) => !allowed.includes(key));
  if (unsupported.length > 0) {
    throw new Error(`Unsupported export filter(s) for ${endpoint}: ${unsupported.join(", ")}`);
  }
};

const blobToText = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(blob);
  });

/** A blob request that fails has its JSON error body inside a Blob: read it so the message is not lost. */
const readBlobErrorBody = async (err: unknown): Promise<void> => {
  if (!axios.isAxiosError(err) || !(err.response?.data instanceof Blob)) return;
  try {
    err.response.data = JSON.parse(await blobToText(err.response.data));
  } catch {
    // Not JSON: keep the original error.
  }
};

/**
 * تصدير التقارير من الباك إند وتنزيل الملف في المتصفح تلقائياً
 */
/** What an export answered with (the customers export reports its size in headers). */
export interface ExportResult {
  /** The server matched nothing and `skipWhenEmpty` was set: no file was made. */
  empty: boolean;
  /** Rows matched / rows in the file, when the server said. */
  totalMatched?: number;
  count?: number;
  /** The file holds only the first rows of a larger result (the server's row cap). */
  truncated: boolean;
}

const headerNumber = (headers: Record<string, unknown> | undefined, name: string): number | undefined => {
  const raw = headers?.[name];
  const n = typeof raw === "string" || typeof raw === "number" ? Number(raw) : NaN;
  return Number.isInteger(n) && n >= 0 ? n : undefined;
};

export const exportReport = async (
  endpoint: string,
  params: Record<string, unknown> = {},
  format: ExportFormat = "csv",
  defaultFilename: string = "export",
  method: "GET" | "POST" = "GET",
  options: { skipWhenEmpty?: boolean } = {},
): Promise<ExportResult> => {
  const isPost = method === "POST";
  assertSupportedQuery(endpoint, params);

  let response;
  try {
    response = isPost
      ? await apiClient.post(endpoint, { ...params, format }, { responseType: "blob" })
      : await apiClient.get(endpoint, {
          params: {
            ...params,
            format,
          },
          responseType: "blob",
        });
  } catch (err) {
    await readBlobErrorBody(err);
    throw err;
  }

  const totalMatched = headerNumber(response.headers, "x-export-total-matched");
  const count = headerNumber(response.headers, "x-export-count");
  const truncated = String(response.headers?.["x-export-truncated"] ?? "") === "true";
  // A filter that matches nothing: say so instead of handing over a file with only a header row.
  if (options.skipWhenEmpty && totalMatched === 0) {
    return { empty: true, totalMatched, count, truncated: false };
  }

  const mimeType =
    format === "xlsx" ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" : "text/csv;charset=utf-8;";

  const blob = new Blob([response.data], { type: mimeType });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;

  let filename = `${defaultFilename}_${new Date().toISOString().split("T")[0]}.${format}`;
  const disposition = response.headers?.["content-disposition"];
  if (disposition && disposition.includes("filename=")) {
    const matches = /filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/.exec(disposition);
    if (matches && matches[1]) {
      filename = matches[1].replace(/['"]/g, "");
    }
  }

  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.URL.revokeObjectURL(url);
  return { empty: false, totalMatched, count, truncated };
};

export const exportOrders = (params: Record<string, unknown> = {}, format: ExportFormat = "csv") =>
  exportReport(ORDERS_EXPORT_ENDPOINT, params, format, "orders_report");

export const exportOrderCustomers = (
  params: Record<string, unknown> = {},
  format: ExportFormat = "csv",
  options: { skipWhenEmpty?: boolean } = {},
) => exportReport(CUSTOMERS_EXPORT_ENDPOINT, params, format, "customers_report", "GET", options);

export const exportOrderPayments = (params: Record<string, unknown> = {}, format: ExportFormat = "csv") =>
  exportReport(PAYMENTS_EXPORT_ENDPOINT, params, format, "payments_report");

export default {
  exportReport,
  exportOrders,
  exportOrderCustomers,
  exportOrderPayments,
};
