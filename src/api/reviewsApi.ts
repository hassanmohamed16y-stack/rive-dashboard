import apiClient from "./apiClient";
import { tr } from "../i18n/tr";
import { logSafe } from "../utils/logSafe";

export interface Review {
  id: string;
  productId?: string;
  productName?: string;
  customerName?: string;
  customerEmail?: string;
  rating: number;
  comment?: string;
  content?: string;
  isApproved?: boolean;
  status?: string;
  createdAt?: string;
  product?: {
    id?: string;
    name?: string;
    imageUrl?: string;
  };
}

export interface ReviewsResponse {
  reviews: Review[];
  meta?: {
    total?: number;
    page?: number;
    limit?: number;
    totalPages?: number;
    [key: string]: unknown;
  };
}

/**
 * جلب جميع تقييمات المراجعات للأدمن (GET /api/v1/admin/reviews)
 */
export const getAdminReviews = async (
  isApproved?: boolean,
  page?: number,
  limit?: number,
  status?: string,
): Promise<ReviewsResponse> => {
  try {
    const params: Record<string, unknown> = {};
    if (isApproved !== undefined) {
      params.isApproved = isApproved;
    }
    if (status) params.status = status;
    if (page) params.page = page;
    if (limit) params.limit = limit;

    const response = await apiClient.get("/api/v1/admin/reviews", { params });
    const data = response.data;

    let reviews: Review[] = [];
    let meta: ReviewsResponse["meta"] | undefined;

    if (Array.isArray(data)) {
      reviews = data;
    }
    if (data && typeof data === "object") {
      if (Array.isArray(data.items)) reviews = data.items;
      else if (Array.isArray(data.reviews)) reviews = data.reviews;
      else if (Array.isArray(data.data)) reviews = data.data;
      if (data.meta && typeof data.meta === "object") meta = data.meta;
    }
    return { reviews, meta };
  } catch (err: unknown) {
    const errObj = err as { response?: { data?: { message?: string; error?: string } } };
    const errorMsg = errObj?.response?.data?.message || errObj?.response?.data?.error || tr("auto.6cde8512");
    console.error("تعذر جلب التقييمات:", logSafe(err));
    throw new Error(errorMsg, { cause: err });
  }
};

/**
 * الموافقة على تقييم (PATCH /api/v1/admin/reviews/:id/approve {isApproved})
 */
export const approveReview = async (id: string, isApproved: boolean = true): Promise<Review> => {
  try {
    const response = await apiClient.patch(`/api/v1/admin/reviews/${encodeURIComponent(id)}/approve`, { isApproved });
    return response.data?.review || response.data?.data || response.data;
  } catch (err: unknown) {
    const errObj = err as { response?: { data?: { message?: string; error?: string } } };
    const errorMsg = errObj?.response?.data?.message || errObj?.response?.data?.error || tr("auto.66b367b9");
    console.error(`تعذر الموافقة على التقييم ${id}:`, logSafe(err));
    throw new Error(errorMsg, { cause: err });
  }
};

/**
 * حذف تقييم (DELETE /api/v1/admin/reviews/:id)
 */
export const deleteReview = async (id: string): Promise<void> => {
  try {
    await apiClient.delete(`/api/v1/admin/reviews/${encodeURIComponent(id)}`);
  } catch (err: unknown) {
    const errObj = err as { response?: { data?: { message?: string; error?: string } } };
    const errorMsg = errObj?.response?.data?.message || errObj?.response?.data?.error || tr("auto.89728f23");
    console.error(`تعذر حذف التقييم ${id}:`, logSafe(err));
    throw new Error(errorMsg, { cause: err });
  }
};

export default {
  getAdminReviews,
  approveReview,
  deleteReview,
};
