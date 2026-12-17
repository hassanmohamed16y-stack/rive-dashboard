import apiClient from "./apiClient";
import { tr } from "../i18n/tr";
import { logSafe } from "../utils/logSafe";

export interface CartItem {
  id?: string;
  productId?: string;
  name?: string;
  productName?: string;
  price?: number;
  quantity?: number;
  size?: string;
  color?: string;
  imageUrl?: string;
}

export interface AbandonedCart {
  id: string;
  userId?: string;
  customerEmail?: string;
  customerName?: string;
  customerPhone?: string;
  items: CartItem[];
  totalAmount?: number;
  subtotal?: number;
  lastActiveAt?: string;
  updatedAt?: string;
  createdAt?: string;
  hoursInactive?: number;
}

export interface AbandonedCartsResponse {
  carts: AbandonedCart[];
  total: number;
  page: number;
  totalPages: number;
}

/**
 * جلب قائمة السلال المتروكة (GET /api/v1/admin/carts/abandoned)
 * query ONLY: inactivityMinutes (int 1-43200, default 30), page, limit (max 100)
 */
export const getAbandonedCarts = async (
  page = 1,
  limit = 10,
  inactivityMinutes = 30,
): Promise<AbandonedCartsResponse> => {
  try {
    const validMinutes = Math.min(Math.max(1, Math.floor(inactivityMinutes)), 43200);

    const response = await apiClient.get("/api/v1/admin/carts/abandoned", {
      params: {
        page,
        limit: Math.min(limit, 100),
        inactivityMinutes: validMinutes,
      },
    });

    const data = response.data;
    let list: AbandonedCart[] = [];

    if (Array.isArray(data)) {
      list = data;
    } else if (data && typeof data === "object") {
      if (Array.isArray(data.carts)) list = data.carts;
      else if (Array.isArray(data.data)) list = data.data;
      else if (Array.isArray(data.items)) list = data.items;
      else if (Array.isArray(data.abandonedCarts)) list = data.abandonedCarts;
    }

    // The backend returns { customer: { fullName, email }, customerPhone, lastActivityAt }.
    list = list.map((raw) => {
      const c = raw as AbandonedCart & {
        customer?: { fullName?: string; email?: string } | null;
        lastActivityAt?: string;
      };
      return {
        ...c,
        customerName: c.customerName ?? c.customer?.fullName ?? undefined,
        customerEmail: c.customerEmail ?? c.customer?.email ?? undefined,
        customerPhone: c.customerPhone ?? undefined,
        lastActiveAt: c.lastActiveAt ?? c.lastActivityAt,
      };
    });

    const total =
      typeof data === "object" && data ? data.total || data.count || data.meta?.total || list.length : list.length;
    const totalPages = typeof data === "object" && data?.totalPages ? data.totalPages : Math.ceil(total / limit) || 1;

    return {
      carts: list,
      total,
      page: typeof data === "object" && data?.page ? data.page : page,
      totalPages,
    };
  } catch (err: unknown) {
    const errObj = err as { response?: { data?: { message?: string; error?: string } } };
    const errorMsg = errObj?.response?.data?.message || errObj?.response?.data?.error || tr("auto.89ece5c2");
    console.error("تعذر جلب السلال المتروكة:", logSafe(err));
    throw new Error(errorMsg, { cause: err });
  }
};

export default {
  getAbandonedCarts,
};
