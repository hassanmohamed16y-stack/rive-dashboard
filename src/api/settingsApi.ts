import axios from "axios";
import apiClient from "./apiClient";
import { getApiErrorMessage } from "../utils/apiUtils";
import { tr } from "../i18n/tr";
import { logSafe } from "../utils/logSafe";

/**
 * بيانات طلب تغيير كلمة السر
 */
export interface ChangePasswordInput {
  currentPassword?: string;
  newPassword?: string;
  confirmPassword?: string;
}

/**
 * إعدادات المتجر العامة المطابقة للباك إند
 */
export interface StoreSettings {
  storeName: string;
  logoUrl?: string;
  /** صورة قسم فلسفة RIVÉ في الصفحة الرئيسية */
  brandStoryImageUrl?: string | null;
  phone?: string;
  email?: string;
  address?: string;
  facebookUrl?: string;
  instagramUrl?: string;
  whatsappNumber?: string;
  tiktokUrl?: string;
  isMaintenanceMode?: boolean;
  minimumOrderAmount?: number;
  businessHours?: string;
  codEnabled?: boolean;
  codFee?: number;
  codMaxAmount?: number | null;
  freeShippingThreshold?: number;
  /** الدفع بالبطاقة في صفحة الدفع (مقفول لحد ما يبقى في حساب دفع شغال) */
  cardPaymentEnabled?: boolean;
  /** Read-only, from the server: the switch above AND the server payment gate (what customers get). */
  cardPaymentAvailable?: boolean;
  /** Read-only, from the server: whether the server payment gate is open. Never sent back. */
  cardPaymentGateOpen?: boolean;
  instapayEnabled?: boolean;
  /** عنوان إنستا باي أو الرقم اللي الزباين بيحولوا عليه */
  instapayAddress?: string | null;
  vodafoneCashEnabled?: boolean;
  vodafoneCashNumber?: string | null;
  /** رقم Meta Pixel (أرقام بس)، فاضي = مقفول */
  metaPixelId?: string | null;
}

/**
 * نموذج وضع الصيانة
 */
export interface MaintenanceModeResponse {
  maintenanceMode?: boolean;
  enabled?: boolean;
  message?: string;
}

/**
 * الحصول على مسار Endpoint إعدادات المتجر
 */
export const getSettingsEndpoint = (): string => {
  const envEndpoint = import.meta.env.VITE_SETTINGS_ENDPOINT;
  const legacyEndpoints = [
    "/api/admin/settings",
    "/api/admin/settings/",
    "/api/admin/settings/site",
    "/api/admin/settings/site/",
    "/api/settings",
    "/api/settings/",
    "/api/v1/admin/site-settings",
  ];
  if (!envEndpoint || legacyEndpoints.includes(envEndpoint)) {
    return "/api/v1/settings/site";
  }
  return envEndpoint;
};

/**
 * تغيير كلمة المرور (POST /api/v1/auth/change-password)
 */
export const changePassword = async (input: ChangePasswordInput): Promise<{ success: boolean; message: string }> => {
  const endpoint = import.meta.env.VITE_CHANGE_PASSWORD_ENDPOINT || "/api/v1/auth/change-password";

  try {
    const response = await apiClient.post(endpoint, {
      currentPassword: input.currentPassword,
      newPassword: input.newPassword,
    });
    return {
      success: true,
      message: response.data?.message || tr("auto.9bb900c1"),
    };
  } catch (err: unknown) {
    const errorMessage =
      axios.isAxiosError(err) && (err.response?.data?.message || err.response?.data?.error)
        ? err.response.data.message || err.response.data.error
        : tr("auto.543e341e");
    return {
      success: false,
      message: errorMessage,
    };
  }
};

/**
 * جلب إعدادات المتجر العامة (GET /api/v1/settings/site)
 */
export const getStoreSettings = async (): Promise<StoreSettings> => {
  const endpoint = getSettingsEndpoint();
  try {
    const response = await apiClient.get(endpoint);
    const data = response.data?.settings || response.data?.siteSettings || response.data?.data || response.data;
    if (data) {
      return {
        ...data,
        storeName: data.storeName || "",
      };
    }
    throw new Error(tr("auto.eb780cce"));
  } catch (err: unknown) {
    const errObj = err as { response?: { data?: { message?: string; error?: string } } };
    const errorMsg = errObj?.response?.data?.message || errObj?.response?.data?.error || tr("auto.15cb9d63");
    console.error("تعذر جلب إعدادات المتجر من الباك إند:", logSafe(err));
    throw new Error(errorMsg, { cause: err });
  }
};

/**
 * تحديث إعدادات المتجر العامة (PATCH /api/v1/settings/site)
 */
export const updateStoreSettings = async (settings: Partial<StoreSettings>): Promise<StoreSettings> => {
  const endpoint = getSettingsEndpoint();
  const payload = {
    storeName: settings.storeName,
    logoUrl: settings.logoUrl || undefined,
    // "" تشيل الصورة، فبتتبعت زي ما هي
    brandStoryImageUrl:
      settings.brandStoryImageUrl === undefined || settings.brandStoryImageUrl === null
        ? undefined
        : settings.brandStoryImageUrl,
    phone: settings.phone || undefined,
    email: settings.email || undefined,
    address: settings.address || undefined,
    facebookUrl: settings.facebookUrl || undefined,
    instagramUrl: settings.instagramUrl || undefined,
    whatsappNumber: settings.whatsappNumber || undefined,
    tiktokUrl: settings.tiktokUrl || undefined,
    // P2d-4: maintenance mode is changed only by the kill switch (updateMaintenanceMode). This form is loaded once, so
    // sending its copy would silently switch maintenance off again.
    minimumOrderAmount:
      settings.minimumOrderAmount !== undefined && settings.minimumOrderAmount !== null
        ? Number(settings.minimumOrderAmount)
        : undefined,
    businessHours: settings.businessHours || undefined,
    codEnabled: settings.codEnabled !== undefined ? Boolean(settings.codEnabled) : undefined,
    codFee: settings.codFee !== undefined && settings.codFee !== null ? Number(settings.codFee) : undefined,
    codMaxAmount:
      settings.codMaxAmount !== undefined
        ? settings.codMaxAmount === null || settings.codMaxAmount === ("" as unknown)
          ? null
          : Number(settings.codMaxAmount)
        : undefined,
    freeShippingThreshold:
      settings.freeShippingThreshold !== undefined && settings.freeShippingThreshold !== null
        ? Number(settings.freeShippingThreshold)
        : undefined,
    cardPaymentEnabled: settings.cardPaymentEnabled !== undefined ? Boolean(settings.cardPaymentEnabled) : undefined,
    instapayEnabled: settings.instapayEnabled !== undefined ? Boolean(settings.instapayEnabled) : undefined,
    // "" بتمسح العنوان، فبتتبعت زي ما هي
    instapayAddress:
      settings.instapayAddress === undefined || settings.instapayAddress === null
        ? undefined
        : settings.instapayAddress.trim(),
    vodafoneCashEnabled: settings.vodafoneCashEnabled !== undefined ? Boolean(settings.vodafoneCashEnabled) : undefined,
    vodafoneCashNumber:
      settings.vodafoneCashNumber === undefined || settings.vodafoneCashNumber === null
        ? undefined
        : settings.vodafoneCashNumber.replace(/\s+/g, ""),
    // "" بتقفل البيكسل
    metaPixelId:
      settings.metaPixelId === undefined || settings.metaPixelId === null ? undefined : settings.metaPixelId.trim(),
  };

  try {
    const response = await apiClient.patch(endpoint, payload);
    const data = response.data?.settings || response.data?.siteSettings || response.data?.data || response.data;
    if (data) {
      return {
        ...data,
        storeName: data.storeName || settings.storeName || "",
      };
    }
    throw new Error(tr("auto.4597c8d9"));
  } catch (err: unknown) {
    const errorMsg = getApiErrorMessage(err, tr("auto.2a2f5ca0"));
    console.error("تعذر تحديث إعدادات المتجر على الباك إند:", logSafe(err));
    throw new Error(errorMsg, { cause: err });
  }
};

/**
 * جلب حالة وضع الصيانة (GET /api/v1/admin/maintenance-mode)
 */
export const getMaintenanceMode = async (): Promise<MaintenanceModeResponse> => {
  try {
    const response = await apiClient.get("/api/v1/admin/maintenance-mode");
    return response.data;
  } catch (err) {
    console.warn("تعذر جلب وضع الصيانة من الخادم:", logSafe(err));
    return { maintenanceMode: false, enabled: false };
  }
};

/**
 * تحديث وضع الصيانة (PUT /api/v1/admin/maintenance-mode)
 * يقبل فقط { "maintenanceMode": boolean }
 */
export const updateMaintenanceMode = async (maintenanceMode: boolean): Promise<MaintenanceModeResponse> => {
  try {
    const response = await apiClient.put("/api/v1/admin/maintenance-mode", {
      maintenanceMode,
    });
    return response.data;
  } catch (err: unknown) {
    const errorMsg = getApiErrorMessage(err, tr("auto.234773d8"));
    console.error("تعذر تحديث وضع الصيانة:", logSafe(err));
    throw new Error(errorMsg, { cause: err });
  }
};

/**
 * جلب حالة إجبار 2FA (GET /api/v1/admin/settings/enforce-2fa)
 */
export const getEnforce2FA = async (): Promise<boolean> => {
  try {
    const response = await apiClient.get("/api/v1/admin/settings/enforce-2fa");
    const data = response.data;
    if (typeof data === "boolean") return data;
    if (data && typeof data === "object") {
      if (typeof data.enforce2FAGlobally === "boolean") return data.enforce2FAGlobally;
      if (typeof data.enforce2FA === "boolean") return data.enforce2FA;
      if (typeof data.enabled === "boolean") return data.enabled;
      if (typeof data.enforce_2fa === "boolean") return data.enforce_2fa;
    }
    return false;
  } catch (err: unknown) {
    const errorMsg = getApiErrorMessage(err, tr("auto.36394ab5"));
    console.error("تعذر جلب إعداد إجبار 2FA:", logSafe(err));
    throw new Error(errorMsg, { cause: err });
  }
};

/**
 * تحديث حالة إجبار 2FA (PUT /api/v1/admin/settings/enforce-2fa {enforce2FAGlobally})
 * The backend accepts only `enforce2FAGlobally` and rejects any other key with 400.
 */
export const updateEnforce2FA = async (enforce2FA: boolean): Promise<boolean> => {
  try {
    const response = await apiClient.put("/api/v1/admin/settings/enforce-2fa", {
      enforce2FAGlobally: enforce2FA,
    });
    const data = response.data;
    let resBool = enforce2FA;
    if (typeof data === "boolean") resBool = data;
    else if (data && typeof data === "object") {
      if (typeof data.enforce2FAGlobally === "boolean") resBool = data.enforce2FAGlobally;
      else if (typeof data.enabled === "boolean") resBool = data.enabled;
      else if (typeof data.enforce2FA === "boolean") resBool = data.enforce2FA;
      else if (typeof data.enforce_2fa === "boolean") resBool = data.enforce_2fa;
    }
    return resBool;
  } catch (err: unknown) {
    const errorMsg = getApiErrorMessage(err, tr("auto.870d3e7d"));
    console.error("تعذر تحديث إجبار 2FA:", logSafe(err));
    throw new Error(errorMsg, { cause: err });
  }
};

export default {
  changePassword,
  getStoreSettings,
  updateStoreSettings,
  getMaintenanceMode,
  updateMaintenanceMode,
  getEnforce2FA,
  updateEnforce2FA,
};
