import apiClient from "./apiClient";
import type { Order } from "./ordersApi";
import { tr } from "../i18n/tr";
import { logSafe } from "../utils/logSafe";

/**
 * إعدادات التنبيهات والقواعد التلقائية
 */
export interface AlertSettings {
  id?: string;
  alertEmail?: string;
  alertTypes?: string[];
  lowStockThreshold: number;
  alertEmails: string[];
  newOrderAlertsEnabled: boolean;
  lowStockAlertsEnabled: boolean;
  failedPaymentAlertsEnabled: boolean;
  highOrderValueThreshold?: number;
  highOrderValueReviewRuleEnabled?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

/**
 * الإعدادات الافتراضية
 */
export const DEFAULT_ALERT_SETTINGS: AlertSettings = {
  lowStockThreshold: 5,
  alertEmails: [],
  newOrderAlertsEnabled: true,
  lowStockAlertsEnabled: true,
  failedPaymentAlertsEnabled: true,
};

/**
 * الحصول على مسار نقطة نهاية التنبيهات
 */
export const getAlertsEndpoint = (): string => {
  return import.meta.env.VITE_ALERTS_ENDPOINT || "/api/v1/admin/settings/alerts";
};

/**
 * جلب إعدادات التنبيهات (GET /api/v1/admin/settings/alerts)
 */
export const getAlertSettings = async (): Promise<AlertSettings> => {
  const endpoint = getAlertsEndpoint();

  try {
    const response = await apiClient.get(endpoint);
    if (response.data && typeof response.data === "object") {
      const alertTypes = Array.isArray(response.data.alertTypes) ? response.data.alertTypes : undefined;
      const alertEmail = typeof response.data.alertEmail === "string" ? response.data.alertEmail : undefined;
      return {
        ...DEFAULT_ALERT_SETTINGS,
        ...response.data,
        alertEmails: Array.isArray(response.data.alertEmails)
          ? response.data.alertEmails
          : alertEmail
            ? [alertEmail]
            : DEFAULT_ALERT_SETTINGS.alertEmails,
        newOrderAlertsEnabled: alertTypes
          ? alertTypes.includes("NEW_ORDER")
          : (response.data.newOrderAlertsEnabled ?? DEFAULT_ALERT_SETTINGS.newOrderAlertsEnabled),
        lowStockAlertsEnabled: alertTypes
          ? alertTypes.includes("LOW_STOCK")
          : (response.data.lowStockAlertsEnabled ?? DEFAULT_ALERT_SETTINGS.lowStockAlertsEnabled),
        failedPaymentAlertsEnabled: alertTypes
          ? alertTypes.includes("FAILED_PAYMENT")
          : (response.data.failedPaymentAlertsEnabled ?? DEFAULT_ALERT_SETTINGS.failedPaymentAlertsEnabled),
        isFallback: false,
      };
    }
    throw new Error(tr("auto.59768d80"));
  } catch (err: unknown) {
    const errObj = err as { response?: { data?: { message?: string; error?: string } } };
    const errorMsg = errObj?.response?.data?.message || errObj?.response?.data?.error || tr("auto.64c470fe");
    console.error("تعذر جلب إعدادات التنبيهات:", logSafe(err));
    throw new Error(errorMsg, { cause: err });
  }
};

/**
 * تحديث إعدادات التنبيهات (PUT /api/v1/admin/settings/alerts)
 */
export const updateAlertSettings = async (
  newSettings: Partial<AlertSettings>,
): Promise<{ settings: AlertSettings; backendSaved: boolean }> => {
  const endpoint = getAlertsEndpoint();

  // P2d-13: an explicit list (even an empty one = the owner removed every address) is respected; the legacy
  // single address is only used when no list was given. Every address must look like an e-mail before it is sent.
  const emailsList = Array.isArray(newSettings.alertEmails)
    ? newSettings.alertEmails.map((e) => String(e).trim()).filter(Boolean)
    : typeof newSettings.alertEmail === "string" && newSettings.alertEmail.trim()
      ? [newSettings.alertEmail.trim()]
      : [];
  const badEmail = emailsList.find((e) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e));
  if (badEmail) throw new Error(tr("p39.invalidEmail", { email: badEmail }));

  const payload = {
    lowStockThreshold: Math.max(0, Math.floor(Number(newSettings.lowStockThreshold ?? 5))),
    alertEmails: emailsList,
    newOrderAlertsEnabled: Boolean(newSettings.newOrderAlertsEnabled),
    lowStockAlertsEnabled: Boolean(newSettings.lowStockAlertsEnabled),
    failedPaymentAlertsEnabled: Boolean(newSettings.failedPaymentAlertsEnabled),
  };

  try {
    const response = await apiClient.put(endpoint, payload);
    const data = response.data?.settings || response.data?.data || response.data;
    const finalSettings: AlertSettings = {
      ...DEFAULT_ALERT_SETTINGS,
      ...payload,
      ...(data && typeof data === "object" ? data : {}),
    };
    return { settings: finalSettings, backendSaved: true };
  } catch (err: unknown) {
    const errObj = err as { response?: { data?: { message?: string; error?: string } } };
    const errorMsg = errObj?.response?.data?.message || errObj?.response?.data?.error || tr("auto.f25ef02e");
    console.error("تعذر حفظ إعدادات التنبيهات على السيرفر:", logSafe(err));
    throw new Error(errorMsg, { cause: err });
  }
};

/**
 * فحص ما إذا كان الطلب يتجاوز حد القيمة العالية ويحتاج إلى مراجعة
 */
export const isHighValueOrderNeedingReview = (
  order: Order,
  settings: AlertSettings = DEFAULT_ALERT_SETTINGS,
): boolean => {
  if (settings.highOrderValueReviewRuleEnabled === false) {
    return false;
  }
  const threshold = settings.highOrderValueThreshold ?? 1000;
  const orderAmount = Number(order?.totalAmount || 0);
  return orderAmount >= threshold;
};

export default {
  getAlertsEndpoint,
  getAlertSettings,
  updateAlertSettings,
  isHighValueOrderNeedingReview,
};
