import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import SystemStatusCard from "./SystemStatusCard";
import { ToastProvider } from "./Toast";
import { RoleProvider } from "../context/RoleContext";
import * as systemStatusApi from "../api/systemStatusApi";
import { signInAs, staffProfile } from "../test/session";

/**
 * P2d-12: the WhatsApp test-send is gated by the same permission the server enforces (settings.edit),
 * not by the role name. The health panel itself stays full_admin only (the server's FullAdminGuard).
 */
const renderCard = () =>
  render(
    <RoleProvider>
      <ToastProvider>
        <SystemStatusCard />
      </ToastProvider>
    </RoleProvider>,
  );

describe("P2d-12 WhatsApp test button follows settings.edit", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(systemStatusApi, "checkSystemHealth").mockRejectedValue(new Error("403"));
    vi.spyOn(systemStatusApi, "getBackupStatus").mockResolvedValue(null as never);
  });

  it("custom role WITH settings.edit sees the WhatsApp test button", async () => {
    signInAs(staffProfile(["settings.edit"]));
    renderCard();
    await waitFor(() => expect(screen.getByPlaceholderText("رقم الهاتف مع كود الدولة")).toBeInTheDocument());
    expect(screen.getByRole("button", { name: /إرسال تجربة واتساب/i })).toBeInTheDocument();
  });

  it("custom role WITHOUT settings.edit does not see it", async () => {
    signInAs(staffProfile(["settings.view"]));
    renderCard();
    await waitFor(() => expect(screen.queryByTestId("service-card-database")).not.toBeInTheDocument());
    expect(screen.queryByPlaceholderText("رقم الهاتف مع كود الدولة")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /إرسال تجربة واتساب/i })).not.toBeInTheDocument();
  });
});
