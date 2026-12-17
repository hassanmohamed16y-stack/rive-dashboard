import React from "react";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { SecurityPage } from "./SecurityPage";
import { ToastProvider } from "../components/Toast";
import { RoleProvider } from "../context/RoleContext";
import * as sessionsApi from "../api/sessionsApi";

vi.mock("../api/sessionsApi");

const renderPage = () =>
  render(
    <RoleProvider>
      <ToastProvider>
        <SecurityPage />
      </ToastProvider>
    </RoleProvider>,
  );

describe("SecurityPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(window, "confirm").mockReturnValue(true);
    vi.mocked(sessionsApi.getSessions).mockResolvedValue([
      {
        id: "s1",
        userAgent: "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36",
        ip: "1.2.3.4",
        lastActiveAt: "2026-11-05T10:00:00Z",
        current: true,
      },
      {
        id: "s2",
        userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36",
        ip: "5.6.7.8",
        lastActiveAt: "2026-11-04T10:00:00Z",
        current: false,
      },
    ]);
    vi.mocked(sessionsApi.revokeSession).mockResolvedValue();
    vi.mocked(sessionsApi.revokeOtherSessions).mockResolvedValue(1);
  });

  it("lists signed-in devices and signs another one out", async () => {
    renderPage();
    await waitFor(() => expect(screen.getAllByTestId("session-row")).toHaveLength(2));
    expect(screen.getByText(/Chrome - Android/)).toBeInTheDocument();
    expect(screen.getByText(/Chrome - Windows/)).toBeInTheDocument();
    const buttons = screen.getAllByRole("button", { name: /^(خروج|Sign out)$/ });
    expect(buttons).toHaveLength(1); // not for the current device
    fireEvent.click(buttons[0]);
    await waitFor(() => expect(sessionsApi.revokeSession).toHaveBeenCalledWith("s2"));
  });

  it("signs out every other device", async () => {
    renderPage();
    await waitFor(() => expect(screen.getAllByTestId("session-row")).toHaveLength(2));
    fireEvent.click(screen.getByRole("button", { name: /التانية|other devices/i }));
    await waitFor(() => expect(sessionsApi.revokeOtherSessions).toHaveBeenCalled());
  });
});
