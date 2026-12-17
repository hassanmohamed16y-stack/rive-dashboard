import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import ProductFormModal from "./ProductFormModal";
import { RoleProvider } from "../context/RoleContext";
import * as productsApiModule from "../api/productsApi";
import * as systemListsApi from "../api/systemListsApi";
import { signInAs } from "../test/session";
vi.mock("../api/systemListsApi");
vi.mock("../api/categoriesApi", () => ({
  getCategories: vi.fn().mockResolvedValue([
    { id: "1", name: "ملابس", slug: "clothes", isActive: true },
    { id: "2", name: "أحذية", slug: "shoes", isActive: true },
  ]),
}));
vi.mock("../api/productsApi", async () => {
  const actual = await vi.importActual<typeof import("../api/productsApi")>("../api/productsApi");
  return {
    ...actual,
    // Real implementations by default (other tests rely on them); only the P2d-15 test overrides them.
    getProductById: vi.fn(actual.getProductById as never),
    getProductPriceHistory: vi.fn(actual.getProductPriceHistory as never),
    updateProductVariant: vi.fn(actual.updateProductVariant as never),
  };
});

describe("ProductFormModal", () => {
  const mockOnSubmit = vi.fn();
  const mockOnClose = vi.fn();

  beforeEach(() => {
    signInAs(); // Phase 4D: the server profile decides (full_admin here)
    vi.clearAllMocks();
    // Hermetic: the edit-mode calls must never reach a real API. Without this, a backend answering at
    // VITE_API_URL changes the modal's state and the price-history test fails (P4-NEW-8).
    vi.mocked(productsApiModule.getProductPriceHistory).mockResolvedValue([]);
    vi.mocked(productsApiModule.getProductById).mockRejectedValue(new Error("offline in tests"));
    vi.spyOn(systemListsApi, "getSystemListItems").mockResolvedValue([
      { id: "1", key: "clothes", labelAr: "ملابس", isActive: true },
      { id: "2", key: "shoes", labelAr: "أحذية", isActive: true },
    ]);
  });

  it("renders modal with default fields when open", async () => {
    render(
      <RoleProvider>
        <ProductFormModal isOpen={true} onSubmit={mockOnSubmit} onClose={mockOnClose} />
      </RoleProvider>,
    );

    expect(screen.getByText("إضافة منتج جديد")).toBeInTheDocument();
    expect(screen.getByLabelText(/^اسم المنتج/)).toBeInTheDocument();
    expect(screen.getByText(/إدارة المقاسات والمتغيرات/i)).toBeInTheDocument();
  });

  it("auto-generates slug when typing product name", async () => {
    render(
      <RoleProvider>
        <ProductFormModal isOpen={true} onSubmit={mockOnSubmit} onClose={mockOnClose} />
      </RoleProvider>,
    );

    const nameInput = screen.getByLabelText(/^اسم المنتج/);
    fireEvent.change(nameInput, { target: { value: "قميص قطني أبيض" } });

    const slugInput = screen.getByLabelText(/^المعرّف الرابط/);
    expect((slugInput as HTMLInputElement).value).toBe("qmys-qtny-abyd");
  });

  it("submits default single variant when no variants are added (Requirement 2)", async () => {
    mockOnSubmit.mockResolvedValueOnce(undefined);

    render(
      <RoleProvider>
        <ProductFormModal isOpen={true} onSubmit={mockOnSubmit} onClose={mockOnClose} />
      </RoleProvider>,
    );

    const nameInput = screen.getByLabelText(/^اسم المنتج/);
    fireEvent.change(nameInput, { target: { value: "حذاء رياضي" } });

    const priceInput = screen.getByPlaceholderText("0.00");
    fireEvent.change(priceInput, { target: { value: "350" } });

    const stockInput = screen.getByPlaceholderText("0");
    fireEvent.change(stockInput, { target: { value: "18" } });

    const submitBtn = await screen.findByRole("button", { name: /إضافة المنتج/i }); // after /auth/me (Phase 4D)
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(mockOnSubmit).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "حذاء رياضي",
          price: 350,
          stock: 18,
          variants: [], // buildBackendProductPayload will generate 1 default variant with stock=18
        }),
      );
    });
  });

  it("renders price history section when editing a product", async () => {
    const mockProduct = {
      id: "prod-100",
      name: "منتج تجريبي",
      price: 200,
      stock: 10,
    };

    render(
      <RoleProvider>
        <ProductFormModal isOpen={true} productToEdit={mockProduct} onSubmit={mockOnSubmit} onClose={mockOnClose} />
      </RoleProvider>,
    );

    expect(await screen.findByText("سجل تغييرات السعر")).toBeInTheDocument();
  });

  it("allows adding custom size variants and submits variants array (Requirement 1)", async () => {
    mockOnSubmit.mockResolvedValueOnce(undefined);

    render(
      <RoleProvider>
        <ProductFormModal isOpen={true} onSubmit={mockOnSubmit} onClose={mockOnClose} />
      </RoleProvider>,
    );

    const nameInput = screen.getByLabelText(/^اسم المنتج/);
    fireEvent.change(nameInput, { target: { value: "فستان نسائي" } });

    const priceInput = screen.getByPlaceholderText("0.00");
    fireEvent.change(priceInput, { target: { value: "400" } });

    // Click "إضافة مقاس/متغير"
    const addVariantBtn = await screen.findByRole("button", { name: /إضافة مقاس\/متغير/i }); // after /auth/me (Phase 4D)
    fireEvent.click(addVariantBtn);

    expect(screen.getByText(/قائمة المقاسات المضافة/i)).toBeInTheDocument();

    const submitBtn = await screen.findByRole("button", { name: /إضافة المنتج/i }); // after /auth/me (Phase 4D)
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(mockOnSubmit).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "فستان نسائي",
          price: 400,
          variants: [
            expect.objectContaining({
              size: "M",
              price: 400,
              stock: 0,
              isAvailable: true,
            }),
          ],
        }),
      );
    });
  });

  it("P3-6-P2d-15: a variant without updatedAt is not saved (the optimistic lock cannot be skipped)", async () => {
    const variant = { id: "v1", sku: "sku-1", size: "M", price: 100, stock: 3, isAvailable: true };
    vi.mocked(productsApiModule.getProductById).mockResolvedValueOnce({
      id: "prod-100",
      name: "منتج",
      price: 100,
      stock: 3,
      variants: [variant],
    } as never);
    render(
      <RoleProvider>
        <ProductFormModal
          isOpen={true}
          productToEdit={{ id: "prod-100", name: "منتج", price: 100, stock: 3, variants: [variant] } as never}
          onSubmit={mockOnSubmit}
          onClose={mockOnClose}
        />
      </RoleProvider>,
    );
    const editBtn = await screen.findByTitle("تعديل المتغير");
    fireEvent.click(editBtn);
    const sku = await screen.findByLabelText("رمز SKU *");
    fireEvent.change(sku, { target: { value: "sku-changed" } });
    fireEvent.submit(sku.closest("form")!);
    await new Promise((r) => setTimeout(r, 50));
    expect(productsApiModule.updateProductVariant).not.toHaveBeenCalled();
  });
});
