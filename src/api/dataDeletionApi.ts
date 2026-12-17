import apiClient from "./apiClient";
import { tr } from "../i18n/tr";
import { logSafe } from "../utils/logSafe";

export interface DataDeletionRequest {
  id: string;
  userId: string;
  status: "PENDING" | "APPROVED" | "REJECTED" | "pending" | "approved" | "rejected";
  reason?: string | null;
  adminNotes?: string | null;
  createdAt: string;
  updatedAt?: string;
  user?: {
    id: string;
    email: string;
    fullName?: string | null;
  } | null;
}

export interface GetDataDeletionRequestsResponse {
  requests: DataDeletionRequest[];
  total: number;
  page: number;
  totalPages: number;
}

/**
 * جلب قائمة طلبات حذف البيانات (GET /api/v1/admin/data-deletion-requests)
 */
export const getDataDeletionRequests = async (
  params: { status?: string; page?: number; limit?: number } = {},
): Promise<GetDataDeletionRequestsResponse> => {
  try {
    const response = await apiClient.get("/api/v1/admin/data-deletion-requests", { params });
    const resData = response.data;

    let list: DataDeletionRequest[] = [];
    let meta = { total: 0, page: params.page || 1, limit: params.limit || 10, totalPages: 1 };

    if (resData) {
      if (Array.isArray(resData.data)) {
        list = resData.data;
      } else if (Array.isArray(resData.requests)) {
        list = resData.requests;
      } else if (Array.isArray(resData)) {
        list = resData;
      }

      if (resData.meta) {
        meta = {
          total: resData.meta.total ?? list.length,
          page: resData.meta.page ?? (params.page || 1),
          limit: resData.meta.limit ?? (params.limit || 10),
          totalPages:
            (resData.meta.totalPages ?? Math.ceil((resData.meta.total || list.length) / (params.limit || 10))) || 1,
        };
      } else {
        meta.total = resData.total || list.length;
        meta.totalPages = Math.ceil(meta.total / meta.limit) || 1;
      }
    }

    return {
      requests: list,
      total: meta.total,
      page: meta.page,
      totalPages: meta.totalPages,
    };
  } catch (err: unknown) {
    const errObj = err as { response?: { data?: { message?: string; error?: string } } };
    const errorMsg = errObj?.response?.data?.message || errObj?.response?.data?.error || tr("auto.d83215ff");
    console.error("تعذر جلب طلبات حذف البيانات:", logSafe(err));
    throw new Error(errorMsg, { cause: err });
  }
};

/**
 * الموافقة على طلب حذف البيانات (PATCH /api/v1/admin/data-deletion-requests/:id/approve)
 */
export const approveDataDeletionRequest = async (id: string): Promise<DataDeletionRequest> => {
  try {
    const response = await apiClient.patch(`/api/v1/admin/data-deletion-requests/${encodeURIComponent(id)}/approve`);
    return response.data?.request || response.data?.data || response.data;
  } catch (err: unknown) {
    const errObj = err as { response?: { data?: { message?: string; error?: string } } };
    const errorMsg = errObj?.response?.data?.message || errObj?.response?.data?.error || tr("auto.edd1d8c8");
    console.error(`تعذر تنفيذ الموافقة على الحذف للطلب ${id}:`, logSafe(err));
    throw new Error(errorMsg, { cause: err });
  }
};

/**
 * رفض طلب حذف البيانات (PATCH /api/v1/admin/data-deletion-requests/:id/reject)
 */
export const rejectDataDeletionRequest = async (id: string, reason?: string): Promise<DataDeletionRequest> => {
  try {
    const payload = reason ? { adminNotes: reason } : {};
    const response = await apiClient.patch(
      `/api/v1/admin/data-deletion-requests/${encodeURIComponent(id)}/reject`,
      payload,
    );
    return response.data?.request || response.data?.data || response.data;
  } catch (err: unknown) {
    const errObj = err as { response?: { data?: { message?: string; error?: string } } };
    const errorMsg = errObj?.response?.data?.message || errObj?.response?.data?.error || tr("auto.9e194139");
    console.error(`تعذر تنفيذ الرفض للطلب ${id}:`, logSafe(err));
    throw new Error(errorMsg, { cause: err });
  }
};

export default {
  getDataDeletionRequests,
  approveDataDeletionRequest,
  rejectDataDeletionRequest,
};
