import { describe, it, expect, vi, beforeEach } from "vitest";
import apiClient from "./apiClient";
import {
  getAdminShippingZones,
  createShippingZone,
  updateShippingZone,
  deactivateShippingZone,
  deleteShippingZone,
} from "./shippingZonesApi";

vi.mock("./apiClient", () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

describe("shippingZonesApi", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("fetches admin shipping zones list from the backend admin endpoint", async () => {
    const mockZones = [{ id: "zone-1", cityLabel: "القاهرة الكبرى", price: 50, isActive: true }];
    vi.mocked(apiClient.get).mockResolvedValueOnce({ data: mockZones });

    const result = await getAdminShippingZones();
    expect(apiClient.get).toHaveBeenCalledWith("/api/v1/shipping-zones/admin");
    expect(apiClient.get).toHaveBeenCalledTimes(1);
    expect(result).toEqual(mockZones);
  });

  it("creates shipping zone with supported payload fields only", async () => {
    const newZone = {
      cityLabel: "الإسكندرية",
      price: 60,
      estimatedDays: 3,
      isActive: true,
      sortOrder: 2,
    };
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: { zone: { id: "zone-2", ...newZone } } });

    const result = await createShippingZone(newZone);
    expect(apiClient.post).toHaveBeenCalledWith("/api/v1/shipping-zones", {
      cityLabel: "الإسكندرية",
      price: 60,
      estimatedDays: 3,
      isActive: true,
      sortOrder: 2,
    });
    expect(result.id).toBe("zone-2");
  });

  it("updates shipping zone with supported payload fields only", async () => {
    vi.mocked(apiClient.patch).mockResolvedValueOnce({ data: { zone: { id: "zone-1", price: 55 } } });

    const result = await updateShippingZone("zone-1", { price: 55, sortOrder: 3 });
    expect(apiClient.patch).toHaveBeenCalledWith("/api/v1/shipping-zones/zone-1", {
      price: 55,
      sortOrder: 3,
    });
    expect(result.price).toBe(55);
  });

  it("deactivates shipping zone through deactivate endpoint", async () => {
    vi.mocked(apiClient.patch).mockResolvedValueOnce({ data: { zone: { id: "zone-1", isActive: false } } });

    const result = await deactivateShippingZone("zone-1");
    expect(apiClient.patch).toHaveBeenCalledWith("/api/v1/shipping-zones/zone-1/deactivate");
    expect(result.isActive).toBe(false);
  });

  it("permanently deletes a shipping zone with DELETE (not deactivate)", async () => {
    vi.mocked(apiClient.delete).mockResolvedValueOnce({ data: { id: "zone-1", deleted: true } });

    await deleteShippingZone("zone-1");
    expect(apiClient.delete).toHaveBeenCalledWith("/api/v1/shipping-zones/zone-1");
    expect(apiClient.patch).not.toHaveBeenCalled();
  });
});
