import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import CustomerDetailPage from "./CustomerDetailPage";
import * as customersApiModule from "../api/customersApi";
import * as ToastModule from "../components/Toast";
import * as RoleContextModule from "../context/RoleContext";

vi.mock("../api/customersApi");
vi.mock("../components/Toast", () => ({
  useToast: vi.fn(),
  ToastProvider: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock("../context/RoleContext", () => ({
  useRole: vi.fn(),
}));

describe("CustomerDetailPage Action Buttons & Permission Tests", () => {
  const mockShowSuccess = vi.fn();
  const mockShowError = vi.fn();

  const baseCustomer: customersApiModule.CustomerSummary = {
    id: "cust-100",
    name: "Mona Zaki",
    email: "mona@example.com",
    phone: "01011112222",
    orders: [],
    totalOrdersCount: 0,
    totalSpent: 0,
    currency: "ج.م",
    firstOrderDate: "2023-01-01T10:00:00.000Z",
    lastOrderDate: "2023-01-01T10:00:00.000Z",
    category: {
      key: "regular",
      label: "عميل منتظم",
      badgeBg: "bg-blue-100",
      textColor: "text-blue-800",
      borderColor: "border-blue-300",
      iconName: "UserCheck",
    },
  };

  // P2d-8: delete and export are separate permissions now (customers.delete / customers.export).
  let grantedPermissions = new Set<string>();

  beforeEach(() => {
    vi.clearAllMocks();
    grantedPermissions = new Set(["customers.edit", "customers.delete", "customers.export"]);

    (ToastModule.useToast as ReturnType<typeof vi.fn>).mockReturnValue({
      showSuccess: mockShowSuccess,
      showError: mockShowError,
    });

    (RoleContextModule.useRole as ReturnType<typeof vi.fn>).mockImplementation(() => ({
      currentRole: "full_admin",
      role: "full_admin",
      hasPermission: (perm: string) => grantedPermissions.has(perm),
      isLoadingUser: false,
    }));
  });

  it("renders Block and Delete buttons when customer is not blocked (isBlocked === false)", async () => {
    const unblockedCustomer = { ...baseCustomer, isBlocked: false };
    vi.mocked(customersApiModule.getCustomerByEmail).mockResolvedValue(unblockedCustomer);

    render(
      <MemoryRouter initialEntries={["/dashboard/customers/mona%40example.com"]}>
        <Routes>
          <Route path="/dashboard/customers/:email" element={<CustomerDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getAllByText("Mona Zaki").length).toBeGreaterThan(0);
    });

    expect(screen.getByRole("button", { name: /حظر العميل/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /إلغاء الحظر/i })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /حذف العميل/i })).toBeInTheDocument();
  });

  it("renders Blocked badge and Unblock button when customer is blocked (isBlocked === true)", async () => {
    const blockedCustomer = { ...baseCustomer, isBlocked: true };
    vi.mocked(customersApiModule.getCustomerByEmail).mockResolvedValue(blockedCustomer);

    render(
      <MemoryRouter initialEntries={["/dashboard/customers/mona%40example.com"]}>
        <Routes>
          <Route path="/dashboard/customers/:email" element={<CustomerDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getAllByText("Mona Zaki").length).toBeGreaterThan(0);
    });

    expect(screen.getByText("محظور")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /إلغاء الحظر/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /حظر العميل/i })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /حذف العميل/i })).toBeInTheDocument();
  });

  it("renders BOTH Block and Unblock buttons when isBlocked is undefined", async () => {
    const undefinedBlockedCustomer = { ...baseCustomer, isBlocked: undefined };
    vi.mocked(customersApiModule.getCustomerByEmail).mockResolvedValue(undefinedBlockedCustomer);

    render(
      <MemoryRouter initialEntries={["/dashboard/customers/mona%40example.com"]}>
        <Routes>
          <Route path="/dashboard/customers/:email" element={<CustomerDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getAllByText("Mona Zaki").length).toBeGreaterThan(0);
    });

    expect(screen.getByRole("button", { name: /حظر العميل/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /إلغاء الحظر/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /حذف العميل/i })).toBeInTheDocument();
  });

  it("opens confirmation modal and executes blockCustomer on confirm", async () => {
    const customer = { ...baseCustomer, isBlocked: false };
    vi.mocked(customersApiModule.getCustomerByEmail).mockResolvedValue(customer);
    vi.mocked(customersApiModule.blockCustomer).mockResolvedValueOnce();

    render(
      <MemoryRouter initialEntries={["/dashboard/customers/mona%40example.com"]}>
        <Routes>
          <Route path="/dashboard/customers/:email" element={<CustomerDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /حظر العميل/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /حظر العميل/i }));

    await waitFor(() => {
      expect(screen.getByText("تأكيد حظر العميل")).toBeInTheDocument();
    });

    const confirmBtn = screen.getByRole("button", { name: "تأكيد الحظر" });
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(customersApiModule.blockCustomer).toHaveBeenCalledWith("cust-100");
      expect(mockShowSuccess).toHaveBeenCalledWith("تم حظر العميل بنجاح.");
    });
  });

  it("opens confirmation modal and executes unblockCustomer on confirm", async () => {
    const customer = { ...baseCustomer, isBlocked: true };
    vi.mocked(customersApiModule.getCustomerByEmail).mockResolvedValue(customer);
    vi.mocked(customersApiModule.unblockCustomer).mockResolvedValueOnce();

    render(
      <MemoryRouter initialEntries={["/dashboard/customers/mona%40example.com"]}>
        <Routes>
          <Route path="/dashboard/customers/:email" element={<CustomerDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /إلغاء الحظر/i })).toBeInTheDocument();
    });

    const unblockHeaderBtn = screen.getByRole("button", { name: /إلغاء الحظر/i });
    fireEvent.click(unblockHeaderBtn);

    await waitFor(() => {
      expect(screen.getByText("تأكيد إلغاء حظر العميل")).toBeInTheDocument();
    });

    const unblockBtns = screen.getAllByRole("button", { name: "إلغاء الحظر" });
    const unblockModalConfirmBtn = unblockBtns.find((b) => b.classList.contains("btn-primary")) || unblockBtns[0];
    fireEvent.click(unblockModalConfirmBtn);

    await waitFor(() => {
      expect(customersApiModule.unblockCustomer).toHaveBeenCalledWith("cust-100");
      expect(mockShowSuccess).toHaveBeenCalledWith("تم إلغاء حظر العميل بنجاح.");
    });
  });

  it('requires typing "حذف" before executing deleteCustomer', async () => {
    const customer = { ...baseCustomer };
    vi.mocked(customersApiModule.getCustomerByEmail).mockResolvedValue(customer);
    vi.mocked(customersApiModule.deleteCustomer).mockResolvedValueOnce();

    render(
      <MemoryRouter initialEntries={["/dashboard/customers/mona%40example.com"]}>
        <Routes>
          <Route path="/dashboard/customers/:email" element={<CustomerDetailPage />} />
          <Route path="/dashboard/customers" element={<div>قائمة العملاء</div>} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /حذف العميل/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /حذف العميل/i }));

    await waitFor(() => {
      expect(screen.getByText("تأكيد حذف العميل نهائياً")).toBeInTheDocument();
    });

    const deleteConfirmBtns = screen.getAllByRole("button", { name: "حذف العميل" });
    const deleteModalConfirmBtn =
      deleteConfirmBtns.find((b) => b.classList.contains("btn-primary")) || deleteConfirmBtns[0];
    expect(deleteModalConfirmBtn).toBeDisabled();

    const confirmInput = screen.getByPlaceholderText('اكتب "حذف" هنا...');
    fireEvent.change(confirmInput, { target: { value: "حذف" } });

    expect(deleteModalConfirmBtn).toBeEnabled();

    fireEvent.click(deleteModalConfirmBtn);

    await waitFor(() => {
      expect(customersApiModule.deleteCustomer).toHaveBeenCalledWith("cust-100");
      expect(mockShowSuccess).toHaveBeenCalledWith("تم حذف العميل بنجاح.");
      expect(screen.getByText("قائمة العملاء")).toBeInTheDocument();
    });
  });

  it("hides Block, Unblock, and Delete buttons when user lacks customers.edit permission", async () => {
    (RoleContextModule.useRole as ReturnType<typeof vi.fn>).mockImplementation(() => ({
      currentRole: "viewer",
      role: "viewer",
      hasPermission: () => false,
      isLoadingUser: false,
    }));

    vi.mocked(customersApiModule.getCustomerByEmail).mockResolvedValue(baseCustomer);

    render(
      <MemoryRouter initialEntries={["/dashboard/customers/mona%40example.com"]}>
        <Routes>
          <Route path="/dashboard/customers/:email" element={<CustomerDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getAllByText("Mona Zaki").length).toBeGreaterThan(0);
    });

    expect(screen.queryByRole("button", { name: /حظر العميل/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /إلغاء الحظر/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /حذف العميل/i })).not.toBeInTheDocument();
  });

  const renderAt = (path: string) =>
    render(
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/dashboard/customers/:email" element={<CustomerDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );

  it("tells the admin the customer is a guest when no registered customer matches the email", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(customersApiModule.getCustomerByEmail).mockRejectedValue(new Error("not found"));

    renderAt("/dashboard/customers/guest%40example.com");

    await waitFor(() => {
      expect(mockShowError).toHaveBeenCalledWith(expect.stringContaining("زائر"));
    });
  });

  it('shows the real error (not "not found") when the request itself fails', async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const axiosError = Object.assign(new Error("Request failed"), {
      isAxiosError: true,
      response: {
        status: 403,
        data: { message: "Insufficient permissions to perform this action" },
      },
      config: { url: "/api/v1/admin/customers" },
    });
    vi.mocked(customersApiModule.getCustomerByEmail).mockRejectedValue(axiosError);

    renderAt("/dashboard/customers/mona%40example.com");

    await waitFor(() => {
      expect(mockShowError).toHaveBeenCalledTimes(1);
    });
    expect(mockShowError.mock.calls[0][0]).not.toContain("زائر");
    expect(mockShowError.mock.calls[0][0]).not.toBe("تعذر العثور على بيانات العميل المطلوب");
  });

  describe("P3-6-P2d-8 buttons follow the permission the backend checks", () => {
    const renderPage = async () => {
      vi.mocked(customersApiModule.getCustomerByEmail).mockResolvedValue({ ...baseCustomer, isBlocked: false });
      render(
        <MemoryRouter initialEntries={["/dashboard/customers/mona%40example.com"]}>
          <Routes>
            <Route path="/dashboard/customers/:email" element={<CustomerDetailPage />} />
          </Routes>
        </MemoryRouter>,
      );
      await waitFor(() => expect(screen.getAllByText("Mona Zaki").length).toBeGreaterThan(0));
    };

    it("customers.edit alone shows block but not delete and not the personal-data export", async () => {
      grantedPermissions = new Set(["customers.edit"]);
      await renderPage();
      expect(screen.getByRole("button", { name: /حظر العميل/i })).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /حذف العميل/i })).toBeNull();
      expect(screen.queryByRole("button", { name: /تصدير البيانات/i })).toBeNull();
    });

    it("customers.export shows the export button; customers.delete shows delete", async () => {
      grantedPermissions = new Set(["customers.edit", "customers.export", "customers.delete"]);
      await renderPage();
      expect(screen.getByRole("button", { name: /تصدير البيانات/i })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /حذف العميل/i })).toBeInTheDocument();
    });
  });
});
