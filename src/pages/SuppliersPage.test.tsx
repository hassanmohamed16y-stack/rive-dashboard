import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import SuppliersPage from "./SuppliersPage";
import * as suppliersApiModule from "../api/suppliersApi";
import * as ToastModule from "../components/Toast";
import * as RoleContextModule from "../context/RoleContext";

vi.mock("../api/suppliersApi");
vi.mock("../components/Toast", () => ({
  useToast: vi.fn(),
}));
vi.mock("../context/RoleContext", () => ({
  useRole: vi.fn(),
}));

describe("SuppliersPage", () => {
  const mockShowSuccess = vi.fn();
  const mockShowError = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();

    (ToastModule.useToast as ReturnType<typeof vi.fn>).mockReturnValue({
      showSuccess: mockShowSuccess,
      showError: mockShowError,
    });

    (RoleContextModule.useRole as ReturnType<typeof vi.fn>).mockReturnValue({
      currentRole: "full_admin",
      role: "full_admin",
      hasPermission: vi.fn().mockReturnValue(true),
      isLoadingUser: false,
    });
  });

  it("renders suppliers table and handles search", async () => {
    const mockSuppliersRes = {
      data: [
        {
          id: "sup-1",
          name: "شركة النيل",
          contactName: "أحمد",
          phone: "01000000000",
          email: "nile@test.com",
          createdAt: "2025-01-01T00:00:00Z",
          updatedAt: "2025-01-01T00:00:00Z",
        },
      ],
      meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
    };

    vi.spyOn(suppliersApiModule, "getSuppliers").mockResolvedValue(mockSuppliersRes);

    render(
      <MemoryRouter>
        <SuppliersPage />
      </MemoryRouter>,
    );

    expect(screen.getByText("جاري تحميل قائمة الموردين...")).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText("شركة النيل")).toBeInTheDocument();
      expect(screen.getByText("أحمد")).toBeInTheDocument();
      expect(screen.getByText("01000000000")).toBeInTheDocument();
      expect(screen.getByText("nile@test.com")).toBeInTheDocument();
    });

    const searchInput = screen.getByPlaceholderText("ابحث باسم المورد، الشخص المسؤول، أو البريد الإلكتروني...");
    fireEvent.change(searchInput, { target: { value: "النيل" } });
    fireEvent.click(screen.getByRole("button", { name: "بحث" }));

    await waitFor(() => {
      expect(suppliersApiModule.getSuppliers).toHaveBeenCalledWith({
        page: 1,
        limit: 20,
        search: "النيل",
      });
    });
  });

  it("opens add modal, validates input, and creates a supplier", async () => {
    vi.spyOn(suppliersApiModule, "getSuppliers").mockResolvedValue({
      data: [],
      meta: { page: 1, limit: 20, total: 0, totalPages: 0 },
    });

    vi.spyOn(suppliersApiModule, "createSupplier").mockResolvedValue({
      id: "sup-new",
      name: "مورد جديد",
      createdAt: "2025-01-01T00:00:00Z",
      updatedAt: "2025-01-01T00:00:00Z",
    });

    render(
      <MemoryRouter>
        <SuppliersPage />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText("لا يوجد موردون مسجلون")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /إضافة مورد جديد/i }));

    expect(screen.getByText("أدخل بيانات المورد الجديد")).toBeInTheDocument();

    const nameInput = screen.getByLabelText(/^اسم المورد/);
    fireEvent.change(nameInput, { target: { value: "مورد جديد" } });

    const submitBtn = screen.getByRole("button", { name: "إضافة المورد" });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(suppliersApiModule.createSupplier).toHaveBeenCalledWith({
        name: "مورد جديد",
        contactName: undefined,
        email: undefined,
        phone: undefined,
        address: undefined,
        notes: undefined,
      });
      expect(mockShowSuccess).toHaveBeenCalledWith("تم إضافة المورد بنجاح.");
    });
  });

  it("shows soft delete confirmation modal with contract warning text", async () => {
    const mockSupplier = {
      id: "sup-1",
      name: "مورد حذف",
      contactName: "علي",
      phone: "01111111111",
      email: "ali@test.com",
      createdAt: "2025-01-01T00:00:00Z",
      updatedAt: "2025-01-01T00:00:00Z",
    };

    vi.spyOn(suppliersApiModule, "getSuppliers").mockResolvedValue({
      data: [mockSupplier],
      meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
    });

    vi.spyOn(suppliersApiModule, "deleteSupplier").mockResolvedValue({
      ...mockSupplier,
      deletedAt: "2025-01-01T10:00:00Z",
    });

    render(
      <MemoryRouter>
        <SuppliersPage />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText("مورد حذف")).toBeInTheDocument();
    });

    const deleteBtn = screen.getByTitle("حذف المورد");
    fireEvent.click(deleteBtn);

    expect(
      screen.getByText("سيتم إزالة المورد من القائمة، لكن المصروفات السابقة المربوطة به ستستمر في عرض اسمه."),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "تأكيد الحذف" }));

    await waitFor(() => {
      expect(suppliersApiModule.deleteSupplier).toHaveBeenCalledWith("sup-1");
      expect(mockShowSuccess).toHaveBeenCalledWith("تم حذف المورد بنجاح.");
    });
  });
});
