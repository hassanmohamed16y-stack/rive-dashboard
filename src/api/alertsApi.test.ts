import { describe, it, expect, vi, beforeEach } from "vitest";
import apiClient from "./apiClient";
import { getAlertSettings, updateAlertSettings, getAlertsEndpoint, type AlertSettings } from "./alertsApi";

vi.mock("./apiClient");

describe("alertsApi", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("getAlertsEndpoint returns default /api/v1/admin/settings/alerts", () => {
    expect(getAlertsEndpoint()).toBe("/api/v1/admin/settings/alerts");
  });

  it("calls GET /api/v1/admin/settings/alerts for getAlertSettings", async () => {
    const mockData = {
      id: "alt-1",
      lowStockThreshold: 10,
      alertEmails: ["admin@rive.com"],
      newOrderAlertsEnabled: true,
      lowStockAlertsEnabled: true,
      failedPaymentAlertsEnabled: false,
    };
    vi.mocked(apiClient.get).mockResolvedValueOnce({ data: mockData });

    const res = await getAlertSettings();

    expect(apiClient.get).toHaveBeenCalledWith("/api/v1/admin/settings/alerts");
    expect(res.lowStockThreshold).toBe(10);
    expect(res.alertEmails).toEqual(["admin@rive.com"]);
  });

  it("calls PUT /api/v1/admin/settings/alerts with strictly allowed fields only for updateAlertSettings", async () => {
    vi.mocked(apiClient.put).mockResolvedValueOnce({
      data: {
        lowStockThreshold: 15,
        alertEmails: ["notify@rive.com"],
        newOrderAlertsEnabled: false,
        lowStockAlertsEnabled: true,
        failedPaymentAlertsEnabled: true,
      },
    });

    const payloadWithExtra: AlertSettings = {
      id: "alt-1",
      lowStockThreshold: 15,
      alertEmails: ["notify@rive.com"],
      newOrderAlertsEnabled: false,
      lowStockAlertsEnabled: true,
      failedPaymentAlertsEnabled: true,
      createdAt: "2025-01-01T00:00:00Z",
      updatedAt: "2025-01-01T00:00:00Z",
    };

    const res = await updateAlertSettings(payloadWithExtra);

    expect(apiClient.put).toHaveBeenCalledWith("/api/v1/admin/settings/alerts", {
      lowStockThreshold: 15,
      alertEmails: ["notify@rive.com"],
      newOrderAlertsEnabled: false,
      lowStockAlertsEnabled: true,
      failedPaymentAlertsEnabled: true,
    });
    expect(res.settings.alertEmails).toEqual(["notify@rive.com"]);
  });
});
