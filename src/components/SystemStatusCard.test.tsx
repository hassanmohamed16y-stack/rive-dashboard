import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import SystemStatusCard from "./SystemStatusCard";
import { ToastProvider } from "./Toast";
import { RoleProvider } from "../context/RoleContext";
import * as systemStatusApi from "../api/systemStatusApi";
import { signInAs } from "../test/session";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => {
      const translations: Record<string, string> = {
        "settings.systemStatusTab": "حالة النظام",
        "settings.systemStatusDesc": "مراقبة سلامة الخوادم والخدمات المربوطة",
        "settings.recheckStatus": "إعادة الفحص الآن",
        "settings.backendCheckTimestamp": "وقت آخر فحص:",
        "common.loading": "جاري التحميل...",
      };
      return translations[key] || key;
    },
  }),
}));

describe("SystemStatusCard", () => {
  const mockDetailedHealth: systemStatusApi.DetailedHealthStatus = {
    status: "healthy",
    services: {
      database: {
        name: "Database",
        status: "healthy",
        message: "قاعدة البيانات تعمل بمرونة عالية",
        lastCheckedAt: "2025-05-10T12:00:00.000Z",
      },
      cloudinary: {
        name: "Cloudinary",
        status: "healthy",
        message: "خدمة رفع الصور تعمل بشكل ممتاز",
        lastCheckedAt: "2025-05-10T12:00:00.000Z",
      },
      paymob: {
        name: "Paymob",
        status: "unhealthy",
        message: "تأخير في استجابة بوابة الدفع",
        lastCheckedAt: "2025-05-10T12:00:00.000Z",
      },
    },
    backup: {
      status: "verified",
      lastBackupAt: null,
      provider: "PostgreSQL",
      pitrEnabled: true,
      message: "النسخ الاحتياطي التلقائي PITR مفعّل بالكامل",
      manualVerification: {
        dashboardUrl: "https://backup.example.test/console",
        steps: ["تسجيل الدخول إلى لوحة النسخ الاحتياطي", "استعراض نقاط الاستعادة PITR"],
      },
    },
    timestamp: "2025-05-10T12:00:00.000Z",
  };

  beforeEach(() => {
    signInAs(); // Phase 4D: the server profile decides (full_admin here)
    vi.clearAllMocks();
  });

  it("renders separate service cards for Database, Cloudinary, Paymob, and Backup", async () => {
    vi.spyOn(systemStatusApi, "checkSystemHealth").mockResolvedValue(mockDetailedHealth);
    vi.spyOn(systemStatusApi, "getBackupStatus").mockResolvedValue(mockDetailedHealth.backup!);

    render(
      <RoleProvider>
        <ToastProvider>
          <SystemStatusCard />
        </ToastProvider>
      </RoleProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("service-card-database")).toBeInTheDocument();
      expect(screen.getByTestId("service-card-cloudinary")).toBeInTheDocument();
      expect(screen.getByTestId("service-card-paymob")).toBeInTheDocument();
      expect(screen.getByTestId("backup-status-card")).toBeInTheDocument();
    });

    expect(screen.getByText("Database")).toBeInTheDocument();
    expect(screen.getByText("Cloudinary")).toBeInTheDocument();
    expect(screen.getByText("Paymob")).toBeInTheDocument();

    expect(screen.getByText("قاعدة البيانات تعمل بمرونة عالية")).toBeInTheDocument();
    expect(screen.getByText("تأخير في استجابة بوابة الدفع")).toBeInTheDocument();

    expect(screen.getByText("النسخ الاحتياطي التلقائي مفعّل")).toBeInTheDocument();
    const link = screen.getByRole("link", { name: /لوحة تحكم النسخ الاحتياطي/i });
    expect(link).toHaveAttribute("href", "https://backup.example.test/console");
    expect(screen.getByText("تسجيل الدخول إلى لوحة النسخ الاحتياطي")).toBeInTheDocument();
  });

  it("validates E.164 format and sends test whatsapp notification on form submit", async () => {
    vi.spyOn(systemStatusApi, "checkSystemHealth").mockResolvedValue(mockDetailedHealth);
    vi.spyOn(systemStatusApi, "getBackupStatus").mockResolvedValue(mockDetailedHealth.backup!);
    const whatsappSpy = vi.spyOn(systemStatusApi, "testWhatsAppNotification").mockResolvedValue({
      success: true,
      message: "Sent successfully",
    });

    render(
      <RoleProvider>
        <ToastProvider>
          <SystemStatusCard />
        </ToastProvider>
      </RoleProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("service-card-database")).toBeInTheDocument();
    });

    const phoneInput = screen.getByPlaceholderText("رقم الهاتف مع كود الدولة");
    const sendBtn = screen.getByRole("button", { name: /إرسال تجربة واتساب/i });

    // Invalid phone number format (missing +)
    fireEvent.change(phoneInput, { target: { value: "01234567890" } });
    fireEvent.click(sendBtn);

    expect(whatsappSpy).not.toHaveBeenCalled();

    // Valid E.164 phone number
    fireEvent.change(phoneInput, { target: { value: "+201234567890" } });
    fireEvent.click(sendBtn);

    await waitFor(() => {
      expect(whatsappSpy).toHaveBeenCalledWith({
        recipientPhoneNumber: "+201234567890",
        message: "إشعار تجريبي من لوحة تحكم RIVÉ Admin",
      });
    });
  });

  it("rechecks status when button is clicked", async () => {
    const spy = vi.spyOn(systemStatusApi, "checkSystemHealth").mockResolvedValue(mockDetailedHealth);
    vi.spyOn(systemStatusApi, "getBackupStatus").mockResolvedValue(mockDetailedHealth.backup!);

    render(
      <RoleProvider>
        <ToastProvider>
          <SystemStatusCard />
        </ToastProvider>
      </RoleProvider>,
    );

    await waitFor(() => {
      expect(spy).toHaveBeenCalledTimes(1);
    });

    const recheckBtn = screen.getByRole("button", { name: /إعادة الفحص الآن/i });
    // Wait until the first load has finished and the button is clickable again
    await waitFor(() => {
      expect(recheckBtn).not.toBeDisabled();
    });
    fireEvent.click(recheckBtn);

    await waitFor(() => {
      expect(spy).toHaveBeenCalledTimes(2);
    });
  });
});
