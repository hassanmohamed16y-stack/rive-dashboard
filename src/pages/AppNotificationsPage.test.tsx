import React from "react";
import { render, screen, waitFor, fireEvent, within } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { AppNotificationsPage } from "./AppNotificationsPage";
import { ToastProvider } from "../components/Toast";
import { RoleProvider } from "../context/RoleContext";
import { ThemeProvider } from "../context/ThemeContext";
import * as pushApi from "../api/pushApi";

vi.mock("../api/pushApi");
vi.mock("../pwa/push", async (orig) => ({
  ...(await orig<typeof import("../pwa/push")>()),
  isPushSupported: () => true,
  notificationPermission: () => "default",
  currentSubscription: vi
    .fn()
    .mockResolvedValue({ endpoint: "https://push.example/me", keys: { p256dh: "p", auth: "a" } }),
}));

const renderPage = () =>
  render(
    <RoleProvider>
      <ThemeProvider>
        <ToastProvider>
          <AppNotificationsPage />
        </ToastProvider>
      </ThemeProvider>
    </RoleProvider>,
  );

describe("AppNotificationsPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(pushApi.getPushConfig).mockResolvedValue({ enabled: true, publicKey: "BAA" });
    vi.mocked(pushApi.getPushKinds).mockResolvedValue([
      { kind: "order.created", label: "طلب جديد", level: "info" },
      { kind: "admin.login_failed", label: "محاولة دخول فاشلة", level: "critical" },
    ]);
    vi.mocked(pushApi.getPushDevices).mockResolvedValue([
      {
        id: "d1",
        label: "Chrome - Android",
        userAgent: null,
        kinds: [],
        quietStart: null,
        quietEnd: null,
        lastSuccessAt: null,
        createdAt: "2026-11-05T00:00:00Z",
        endpoint: "https://push.example/me",
      },
    ]);
    vi.mocked(pushApi.updatePushDevice).mockResolvedValue();
    vi.mocked(pushApi.sendTestPush).mockResolvedValue(true);
    vi.mocked(pushApi.getSmartAlertSettings).mockResolvedValue({
      pendingReminderMinutes: 15,
      dailySalesTarget: null,
      lowProfitPercent: null,
    });
  });

  it("shows this device as subscribed with its kinds", async () => {
    renderPage();
    await waitFor(() => expect(screen.getAllByTestId("push-device")).toHaveLength(1));
    expect(screen.getByDisplayValue("Chrome - Android")).toBeInTheDocument();
    expect(screen.getByLabelText(/طلب جديد|order/i)).toBeChecked();
  });

  it("saves opted-out kinds and quiet hours", async () => {
    renderPage();
    await waitFor(() => expect(screen.getAllByTestId("push-device")).toHaveLength(1));
    fireEvent.click(screen.getByLabelText(/طلب جديد|order/i));
    fireEvent.click(screen.getByRole("checkbox", { name: /quiet|الهدوء/i }));
    const device = screen.getByTestId("push-device");
    fireEvent.click(within(device).getByRole("button", { name: /^(حفظ|Save)$/ }));
    await waitFor(() =>
      expect(pushApi.updatePushDevice).toHaveBeenCalledWith("d1", {
        label: "Chrome - Android",
        kinds: ["admin.login_failed"],
        quietStart: 23 * 60,
        quietEnd: 8 * 60,
      }),
    );
  });

  it("sends a test notification", async () => {
    renderPage();
    await waitFor(() => expect(screen.getAllByTestId("push-device")).toHaveLength(1));
    fireEvent.click(screen.getAllByRole("button", { name: /تجربة|test/i })[0]);
    await waitFor(() => expect(pushApi.sendTestPush).toHaveBeenCalledWith("d1"));
  });
});
