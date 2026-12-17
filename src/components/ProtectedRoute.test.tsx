/**
 * Phase 4D (SEC-A2): the route guard opens the dashboard only for a staff session the server
 * confirmed, and fails closed otherwise. (Replaces the old tests that granted full access with a
 * token and no profile, or with a client-side role switch.)
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import React from "react";
import { MemoryRouter, Routes, Route, useLocation } from "react-router-dom";
import { AxiosError } from "axios";
import apiClient from "../api/apiClient";
import ProtectedRoute from "./ProtectedRoute";
import { RoleProvider } from "../context/RoleContext";
import { FULL_ADMIN_PROFILE, staffProfile } from "../test/session";

vi.mock("../api/apiClient", () => ({ default: { get: vi.fn(), post: vi.fn() } }));
vi.mock("../utils/signOut", () => ({ signOut: vi.fn().mockResolvedValue(undefined) }));

const axiosError = (status?: number) =>
  new AxiosError(
    "x",
    status ? "ERR_BAD_RESPONSE" : "ERR_NETWORK",
    undefined,
    undefined,
    status === undefined ? undefined : ({ status, data: {}, statusText: "", headers: {}, config: {} } as never),
  );

const Login = () => <div>login page{useLocation().search}</div>;

const renderAt = (path: string) =>
  render(
    <RoleProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route element={<ProtectedRoute />}>
            <Route path="/dashboard/orders" element={<div>orders page</div>} />
            <Route path="/dashboard/products" element={<div>products page</div>} />
            <Route path="/dashboard/settings" element={<div>settings page</div>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </RoleProvider>,
  );

const nothingPrivileged = () => {
  for (const text of ["orders page", "products page", "settings page"])
    expect(screen.queryByText(text)).not.toBeInTheDocument();
};

describe("ProtectedRoute (Phase 4D, SEC-A2)", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.mocked(apiClient.get).mockReset();
    localStorage.setItem("rive_admin_signed_in", "1");
  });

  it("no token: to the login page", () => {
    localStorage.clear();
    renderAt("/dashboard/orders");
    expect(screen.getByText("login page")).toBeInTheDocument();
    nothingPrivileged();
  });

  it("while /auth/me has not answered, nothing of the dashboard is shown", () => {
    vi.mocked(apiClient.get).mockReturnValue(new Promise(() => undefined) as never);
    renderAt("/dashboard/orders");
    expect(screen.getByTestId("session-checking")).toBeInTheDocument();
    nothingPrivileged();
  });

  it("full_admin from the server: in", async () => {
    vi.mocked(apiClient.get).mockResolvedValue({ data: FULL_ADMIN_PROFILE });
    renderAt("/dashboard/settings");
    expect(await screen.findByText("settings page")).toBeInTheDocument();
  });

  it("a custom role opening a page it may not see (deep link) is sent to a page it may see", async () => {
    vi.mocked(apiClient.get).mockResolvedValue({ data: staffProfile(["orders.view"], "cashier") });
    renderAt("/dashboard/settings");
    expect(await screen.findByText("orders page")).toBeInTheDocument();
    expect(screen.queryByText("settings page")).not.toBeInTheDocument();
  });

  it("an ADMIN without a roleName sees no page at all", async () => {
    vi.mocked(apiClient.get).mockResolvedValue({ data: { id: "u9", role: "ADMIN", permissions: ["orders.view"] } });
    renderAt("/dashboard/orders");
    await waitFor(() => expect(screen.queryByTestId("session-checking")).not.toBeInTheDocument());
    nothingPrivileged();
  });

  it("/auth/me 401 (expired, refresh failed): the session is dropped and the login page shown, without a loop", async () => {
    vi.mocked(apiClient.get).mockRejectedValue(axiosError(401));
    renderAt("/dashboard/orders");
    expect(await screen.findByText("login page")).toBeInTheDocument();
    await waitFor(() => expect(localStorage.getItem("rive_admin_signed_in")).toBeNull());
    expect(localStorage.getItem("rive_admin_refresh_token")).toBeNull();
    nothingPrivileged();
  });

  it('/auth/me 403: "no access" with sign-out, not the dashboard and not a silent logout', async () => {
    vi.mocked(apiClient.get).mockRejectedValue(axiosError(403));
    renderAt("/dashboard/orders");
    expect(await screen.findByTestId("session-forbidden")).toBeInTheDocument();
    nothingPrivileged();
    expect(localStorage.getItem("rive_admin_signed_in")).toBe("1");
    expect(screen.getByRole("button", { name: /تسجيل الخروج|Sign out/ })).toBeInTheDocument();
  });

  it("network failure: an error with retry, never the dashboard; a successful retry lets the person in", async () => {
    vi.mocked(apiClient.get)
      .mockRejectedValueOnce(axiosError(undefined))
      .mockResolvedValueOnce({ data: FULL_ADMIN_PROFILE });
    renderAt("/dashboard/orders");
    expect(await screen.findByTestId("session-error")).toBeInTheDocument();
    nothingPrivileged();
    fireEvent.click(screen.getByRole("button", { name: /جرّب تاني|Try again/ }));
    expect(await screen.findByText("orders page")).toBeInTheDocument();
  });

  it("a malformed profile is an error, not a pass", async () => {
    vi.mocked(apiClient.get).mockResolvedValue({ data: { roleName: "full_admin" } });
    renderAt("/dashboard/orders");
    expect(await screen.findByTestId("session-error")).toBeInTheDocument();
    nothingPrivileged();
  });

  it("a store customer: token wiped, back to login with the reason", async () => {
    vi.mocked(apiClient.get).mockResolvedValue({ data: { id: "c1", role: "CUSTOMER" } });
    renderAt("/dashboard/orders");
    expect(await screen.findByText("login page?reason=not-admin")).toBeInTheDocument();
    await waitFor(() => expect(localStorage.getItem("rive_admin_signed_in")).toBeNull());
  });
});
