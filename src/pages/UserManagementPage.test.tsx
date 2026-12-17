import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import React from "react";
import UserManagementPage from "./UserManagementPage";
import * as usersApi from "../api/usersApi";
import * as rolesApi from "../api/rolesApi";
import { ToastProvider } from "../components/Toast";
import { RoleProvider } from "../context/RoleContext";
import { signInAs } from "../test/session";

vi.mock("../api/usersApi");
vi.mock("../api/rolesApi");

const renderWithProviders = (component: React.ReactElement) => {
  return render(
    <RoleProvider>
      <ToastProvider>{component}</ToastProvider>
    </RoleProvider>,
  );
};

describe("UserManagementPage", () => {
  beforeEach(() => {
    signInAs(); // Phase 4D: the server profile decides (full_admin here)
    vi.clearAllMocks();
  });

  it("renders user list successfully in users tab handling role as object and string defensively", async () => {
    vi.mocked(usersApi.getUsers).mockResolvedValueOnce([
      {
        id: "usr-1",
        name: "أحمد علي",
        fullName: "أحمد علي",
        email: "ahmed@rive.com",
        role: { id: "role-1", name: "sales", description: "مسؤول مبيعات" },
        disabled: false,
      },
      {
        id: "usr-2",
        name: "محمود حسن",
        fullName: "محمود حسن",
        email: "mahmoud@rive.com",
        roleId: "role-1",
        disabled: false,
      },
    ]);
    vi.mocked(rolesApi.getRolesList).mockResolvedValueOnce([
      {
        id: "role-1",
        name: "sales",
        description: "مسؤول مبيعات",
        label: "مسؤول مبيعات",
        isProtected: false,
        userCount: 2,
      },
    ]);

    renderWithProviders(<UserManagementPage />);

    expect(screen.getByText(/جاري جلب قائمة المستخدمين/i)).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText("أحمد علي")).toBeInTheDocument();
      expect(screen.getByText("ahmed@rive.com")).toBeInTheDocument();
      expect(screen.getByText("محمود حسن")).toBeInTheDocument();
      expect(screen.getByText("mahmoud@rive.com")).toBeInTheDocument();
      expect(screen.getAllByText("مسؤول مبيعات").length).toBeGreaterThan(0);
    });
  });

  it("creates a new user sending name and roleId", async () => {
    vi.mocked(usersApi.getUsers).mockResolvedValue([]);
    vi.mocked(rolesApi.getRolesList).mockResolvedValue([
      { id: "role-sales-123", name: "sales", description: "مبيعات", label: "مبيعات" },
    ]);
    vi.mocked(usersApi.createUser).mockResolvedValueOnce({
      id: "usr-2",
      name: "سارة أحمد",
      fullName: "سارة أحمد",
      email: "sara@rive.com",
      roleId: "role-sales-123",
    });

    renderWithProviders(<UserManagementPage />);

    await waitFor(() => {
      expect(screen.queryByText(/جاري جلب قائمة المستخدمين/i)).not.toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /إضافة مستخدم جديد/i }));

    expect(screen.getByText("إضافة مستخدم جديد", { selector: "h3" })).toBeInTheDocument();
    // The roles come from a second request (after the profile); the form is only complete once the role option exists.
    await screen.findByRole("option", { name: /مبيعات/ });

    fireEvent.change(screen.getByLabelText(/^الاسم الكامل/), {
      target: { value: "سارة أحمد" },
    });
    fireEvent.change(screen.getByPlaceholderText("••••••••"), {
      target: { value: "secret123" },
    });

    const submitBtn = screen.getByRole("button", { name: /إنشاء المستخدم/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(usersApi.createUser).toHaveBeenCalledWith({
        name: "سارة أحمد",
        username: "سارة أحمد",
        password: "secret123",
        roleId: "role-sales-123",
      });
    });
  });

  it("edits an existing user using updateUser modal", async () => {
    vi.mocked(usersApi.getUsers).mockResolvedValue([
      {
        id: "usr-1",
        name: "علي حسن",
        fullName: "علي حسن",
        email: "ali@rive.com",
        roleId: "role-sales",
        disabled: false,
      },
    ]);
    vi.mocked(rolesApi.getRolesList).mockResolvedValue([
      { id: "role-sales", name: "sales", description: "مبيعات" },
      { id: "role-admin", name: "admin", description: "مدير" },
    ]);
    vi.mocked(usersApi.updateUser).mockResolvedValueOnce({
      id: "usr-1",
      name: "علي حسن المعدل",
      email: "ali@rive.com",
      roleId: "role-admin",
    });

    renderWithProviders(<UserManagementPage />);

    await waitFor(() => {
      expect(screen.getByText("علي حسن")).toBeInTheDocument();
    });

    const editBtn = screen.getByTitle("تعديل المستخدم");
    fireEvent.click(editBtn);

    expect(screen.getByText("تعديل بيانات المستخدم", { selector: "h3" })).toBeInTheDocument();

    const nameInput = screen.getByDisplayValue("علي حسن");
    fireEvent.change(nameInput, { target: { value: "علي حسن المعدل" } });

    const saveBtn = screen.getByRole("button", { name: /حفظ التغييرات/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(usersApi.updateUser).toHaveBeenCalledWith("usr-1", {
        name: "علي حسن المعدل",
        roleId: "role-sales",
        isActive: true,
      });
    });
  });

  it("disables user with clear Arabic confirmation modal and disableUser API call", async () => {
    vi.mocked(usersApi.getUsers).mockResolvedValue([
      {
        id: "usr-5",
        name: "خالد سعيد",
        fullName: "خالد سعيد",
        email: "khaled@rive.com",
        roleId: "role-sales",
        disabled: false,
      },
    ]);
    vi.mocked(rolesApi.getRolesList).mockResolvedValue([{ id: "role-sales", name: "sales", description: "مبيعات" }]);
    vi.mocked(usersApi.disableUser).mockResolvedValueOnce({
      id: "usr-5",
      disabled: true,
    });

    renderWithProviders(<UserManagementPage />);

    await waitFor(() => {
      expect(screen.getByText("خالد سعيد")).toBeInTheDocument();
    });

    const disableBtn = screen.getByTitle("تعطيل الحساب");
    fireEvent.click(disableBtn);

    expect(screen.getByText("تأكيد تعطيل حساب المستخدم")).toBeInTheDocument();
    expect(screen.getByText(/هل أنت متأكد من تعطيل حساب المستخدم/i)).toBeInTheDocument();

    const disableButtons = screen.getAllByRole("button", { name: "تعطيل الحساب" });
    const confirmBtn = disableButtons[disableButtons.length - 1];
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(usersApi.disableUser).toHaveBeenCalledWith("usr-5");
    });
  });

  it("shows access denied screen on 403 response", async () => {
    const error403 = {
      isAxiosError: true,
      response: { status: 403, data: { message: "Forbidden" } },
    };
    vi.mocked(usersApi.getUsers).mockRejectedValueOnce(error403);
    vi.mocked(rolesApi.getRolesList).mockRejectedValueOnce(error403);

    renderWithProviders(<UserManagementPage />);

    await waitFor(() => {
      expect(screen.getByText("غير مصرح لك بالوصول")).toBeInTheDocument();
    });
  });

  it("switches to Roles tab and displays roles list with protected status", async () => {
    vi.mocked(usersApi.getUsers).mockResolvedValue([
      {
        id: "usr-1",
        fullName: "أحمد علي",
        name: "أحمد علي",
        email: "ahmed@rive.com",
        role: "full_admin",
        disabled: false,
      },
    ]);
    vi.mocked(rolesApi.getRolesList).mockResolvedValue([
      {
        id: "full_admin",
        name: "full_admin",
        description: "أدمن كامل",
        label: "أدمن كامل",
        isProtected: true,
        userCount: 1,
      },
      {
        id: "sales",
        name: "sales",
        description: "مبيعات",
        label: "مبيعات",
        isProtected: false,
        userCount: 0,
      },
    ]);

    renderWithProviders(<UserManagementPage />);

    await waitFor(() => {
      expect(screen.getByText("أحمد علي")).toBeInTheDocument();
    });

    const rolesTab = screen.getByRole("button", { name: /الأدوار والصلاحيات/i });
    fireEvent.click(rolesTab);

    await waitFor(() => {
      expect(screen.getAllByText("أدمن كامل").length).toBeGreaterThan(0);
      expect(screen.getByText("دور محمي")).toBeInTheDocument();
      expect(screen.getAllByText("مبيعات").length).toBeGreaterThan(0);
      expect(screen.getByText("ديناميكي")).toBeInTheDocument();
    });
  });

  it('creates new role via "دور جديد" modal', async () => {
    vi.mocked(usersApi.getUsers).mockResolvedValue([]);
    vi.mocked(rolesApi.getRolesList).mockResolvedValue([
      {
        id: "full_admin",
        name: "full_admin",
        description: "أدمن كامل",
        label: "أدمن كامل",
        isProtected: true,
      },
    ]);
    vi.mocked(rolesApi.createRole).mockResolvedValueOnce({
      id: "r-100",
      name: "sales_lead",
      description: "مسؤول مبيعات",
      label: "مسؤول مبيعات",
      isProtected: false,
      userCount: 0,
    });

    renderWithProviders(<UserManagementPage />);

    await waitFor(() => {
      expect(screen.queryByText(/جاري جلب قائمة المستخدمين/i)).not.toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /الأدوار والصلاحيات/i }));

    const newRoleBtn = screen.getByRole("button", { name: /دور جديد/i });
    fireEvent.click(newRoleBtn);

    expect(screen.getByText("إنشاء دور وظيفي جديد", { selector: "h3" })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/^وصف الدور/), {
      target: { value: "مسؤول مبيعات" },
    });
    fireEvent.change(screen.getByLabelText(/^الاسم البرمجي/), {
      target: { value: "sales_lead" },
    });

    const submitBtn = screen.getByText("حفظ الدور");
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(rolesApi.createRole).toHaveBeenCalledWith({
        name: "sales_lead",
        description: "مسؤول مبيعات",
        permissionIds: [],
      });
    });
  });

  it("opens permissions modal and updates role permissions", async () => {
    vi.mocked(usersApi.getUsers).mockResolvedValue([]);
    vi.mocked(rolesApi.getRolesList).mockResolvedValue([
      {
        id: "full_admin",
        name: "full_admin",
        description: "أدمن كامل",
        label: "أدمن كامل",
        isProtected: true,
      },
      {
        id: "sales",
        name: "sales",
        description: "مبيعات",
        label: "مبيعات",
        isProtected: false,
        permissions: ["p1"],
      },
    ]);
    vi.mocked(rolesApi.getPermissionsList).mockResolvedValue([
      {
        department: "الطلبات",
        permissions: [
          {
            id: "p1",
            key: "orders.view",
            description: "عرض الطلبات",
            category: "الطلبات",
            label: "عرض الطلبات",
            department: "الطلبات",
          },
          {
            id: "p2",
            key: "orders.create",
            description: "إنشاء طلبات",
            category: "الطلبات",
            label: "إنشاء طلبات",
            department: "الطلبات",
          },
        ],
      },
    ]);
    vi.mocked(rolesApi.updateRolePermissions).mockResolvedValueOnce({
      id: "sales",
      name: "sales",
      description: "مبيعات",
      label: "مبيعات",
      permissions: ["p1", "p2"],
    });

    renderWithProviders(<UserManagementPage />);

    await waitFor(() => {
      expect(screen.queryByText(/جاري جلب قائمة المستخدمين/i)).not.toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /الأدوار والصلاحيات/i }));

    await waitFor(() => {
      expect(screen.getAllByText("مبيعات").length).toBeGreaterThan(0);
    });

    const permsBtn = screen.getByTitle("إدارة الصلاحيات");
    fireEvent.click(permsBtn);

    await waitFor(() => {
      expect(screen.getByText("عرض الطلبات")).toBeInTheDocument();
      expect(screen.getByText("إنشاء طلبات")).toBeInTheDocument();
    });

    const p2Label = screen.getByText("إنشاء طلبات");
    fireEvent.click(p2Label);

    const saveBtn = screen.getByText("حفظ الصلاحيات");
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(rolesApi.updateRolePermissions).toHaveBeenCalledWith("sales", ["p1", "p2"]);
    });
  });

  it("protects full_admin from deletion or permissions editing", async () => {
    vi.mocked(usersApi.getUsers).mockResolvedValue([]);
    vi.mocked(rolesApi.getRolesList).mockResolvedValue([
      {
        id: "full_admin",
        name: "full_admin",
        description: "Full Admin",
        label: "Full Admin",
        isProtected: true,
      },
    ]);

    renderWithProviders(<UserManagementPage />);

    await waitFor(() => {
      expect(screen.queryByText(/جاري جلب قائمة المستخدمين/i)).not.toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /الأدوار والصلاحيات/i }));

    await waitFor(() => {
      expect(screen.getAllByText("Full Admin").length).toBeGreaterThan(0);
      expect(screen.getByText("دور محمي")).toBeInTheDocument();
      expect(screen.getByText("غير قابل للتعديل")).toBeInTheDocument();
      expect(screen.queryByTitle("إدارة الصلاحيات")).not.toBeInTheDocument();
      expect(screen.queryByTitle("حذف الدور")).not.toBeInTheDocument();
    });
  });
  it("a role that arrives after the form was opened becomes the selected role", async () => {
    let release: (v: Awaited<ReturnType<typeof rolesApi.getRolesList>>) => void = () => undefined;
    vi.mocked(usersApi.getUsers).mockResolvedValue([]);
    vi.mocked(rolesApi.getRolesList).mockReturnValue(
      new Promise((resolve) => {
        release = resolve;
      }),
    );
    vi.mocked(usersApi.createUser).mockResolvedValueOnce({
      id: "usr-3",
      name: "منى",
      fullName: "منى",
      email: "mona@rive.com",
      roleId: "role-late-1",
    });

    renderWithProviders(<UserManagementPage />);
    await waitFor(() => {
      expect(screen.queryByText(/جاري جلب قائمة المستخدمين/i)).not.toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: /إضافة مستخدم جديد/i }));
    fireEvent.change(screen.getByLabelText(/^الاسم الكامل/), { target: { value: "منى" } });
    fireEvent.change(screen.getByPlaceholderText("••••••••"), { target: { value: "secret123" } });

    // roles arrive only now, with the form already open
    release([{ id: "role-late-1", name: "support", description: "دعم", label: "دعم" }]);
    await screen.findByRole("option", { name: /دعم/ });

    fireEvent.click(screen.getByRole("button", { name: /إنشاء المستخدم/i }));
    await waitFor(() => {
      expect(usersApi.createUser).toHaveBeenCalledWith({
        name: "منى",
        username: "منى",
        password: "secret123",
        roleId: "role-late-1",
      });
    });
  });
});
