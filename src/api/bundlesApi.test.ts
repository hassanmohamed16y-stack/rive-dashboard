import { describe, it, expect, vi, beforeEach } from "vitest";
import apiClient from "./apiClient";
import { getBundles, createBundle, updateBundle, deleteBundle } from "./bundlesApi";

vi.mock("./apiClient", () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));

describe("bundlesApi", () => {
  beforeEach(() => vi.clearAllMocks());

  it("fetches bundles list with pagination params", async () => {
    const mockRaw = [
      { id: "bun-1", name: "باكج العروسة", productIds: ["p1", "p2"], bundlePrice: 1200, isActive: true },
    ];
    vi.mocked(apiClient.get).mockResolvedValueOnce({ data: { items: mockRaw } });

    const result = await getBundles(1, 10);
    expect(apiClient.get).toHaveBeenCalledWith("/api/v1/admin/bundles", {
      params: { page: 1, limit: 10 },
    });
    expect(result[0].name).toBe("باكج العروسة");
    expect(result[0].bundlePrice).toBe(1200);
    expect(result[0].productIds).toEqual(["p1", "p2"]);
  });

  it("creates bundle with contract body strictly sending name, productIds, bundlePrice, isActive", async () => {
    const input = { name: "باكج الصيف", productIds: ["p1", "p2"], bundlePrice: 800, isActive: true };
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: { bundle: { id: "bun-2", ...input } } });

    await createBundle(input);
    expect(apiClient.post).toHaveBeenCalledWith("/api/v1/admin/bundles", {
      name: "باكج الصيف",
      productIds: ["p1", "p2"],
      bundlePrice: 800,
      isActive: true,
    });
  });

  it("updates bundle with whitelisted contract fields only", async () => {
    vi.mocked(apiClient.patch).mockResolvedValueOnce({
      data: { bundle: { id: "bun-1", name: "تحديث الحزمة", bundlePrice: 1100 } },
    });

    await updateBundle("bun-1", { bundlePrice: 1100 });
    expect(apiClient.patch).toHaveBeenCalledWith("/api/v1/admin/bundles/bun-1", { bundlePrice: 1100 });
  });

  it("deletes bundle", async () => {
    vi.mocked(apiClient.delete).mockResolvedValueOnce({ data: { success: true } });
    await deleteBundle("bun-1");
    expect(apiClient.delete).toHaveBeenCalledWith("/api/v1/admin/bundles/bun-1");
  });
});
