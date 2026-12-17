import apiClient from "./apiClient";
import { tr } from "../i18n/tr";
import { logSafe } from "../utils/logSafe";

export interface IntegrationResponse {
  success?: boolean;
  message?: string;
  exportedRows?: number;
  updatedRange?: string;
  [key: string]: unknown;
}

export type GoogleSheetsExportType = "orders" | "customers" | "products" | "inventory" | "sales-report";

/**
 * اختبار الاتصال بـ Google Sheets (POST /api/v1/admin/integrations/google-sheets/test)
 * The spreadsheet is chosen on the server (its own settings), so the request carries no sheet id:
 * the endpoint accepts only an optional `rowData` and rejects any other key with 400.
 * The server appends one test row to that sheet.
 */
export const testGoogleSheetsIntegration = async (): Promise<IntegrationResponse> => {
  try {
    const response = await apiClient.post("/api/v1/admin/integrations/google-sheets/test", {});
    return response.data?.data || response.data || {};
  } catch (err: unknown) {
    const errObj = err as { response?: { data?: { message?: string; error?: string } } };
    const errorMsg = errObj?.response?.data?.message || errObj?.response?.data?.error || tr("auto.5af9e676");
    console.error("خطأ اختبار الاتصال بـ Google Sheets:", logSafe(err));
    throw new Error(errorMsg, { cause: err });
  }
};

/**
 * تصدير البيانات إلى Google Sheets (POST /api/v1/admin/integrations/google-sheets/export/{type})
 */
export const exportResourceToGoogleSheets = async (type: GoogleSheetsExportType): Promise<IntegrationResponse> => {
  try {
    // `type` is the closed union GoogleSheetsExportType (orders | customers | ...), each a literal backend route.
    const response = await apiClient.post(`/api/v1/admin/integrations/google-sheets/export/${type}`);
    return response.data?.data || response.data || {};
  } catch (err: unknown) {
    const errObj = err as { response?: { data?: { message?: string; error?: string } } };
    const errorMsg =
      errObj?.response?.data?.message || errObj?.response?.data?.error || tr("auto.1195c5f5", { v0: type });
    console.error(`خطأ تصدير ${type} إلى Google Sheets:`, logSafe(err));
    throw new Error(errorMsg, { cause: err });
  }
};

export default {
  testGoogleSheetsIntegration,
  exportResourceToGoogleSheets,
};
