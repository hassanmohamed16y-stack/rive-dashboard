import apiClient from "./apiClient";
import { getApiErrorMessage } from "../utils/apiUtils";
import { tr } from "../i18n/tr";
import { logSafe } from "../utils/logSafe";

/**
 * أنواع الخصم حسب عقد الباك إند
 */
export type CouponType = "PERCENTAGE" | "FIXED_AMOUNT";

/**
 * نموذج الكوبون
 */
export interface Coupon {
  id: string;
  code: string;
  type: CouponType;
  value: number;
  expiresAt?: string;
  usageLimit?: number;
  usagePerCustomer?: number;
  minOrderAmount?: number;
  usedCount: number;
  isActive: boolean;
  createdAt: string;
  updatedAt?: string;
}

/**
 * بيانات إضافة/تعديل الكوبون
 */
export interface CouponInput {
  code: string;
  type: CouponType;
  value: number;
  expiresAt?: string;
  usageLimit?: number;
  usagePerCustomer?: number;
  minOrderAmount?: number;
  isActive?: boolean;
}

/**
 * استجابة قائمة الكوبونات
 */
export interface GetCouponsResponse {
  coupons: Coupon[];
  total: number;
  isFallback?: boolean;
}

/**
 * الحصول على مسار Endpoint الكوبونات
 */
export const getCouponsEndpoint = (): string => {
  return import.meta.env.VITE_COUPONS_ENDPOINT || "/api/v1/admin/coupons";
};

const normalizeCouponType = (type?: string): CouponType => {
  if (type === "FIXED_AMOUNT" || type === "FIXED") return "FIXED_AMOUNT";
  return "PERCENTAGE";
};

export const getCouponTypeLabel = (type: CouponType): string =>
  type === "PERCENTAGE" ? tr("auto.90227f64") : tr("auto.98046ae9");

export const normalizeCoupon = (coupon: Coupon): Coupon => ({
  ...coupon,
  type: normalizeCouponType(coupon.type),
  value: Number(coupon.value ?? 0),
  usedCount: Number(coupon.usedCount ?? 0),
  isActive: Boolean(coupon.isActive),
});

const unwrapCoupons = (data: unknown): Coupon[] => {
  if (Array.isArray(data)) return data as Coupon[];
  if (data && typeof data === "object") {
    const record = data as Record<string, unknown>;
    if (Array.isArray(record.items)) return record.items as Coupon[];
    if (Array.isArray(record.data)) return record.data as Coupon[];
    if (Array.isArray(record.coupons)) return record.coupons as Coupon[];
  }
  return [];
};

/**
 * جلب قائمة الكوبونات (GET /api/v1/admin/coupons)
 */
export const getCoupons = async (): Promise<GetCouponsResponse> => {
  const endpoint = getCouponsEndpoint();
  const response = await apiClient.get(endpoint);
  const list = unwrapCoupons(response.data).map(normalizeCoupon);

  const total = response.data?.meta?.total ?? response.data?.meta?.totalItems ?? response.data?.total ?? list.length;

  return {
    coupons: list,
    total: Number(total),
    isFallback: false,
  };
};

const buildCouponPayload = (input: Partial<CouponInput>): Record<string, unknown> => {
  const payload: Record<string, unknown> = {};
  if (input.code !== undefined && input.code.trim()) {
    payload.code = input.code.trim().toUpperCase();
  }
  if (input.type !== undefined) {
    // backend enum is PERCENTAGE | FIXED (the UI calls the second one FIXED_AMOUNT)
    payload.type = normalizeCouponType(input.type) === "FIXED_AMOUNT" ? "FIXED" : "PERCENTAGE";
  }
  if (input.value !== undefined && input.value !== null && !isNaN(Number(input.value))) {
    payload.value = Number(input.value);
  }
  if (input.expiresAt !== undefined && input.expiresAt !== null && input.expiresAt.trim() !== "") {
    payload.expiresAt = input.expiresAt.trim();
  }
  if (input.usageLimit !== undefined && input.usageLimit !== null && !isNaN(Number(input.usageLimit))) {
    payload.usageLimit = Math.max(1, Math.floor(Number(input.usageLimit)));
  }
  if (
    input.usagePerCustomer !== undefined &&
    input.usagePerCustomer !== null &&
    !isNaN(Number(input.usagePerCustomer))
  ) {
    payload.usagePerCustomer = Math.max(1, Math.floor(Number(input.usagePerCustomer)));
  }
  if (input.minOrderAmount !== undefined && input.minOrderAmount !== null && !isNaN(Number(input.minOrderAmount))) {
    payload.minOrderAmount = Number(input.minOrderAmount);
  }
  if (input.isActive !== undefined) {
    payload.isActive = Boolean(input.isActive);
  }
  return payload;
};

/**
 * إنشاء كوبون جديد (POST /api/v1/admin/coupons)
 */
export const createCoupon = async (input: CouponInput): Promise<Coupon> => {
  const endpoint = getCouponsEndpoint();
  const payload = buildCouponPayload({ ...input, isActive: input.isActive ?? true });

  try {
    const response = await apiClient.post(endpoint, payload);
    const created = response.data?.coupon || response.data?.data || response.data;
    if (created && (created.id || created.code)) {
      return normalizeCoupon(created);
    }
    throw new Error(tr("auto.527dc7ce"));
  } catch (err: unknown) {
    const errorMsg = getApiErrorMessage(err, tr("auto.e56a50e6"));
    console.error("تعذر إضافة الكوبون عبر السيرفر:", logSafe(err));
    throw new Error(errorMsg, { cause: err });
  }
};

/**
 * تعديل كوبون (PATCH /api/v1/admin/coupons/:id)
 */
export const updateCoupon = async (id: string, input: Partial<CouponInput>): Promise<Coupon> => {
  const endpoint = `${getCouponsEndpoint()}/${encodeURIComponent(id)}`;
  const payload = buildCouponPayload(input);

  try {
    const response = await apiClient.patch(endpoint, payload);
    const updated = response.data?.coupon || response.data?.data || response.data;
    if (updated) {
      return normalizeCoupon(updated);
    }
    throw new Error(tr("auto.15620d7a"));
  } catch (err: unknown) {
    const errorMsg = getApiErrorMessage(err, tr("auto.2c304389"));
    console.error(`تعذر تحديث الكوبون ${id} على السيرفر:`, logSafe(err));
    throw new Error(errorMsg, { cause: err });
  }
};

/**
 * تغيير حالة تفعيل الكوبون (PATCH /api/v1/admin/coupons/:id)
 */
export const toggleCouponStatus = async (id: string, newActiveState: boolean): Promise<Coupon> => {
  return updateCoupon(id, { isActive: newActiveState });
};

/**
 * التحقق من الكوبون (POST /api/v1/coupons/validate {code, subtotal})
 */
export const validateCoupon = async (
  code: string,
  subtotal: number,
): Promise<{ isValid: boolean; discountAmount?: number; message?: string }> => {
  try {
    const response = await apiClient.post("/api/v1/coupons/validate", {
      code: code.trim().toUpperCase(),
      subtotal,
    });
    return response.data?.data || response.data;
  } catch (err: unknown) {
    const errorMsg = getApiErrorMessage(err, tr("auto.012dc65f"));
    throw new Error(errorMsg, { cause: err });
  }
};

/**
 * حذف كوبون (DELETE /api/v1/admin/coupons/:id)
 */
export const deleteCoupon = async (id: string): Promise<void> => {
  const endpoint = `${getCouponsEndpoint()}`;
  try {
    await apiClient.delete(`${endpoint}/${encodeURIComponent(id)}`);
  } catch (err: unknown) {
    const errorMsg = getApiErrorMessage(err, tr("auto.3aeaab1d"));
    console.error(`تعذر حذف الكوبون ${id} من السيرفر:`, logSafe(err));
    throw new Error(errorMsg, { cause: err });
  }
};

export default {
  getCoupons,
  createCoupon,
  updateCoupon,
  toggleCouponStatus,
  validateCoupon,
  deleteCoupon,
  getCouponsEndpoint,
};
