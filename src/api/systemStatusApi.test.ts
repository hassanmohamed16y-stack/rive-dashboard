import { describe, it, expect, vi, beforeEach } from "vitest";
import apiClient from "./apiClient";
import { checkSystemHealth, getBackupStatus, getHealthEndpoint } from "./systemStatusApi";

vi.mock("./apiClient", () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
  },
}));

describe("systemStatusApi", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should return correct health endpoint", () => {
    expect(getHealthEndpoint()).toBe("/api/v1/health/detailed");
  });

  it("should fetch detailed health status successfully", async () => {
    const mockHealthResponse = {
      status: "healthy",
      services: {
        database: {
          name: "Database",
          status: "healthy",
          message: "PostgreSQL Database connection pool active",
          lastCheckedAt: "2025-05-10T12:00:00.000Z",
        },
        cloudinary: {
          name: "Cloudinary",
          status: "healthy",
          message: "Media storage operational",
          lastCheckedAt: "2025-05-10T12:00:00.000Z",
        },
        paymob: {
          name: "Paymob",
          status: "healthy",
          message: "Payment gateway API reachable",
          lastCheckedAt: "2025-05-10T12:00:00.000Z",
        },
      },
      backup: {
        status: "automated_pitr_active",
        lastBackupAt: null,
        provider: "PostgreSQL",
        pitrEnabled: true,
        message: "Automated Point-In-Time Recovery active",
        manualVerification: {
          dashboardUrl: "https://backup.example.test/console",
          steps: ["Log in to the backup console", "Check restore points"],
        },
      },
      timestamp: "2025-05-10T12:00:00.000Z",
    };

    vi.mocked(apiClient.get).mockResolvedValueOnce({ data: mockHealthResponse });

    const result = await checkSystemHealth();

    expect(apiClient.get).toHaveBeenCalledWith("/api/v1/health/detailed", { timeout: 10000 });
    expect(result).toEqual(mockHealthResponse);
    expect(result.services.database?.status).toBe("healthy");
    expect(result.backup?.status).toBe("automated_pitr_active");
  });

  it("should send POST request for testWhatsAppNotification with recipientPhoneNumber and message", async () => {
    const { testWhatsAppNotification } = await import("./systemStatusApi");
    vi.mocked(apiClient.post).mockResolvedValueOnce({
      data: { success: true, message: "Notification sent" },
    });

    const result = await testWhatsAppNotification({
      recipientPhoneNumber: "+201234567890",
      message: "Test msg",
    });

    expect(apiClient.post).toHaveBeenCalledWith("/api/v1/admin/notifications/whatsapp/test", {
      recipientPhoneNumber: "+201234567890",
      message: "Test msg",
    });
    expect(result.success).toBe(true);
  });

  it("should handle API network failure gracefully with fallback structure", async () => {
    vi.mocked(apiClient.get).mockRejectedValueOnce(new Error("Network error"));

    const result = await checkSystemHealth();

    expect(result.status).toBe("unhealthy");
    expect(result.services.database?.status).toBe("unknown");
    expect(result.services.cloudinary?.status).toBe("unknown");
    expect(result.services.paymob?.status).toBe("unknown");
    expect(result.backup?.status).toBe("unknown");
  });

  it("should derive backup status from detailed health endpoint", async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce({
      data: {
        status: "healthy",
        services: {},
        backup: { status: "automated_pitr_active", provider: "PostgreSQL" },
        timestamp: "2026-10-11T00:00:00.000Z",
      },
    });

    const result = await getBackupStatus();

    expect(apiClient.get).toHaveBeenCalledWith("/api/v1/health/detailed", { timeout: 10000 });
    expect(apiClient.get).toHaveBeenCalledTimes(1);
    expect(result.status).toBe("automated_pitr_active");
  });
});
