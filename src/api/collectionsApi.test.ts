import { describe, it, expect, vi, beforeEach } from "vitest";
import apiClient from "./apiClient";
import {
  getCollections,
  createCollection,
  updateCollection,
  deleteCollection,
  addProductToCollection,
  removeProductFromCollection,
} from "./collectionsApi";

vi.mock("./apiClient", () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));

describe("collectionsApi", () => {
  beforeEach(() => vi.clearAllMocks());

  it("fetches collections list from items/meta shape", async () => {
    const mockCollections = [{ id: "col-1", name: "تشكيلة الصيف", slug: "summer-collection" }];
    vi.mocked(apiClient.get).mockResolvedValueOnce({ data: { items: mockCollections, meta: { total: 1 } } });

    await expect(getCollections()).resolves.toEqual(mockCollections);
    expect(apiClient.get).toHaveBeenCalledWith("/api/v1/admin/collections");
  });

  it("creates collection with whitelisted contract body", async () => {
    const newCol = { name: "تشكيلة الشتاء", slug: "winter", isFeatured: true };
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: { collection: { id: "col-2", ...newCol } } });

    await createCollection(newCol);
    expect(apiClient.post).toHaveBeenCalledWith("/api/v1/admin/collections", {
      name: "تشكيلة الشتاء",
      slug: "winter",
      isFeatured: true,
    });
  });

  it("updates collection with whitelisted contract body only", async () => {
    vi.mocked(apiClient.patch).mockResolvedValueOnce({ data: { collection: { id: "col-1", name: "الصيف 2025" } } });

    await updateCollection("col-1", { name: "الصيف 2025", sortOrder: 2, isActive: false } as any);
    expect(apiClient.patch).toHaveBeenCalledWith("/api/v1/admin/collections/col-1", { name: "الصيف 2025" });
  });

  it("deletes collection", async () => {
    vi.mocked(apiClient.delete).mockResolvedValueOnce({ data: { success: true } });
    await deleteCollection("col-1");
    expect(apiClient.delete).toHaveBeenCalledWith("/api/v1/admin/collections/col-1");
  });

  it("adds and removes product to/from collection via dedicated endpoints", async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: { success: true } });
    vi.mocked(apiClient.delete).mockResolvedValueOnce({ data: { success: true } });

    await addProductToCollection("col-1", "p1");
    expect(apiClient.post).toHaveBeenCalledWith("/api/v1/admin/collections/col-1/products/p1");

    await removeProductFromCollection("col-1", "p1");
    expect(apiClient.delete).toHaveBeenCalledWith("/api/v1/admin/collections/col-1/products/p1");
  });
});
