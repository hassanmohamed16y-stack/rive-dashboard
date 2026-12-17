/** P4-NEW-7: the stock forecast reads the orders list only for a role with orders.view. */
import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { render, screen } from "@testing-library/react";
import ProductsPage from "./ProductsPage";
import { ToastProvider } from "../components/Toast";
import { getProducts } from "../api/productsApi";
import { getOrders } from "../api/ordersApi";

vi.mock("../api/productsApi", () => ({
  getProducts: vi.fn(),
  createProduct: vi.fn(),
  updateProduct: vi.fn(),
  deleteProduct: vi.fn(),
  importProductsExcel: vi.fn(),
  exportProductsExcel: vi.fn(),
  reorderProducts: vi.fn(),
  getProductPriceHistory: vi.fn().mockResolvedValue([]),
  getProductsEndpoint: vi.fn().mockReturnValue("/api/v1/admin/products"),
}));
vi.mock("../api/ordersApi", () => ({ getOrders: vi.fn() }));
const perms = vi.hoisted(() => ({ current: [] as string[] }));
vi.mock("../context/RoleContext", () => ({
  useRole: () => ({ currentRole: "none", hasPermission: (k: string) => perms.current.includes(k) }),
}));

const renderPage = () =>
  render(
    <ToastProvider>
      <ProductsPage />
    </ToastProvider>,
  );

describe("ProductsPage background calls (P4-NEW-7)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getProducts).mockResolvedValue({
      products: [{ id: "p1", title: "قميص قطني كلاسيكي", price: 250, stock: 10, category: "ملابس" }],
      total: 1,
      page: 1,
      totalPages: 1,
    } as never);
    vi.mocked(getOrders).mockResolvedValue({ orders: [], totalPages: 1 } as never);
  });

  it("without orders.view it does not ask for orders", async () => {
    perms.current = ["products.view"];
    renderPage();
    await screen.findByText("قميص قطني كلاسيكي");
    expect(getOrders).not.toHaveBeenCalled();
  });

  it("with orders.view it does, as before", async () => {
    perms.current = ["products.view", "orders.view"];
    renderPage();
    await screen.findByText("قميص قطني كلاسيكي");
    await vi.waitFor(() => expect(getOrders).toHaveBeenCalled());
  });
});
