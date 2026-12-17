import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import React from "react";
import i18n from "../i18n/i18n";
import SettingsPage from "./SettingsPage";
import { ToastProvider } from "../components/Toast";
import { ThemeProvider } from "../context/ThemeContext";
import { RoleProvider } from "../context/RoleContext";
import apiClient from "../api/apiClient";

vi.mock("qrcode", () => ({ default: { toDataURL: vi.fn().mockResolvedValue("data:image/png;base64,AAA") } }));
vi.mock("../api/apiClient", () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn() },
  getSettingsEndpoint: () => "/api/v1/settings/site",
}));
vi.mock("../pwa/push", () => ({ unsubscribeThisDevice: vi.fn().mockResolvedValue(undefined) }));

const renderPage = () =>
  render(
    <MemoryRouter>
      <ThemeProvider>
        <RoleProvider>
          <ToastProvider>
            <SettingsPage />
          </ToastProvider>
        </RoleProvider>
      </ThemeProvider>
    </MemoryRouter>,
  );

describe("P3-6 SettingsPage (S4-1, S4-11)", () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem("rive_admin_signed_in", "1");
    vi.clearAllMocks();
    i18n.changeLanguage("ar");
    vi.mocked(apiClient.post).mockResolvedValue({ data: {} });
    vi.mocked(apiClient.get).mockImplementation((url: string) => {
      if (url === "/api/v1/settings/site") return Promise.resolve({ data: { storeName: "متجر ريف" } });
      if (url === "/api/v1/auth/me")
        return Promise.resolve({ data: { role: "ADMIN", roleName: "full_admin", permissions: [] } });
      return Promise.resolve({ data: {} });
    });
  });

  it("P3-6-S4-1: the Settings log-out button ends the server session and clears the signed-in flag", async () => {
    renderPage();
    const btn = await screen.findByTestId("settings-logout");
    fireEvent.click(btn);
    await waitFor(() =>
      expect(apiClient.post).toHaveBeenCalledWith("/api/v1/auth/session/logout", {}, expect.anything()),
    );
    await waitFor(() => expect(localStorage.getItem("rive_admin_signed_in")).toBeNull());
  });

  it("P3-6-S4-11: the export button says what it is (settings only) and the file carries no expenses key", async () => {
    let captured: Blob | null = null;
    vi.spyOn(URL, "createObjectURL").mockImplementation((b: Blob) => {
      captured = b;
      return "blob:x";
    });
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
    renderPage();
    const btn = await screen.findByTestId("settings-export-settings");
    expect(btn.textContent).not.toMatch(/نسخة احتياطية|backup/i);
    fireEvent.click(btn);
    await waitFor(() => expect(captured).not.toBeNull());
    const text = await new Promise<string>((resolve) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.readAsText(captured as unknown as Blob);
    });
    expect(Object.keys(JSON.parse(text))).not.toContain("expenses");
  });

  it("P3-6-P2d-4: the store form has no plain maintenance checkbox (only the confirmed kill switch can change it)", async () => {
    renderPage();
    await screen.findByTestId("settings-logout");
    expect(screen.queryByText("عند تفعيله، العملاء مش هيقدروا يطلبوا لحد ما توقفه.")).toBeNull();
  });
});
