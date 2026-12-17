import { beforeEach, describe, expect, it, vi } from "vitest";
import apiClient from "./apiClient";
import { MAX_PAGE_SIZE, MAX_PRODUCT_PAGES, ProductListTooLargeError, getAllProducts } from "./productsApi";

vi.mock("./apiClient", () => ({ default: { get: vi.fn() } }));

/** A fake backend with `total` products: serves page n of PaginationDto (limit <= 100) like the real list. */
const serve = (total: number, opts: { failPage?: number; reportedTotalPages?: number } = {}) => {
  vi.mocked(apiClient.get).mockImplementation(async (_url: string, config?: unknown) => {
    const { page, limit } = (config as { params: { page: number; limit: number } }).params;
    if (limit > 100) throw new Error(`limit ${limit} is above the backend maximum of 100`);
    if (page === opts.failPage) throw new Error(`page ${page} failed`);
    const start = (page - 1) * limit;
    const count = Math.max(0, Math.min(limit, total - start));
    return {
      data: {
        items: Array.from({ length: count }, (_, i) => ({ id: `p${start + i}`, name: "x", price: 1, variants: [] })),
        meta: {
          page,
          limit,
          total,
          totalPages: opts.reportedTotalPages ?? Math.max(1, Math.ceil(total / limit)),
        },
      },
    };
  });
};
const requestedPages = () =>
  vi.mocked(apiClient.get).mock.calls.map((c) => (c[1] as { params: { page: number } }).params.page);

/** getProducts turns a failed page into its own Error (a generic Arabic message): an error, not a list. */
const expectFailure = async (call: Promise<unknown>) => {
  const error = await call.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(Error);
  expect(error).not.toBeInstanceOf(ProductListTooLargeError);
};

describe("getAllProducts", () => {
  beforeEach(() => {
    // braces: returning the mock would make vitest call it as a cleanup hook
    vi.mocked(apiClient.get).mockReset();
  });

  it("uses the largest page the backend accepts", () => {
    expect(MAX_PAGE_SIZE).toBe(100);
    expect(MAX_PRODUCT_PAGES * MAX_PAGE_SIZE).toBe(5000);
  });

  it("0 products: one request, an empty list", async () => {
    serve(0);
    expect(await getAllProducts()).toEqual([]);
    expect(requestedPages()).toEqual([1]);
  });

  it("a small store (12): one request", async () => {
    serve(12);
    expect(await getAllProducts()).toHaveLength(12);
    expect(requestedPages()).toEqual([1]);
  });

  it("exactly 100 products: one request, no extra empty page", async () => {
    serve(100);
    expect(await getAllProducts()).toHaveLength(100);
    expect(requestedPages()).toEqual([1]);
  });

  it("237 products: pages 1-3 in order, no duplicates, no product lost", async () => {
    serve(237);
    const all = await getAllProducts();
    expect(all).toHaveLength(237);
    expect(new Set(all.map((p) => p.id)).size).toBe(237);
    expect(requestedPages()).toEqual([1, 2, 3]);
  });

  it("exactly 5000 products: all 50 pages are read and the list is complete (no error)", async () => {
    serve(5000);
    const all = await getAllProducts();
    expect(all).toHaveLength(5000);
    expect(requestedPages()).toHaveLength(50);
  });

  it("5001 products: stops at 50 pages and says so instead of returning a partial list", async () => {
    serve(5001);
    const error = await getAllProducts().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ProductListTooLargeError);
    expect((error as ProductListTooLargeError).maxProducts).toBe(5000);
    expect((error as Error).message).toContain("5000");
    expect(apiClient.get).toHaveBeenCalledTimes(50);
  });

  it("12000 products: the same clear error, and never more than 50 requests", async () => {
    serve(12000);
    await expect(getAllProducts()).rejects.toBeInstanceOf(ProductListTooLargeError);
    expect(apiClient.get).toHaveBeenCalledTimes(50);
  });

  it("a backend that keeps reporting more pages cannot make it loop forever", async () => {
    serve(1_000_000, { reportedTotalPages: 9999 });
    await expect(getAllProducts()).rejects.toBeInstanceOf(ProductListTooLargeError);
    expect(apiClient.get).toHaveBeenCalledTimes(50);
  });

  it("a custom page budget is respected", async () => {
    serve(1000);
    await expect(getAllProducts(undefined, 5)).rejects.toMatchObject({ maxProducts: 500 });
    expect(apiClient.get).toHaveBeenCalledTimes(5);
  });

  it("a failing middle page rejects the whole call: no partial list", async () => {
    serve(450, { failPage: 3 });
    await expectFailure(getAllProducts());
    expect(requestedPages()).toEqual([1, 2, 3]);
  });

  it("a failing last page of a 5000 list also rejects", async () => {
    serve(5000, { failPage: 50 });
    await expectFailure(getAllProducts());
    expect(requestedPages()).toHaveLength(50);
  });

  it("a failing first page rejects instead of showing an empty list", async () => {
    serve(10, { failPage: 1 });
    await expectFailure(getAllProducts());
    expect(requestedPages()).toEqual([1]);
  });
});
