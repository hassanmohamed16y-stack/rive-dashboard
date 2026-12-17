import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Routes, Route, useLocation } from "react-router-dom";
import ProtectedRoute from "./ProtectedRoute";
import { RoleProvider } from "../context/RoleContext";
import { markSignedIn } from "../utils/auth";
import apiClient from "../api/apiClient";

vi.mock("../api/apiClient", () => ({
  default: { get: vi.fn(), post: vi.fn() },
  getLoginEndpoint: () => "/api/v1/auth/login",
}));

const LoginProbe = () => {
  const { search } = useLocation();
  return <div>login{search}</div>;
};

const renderAt = (path: string) =>
  render(
    <RoleProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/login" element={<LoginProbe />} />
          <Route element={<ProtectedRoute />}>
            <Route path="/dashboard/orders" element={<div>orders page</div>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </RoleProvider>,
  );

describe("ProtectedRoute with a real profile from the server", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  it("sends a store customer opening a dashboard link straight to login and wipes the token", async () => {
    markSignedIn();
    vi.mocked(apiClient.get).mockResolvedValueOnce({ data: { role: "CUSTOMER" } });

    renderAt("/dashboard/orders");

    expect(await screen.findByText("login?reason=not-admin")).toBeInTheDocument();
    expect(screen.queryByText("orders page")).not.toBeInTheDocument();
    expect(localStorage.getItem("rive_admin_signed_in")).toBeNull();
  });

  it("lets an admin in", async () => {
    markSignedIn();
    vi.mocked(apiClient.get).mockResolvedValueOnce({
      data: { role: "ADMIN", roleName: "full_admin", permissions: ["*"] },
    });

    renderAt("/dashboard/orders");

    expect(await screen.findByText("orders page")).toBeInTheDocument();
  });

  it("shows nothing from the dashboard before the profile has loaded", () => {
    markSignedIn();
    vi.mocked(apiClient.get).mockReturnValueOnce(new Promise(() => undefined));

    renderAt("/dashboard/orders");

    expect(screen.queryByText("orders page")).not.toBeInTheDocument();
  });
});
