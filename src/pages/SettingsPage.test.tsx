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

vi.mock("qrcode", () => ({
  default: { toDataURL: vi.fn().mockResolvedValue("data:image/png;base64,AAA") },
}));

vi.mock("../api/apiClient", () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
  },
  getSettingsEndpoint: () => "/api/v1/settings/site",
}));

/** P2b-S2-10: 2FA setup now asks for the current password first. */
const typeSetupPassword = (value = "MyPass123") => {
  const input = screen.getByTestId("two-factor-setup-password");
  fireEvent.change(input, { target: { value } });
};

describe("SettingsPage 2FA Component Tests", () => {
  beforeEach(() => {
    localStorage.clear();
    // Phase 4D (SEC-A2): a signed-in session (token + the /auth/me profile below), not a fallback.
    localStorage.setItem("rive_admin_signed_in", "1");
    vi.clearAllMocks();
    i18n.changeLanguage("ar");

    vi.mocked(apiClient.get).mockImplementation((url: string) => {
      if (url === "/api/v1/settings/site") {
        return Promise.resolve({ data: { storeName: "متجر ريف" } });
      }
      if (url === "/api/v1/admin/maintenance-mode") {
        return Promise.resolve({ data: { maintenanceMode: false } });
      }
      if (url === "/api/v1/admin/settings/enforce-2fa") {
        return Promise.resolve({ data: { enforce2FAGlobally: false } });
      }
      if (url === "/api/v1/auth/me") {
        return Promise.resolve({
          // Phase 4D: the backend has no '*' wildcard; full access is roleName full_admin.
          data: { role: "ADMIN", roleName: "full_admin", permissions: [] },
        });
      }
      return Promise.resolve({ data: {} });
    });
  });

  const renderComponent = () =>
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

  it("renders site settings fields from the backend contract only", async () => {
    renderComponent();

    await waitFor(() => {
      expect(screen.getByDisplayValue("متجر ريف")).toBeInTheDocument();
    });

    expect(screen.getByText(/رابط الشعار|Logo URL/i)).toBeInTheDocument();
    expect(screen.getAllByText(/البريد الإلكتروني|Email/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/رقم الهاتف|Phone/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/حد الشحن المجاني|Free Shipping Threshold/i)).toBeInTheDocument();
    expect(screen.queryByText(/Support Email/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Support Phone/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Currency/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Announcement Bar Text/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Cookie Consent Text/i)).not.toBeInTheDocument();
  });

  it("sets up 2FA: setup -> secret shown -> enable with code -> recovery codes", async () => {
    vi.mocked(apiClient.post).mockImplementation((url: string) => {
      if (url === "/api/v1/auth/2fa/setup") {
        return Promise.resolve({
          data: { secret: "SECRET_BASE32_123", otpauthUri: "otpauth://totp/RIVE:a?secret=X" },
        });
      }
      if (url === "/api/v1/auth/2fa/enable") {
        return Promise.resolve({ data: { recoveryCodes: ["AAAA111111", "BBBB222222"] } });
      }
      return Promise.resolve({ data: {} });
    });

    renderComponent();

    const setupBtn = await screen.findByRole("button", { name: /تفعيل التحقق بخطوتين|Set up/i });
    // the page loads its settings (and the signed-in role) first; that effect resets the 2FA fields, so type after it
    await screen.findByDisplayValue("متجر ريف");
    typeSetupPassword();
    fireEvent.click(setupBtn);

    expect(await screen.findByText("SECRET_BASE32_123")).toBeInTheDocument();
    expect(apiClient.post).toHaveBeenCalledWith("/api/v1/auth/2fa/setup", { password: "MyPass123" });

    fireEvent.change(screen.getByPlaceholderText("رمز مكوّن من 6 أرقام"), { target: { value: "654321" } });
    fireEvent.click(screen.getByRole("button", { name: /^تفعيل$|Enable Two-Factor Authentication/i }));

    await waitFor(() => {
      expect(apiClient.post).toHaveBeenCalledWith("/api/v1/auth/2fa/enable", {
        code: "654321",
        password: "MyPass123",
      });
    });
    expect(await screen.findByText("AAAA111111")).toBeInTheDocument();
    expect(screen.getByText("BBBB222222")).toBeInTheDocument();
  });

  it("clears setup data when setup cancel button is clicked", async () => {
    vi.mocked(apiClient.post).mockImplementation((url: string) => {
      if (url === "/api/v1/auth/2fa/setup") {
        return Promise.resolve({
          data: { secret: "SECRET_BASE32_999", otpauthUri: "otpauth://x" },
        });
      }
      return Promise.resolve({ data: {} });
    });

    renderComponent();

    const setupBtn2 = await screen.findByRole("button", { name: /تفعيل التحقق بخطوتين|Set up/i });
    // the page loads its settings (and the signed-in role) first; that effect resets the 2FA fields, so type after it
    await screen.findByDisplayValue("متجر ريف");
    typeSetupPassword();
    fireEvent.click(setupBtn2);
    expect(await screen.findByText("SECRET_BASE32_999")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /إلغاء|Cancel/i }));

    await waitFor(() => {
      expect(screen.queryByText("SECRET_BASE32_999")).not.toBeInTheDocument();
    });
  });

  it("disables 2FA with password + code when status says enabled", async () => {
    const baseGet = vi.mocked(apiClient.get).getMockImplementation()!;
    vi.mocked(apiClient.get).mockImplementation((url: string) => {
      if (url === "/api/v1/auth/2fa/status") {
        return Promise.resolve({
          data: { enabled: true, recoveryCodesRemaining: 8, enforced: false },
        });
      }
      return baseGet(url);
    });
    vi.mocked(apiClient.post).mockResolvedValue({ data: { message: "ok" } });

    renderComponent();

    fireEvent.click(await screen.findByRole("button", { name: /إيقاف التحقق بخطوتين|Disable 2FA/i }));

    const pwInput = document.querySelector('input[type="password"][autocomplete="current-password"]');
    expect(pwInput).not.toBeNull();
    fireEvent.change(pwInput as HTMLInputElement, { target: { value: "MyPass123" } });
    fireEvent.change(screen.getByPlaceholderText("رمز مكوّن من 6 أرقام"), { target: { value: "998877" } });

    const confirmBtns = screen.getAllByRole("button", {
      name: /إيقاف التحقق بخطوتين|Disable 2FA/i,
    });
    fireEvent.click(confirmBtns[confirmBtns.length - 1]);

    await waitFor(() => {
      expect(apiClient.post).toHaveBeenCalledWith("/api/v1/auth/2fa/disable", {
        password: "MyPass123",
        code: "998877",
      });
    });
  });

  it("clears transient state on unmount", async () => {
    vi.mocked(apiClient.post).mockImplementation((url: string) => {
      if (url === "/api/v1/auth/2fa/setup") {
        return Promise.resolve({
          data: { secret: "SECRET_UNMOUNT_123", otpauthUri: "otpauth://x" },
        });
      }
      return Promise.resolve({ data: {} });
    });

    const { unmount } = renderComponent();

    const setupBtn3 = await screen.findByRole("button", { name: /تفعيل التحقق بخطوتين|Set up/i });
    // the page loads its settings (and the signed-in role) first; that effect resets the 2FA fields, so type after it
    await screen.findByDisplayValue("متجر ريف");
    typeSetupPassword();
    fireEvent.click(setupBtn3);
    expect(await screen.findByText("SECRET_UNMOUNT_123")).toBeInTheDocument();

    unmount();
    expect(screen.queryByText("SECRET_UNMOUNT_123")).not.toBeInTheDocument();
  });

  it("rejects a new password without uppercase/lowercase/number before calling the server", async () => {
    renderComponent();
    await screen.findByDisplayValue("متجر ريف");

    const pwInputs = Array.from(document.querySelectorAll<HTMLInputElement>('input[type="password"]'));
    fireEvent.change(pwInputs[0], { target: { value: "OldPass123" } });
    fireEvent.change(pwInputs[1], { target: { value: "alllowercase1" } });
    fireEvent.change(pwInputs[2], { target: { value: "alllowercase1" } });
    fireEvent.click(screen.getByRole("button", { name: /حفظ كلمة السر|Save Password/i }));

    expect(await screen.findByText(/حرف إنجليزي كبير|uppercase letter/i)).toBeInTheDocument();
    expect(apiClient.post).not.toHaveBeenCalledWith(expect.stringContaining("change-password"), expect.anything());
  });
});
