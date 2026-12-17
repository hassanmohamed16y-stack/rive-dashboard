import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import React from "react";
import UserManagementPage from "./UserManagementPage";
import * as usersApi from "../api/usersApi";
import * as rolesApi from "../api/rolesApi";
import * as dataDeletionApi from "../api/dataDeletionApi";
import { ToastProvider } from "../components/Toast";

const perms = vi.hoisted(() => ({ granted: new Set<string>() }));
vi.mock("../api/usersApi");
vi.mock("../api/rolesApi");
vi.mock("../api/dataDeletionApi");
vi.mock("../context/RoleContext", () => ({
  useRole: () => ({
    currentRole: "custom",
    hasPermission: (p: string) => perms.granted.has(p),
  }),
}));

function renderPage() {
  return render(
    <ToastProvider>
      <UserManagementPage />
    </ToastProvider>,
  );
}

describe("P3-8-2c-A-03: the deletion-requests tab follows customers.approve (what the server enforces)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(usersApi.getUsers).mockResolvedValue([]);
    vi.mocked(rolesApi.getRolesList).mockResolvedValue([]);
    vi.mocked(dataDeletionApi.getDataDeletionRequests).mockResolvedValue({
      requests: [],
      total: 0,
      totalPages: 1,
    } as never);
  });

  it("users.create alone does NOT show the tab nor fetch the requests", async () => {
    perms.granted = new Set(["users.create"]);
    renderPage();
    await waitFor(() => expect(usersApi.getUsers).toHaveBeenCalled());
    expect(screen.queryByRole("button", { name: /طلبات حذف البيانات/ })).toBeNull();
    expect(dataDeletionApi.getDataDeletionRequests).not.toHaveBeenCalled();
  });

  it("customers.approve shows the tab", async () => {
    perms.granted = new Set(["customers.approve"]);
    renderPage();
    expect(await screen.findByRole("button", { name: /طلبات حذف البيانات/ })).toBeInTheDocument();
  });
});
