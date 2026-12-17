/** P4-NEW-7: the maintenance badge reads GET /admin/maintenance-mode only for a role with settings.view. */
import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { render, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import DashboardLayout from "./DashboardLayout";
import * as settingsApi from "../api/settingsApi";

vi.mock("../api/refundsApi", async () => {
  const actual = await vi.importActual<typeof import("../api/refundsApi")>("../api/refundsApi");
  return { ...actual, getRefundSummary: vi.fn().mockResolvedValue({ counts: {}, needsReview: 0 }) };
});
vi.mock("../api/settingsApi", () => ({ getMaintenanceMode: vi.fn() }));
const perms = vi.hoisted(() => ({ current: [] as string[] }));
vi.mock("../context/RoleContext", () => ({
  useRole: () => ({
    hasAccessToPath: () => true,
    currentUser: { fullName: "QA", role: "ADMIN" },
    hasPermission: (k: string) => perms.current.includes(k),
  }),
}));
vi.mock("./Toast", () => ({ useToast: () => ({ showSuccess: vi.fn(), showError: vi.fn() }) }));
vi.mock("../context/ThemeContext", () => ({ useTheme: () => ({ theme: "light", toggleTheme: vi.fn() }) }));
vi.mock("../context/OrdersNotificationContext", () => ({
  useOrdersNotification: () => ({ hasUnreadOrders: false, unreadCount: 0 }),
}));
vi.mock("../context/InboxContext", () => ({ useInbox: () => ({ unread: 0 }) }));
vi.mock("./GlobalSearch", () => ({ default: () => null }));
vi.mock("./OnboardingModal", () => ({ default: () => null }));
vi.mock("./SessionTimeoutModal", () => ({ default: () => null }));
vi.mock("./AppLockGate", () => ({ default: ({ children }: { children?: React.ReactNode }) => <>{children}</> }));
vi.mock("./OfflineBanner", () => ({ OfflineBanner: () => null, default: () => null }));

function renderLayout() {
  localStorage.setItem("rive_admin_onboarding_seen", "true");
  render(
    <MemoryRouter initialEntries={["/dashboard/stats"]}>
      <Routes>
        <Route path="/dashboard" element={<DashboardLayout />}>
          <Route path="stats" element={<p>STATS</p>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe("DashboardLayout background calls (P4-NEW-7)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(settingsApi.getMaintenanceMode).mockResolvedValue({ maintenanceMode: false } as never);
  });

  it("without settings.view it does not read the maintenance mode", async () => {
    perms.current = ["orders.view"];
    renderLayout();
    await new Promise((r) => setTimeout(r, 30));
    expect(settingsApi.getMaintenanceMode).not.toHaveBeenCalled();
  });

  it("with settings.view it reads it, as before", async () => {
    perms.current = ["settings.view"];
    renderLayout();
    await waitFor(() => expect(settingsApi.getMaintenanceMode).toHaveBeenCalledTimes(1));
  });
});
