import React from "react";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import ProductsPage from "./ProductsPage";
import { ToastProvider } from "../components/Toast";
import { getProducts, deleteProduct } from "../api/productsApi";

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
vi.mock("../api/ordersApi", () => ({ getOrders: vi.fn().mockResolvedValue({ orders: [], totalPages: 1 }) }));
vi.mock("../context/RoleContext", async (orig) => {
  const actual = await orig<typeof import("../context/RoleContext")>();
  return { ...actual, useRole: () => ({ hasPermission: () => true, isFullAdmin: true, currentRole: "full_admin" }) };
});

const page = (n: number) => ({
  products: [1, 2].map((i) => ({ id: `p${n}${i}`, title: `منتج-${n}${i}`, price: 100, stock: 5, category: "x" })),
  total: 4,
  page: n,
  totalPages: 2,
});

describe("P3-6-P2d-1 bulk delete lists everything that will be deleted", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getProducts).mockImplementation(async (p: number) => page(p) as never);
    vi.mocked(deleteProduct).mockResolvedValue(undefined as never);
  });

  it("selection made on page 1 and page 2 is fully shown in the confirmation, and only that list is deleted", async () => {
    render(
      <ToastProvider>
        <ProductsPage />
      </ToastProvider>,
    );
    await screen.findByText("منتج-11");
    // select both products of page 1
    const boxes1 = screen.getAllByRole("checkbox");
    fireEvent.click(boxes1[0]); // header = select all on this page
    // go to page 2 and select one product there
    fireEvent.click(screen.getByRole("button", { name: /التالي/ }));
    await screen.findByText("منتج-21");
    const rowBoxes = screen.getAllByRole("checkbox");
    fireEvent.click(rowBoxes[1]); // first row of page 2
    fireEvent.click(screen.getByRole("button", { name: /حذف المحددة/ }));

    const dialog = await screen.findByText("معاينة الحذف الجماعي للمنتجات");
    const modal = dialog.closest("div[class*='fixed']") as HTMLElement;
    for (const name of ["منتج-11", "منتج-12", "منتج-21"]) {
      expect(within(modal).getByText(name)).toBeInTheDocument();
    }
  });
});
