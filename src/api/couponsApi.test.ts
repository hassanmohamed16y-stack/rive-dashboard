import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import apiClient from "./apiClient";
import { getCoupons, createCoupon, updateCoupon, toggleCouponStatus, getCouponsEndpoint } from "./couponsApi";

vi.mock("./apiClient", () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

describe("couponsApi", () => {
  const originalEnv = process.env;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  describe("getCouponsEndpoint", () => {
    it("returns default endpoint when VITE_COUPONS_ENDPOINT is not set", () => {
      delete import.meta.env.VITE_COUPONS_ENDPOINT;
      expect(getCouponsEndpoint()).toBe("/api/v1/admin/coupons");
    });

    it("returns custom endpoint when VITE_COUPONS_ENDPOINT is defined", () => {
      import.meta.env.VITE_COUPONS_ENDPOINT = "/api/custom/coupons";
      expect(getCouponsEndpoint()).toBe("/api/custom/coupons");
      delete import.meta.env.VITE_COUPONS_ENDPOINT;
    });
  });

  describe("getCoupons", () => {
    it("returns server coupons list from { items, meta } and preserves backend type", async () => {
      vi.mocked(apiClient.get).mockResolvedValueOnce({
        data: {
          items: [
            {
              id: "coup-100",
              code: "PROMO2026",
              type: "PERCENTAGE",
              value: 15,
              usedCount: 10,
              isActive: true,
              createdAt: "2026-03-01T00:00:00Z",
            },
          ],
          meta: { total: 1 },
        },
      });

      const response = await getCoupons();

      expect(apiClient.get).toHaveBeenCalledWith("/api/v1/admin/coupons");
      expect(response.isFallback).toBe(false);
      expect(response.coupons).toHaveLength(1);
      expect(response.coupons[0]).toMatchObject({
        code: "PROMO2026",
        type: "PERCENTAGE",
        value: 15,
      });
      expect(response.total).toBe(1);
    });

    it("normalizes legacy FIXED type to FIXED_AMOUNT defensively", async () => {
      vi.mocked(apiClient.get).mockResolvedValueOnce({
        data: {
          data: [{ id: "coup-101", code: "FLAT100", type: "FIXED", value: 100 }],
        },
      });

      const response = await getCoupons();
      expect(response.coupons[0].type).toBe("FIXED_AMOUNT");
    });
  });

  describe("createCoupon and updateCoupon contract payloads", () => {
    it("creates coupon using the backend contract keys only", async () => {
      vi.mocked(apiClient.post).mockResolvedValueOnce({
        data: {
          coupon: {
            id: "coup-200",
            code: "RAMADAN50",
            type: "PERCENTAGE",
            value: 50,
            usedCount: 0,
            isActive: true,
          },
        },
      });

      const result = await createCoupon({
        code: "ramadan50",
        type: "PERCENTAGE",
        value: 50,
        usagePerCustomer: 2,
        minOrderAmount: 200,
        expiresAt: "2026-12-31T23:59:59Z",
        usageLimit: 100,
        isActive: true,
      });

      expect(apiClient.post).toHaveBeenCalledWith("/api/v1/admin/coupons", {
        code: "RAMADAN50",
        type: "PERCENTAGE",
        value: 50,
        expiresAt: "2026-12-31T23:59:59Z",
        usageLimit: 100,
        usagePerCustomer: 2,
        minOrderAmount: 200,
        isActive: true,
      });
      expect(result.type).toBe("PERCENTAGE");
    });

    it("updates coupon using the backend contract keys only", async () => {
      vi.mocked(apiClient.patch).mockResolvedValueOnce({
        data: { coupon: { id: "coup-300", code: "FIXED100", type: "FIXED_AMOUNT", value: 100 } },
      });

      const result = await updateCoupon("coup-300", {
        type: "FIXED_AMOUNT",
        value: 100,
        usagePerCustomer: 1,
      });

      expect(apiClient.patch).toHaveBeenCalledWith("/api/v1/admin/coupons/coup-300", {
        type: "FIXED",
        value: 100,
        usagePerCustomer: 1,
      });
      expect(result.type).toBe("FIXED_AMOUNT");
    });

    it("updates coupon status via toggleCouponStatus sending only allowed keys", async () => {
      vi.mocked(apiClient.patch).mockResolvedValueOnce({
        data: { coupon: { id: "coup-200", code: "RAMADAN50", isActive: false } },
      });

      const result = await toggleCouponStatus("coup-200", false);

      expect(apiClient.patch).toHaveBeenCalledWith("/api/v1/admin/coupons/coup-200", {
        isActive: false,
      });
      expect(result.isActive).toBe(false);
    });
  });
});
