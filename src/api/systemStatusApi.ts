import apiClient from "./apiClient";
import { tr } from "../i18n/tr";
import { logSafe } from "../utils/logSafe";

export type ServiceStatus = "healthy" | "unhealthy" | "unknown";

export interface ServiceHealth {
  name: string;
  status: ServiceStatus;
  message?: string;
  lastCheckedAt?: string;
}

export interface ManualVerificationInfo {
  dashboardUrl?: string;
  steps?: string[];
}

export type BackupStatus =
  "verified" | "automated_pitr_active" | "configured" | "manual_verification_required" | "unknown" | string;

export interface BackupHealthInfo {
  status: BackupStatus;
  lastBackupAt?: string | null;
  provider?: string;
  pitrEnabled?: boolean | null;
  verified?: boolean;
  message?: string;
  manualVerification?: ManualVerificationInfo;
}

export interface DetailedHealthStatus {
  status: "healthy" | "unhealthy";
  services: {
    database?: ServiceHealth;
    cloudinary?: ServiceHealth;
    paymob?: ServiceHealth;
    [key: string]: ServiceHealth | undefined;
  };
  backup?: BackupHealthInfo;
  timestamp: string;
}

/**
 * الحصول على مسار نقطة فحص صحة النظام التفصيلية
 */
export const getHealthEndpoint = (): string => {
  return import.meta.env.VITE_HEALTH_ENDPOINT || "/api/v1/health/detailed";
};

/**
 * فحص حالة الباك إند عبر /api/v1/health/detailed endpoint
 */
export const checkSystemHealth = async (): Promise<DetailedHealthStatus> => {
  const endpoint = getHealthEndpoint();
  const timestamp = new Date().toISOString();

  try {
    const response = await apiClient.get<DetailedHealthStatus>(endpoint, { timeout: 10000 });
    return response.data;
  } catch (error: unknown) {
    console.error("فشل الاتصال بـ health endpoint الخاص بالباك إند:", logSafe(error));
    return {
      status: "unhealthy",
      services: {
        database: {
          name: "Database",
          status: "unknown",
          message: tr("auto.79166202"),
          lastCheckedAt: timestamp,
        },
        cloudinary: {
          name: "Cloudinary",
          status: "unknown",
          message: tr("auto.79166202"),
          lastCheckedAt: timestamp,
        },
        paymob: {
          name: "Paymob",
          status: "unknown",
          message: tr("auto.79166202"),
          lastCheckedAt: timestamp,
        },
      },
      backup: {
        status: "unknown",
        lastBackupAt: null,
        provider: "Neon PostgreSQL",
        pitrEnabled: false,
        message: tr("auto.a5f23ba0"),
      },
      timestamp,
    };
  }
};

export const getBackupStatus = async (): Promise<BackupHealthInfo> => {
  const data = await checkSystemHealth();
  return data.backup || { status: "unknown" };
};

/**
 * اختبار إشعار الواتساب (POST /api/v1/admin/notifications/whatsapp/test)
 */
export const testWhatsAppNotification = async (input: {
  recipientPhoneNumber: string;
  message?: string;
}): Promise<{ success?: boolean; message?: string }> => {
  const payload: { recipientPhoneNumber: string; message?: string } = {
    recipientPhoneNumber: input.recipientPhoneNumber,
  };
  if (input.message !== undefined && input.message !== null) {
    payload.message = input.message;
  }

  try {
    const response = await apiClient.post("/api/v1/admin/notifications/whatsapp/test", payload);
    return response.data?.data || response.data || {};
  } catch (err: unknown) {
    const errObj = err as { response?: { data?: { message?: string; error?: string } } };
    const errorMsg = errObj?.response?.data?.message || errObj?.response?.data?.error || tr("auto.bd0b2478");
    console.error("خطأ اختبار الواتساب:", logSafe(err));
    throw new Error(errorMsg, { cause: err });
  }
};

/**
 * اختبار تنبيهات النظام (POST /api/v1/admin/notifications/test-alert)
 */
export const testAlertNotification = async (email?: string): Promise<{ success?: boolean; message?: string }> => {
  try {
    const payload = email && email.trim() ? { email: email.trim() } : {};
    const response = await apiClient.post("/api/v1/admin/notifications/test-alert", payload);
    return response.data?.data || response.data || {};
  } catch (err: unknown) {
    const errObj = err as { response?: { data?: { message?: string; error?: string } } };
    const errorMsg = errObj?.response?.data?.message || errObj?.response?.data?.error || tr("auto.403a5f2c");
    console.error("خطأ اختبار التنبيهات:", logSafe(err));
    throw new Error(errorMsg, { cause: err });
  }
};

export default {
  checkSystemHealth,
  getHealthEndpoint,
  getBackupStatus,
  testWhatsAppNotification,
  testAlertNotification,
};
