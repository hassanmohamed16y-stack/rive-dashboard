/** P4-NEW-7: the roles list (full admin only on the server) is not requested by any other role. */
import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import UserManagementPage from "./UserManagementPage";
import * as usersApi from "../api/usersApi";
import * as rolesApi from "../api/rolesApi";
import { ToastProvider } from "../components/Toast";

vi.mock("../api/usersApi");
vi.mock("../api/rolesApi");
const who = vi.hoisted(() => ({ role: "none" as string, perms: [] as string[] }));
vi.mock("../context/RoleContext", () => ({
  useRole: () => ({
    currentRole: who.role,
    hasPermission: (k: string) => who.role === "full_admin" || who.perms.includes(k),
  }),
}));

const renderPage = () =>
  render(
    <ToastProvider>
      <UserManagementPage />
    </ToastProvider>,
  );

describe("UserManagementPage background calls (P4-NEW-7)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(usersApi.getUsers).mockResolvedValue([]);
    vi.mocked(rolesApi.getRolesList).mockResolvedValue([]);
  });

  it("a role that is not the full admin does not request the roles list", async () => {
    who.role = "none";
    who.perms = ["users.view"];
    renderPage();
    await waitFor(() => expect(usersApi.getUsers).toHaveBeenCalled());
    await screen.findAllByText(/المستخدمين|الأدوار/);
    expect(rolesApi.getRolesList).not.toHaveBeenCalled();
  });

  it("the full admin still gets the roles list", async () => {
    who.role = "full_admin";
    renderPage();
    await waitFor(() => expect(rolesApi.getRolesList).toHaveBeenCalledTimes(1));
  });
});
