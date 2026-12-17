import { describe, it, expect, vi, beforeEach } from "vitest";
import apiClient from "./apiClient";
import { getDashboardOverview, getTopProductsStats, getInventoryAlerts, getRecentOrdersStats } from "./statsApi";

vi.mock("./apiClient", () => ({
  default: {
    get: vi.fn(),
  },
}));

describe("statsApi", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("fetches dashboard KPIs from GET /api/v1/admin/dashboard/overview contract", async () => {
    const mockOverview = {
      totalSales: 150000,
      revenue: 150000,
      ordersCount: 120,
      customersCount: 45,
      productsCount: 30,
      lowStockProductsCount: 3,
      pendingOrdersCount: 5,
      discounts: 200,
    };
    vi.mocked(apiClient.get).mockResolvedValueOnce({ data: mockOverview });

    const result = await getDashboardOverview();

    expect(apiClient.get).toHaveBeenCalledWith("/api/v1/admin/dashboard/overview");
    expect(result.revenue).toBe(150000);
    expect(result.ordersCount).toBe(120);
    expect(result.customersCount).toBe(45);
  });

  it("fetches top products matching variantId, productName, sku, totalQuantitySold, totalRevenue schema", async () => {
    const mockTop = [
      {
        variantId: "v1",
        productName: "قميص حرير",
        sku: "SKU-1",
        totalQuantitySold: 50,
        totalRevenue: 10000,
      },
    ];
    vi.mocked(apiClient.get).mockResolvedValueOnce({ data: { topProducts: mockTop } });

    const result = await getTopProductsStats(5);

    expect(apiClient.get).toHaveBeenCalledWith("/api/v1/admin/dashboard/top-products", {
      params: { limit: 5 },
    });
    expect(result[0].productName).toBe("قميص حرير");
    expect(result[0].totalQuantitySold).toBe(50);
    expect(result[0].totalRevenue).toBe(10000);
  });

  it("fetches low-stock products from low-stock endpoint", async () => {
    const mockAlerts = [{ productId: "prod-2", productTitle: "حذاء", variantId: "v1", variantName: "42", stock: 2 }];
    vi.mocked(apiClient.get).mockResolvedValueOnce({ data: mockAlerts });

    const result = await getInventoryAlerts(5);

    expect(apiClient.get).toHaveBeenCalledWith("/api/v1/admin/dashboard/low-stock", {
      params: { threshold: 5 },
    });
    expect(result).toEqual(mockAlerts);
  });

  it("fetches recent orders", async () => {
    const mockRecent = [{ id: "ord-1", totalAmount: 300, status: "PENDING", createdAt: "2026-01-01" }];
    vi.mocked(apiClient.get).mockResolvedValueOnce({ data: { recentOrders: mockRecent } });

    const result = await getRecentOrdersStats(5);

    expect(apiClient.get).toHaveBeenCalledWith("/api/v1/admin/dashboard/recent-orders", {
      params: { limit: 5 },
    });
    expect(result).toEqual(mockRecent);
  });
});
