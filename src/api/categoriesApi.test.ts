import { describe, it, expect, vi, beforeEach } from "vitest";
import apiClient from "./apiClient";
import { getCategories, createCategory, updateCategory, deleteCategory } from "./categoriesApi";

vi.mock("./apiClient", () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

describe("categoriesApi", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("fetches categories list with limit=100 and without includeInactive", async () => {
    const mockCategories = [{ id: "cat-1", name: "ملابس", slug: "clothes" }];
    vi.mocked(apiClient.get).mockResolvedValueOnce({ data: mockCategories });

    const result = await getCategories();
    expect(apiClient.get).toHaveBeenCalledWith("/api/v1/categories", { params: { limit: 100 } });
    expect(result).toEqual(mockCategories);
  });

  it("creates category with supported payload fields only", async () => {
    const input = {
      name: "عطور",
      slug: "perfumes",
      description: "عطور راقية",
      isFeatured: true,
      imageUrl: "https://example.com/img.jpg",
      parentId: "cat-parent",
      sortOrder: 5,
      isActive: true,
    } as any;
    vi.mocked(apiClient.post).mockResolvedValueOnce({
      data: { category: { id: "cat-2", name: "عطور", slug: "perfumes" } },
    });

    const result = await createCategory(input);
    expect(apiClient.post).toHaveBeenCalledWith("/api/v1/categories", {
      name: "عطور",
      slug: "perfumes",
      description: "عطور راقية",
      isFeatured: true,
    });
    expect(result.id).toBe("cat-2");
  });

  it("updates category with supported payload fields only", async () => {
    vi.mocked(apiClient.patch).mockResolvedValueOnce({
      data: { category: { id: "cat-1", name: "ملابس رجالي" } },
    });

    const result = await updateCategory("cat-1", {
      name: "ملابس رجالي",
      sortOrder: 10,
      isActive: false,
    } as any);
    expect(apiClient.patch).toHaveBeenCalledWith("/api/v1/categories/cat-1", {
      name: "ملابس رجالي",
    });
    expect(result.name).toBe("ملابس رجالي");
  });

  it("deletes category successfully", async () => {
    vi.mocked(apiClient.delete).mockResolvedValueOnce({ data: { success: true } });

    await deleteCategory("cat-1");
    expect(apiClient.delete).toHaveBeenCalledWith("/api/v1/categories/cat-1", undefined);
  });

  it("sends force=true to delete the category with its products", async () => {
    vi.mocked(apiClient.delete).mockResolvedValueOnce({ data: { id: "cat-1" } });

    await deleteCategory("cat-1", undefined, true);
    expect(apiClient.delete).toHaveBeenCalledWith("/api/v1/categories/cat-1", {
      params: { force: "true" },
    });
  });

  it("sends moveTo when products should be moved before deleting", async () => {
    vi.mocked(apiClient.delete).mockResolvedValueOnce({ data: { id: "cat-1" } });

    await deleteCategory("cat-1", "cat-2");
    expect(apiClient.delete).toHaveBeenCalledWith("/api/v1/categories/cat-1", {
      params: { moveTo: "cat-2" },
    });
  });
});
