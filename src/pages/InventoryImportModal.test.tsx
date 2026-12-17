import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import ProductsPage from "./ProductsPage";
import * as productsApi from "../api/productsApi";
import * as ordersApi from "../api/ordersApi";
import { ToastProvider } from "../components/Toast";
import { RoleProvider } from "../context/RoleContext";
import { signInAs } from "../test/session";

vi.mock("../api/productsApi");
vi.mock("../api/ordersApi");

const mockProductsResponse: productsApi.ProductsResponse = {
  products: [
    {
      id: "prod-1",
      name: "فستان صيفي",
      title: "فستان صيفي",
      price: 150,
      stock: 10,
      sku: "SUM-FES-01",
      category: "ملابس نسائية",
      status: "ACTIVE",
    },
  ],
  items: [
    {
      id: "prod-1",
      name: "فستان صيفي",
      title: "فستان صيفي",
      price: 150,
      stock: 10,
      sku: "SUM-FES-01",
      category: "ملابس نسائية",
      status: "ACTIVE",
    },
  ],
  meta: { page: 1, limit: 10, total: 1, totalPages: 1 },
  total: 1,
  page: 1,
  totalPages: 1,
};

describe("Products Excel Import Modal Tests on ProductsPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    signInAs(); // P2d-8: the import button now needs products.import
    vi.mocked(productsApi.getProducts).mockResolvedValue(mockProductsResponse);
    vi.mocked(ordersApi.getOrders).mockResolvedValue({
      orders: [],
      total: 0,
      page: 1,
      totalPages: 1,
    });
  });

  it("rejects files with invalid extensions or size exceeding 5 MB", async () => {
    render(
      <RoleProvider>
        <ToastProvider>
          <MemoryRouter>
            <ProductsPage />
          </MemoryRouter>
        </ToastProvider>
      </RoleProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText("فستان صيفي")).toBeInTheDocument();
    });

    const fileInput = screen.getByLabelText(/استيراد Excel/i) as HTMLInputElement;

    const invalidFile = new File(["title,price"], "products.csv", { type: "text/csv" });
    fireEvent.change(fileInput, { target: { files: [invalidFile] } });

    await waitFor(() => {
      expect(screen.getByText("يرجى اختيار ملف بصيغة .xlsx فقط.")).toBeInTheDocument();
    });

    // Reject file > 5 MB
    const largeContent = new Array(6 * 1024 * 1024).fill("a").join("");
    const largeFile = new File([largeContent], "large.xlsx", {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    fireEvent.change(fileInput, { target: { files: [largeFile] } });

    await waitFor(() => {
      expect(screen.getByText("حجم الملف يتجاوز الحد الأقصى المسموح به (5 ميجابايت).")).toBeInTheDocument();
    });
  });

  it("opens confirmation modal on valid .xlsx file and keeps submit button disabled until checkbox is ticked", async () => {
    render(
      <RoleProvider>
        <ToastProvider>
          <MemoryRouter>
            <ProductsPage />
          </MemoryRouter>
        </ToastProvider>
      </RoleProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText("فستان صيفي")).toBeInTheDocument();
    });

    const fileInput = screen.getByLabelText(/استيراد Excel/i);
    const validFile = new File(["valid content"], "products.xlsx", {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });

    fireEvent.change(fileInput, { target: { files: [validFile] } });

    await waitFor(() => {
      expect(screen.getByText("تأكيد استيراد ملف المنتجات")).toBeInTheDocument();
    });

    expect(screen.getByText(/products.xlsx/)).toBeInTheDocument();

    const submitBtn = screen.getByRole("button", { name: /بدء استيراد المنتجات/i });
    expect(submitBtn).toBeDisabled();

    const checkbox = screen.getByRole("checkbox", { name: /أفهم أن هذا الإجراء سيقوم باستيراد/i });
    fireEvent.click(checkbox);

    expect(submitBtn).not.toBeDisabled();
  });

  it("submits valid file, displays importedCount in success message, and refreshes product list", async () => {
    vi.mocked(productsApi.importProductsExcel).mockResolvedValueOnce({
      importedCount: 12,
    });

    render(
      <RoleProvider>
        <ToastProvider>
          <MemoryRouter>
            <ProductsPage />
          </MemoryRouter>
        </ToastProvider>
      </RoleProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText("فستان صيفي")).toBeInTheDocument();
    });

    const fileInput = screen.getByLabelText(/استيراد Excel/i);
    const validFile = new File(["valid content"], "products.xlsx", {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });

    fireEvent.change(fileInput, { target: { files: [validFile] } });

    await waitFor(() => {
      expect(screen.getByText("تأكيد استيراد ملف المنتجات")).toBeInTheDocument();
    });

    const checkbox = screen.getByRole("checkbox", { name: /أفهم أن هذا الإجراء سيقوم باستيراد/i });
    fireEvent.click(checkbox);

    const submitBtn = screen.getByRole("button", { name: /بدء استيراد المنتجات/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(productsApi.importProductsExcel).toHaveBeenCalledWith(validFile);
      expect(screen.getByText("تم استيراد 12 منتج من ملف Excel بنجاح")).toBeInTheDocument();
    });

    expect(productsApi.getProducts).toHaveBeenCalledTimes(2);
  });
});
