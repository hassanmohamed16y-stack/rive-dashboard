import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import apiClient from "./apiClient";
import {
  getSettingsEndpoint,
  getStoreSettings,
  updateStoreSettings,
  getMaintenanceMode,
  updateMaintenanceMode,
  changePassword,
  getEnforce2FA,
  updateEnforce2FA,
  type StoreSettings,
} from "./settingsApi";

vi.mock("./apiClient");

describe("settingsApi", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("getSettingsEndpoint", () => {
    const originalEnv = import.meta.env.VITE_SETTINGS_ENDPOINT;

    afterEach(() => {
      if (originalEnv !== undefined) {
        import.meta.env.VITE_SETTINGS_ENDPOINT = originalEnv;
      } else {
        delete import.meta.env.VITE_SETTINGS_ENDPOINT;
      }
    });

    it("returns /api/v1/settings/site when VITE_SETTINGS_ENDPOINT is unset", () => {
      delete import.meta.env.VITE_SETTINGS_ENDPOINT;
      expect(getSettingsEndpoint()).toBe("/api/v1/settings/site");
    });

    it("normalizes legacy /api/admin/settings to /api/v1/settings/site", () => {
      import.meta.env.VITE_SETTINGS_ENDPOINT = "/api/admin/settings";
      expect(getSettingsEndpoint()).toBe("/api/v1/settings/site");
    });

    it("normalizes legacy /api/admin/settings/site to /api/v1/settings/site", () => {
      import.meta.env.VITE_SETTINGS_ENDPOINT = "/api/admin/settings/site";
      expect(getSettingsEndpoint()).toBe("/api/v1/settings/site");
    });

    it("returns custom endpoint when VITE_SETTINGS_ENDPOINT is set to custom path", () => {
      import.meta.env.VITE_SETTINGS_ENDPOINT = "/api/custom/settings/site";
      expect(getSettingsEndpoint()).toBe("/api/custom/settings/site");
    });
  });

  describe("getStoreSettings & updateStoreSettings", () => {
    it("calls apiClient.get on /api/v1/settings/site for getStoreSettings", async () => {
      delete import.meta.env.VITE_SETTINGS_ENDPOINT;
      const mockSettings: StoreSettings = {
        storeName: "متجر ريف",
        email: "support@rive.com",
        phone: "01000000000",
        minimumOrderAmount: 100,
        freeShippingThreshold: 500,
      };

      vi.mocked(apiClient.get).mockResolvedValueOnce({ data: mockSettings });

      const settings = await getStoreSettings();

      expect(apiClient.get).toHaveBeenCalledWith("/api/v1/settings/site");
      expect(settings).toEqual({
        ...mockSettings,
        storeName: "متجر ريف",
      });
    });

    it("calls apiClient.patch on /api/v1/settings/site for updateStoreSettings", async () => {
      delete import.meta.env.VITE_SETTINGS_ENDPOINT;
      const inputSettings: Partial<StoreSettings> = {
        storeName: "متجر ريف الجديد",
        logoUrl: "https://example.com/logo.png",
        email: "admin@rive.com",
        phone: "01000000000",
        address: "القاهرة",
        facebookUrl: "https://facebook.com/rive",
        instagramUrl: "https://instagram.com/rive",
        whatsappNumber: "+201000000000",
        tiktokUrl: "https://tiktok.com/@rive",
        isMaintenanceMode: false,
        minimumOrderAmount: 100,
        businessHours: "10-6",
        freeShippingThreshold: 500,
        codEnabled: true,
        codFee: 20,
        codMaxAmount: 3000,
      };

      vi.mocked(apiClient.patch).mockResolvedValueOnce({ data: { ...inputSettings } });

      const result = await updateStoreSettings(inputSettings);

      expect(apiClient.patch).toHaveBeenCalledWith("/api/v1/settings/site", {
        storeName: "متجر ريف الجديد",
        logoUrl: "https://example.com/logo.png",
        phone: "01000000000",
        email: "admin@rive.com",
        address: "القاهرة",
        facebookUrl: "https://facebook.com/rive",
        instagramUrl: "https://instagram.com/rive",
        whatsappNumber: "+201000000000",
        tiktokUrl: "https://tiktok.com/@rive",
        minimumOrderAmount: 100,
        businessHours: "10-6",
        codEnabled: true,
        codFee: 20,
        codMaxAmount: 3000,
        freeShippingThreshold: 500,
      });
      expect(result.storeName).toBe("متجر ريف الجديد");
    });
  });

  describe("P3-6-P2d-4 saving the store form never touches maintenance mode", () => {
    it("does not send isMaintenanceMode, even when the loaded form still carries a stale value", async () => {
      vi.mocked(apiClient.patch).mockResolvedValueOnce({ data: { storeName: "x" } });
      await updateStoreSettings({ storeName: "x", isMaintenanceMode: false });
      const body = vi.mocked(apiClient.patch).mock.calls[0][1] as Record<string, unknown>;
      expect(body).not.toHaveProperty("isMaintenanceMode");
      expect(body).not.toHaveProperty("maintenanceMode");
    });
  });

  describe("changePassword", () => {
    it("calls apiClient.post on /api/v1/auth/change-password", async () => {
      vi.mocked(apiClient.post).mockResolvedValueOnce({
        data: { message: "تم تغيير كلمة السر بنجاح" },
      });

      const res = await changePassword({
        currentPassword: "oldpassword",
        newPassword: "newpassword123",
      });

      expect(apiClient.post).toHaveBeenCalledWith("/api/v1/auth/change-password", {
        currentPassword: "oldpassword",
        newPassword: "newpassword123",
      });
      expect(res.success).toBe(true);
    });
  });

  describe("getEnforce2FA & updateEnforce2FA", () => {
    it("reads the backend shape { enforce2FAGlobally }", async () => {
      vi.mocked(apiClient.get).mockResolvedValueOnce({ data: { enforce2FAGlobally: true } });

      const res = await getEnforce2FA();

      expect(apiClient.get).toHaveBeenCalledWith("/api/v1/admin/settings/enforce-2fa");
      expect(res).toBe(true);
    });

    it("sends exactly { enforce2FAGlobally } (the backend rejects any other key with 400)", async () => {
      vi.mocked(apiClient.put).mockResolvedValueOnce({ data: { enforce2FAGlobally: true } });

      const res = await updateEnforce2FA(true);

      expect(apiClient.put).toHaveBeenCalledWith("/api/v1/admin/settings/enforce-2fa", {
        enforce2FAGlobally: true,
      });
      expect(res).toBe(true);
    });

    it("returns what the backend saved, not what was asked", async () => {
      vi.mocked(apiClient.put).mockResolvedValueOnce({ data: { enforce2FAGlobally: false } });
      expect(await updateEnforce2FA(true)).toBe(false);
    });
  });

  describe("getMaintenanceMode & updateMaintenanceMode", () => {
    it("calls apiClient.get on /api/v1/admin/maintenance-mode for getMaintenanceMode", async () => {
      vi.mocked(apiClient.get).mockResolvedValueOnce({ data: { maintenanceMode: true, enabled: true } });

      const res = await getMaintenanceMode();

      expect(apiClient.get).toHaveBeenCalledWith("/api/v1/admin/maintenance-mode");
      expect(res).toEqual({ maintenanceMode: true, enabled: true });
    });

    it("calls apiClient.put on /api/v1/admin/maintenance-mode with { maintenanceMode } for updateMaintenanceMode", async () => {
      vi.mocked(apiClient.put).mockResolvedValueOnce({ data: { maintenanceMode: false, enabled: false } });

      const res = await updateMaintenanceMode(false);

      expect(apiClient.put).toHaveBeenCalledWith("/api/v1/admin/maintenance-mode", {
        maintenanceMode: false,
      });
      expect(res).toEqual({ maintenanceMode: false, enabled: false });
    });
  });
});
