import React from "react";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, it, expect, vi } from "vitest";
import { ToastProvider } from "../components/Toast";
import ManualOrderPage from "./ManualOrderPage";

const perms = vi.hoisted(() => ({ allowed: new Set<string>() }));
vi.mock("../context/RoleContext", () => ({
  useRole: () => ({ hasPermission: (k: string) => perms.allowed.has(k), isFullAdmin: false, currentRole: "x" }),
}));

const show = () =>
  render(
    <MemoryRouter>
      <ToastProvider>
        <ManualOrderPage />
      </ToastProvider>
    </MemoryRouter>,
  );

describe("E1 manual order: the 'already paid' box needs orders.confirm_payment", () => {
  it("is hidden for staff who can create orders but not confirm payments", () => {
    perms.allowed = new Set(["orders.create"]);
    show();
    expect(screen.queryByText(/الفلوس اتدفعت خلاص/)).toBeNull();
  });
  it("is shown with the permission", () => {
    perms.allowed = new Set(["orders.create", "orders.confirm_payment"]);
    show();
    expect(screen.getByText(/الفلوس اتدفعت خلاص/)).toBeInTheDocument();
  });
});
