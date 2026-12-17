import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import React from "react";
import i18n from "../i18n/i18n";
import SettingsPage from "./SettingsPage";
import UserManagementPage from "./UserManagementPage";
import { ToastProvider } from "../components/Toast";
import { ThemeProvider } from "../context/ThemeContext";
import { RoleProvider } from "../context/RoleContext";
import apiClient from "../api/apiClient";
import * as usersApi from "../api/usersApi";
import * as rolesApi from "../api/rolesApi";
import { signInAs, staffProfile } from "../test/session";

/**
 * P2d-8 (3.9 PR3): Google Sheets controls and the users page buttons use the key the server enforces
 * (integrations: settings.edit / orders|customers|products.export; users: users.create / users.edit).
 */
vi.mock("qrcode", () => ({ default: { toDataURL: vi.fn().mockResolvedValue("data:image/png;base64,AAA") } }));
vi.mock("../api/apiClient", () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn() },
  getSettingsEndpoint: () => "/api/v1/settings/site",
}));
vi.mock("../api/usersApi");
vi.mock("../api/rolesApi");

const renderSettings = () =>
  render(
    <MemoryRouter>
      <ThemeProvider>
        <RoleProvider>
          <ToastProvider>
            <SettingsPage />
          </ToastProvider>
        </RoleProvider>
      </ThemeProvider>
    </MemoryRouter>,
  );

describe("P2d-8 Settings: Google Sheets controls", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    i18n.changeLanguage("ar");
    vi.mocked(apiClient.get).mockImplementation((url: string) =>
      url === "/api/v1/settings/site"
        ? Promise.resolve({ data: { storeName: "متجر ريف" } })
        : Promise.resolve({ data: {} }),
    );
  });

  it("only the export buttons the user holds the key for are shown; the connection test needs settings.edit", async () => {
    signInAs(staffProfile(["settings.view", "orders.export"]));
    renderSettings();
    expect(await screen.findByRole("button", { name: "تصدير الطلبات" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "تصدير العملاء" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "تصدير المنتجات" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "اختبار الاتصال" })).not.toBeInTheDocument();
  });

  it("settings.edit shows the connection test", async () => {
    signInAs(staffProfile(["settings.view", "settings.edit"]));
    renderSettings();
    expect(await screen.findByRole("button", { name: "اختبار الاتصال" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "تصدير الطلبات" })).not.toBeInTheDocument();
  });
});

describe("P2d-8 Users page buttons", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    i18n.changeLanguage("ar");
    vi.mocked(apiClient.get).mockResolvedValue({ data: {} });
    vi.mocked(usersApi.getUsers).mockResolvedValue([
      { id: "u1", name: "أحمد", fullName: "أحمد", email: "a@rive.com", roleId: "r1", disabled: false },
    ] as never);
    vi.mocked(rolesApi.getRolesList).mockResolvedValue([
      { id: "r1", name: "sales", description: "x", label: "مبيعات", isProtected: false, userCount: 1 },
    ] as never);
  });

  const renderUsers = () =>
    render(
      <RoleProvider>
        <ToastProvider>
          <UserManagementPage />
        </ToastProvider>
      </RoleProvider>,
    );

  it("users.view only: no add / edit / disable", async () => {
    signInAs(staffProfile(["users.view"]));
    renderUsers();
    await screen.findByText("a@rive.com");
    expect(screen.queryByText("إضافة مستخدم جديد")).not.toBeInTheDocument();
    expect(screen.queryByTitle("تعديل المستخدم")).not.toBeInTheDocument();
    expect(screen.queryByTitle("تعطيل الحساب")).not.toBeInTheDocument();
  });

  it("users.create shows add only; users.edit shows edit + disable", async () => {
    signInAs(staffProfile(["users.view", "users.create"]));
    const first = renderUsers();
    await screen.findByText("a@rive.com");
    expect(screen.getByText("إضافة مستخدم جديد")).toBeInTheDocument();
    expect(screen.queryByTitle("تعديل المستخدم")).not.toBeInTheDocument();
    first.unmount();

    localStorage.clear();
    signInAs(staffProfile(["users.view", "users.edit"]));
    renderUsers();
    await waitFor(() => expect(screen.getByTitle("تعديل المستخدم")).toBeInTheDocument());
    expect(screen.getByTitle("تعطيل الحساب")).toBeInTheDocument();
    expect(screen.queryByText("إضافة مستخدم جديد")).not.toBeInTheDocument();
  });
});
