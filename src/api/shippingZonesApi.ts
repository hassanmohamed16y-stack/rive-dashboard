import apiClient from "./apiClient";
import { tr } from "../i18n/tr";
import { logSafe } from "../utils/logSafe";

export interface ShippingZone {
  id: string;
  cityLabel: string;
  price: number;
  estimatedDays?: number;
  isActive?: boolean;
  sortOrder?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface ShippingZoneInput {
  cityLabel: string;
  price: number;
  estimatedDays?: number;
  isActive?: boolean;
  sortOrder?: number;
}

/**
 * جلب جميع مناطق الشحن للأدمن (GET /api/v1/shipping-zones/admin)
 */
export const getAdminShippingZones = async (): Promise<ShippingZone[]> => {
  try {
    const response = await apiClient.get("/api/v1/shipping-zones/admin");
    const data = response.data;
    if (Array.isArray(data)) return data;
    if (data && typeof data === "object") {
      if (Array.isArray(data.zones)) return data.zones;
      if (Array.isArray(data.shippingZones)) return data.shippingZones;
      if (Array.isArray(data.data)) return data.data;
      if (Array.isArray(data.items)) return data.items;
    }
    return [];
  } catch (err: unknown) {
    const errObj = err as { response?: { data?: { message?: string; error?: string } } };
    const errorMsg = errObj?.response?.data?.message || errObj?.response?.data?.error || tr("auto.d5ddde54");
    console.error("تعذر جلب مناطق الشحن:", logSafe(err));
    throw new Error(errorMsg, { cause: err });
  }
};

/**
 * إضافة منطقة شحن جديدة (POST /api/v1/shipping-zones)
 */
export const createShippingZone = async (zoneData: ShippingZoneInput): Promise<ShippingZone> => {
  try {
    const payload: Record<string, unknown> = {
      cityLabel: zoneData.cityLabel.trim(),
      price: Number(zoneData.price),
    };

    if (
      zoneData.estimatedDays !== undefined &&
      zoneData.estimatedDays !== null &&
      !isNaN(Number(zoneData.estimatedDays))
    ) {
      payload.estimatedDays = Number(zoneData.estimatedDays);
    }
    if (zoneData.isActive !== undefined) {
      payload.isActive = Boolean(zoneData.isActive);
    }
    if (zoneData.sortOrder !== undefined && zoneData.sortOrder !== null && !isNaN(Number(zoneData.sortOrder))) {
      payload.sortOrder = Number(zoneData.sortOrder);
    }

    const response = await apiClient.post("/api/v1/shipping-zones", payload);
    return response.data?.zone || response.data?.shippingZone || response.data?.data || response.data;
  } catch (err: unknown) {
    const errObj = err as { response?: { data?: { message?: string; error?: string } } };
    const errorMsg = errObj?.response?.data?.message || errObj?.response?.data?.error || tr("auto.f18fb6dd");
    console.error("تعذر إنشاء منطقة الشحن:", logSafe(err));
    throw new Error(errorMsg, { cause: err });
  }
};

/**
 * تحديث بيانات منطقة شحن (PATCH /api/v1/shipping-zones/:id)
 */
export const updateShippingZone = async (id: string, zoneData: Partial<ShippingZoneInput>): Promise<ShippingZone> => {
  try {
    const payload: Record<string, unknown> = {};

    if (zoneData.cityLabel !== undefined) payload.cityLabel = zoneData.cityLabel.trim();
    if (zoneData.price !== undefined) payload.price = Number(zoneData.price);
    if (
      zoneData.estimatedDays !== undefined &&
      zoneData.estimatedDays !== null &&
      !isNaN(Number(zoneData.estimatedDays))
    ) {
      payload.estimatedDays = Number(zoneData.estimatedDays);
    }
    if (zoneData.isActive !== undefined) payload.isActive = Boolean(zoneData.isActive);
    if (zoneData.sortOrder !== undefined && zoneData.sortOrder !== null && !isNaN(Number(zoneData.sortOrder))) {
      payload.sortOrder = Number(zoneData.sortOrder);
    }

    const response = await apiClient.patch(`/api/v1/shipping-zones/${encodeURIComponent(id)}`, payload);
    return response.data?.zone || response.data?.shippingZone || response.data?.data || response.data;
  } catch (err: unknown) {
    const errObj = err as { response?: { data?: { message?: string; error?: string } } };
    const errorMsg = errObj?.response?.data?.message || errObj?.response?.data?.error || tr("auto.3435585b");
    console.error(`تعذر تحديث منطقة الشحن ${id}:`, logSafe(err));
    throw new Error(errorMsg, { cause: err });
  }
};

/**
 * حذف نهائي لمنطقة شحن (DELETE /api/v1/shipping-zones/:id)
 */
export const deleteShippingZone = async (id: string): Promise<void> => {
  try {
    await apiClient.delete(`/api/v1/shipping-zones/${encodeURIComponent(id)}`);
  } catch (err: unknown) {
    const errObj = err as { response?: { data?: { message?: string; error?: string } } };
    const errorMsg = errObj?.response?.data?.message || errObj?.response?.data?.error || tr("auto.66a34161");
    console.error(`تعذر حذف منطقة الشحن ${id}:`, logSafe(err));
    throw new Error(errorMsg, { cause: err });
  }
};

/**
 * تعطيل منطقة شحن (PATCH /api/v1/shipping-zones/:id/deactivate)
 */
export const deactivateShippingZone = async (id: string): Promise<ShippingZone> => {
  try {
    const response = await apiClient.patch(`/api/v1/shipping-zones/${encodeURIComponent(id)}/deactivate`);
    return response.data?.zone || response.data?.shippingZone || response.data?.data || response.data;
  } catch (err: unknown) {
    const errObj = err as { response?: { data?: { message?: string; error?: string } } };
    const errorMsg = errObj?.response?.data?.message || errObj?.response?.data?.error || tr("auto.79b0e651");
    console.error(`تعذر تغيير تفعيل منطقة الشحن ${id}:`, logSafe(err));
    throw new Error(errorMsg, { cause: err });
  }
};

export default {
  getAdminShippingZones,
  createShippingZone,
  updateShippingZone,
  deleteShippingZone,
  deactivateShippingZone,
};
