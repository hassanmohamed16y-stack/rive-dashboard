import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import React from "react";

const meResponse = vi.hoisted(() => ({ data: {} as Record<string, unknown> }));

vi.mock("../api/apiClient", () => ({
  default: { get: vi.fn(async () => ({ data: meResponse.data })) },
}));
vi.mock("../utils/auth", () => ({
  isAuthenticated: () => true,
  AUTH_TOKEN_STORAGE_KEY: "rive_admin_signed_in",
  SESSION_CLEARED_EVENT: "rive:session-cleared",
}));

import { RoleProvider, useRole } from "./RoleContext";

const wrapper = ({ children }: { children: React.ReactNode }) => <RoleProvider>{children}</RoleProvider>;

describe("RoleContext – صلاحيات الأدوار المخصصة", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("دور مخصص (كاشير) بيشوف الصفحات المسموحة بس", async () => {
    meResponse.data = {
      id: "u1",
      role: "ADMIN",
      roleName: "cashier",
      permissions: ["orders.view", "customers.view"],
    };
    const { result } = renderHook(() => useRole(), { wrapper });
    await waitFor(() => expect(result.current.isLoadingUser).toBe(false));

    expect(result.current.hasAccessToPath("/dashboard/orders")).toBe(true);
    expect(result.current.hasAccessToPath("/dashboard/orders/123")).toBe(true);
    expect(result.current.hasAccessToPath("/dashboard/customers")).toBe(true);
    expect(result.current.hasAccessToPath("/dashboard/expenses")).toBe(false);
    expect(result.current.hasAccessToPath("/dashboard/settings")).toBe(false);
    expect(result.current.hasAccessToPath("/dashboard/users")).toBe(false);
    expect(result.current.hasPermission("settings.edit")).toBe(false);
    expect(result.current.hasPermission("orders.view")).toBe(true);
  });

  it("أول صفحة متاحة بتتحدد حسب الصلاحيات (مش دايماً الإحصائيات)", async () => {
    meResponse.data = {
      id: "u2",
      role: "ADMIN",
      roleName: "accountant",
      permissions: ["expenses.view"],
    };
    const { result } = renderHook(() => useRole(), { wrapper });
    await waitFor(() => expect(result.current.isLoadingUser).toBe(false));

    expect(result.current.hasAccessToPath("/dashboard/stats")).toBe(false);
    expect(result.current.firstAccessiblePath()).toBe("/dashboard/expenses");
  });

  it("المدير العام بيشوف كل حاجة", async () => {
    meResponse.data = {
      id: "u3",
      role: "ADMIN",
      roleName: "full_admin",
      permissions: [],
    };
    const { result } = renderHook(() => useRole(), { wrapper });
    await waitFor(() => expect(result.current.isLoadingUser).toBe(false));

    expect(result.current.hasAccessToPath("/dashboard/settings")).toBe(true);
    expect(result.current.hasAccessToPath("/dashboard/expenses")).toBe(true);
    expect(result.current.hasPermission("anything.here")).toBe(true);
  });

  it("دور من غير أي صلاحيات مالوش أي صفحة", async () => {
    meResponse.data = { id: "u4", role: "ADMIN", roleName: "empty", permissions: [] };
    const { result } = renderHook(() => useRole(), { wrapper });
    await waitFor(() => expect(result.current.isLoadingUser).toBe(false));

    expect(result.current.firstAccessiblePath()).toBeNull();
  });
});
