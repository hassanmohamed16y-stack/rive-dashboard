import apiClient from "./apiClient";
import { getApiErrorMessage } from "../utils/apiUtils";
import { tr } from "../i18n/tr";

export interface AuditLogUser {
  id: string;
  fullName: string;
  email: string;
  role: string;
}

export interface AuditLogItem {
  id: string;
  userId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  changes: Record<string, unknown> | null;
  createdAt: string;
  user: AuditLogUser | null;
}

export interface AuditLogMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

export interface AuditLogResponse {
  items: AuditLogItem[];
  meta: AuditLogMeta;
}

export interface GetAuditLogsParams {
  userId?: string;
  action?: string;
  entityType?: string;
  entityId?: string;
  startDate?: string;
  endDate?: string;
  page?: number;
  limit?: number;
}

/**
 * Fetch system audit logs from backend endpoint GET /api/v1/admin/audit-logs
 */
export const getAuditLogs = async (params: GetAuditLogsParams = {}): Promise<AuditLogResponse> => {
  const queryParams: Record<string, string | number | boolean> = {};

  if (params.userId) queryParams.userId = params.userId;
  if (params.action?.trim()) queryParams.action = params.action.trim();
  if (params.entityType && params.entityType !== "all") queryParams.entityType = params.entityType;
  if (params.entityId) queryParams.entityId = params.entityId;
  if (params.startDate) queryParams.startDate = params.startDate;
  if (params.endDate) queryParams.endDate = params.endDate;
  if (params.page) queryParams.page = params.page;
  if (params.limit) queryParams.limit = params.limit;

  try {
    const response = await apiClient.get("/api/v1/admin/audit-logs", {
      params: queryParams,
    });
    const data = response.data;
    const items = Array.isArray(data?.items) ? data.items : Array.isArray(data?.data) ? data.data : [];
    return {
      items,
      meta: data?.meta,
    };
  } catch (err: unknown) {
    const errorMsg = getApiErrorMessage(err, tr("auto.c2c1ae79"));
    throw new Error(errorMsg, { cause: err });
  }
};

export default {
  getAuditLogs,
};
