import React from "react";
import { render, screen } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import ProductsPage from "./ProductsPage";
import { ToastProvider } from "../components/Toast";
import { RoleProvider } from "../context/RoleContext";
import { signInAs } from "../test/session";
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

vi.mock("../api/ordersApi", () => ({
  getOrders: vi.fn().mockResolvedValue({
    orders: [],
    totalPages: 1,
  }),
}));

describe("ProductsPage Component", () => {
  beforeEach(() => {
    signInAs(); // the stock forecast reads orders only for a role with orders.view (P4-NEW-7)
  });

  it("renders products page heading and product list correctly without throwing runtime errors", async () => {
    vi.mocked(getProducts).mockResolvedValue({
      products: [
        {
          id: "prod-1",
          title: "قميص قطني كلاسيكي",
          price: 250,
          stock: 10,
          category: "ملابس",
        },
      ],
      total: 1,
      page: 1,
      totalPages: 1,
    });

    render(
      <RoleProvider>
        <ToastProvider>
          <ProductsPage />
        </ToastProvider>
      </RoleProvider>,
    );

    expect(screen.getByText("المنتجات والمخزون والأسعار")).toBeInTheDocument();
    expect(await screen.findByText("قميص قطني كلاسيكي")).toBeInTheDocument();
  });

  it("safely renders product items with relation objects without throwing React Error #31", async () => {
    vi.mocked(getProducts).mockResolvedValue({
      products: [
        {
          id: { id: "prod-2" },
          title: { ar: "فستان حريري فاخر" },
          price: { amount: 890 },
          salePrice: { amount: 750 },
          stock: 12,
          category: { name: "لانجري و نوم", id: "cat-99" },
          image: { url: "https://images.unsplash.com/photo-1542291026-7eec264c27ff" },
          sku: { code: "SKU-OBJECT-123" },
        },
      ],
      total: 1,
      page: 1,
      totalPages: 1,
    });

    render(
      <RoleProvider>
        <ToastProvider>
          <ProductsPage />
        </ToastProvider>
      </RoleProvider>,
    );

    expect(await screen.findByText("فستان حريري فاخر")).toBeInTheDocument();
    expect(await screen.findByText("لانجري و نوم")).toBeInTheDocument();
    expect(screen.getByText((content) => content.includes("890"))).toBeInTheDocument();
    expect(screen.getByText((content) => content.includes("750"))).toBeInTheDocument();
  });

  it("queries stock predictions with limit: 100 without status=all and continues displaying products when getOrders fails", async () => {
    vi.mocked(getProducts).mockResolvedValue({
      products: [
        {
          id: "prod-3",
          title: "بلوزة صوفية",
          price: 450,
          stock: 5,
          category: "ملابس نسائية",
        },
      ],
      total: 1,
      page: 1,
      totalPages: 1,
    });

    vi.mocked(getOrders).mockRejectedValueOnce(new Error("Failed to fetch orders for forecast"));

    render(
      <RoleProvider>
        <ToastProvider>
          <ProductsPage />
        </ToastProvider>
      </RoleProvider>,
    );

    expect(await screen.findByText("بلوزة صوفية")).toBeInTheDocument();
    expect(getOrders).toHaveBeenCalledWith({ page: 1, limit: 100 });
  });

  it("fetches stock forecast orders sequentially up to max 3 pages and stops loop gracefully on page error (e.g. 429)", async () => {
    vi.mocked(getProducts).mockResolvedValue({
      products: [
        {
          id: "prod-4",
          title: "جاكيت شتوي",
          price: 1200,
          stock: 8,
          category: "ملابس نسائية",
        },
      ],
      total: 1,
      page: 1,
      totalPages: 1,
    });

    vi.mocked(getOrders)
      .mockResolvedValueOnce({
        orders: [
          {
            id: "ord-1",
            status: "completed",
            items: [{ id: "prod-4", name: "جاكيت شتوي", quantity: 2, price: 1200 }],
            total: 2400,
            createdAt: "2026-03-01T00:00:00Z",
          },
        ],
        totalPages: 10,
      })
      .mockRejectedValueOnce({ response: { status: 429, data: { message: "Too Many Requests" } } });

    render(
      <RoleProvider>
        <ToastProvider>
          <ProductsPage />
        </ToastProvider>
      </RoleProvider>,
    );

    expect(await screen.findByText("جاكيت شتوي")).toBeInTheDocument();
    expect(getOrders).toHaveBeenCalledWith({ page: 1, limit: 100 });
    expect(getOrders).toHaveBeenCalledWith({ page: 2, limit: 100 });
    expect(getOrders).not.toHaveBeenCalledWith({ page: 3, limit: 100 });
  });
});
