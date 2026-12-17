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
import { signInAs } from "../test/session";

vi.mock("qrcode", () => ({ default: { toDataURL: vi.fn().mockResolvedValue("data:image/png;base64,AAA") } }));
vi.mock("../api/apiClient", () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn() },
  getSettingsEndpoint: () => "/api/v1/settings/site",
}));

const SHEETS_TEST = "/api/v1/admin/integrations/google-sheets/test";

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

describe("SettingsPage: Google Sheets card", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    i18n.changeLanguage("ar");
    vi.mocked(apiClient.get).mockImplementation((url: string) => {
      if (url === "/api/v1/settings/site") return Promise.resolve({ data: { storeName: "متجر ريف" } });
      if (url === "/api/v1/admin/maintenance-mode") return Promise.resolve({ data: { maintenanceMode: false } });
      if (url === "/api/v1/admin/settings/enforce-2fa") return Promise.resolve({ data: { enforce2FAGlobally: false } });
      if (url === "/api/v1/auth/me") {
        return Promise.resolve({ data: { role: "ADMIN", roleName: "مدير النظام", permissions: ["*"] } });
      }
      return Promise.resolve({ data: {} });
    });
    // P2d-8: the connection test needs settings.edit; the old fake profile ("*") is not a key the server honours
    signInAs();
  });

  it("asks for no spreadsheet id and says the sheet is set on the server", async () => {
    renderPage();
    expect(await screen.findByTestId("google-sheets-server-note")).toHaveTextContent(
      "الجدول يُحدَّد من إعدادات الخادم ولا يُدخل هنا",
    );
    expect(screen.queryByPlaceholderText("Google Spreadsheet ID")).not.toBeInTheDocument();
  });

  it('"Test connection" works with nothing typed and sends exactly {} (no sheet id, no unknown key)', async () => {
    vi.mocked(apiClient.post).mockResolvedValue({ data: { message: "تمت إضافة صف الاختبار" } });
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "اختبار الاتصال" }));

    await waitFor(() => expect(apiClient.post).toHaveBeenCalledWith(SHEETS_TEST, {}));
    const sheetCalls = vi.mocked(apiClient.post).mock.calls.filter((c) => c[0] === SHEETS_TEST);
    expect(sheetCalls).toHaveLength(1);
    expect(sheetCalls[0][1]).toEqual({});
    expect(await screen.findByText("تمت إضافة صف الاختبار")).toBeInTheDocument();
  });

  it("shows the server error when the connection test fails", async () => {
    vi.mocked(apiClient.post).mockRejectedValue({
      response: { data: { message: "Google Sheets API credentials are not configured." } },
    });
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "اختبار الاتصال" }));
    expect(await screen.findByText("Google Sheets API credentials are not configured.")).toBeInTheDocument();
  });
});
