import { afterAll, beforeAll, describe, it, expect } from "vitest";
import { AxiosError } from "axios";
import apiClient from "./apiClient";
import { createProduct, updateProduct, deleteProduct } from "./productsApi";
import { getStoreSettings, updateStoreSettings } from "./settingsApi";
import { updateOrderShippingInfo, updateOrderInternalNotes } from "./ordersApi";
import { createCoupon, toggleCouponStatus, deleteCoupon } from "./couponsApi";
import { updateAlertSettings } from "./alertsApi";

describe("Sensitive Write APIs Error Handling (No Silent Fallbacks)", () => {
  // Hermetic: these tests are about what happens when the server cannot be reached. They used to rely on nothing
  // listening on jsdom's origin (http://localhost:3000): with a dev server or the store running there they got a real 404.
  const realAdapter = apiClient.defaults.adapter;
  beforeAll(() => {
    apiClient.defaults.adapter = () => Promise.reject(new AxiosError("Network Error", AxiosError.ERR_NETWORK));
  });
  afterAll(() => {
    apiClient.defaults.adapter = realAdapter;
  });

  it("should reject createProduct on server error", async () => {
    await expect(createProduct({ name: "منتج تجريبي", price: 100, stock: 10 })).rejects.toThrow("تعذر الاتصال بالخادم");
  });

  it("should reject updateProduct on server error", async () => {
    await expect(updateProduct("prod-1", { name: "منتج معدل", price: 150, stock: 5 })).rejects.toThrow(
      "تعذر الاتصال بالخادم",
    );
  });

  it("should reject deleteProduct on server error", async () => {
    await expect(deleteProduct("prod-1")).rejects.toThrow("تعذر الاتصال بالخادم");
  });

  it("should reject getStoreSettings on server error", async () => {
    await expect(getStoreSettings()).rejects.toThrow("تعذر الاتصال بالخادم");
  });

  it("should reject updateStoreSettings on server error", async () => {
    await expect(updateStoreSettings({ storeName: "اسم جديد" })).rejects.toThrow("تعذر الاتصال بالخادم");
  });

  it("should reject updateOrderShippingInfo on server error", async () => {
    await expect(updateOrderShippingInfo("ord-1001", { carrier: "aramex", trackingNumber: "123456" })).rejects.toThrow(
      "تعذر الاتصال بالخادم",
    );
  });

  it("should reject updateOrderInternalNotes on server error", async () => {
    await expect(updateOrderInternalNotes("ord-1001", "ملاحظة خاصة")).rejects.toThrow("تعذر الاتصال بالخادم");
  });

  it("should reject createCoupon on server error", async () => {
    await expect(createCoupon({ code: "TEST10", type: "PERCENTAGE", value: 10 })).rejects.toThrow(
      "تعذر الاتصال بالخادم",
    );
  });

  it("should reject toggleCouponStatus on server error", async () => {
    await expect(toggleCouponStatus("coup-1", false)).rejects.toThrow("تعذر الاتصال بالخادم");
  });

  it("should reject deleteCoupon on server error", async () => {
    await expect(deleteCoupon("coup-1")).rejects.toThrow("تعذر الاتصال بالخادم");
  });

  it("should reject updateAlertSettings when endpoint is configured but fails", async () => {
    import.meta.env.VITE_ALERTS_ENDPOINT = "/api/admin/alerts";
    await expect(updateAlertSettings({ lowStockThreshold: 10 })).rejects.toThrow("تعذر الاتصال بالخادم");
    delete import.meta.env.VITE_ALERTS_ENDPOINT;
  });
});
