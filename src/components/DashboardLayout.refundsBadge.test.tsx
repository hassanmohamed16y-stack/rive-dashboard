/**
 * Phase 4B: the "Refunds to check" navigation entry and its count. The count comes only from a
 * readable server summary; with no summary (or no permission) no number is shown.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { act, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import DashboardLayout from "./DashboardLayout";
import * as refundsApi from "../api/refundsApi";
import { REFUNDS_CHANGED_EVENT } from "../utils/refundEvents";

vi.mock("../api/refundsApi", async () => {
  const actual = await vi.importActual<typeof import("../api/refundsApi")>("../api/refundsApi");
  return { ...actual, getRefundSummary: vi.fn() };
});
vi.mock("../api/settingsApi", () => ({ getMaintenanceMode: vi.fn().mockResolvedValue({ maintenanceMode: false }) }));
const perms = { current: ["*"] as string[] };
vi.mock("../context/RoleContext", () => ({
  useRole: () => ({
    hasAccessToPath: () => true,
    currentUser: { fullName: "QA", role: "ADMIN" },
    hasPermission: (k: string) => perms.current.includes("*") || perms.current.includes(k),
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

const counts = { UNKNOWN: 2, PENDING: 0, PROCESSING: 1, CONFIRMED: 4, FAILED: 1 };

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

describe("DashboardLayout refunds badge (Phase 4B)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    perms.current = ["*"];
  });

  it("shows the nav entry and the number needing review from the server summary", async () => {
    vi.mocked(refundsApi.getRefundSummary).mockResolvedValue({ counts, needsReview: 3 });
    renderLayout();
    expect(screen.getAllByRole("link", { name: /استردادات للمراجعة/ })[0]).toHaveAttribute(
      "href",
      "/dashboard/refunds",
    );
    expect(await screen.findByTestId("refunds-badge")).toHaveTextContent("3");
  });

  it("no badge when nothing needs review, or when the summary cannot be read", async () => {
    vi.mocked(refundsApi.getRefundSummary).mockResolvedValueOnce({ counts, needsReview: 0 });
    renderLayout();
    await waitFor(() => expect(refundsApi.getRefundSummary).toHaveBeenCalled());
    expect(screen.queryByTestId("refunds-badge")).not.toBeInTheDocument();
  });

  it("an unreadable summary shows no number at all", async () => {
    vi.mocked(refundsApi.getRefundSummary).mockResolvedValueOnce(null);
    renderLayout();
    await waitFor(() => expect(refundsApi.getRefundSummary).toHaveBeenCalled());
    expect(screen.queryByTestId("refunds-badge")).not.toBeInTheDocument();
  });

  it("without refunds.view the summary is not requested", async () => {
    perms.current = ["orders.view"];
    renderLayout();
    await screen.findByText("STATS");
    expect(refundsApi.getRefundSummary).not.toHaveBeenCalled();
    expect(screen.queryByTestId("refunds-badge")).not.toBeInTheDocument();
  });

  it("a resolution elsewhere makes the badge re-read the server", async () => {
    vi.mocked(refundsApi.getRefundSummary)
      .mockResolvedValueOnce({ counts, needsReview: 3 })
      .mockResolvedValueOnce({ counts, needsReview: 2 });
    renderLayout();
    expect(await screen.findByTestId("refunds-badge")).toHaveTextContent("3");
    act(() => {
      window.dispatchEvent(new Event(REFUNDS_CHANGED_EVENT));
    });
    await waitFor(() => expect(screen.getByTestId("refunds-badge")).toHaveTextContent("2"));
  });
  it("A3: the layout shows the 2FA setup notice when the server asks for it", async () => {
    vi.mocked(refundsApi.getRefundSummary).mockResolvedValue({ counts, needsReview: 0 });
    renderLayout();
    expect(screen.queryByTestId("two-factor-setup-notice")).not.toBeInTheDocument();
    act(() => {
      window.dispatchEvent(new Event("rive:2fa-setup-required"));
    });
    expect(await screen.findByTestId("two-factor-setup-notice")).toBeInTheDocument();
  });
});
