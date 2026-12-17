import { describe, it, expect, vi, beforeEach } from "vitest";
import apiClient from "./apiClient";
import {
  buildCreateProductPayload,
  buildUpdateProductPayload,
  createProduct,
  updateProduct,
  getProducts,
  getProductsEndpoint,
  importProductsExcel,
  exportProductsExcel,
  reorderProducts,
  updateProductImage,
  updateProductVariant,
  type ProductInput,
} from "./productsApi";

vi.mock("./apiClient");

describe("productsApi", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("uses the admin products endpoint without legacy fallbacks", () => {
    expect(getProductsEndpoint()).toBe("/api/v1/admin/products");
  });

  it("builds create payloads with only backend contract fields", () => {
    const input: ProductInput = {
      name: "فستان صيفي أنيق",
      slug: "summer-dress",
      description: "وصف",
      shortDescription: "تفاصيل",
      price: 350,
      compareAtPrice: 450,
      categorySlug: "clothes",
      isFeatured: true,
      status: "ACTIVE",
      variants: [{ sku: "SKU-RED-XXL", size: "XXL", price: 360, stock: 10, isAvailable: true, colorHex: "#FF0000" }],
      images: [{ url: "https://example.com/a.jpg", altText: "صورة", isPrimary: true }],
    };

    expect(buildCreateProductPayload(input)).toEqual({
      name: "فستان صيفي أنيق",
      slug: "summer-dress",
      description: "وصف",
      shortDescription: "تفاصيل",
      price: 350,
      compareAtPrice: 450,
      categorySlug: "clothes",
      isFeatured: true,
      status: "ACTIVE",
      displayOrder: 0,
      variants: [{ sku: "SKU-RED-XXL", size: "XXL", price: 360, stock: 10, isAvailable: true, colorHex: "#FF0000" }],
      images: [{ url: "https://example.com/a.jpg", altText: "صورة", isPrimary: true }],
    });
  });

  it("builds update payloads with only whitelisted update fields", () => {
    const input: ProductInput = {
      name: "فستان جديد",
      price: 400,
      description: "وصف جديد",
    };
    expect(buildUpdateProductPayload(input)).toEqual({
      name: "فستان جديد",
      price: 400,
      description: "وصف جديد",
    });
  });

  it("defaults status and size to contract enums", () => {
    const payload = buildCreateProductPayload({
      name: "منتج",
      price: 100,
      variants: [{ size: "INVALID_SIZE", price: 100, stock: 0 }],
    });

    expect(payload.status).toBe("ACTIVE");
    expect(payload.variants).toEqual([
      { sku: "mntj-free_size", size: "FREE_SIZE", price: 100, stock: 0, isAvailable: true },
    ]);
  });

  it("lists products from { items, meta } with allowed query params", async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce({
      data: {
        items: [{ id: "p-1", title: "منتج 1", price: 100, status: "ACTIVE" }],
        meta: { page: 2, limit: 10, total: 21, totalPages: 3 },
      },
    });

    const res = await getProducts(2, 10, { search: "dress", categoryId: "cat-1", status: "ACTIVE" });

    expect(apiClient.get).toHaveBeenCalledWith("/api/v1/admin/products", {
      params: { page: 2, limit: 10, search: "dress", categoryId: "cat-1", status: "ACTIVE" },
    });
    expect(res.items[0].title).toBe("منتج 1");
    expect(res.products[0].name).toBe("منتج 1");
    expect(res.meta.totalPages).toBe(3);
  });

  it("throws Arabic backend messages for list failures", async () => {
    vi.mocked(apiClient.get).mockRejectedValueOnce({ response: { data: { message: "فشل مخصص" } } });

    await expect(getProducts()).rejects.toThrow("فشل مخصص");
  });

  it("creates product on /api/v1/products and updates product on /api/v1/products/:id", async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: { product: { id: "p-1", name: "قميص", price: 200 } } });
    vi.mocked(apiClient.patch).mockResolvedValueOnce({
      data: { product: { id: "p-1", name: "قميص معدل", price: 220 } },
    });

    await createProduct({ name: "قميص", price: 200 });
    const updated = await updateProduct("p-1", { name: "قميص معدل", price: 220, status: "DRAFT" });

    expect(apiClient.post).toHaveBeenCalledWith(
      "/api/v1/products",
      expect.objectContaining({ name: "قميص", status: "ACTIVE" }),
    );
    expect(apiClient.patch).toHaveBeenCalledWith(
      "/api/v1/products/p-1",
      expect.objectContaining({ name: "قميص معدل", status: "DRAFT" }),
    );
    expect(updated.name).toBe("قميص معدل");
  });

  it("patches product images with only altText and isPrimary", async () => {
    vi.mocked(apiClient.patch).mockResolvedValueOnce({
      data: { image: { id: "img-1", url: "https://example.com/a.jpg", isPrimary: true } },
    });

    await updateProductImage("p-1", "img-1", { altText: "نص", isPrimary: true });

    expect(apiClient.patch).toHaveBeenCalledWith("/api/v1/admin/products/p-1/images/img-1", {
      altText: "نص",
      isPrimary: true,
    });
  });

  it("updates variants with expectedUpdatedAt and contract fields", async () => {
    vi.mocked(apiClient.patch).mockResolvedValueOnce({
      data: { variant: { id: "v-1", size: "FREE_SIZE", price: 90 } },
    });

    await updateProductVariant("p-1", "v-1", {
      expectedUpdatedAt: "2026-03-01T12:00:00Z",
      sku: "SKU-BLACK-FREE",
      size: "FREE_SIZE",
      price: 90,
      stock: 4,
      isAvailable: false,
    });

    expect(apiClient.patch).toHaveBeenCalledWith("/api/v1/admin/products/p-1/variants/v-1", {
      expectedUpdatedAt: "2026-03-01T12:00:00Z",
      sku: "SKU-BLACK-FREE",
      size: "FREE_SIZE",
      price: 90,
      stock: 4,
      isAvailable: false,
    });
  });

  it("reorders products with productIds on the admin reorder endpoint", async () => {
    vi.mocked(apiClient.patch).mockResolvedValueOnce({ data: { success: true } });

    await reorderProducts(["p-2", "p-1"]);

    expect(apiClient.patch).toHaveBeenCalledWith("/api/v1/admin/products/reorder", { productIds: ["p-2", "p-1"] });
  });

  it("uses the contracted Excel import/export endpoints", async () => {
    const file = new File(["a"], "products.xlsx");
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: { importedCount: 1 } });
    vi.mocked(apiClient.get).mockResolvedValueOnce({ data: new Blob(["xlsx"]) });

    await importProductsExcel(file);
    await exportProductsExcel();

    expect(apiClient.post).toHaveBeenCalledWith("/api/v1/admin/excel/import/products", expect.any(FormData), {
      headers: { "Content-Type": "multipart/form-data" },
    });
    expect(apiClient.get).toHaveBeenCalledWith("/api/v1/admin/excel/export/products", { responseType: "blob" });
  });
});
