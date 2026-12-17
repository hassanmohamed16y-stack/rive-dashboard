import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import React from "react";
import "../i18n/i18n";
import LoginPage from "./LoginPage";
import { ToastProvider } from "../components/Toast";
import { ThemeProvider } from "../context/ThemeContext";
import { RoleProvider } from "../context/RoleContext";
import apiClient from "../api/apiClient";
import { FULL_ADMIN_PROFILE } from "../test/session";

const mockNavigate = vi.fn();

vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual("react-router-dom");
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock("../api/apiClient", () => ({
  default: {
    post: vi.fn(),
    get: vi.fn(),
  },
  getLoginEndpoint: () => "/api/v1/auth/login",
}));

describe("LoginPage Component", () => {
  beforeEach(() => {
    localStorage.clear();
    // Phase 4D (SEC-A2): a login succeeds only with a staff profile from GET /auth/me.
    vi.mocked(apiClient.get).mockReset();
    vi.mocked(apiClient.get).mockResolvedValue({ data: FULL_ADMIN_PROFILE });
    sessionStorage.clear();
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const renderComponent = () =>
    render(
      <MemoryRouter>
        <ThemeProvider>
          <RoleProvider>
            <ToastProvider>
              <LoginPage />
            </ToastProvider>
          </RoleProvider>
        </ThemeProvider>
      </MemoryRouter>,
    );

  it("renders login form inputs and submit button", () => {
    renderComponent();
    expect(screen.getByPlaceholderText("اسم المستخدم")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("••••••••")).toBeInTheDocument();
  });

  it("has a main landmark (WCAG 1.3.1 / Lighthouse landmark-one-main)", () => {
    const { container } = renderComponent();
    expect(container.querySelectorAll("main")).toHaveLength(1);
  });

  it("submits login form and navigates on success", async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({
      data: { authMode: "cookie", csrfToken: "csrf-test" },
    });

    renderComponent();

    fireEvent.change(screen.getByPlaceholderText("اسم المستخدم"), {
      target: { value: "admin@rive.com" },
    });
    fireEvent.change(screen.getByPlaceholderText("••••••••"), {
      target: { value: "password123" },
    });

    const submitBtn = screen.getByRole("button", { name: /تسجيل الدخول|Log In|Submit/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(apiClient.post).toHaveBeenCalledWith("/api/v1/auth/login", {
        email: "admin@rive.com",
        password: "password123",
      });
      expect(localStorage.getItem("rive_admin_signed_in")).toBe("1");
      expect(mockNavigate).toHaveBeenCalledWith("/dashboard", { replace: true });
    });
  });

  it("refuses a store customer account and keeps no session", async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({
      data: { authMode: "cookie", csrfToken: "csrf-test" },
    });
    vi.mocked(apiClient.get).mockResolvedValueOnce({ data: { role: "CUSTOMER" } });

    renderComponent();
    fireEvent.change(screen.getByPlaceholderText("اسم المستخدم"), {
      target: { value: "buyer@example.com" },
    });
    fireEvent.change(screen.getByPlaceholderText("••••••••"), {
      target: { value: "password123" },
    });
    fireEvent.click(screen.getByRole("button", { name: /تسجيل الدخول|Log In|Submit/i }));

    expect(await screen.findByText("الحساب ده مش حساب إدارة. ادخل بحساب المدير.")).toBeInTheDocument();
    expect(localStorage.getItem("rive_admin_signed_in")).toBeNull();
    expect(mockNavigate).not.toHaveBeenCalledWith("/dashboard", { replace: true });
  });

  it("handles requires2FASetup by storing tokens and redirecting to /dashboard/settings", async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({
      data: { authMode: "cookie", csrfToken: "csrf-test", requires2FASetup: true },
    });
    vi.mocked(apiClient.get).mockResolvedValueOnce({
      data: { role: "ADMIN", roleName: "مدير النظام", permissions: ["orders.view"] },
    });

    renderComponent();

    fireEvent.change(screen.getByPlaceholderText("اسم المستخدم"), {
      target: { value: "admin@rive.com" },
    });
    fireEvent.change(screen.getByPlaceholderText("••••••••"), {
      target: { value: "password123" },
    });

    const submitBtn = screen.getByRole("button", { name: /تسجيل الدخول|Log In|Submit/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(localStorage.getItem("rive_admin_signed_in")).toBe("1");
      expect(mockNavigate).toHaveBeenCalledWith("/dashboard/settings", { replace: true });
    });
  });

  it("handles twoFactorRequired flow: stores pending token ONLY in memory and verifies code", async () => {
    vi.mocked(apiClient.post)
      .mockResolvedValueOnce({
        data: { twoFactorRequired: true, twoFactorToken: "pending_2fa_token_abc" },
      })
      .mockResolvedValueOnce({
        data: { authMode: "cookie", csrfToken: "csrf-test" },
      });

    renderComponent();

    fireEvent.change(screen.getByPlaceholderText("اسم المستخدم"), {
      target: { value: "admin@rive.com" },
    });
    fireEvent.change(screen.getByPlaceholderText("••••••••"), {
      target: { value: "password123" },
    });

    const submitBtn = screen.getByRole("button", { name: /تسجيل الدخول|Log In|Submit/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /تأكيد الرمز|Confirm Code|verifySubmit/i })).toBeInTheDocument();
    });

    // Ensure token is not written to localStorage or sessionStorage
    expect(localStorage.getItem("rive_admin_signed_in")).toBeNull();
    expect(localStorage.getItem("pendingTwoFactorToken")).toBeNull();
    expect(sessionStorage.getItem("pendingTwoFactorToken")).toBeNull();

    // Enter 6-digit TOTP code
    const inputs = screen.getAllByRole("textbox");
    expect(inputs.length).toBe(6);
    fireEvent.change(inputs[0], { target: { value: "1" } });
    fireEvent.change(inputs[1], { target: { value: "2" } });
    fireEvent.change(inputs[2], { target: { value: "3" } });
    fireEvent.change(inputs[3], { target: { value: "4" } });
    fireEvent.change(inputs[4], { target: { value: "5" } });
    fireEvent.change(inputs[5], { target: { value: "6" } });

    const verifyBtn = screen.getByRole("button", {
      name: /تأكيد الرمز|Confirm Code|verifySubmit/i,
    });
    fireEvent.click(verifyBtn);

    await waitFor(() => {
      expect(apiClient.post).toHaveBeenLastCalledWith("/api/v1/auth/2fa/verify", {
        twoFactorToken: "pending_2fa_token_abc",
        code: "123456",
      });
      expect(localStorage.getItem("rive_admin_signed_in")).toBe("1");
      expect(mockNavigate).toHaveBeenCalledWith("/dashboard", { replace: true });
    });
  });

  it('keeps user on 2FA code step when verify fails with 401 "Invalid credentials" (wrong code)', async () => {
    vi.mocked(apiClient.post)
      .mockResolvedValueOnce({
        data: { twoFactorRequired: true, twoFactorToken: "pending_2fa_token_abc" },
      })
      .mockRejectedValueOnce({
        isAxiosError: true,
        response: {
          status: 401,
          data: { message: "Invalid credentials" },
        },
      });

    renderComponent();

    fireEvent.change(screen.getByPlaceholderText("اسم المستخدم"), {
      target: { value: "admin@rive.com" },
    });
    fireEvent.change(screen.getByPlaceholderText("••••••••"), {
      target: { value: "password123" },
    });

    fireEvent.click(screen.getByRole("button", { name: /تسجيل الدخول|Log In|Submit/i }));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /تأكيد الرمز|Confirm Code|verifySubmit/i })).toBeInTheDocument();
    });

    const inputs = screen.getAllByRole("textbox");
    fireEvent.change(inputs[0], { target: { value: "0" } });
    fireEvent.change(inputs[1], { target: { value: "0" } });
    fireEvent.change(inputs[2], { target: { value: "0" } });
    fireEvent.change(inputs[3], { target: { value: "0" } });
    fireEvent.change(inputs[4], { target: { value: "0" } });
    fireEvent.change(inputs[5], { target: { value: "0" } });

    fireEvent.click(screen.getByRole("button", { name: /تأكيد الرمز|Confirm Code|verifySubmit/i }));

    await waitFor(() => {
      expect(screen.getByText("البيانات اللي دخلتها غلط.")).toBeInTheDocument();
      // Should remain on the 2FA step
      expect(screen.getByRole("button", { name: /تأكيد الرمز|Confirm Code|verifySubmit/i })).toBeInTheDocument();
    });
  });

  it('returns to password step when 401 error message is exactly "Invalid or expired two-factor token"', async () => {
    vi.mocked(apiClient.post)
      .mockResolvedValueOnce({
        data: { twoFactorRequired: true, twoFactorToken: "pending_2fa_token_abc" },
      })
      .mockRejectedValueOnce({
        isAxiosError: true,
        response: {
          status: 401,
          data: { message: "Invalid or expired two-factor token" },
        },
      });

    renderComponent();

    fireEvent.change(screen.getByPlaceholderText("اسم المستخدم"), {
      target: { value: "admin@rive.com" },
    });
    fireEvent.change(screen.getByPlaceholderText("••••••••"), {
      target: { value: "password123" },
    });

    fireEvent.click(screen.getByRole("button", { name: /تسجيل الدخول|Log In|Submit/i }));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /تأكيد الرمز|Confirm Code|verifySubmit/i })).toBeInTheDocument();
    });

    const inputs = screen.getAllByRole("textbox");
    fireEvent.change(inputs[0], { target: { value: "0" } });
    fireEvent.change(inputs[1], { target: { value: "0" } });
    fireEvent.change(inputs[2], { target: { value: "0" } });
    fireEvent.change(inputs[3], { target: { value: "0" } });
    fireEvent.change(inputs[4], { target: { value: "0" } });
    fireEvent.change(inputs[5], { target: { value: "0" } });

    fireEvent.click(screen.getByRole("button", { name: /تأكيد الرمز|Confirm Code|verifySubmit/i }));

    await waitFor(() => {
      // Returned to login password step
      expect(screen.getByPlaceholderText("اسم المستخدم")).toBeInTheDocument();
    });
  });

  it("returns to password step when 5 minutes client-side timer expires before verification", async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({
      data: { twoFactorRequired: true, twoFactorToken: "pending_2fa_token_abc" },
    });

    const now = Date.now();
    const dateSpy = vi.spyOn(Date, "now").mockReturnValue(now);

    renderComponent();

    fireEvent.change(screen.getByPlaceholderText("اسم المستخدم"), {
      target: { value: "admin@rive.com" },
    });
    fireEvent.change(screen.getByPlaceholderText("••••••••"), {
      target: { value: "password123" },
    });

    fireEvent.click(screen.getByRole("button", { name: /تسجيل الدخول|Log In|Submit/i }));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /تأكيد الرمز|Confirm Code|verifySubmit/i })).toBeInTheDocument();
    });

    const inputs = screen.getAllByRole("textbox");
    fireEvent.change(inputs[0], { target: { value: "1" } });
    fireEvent.change(inputs[1], { target: { value: "2" } });
    fireEvent.change(inputs[2], { target: { value: "3" } });
    fireEvent.change(inputs[3], { target: { value: "4" } });
    fireEvent.change(inputs[4], { target: { value: "5" } });
    fireEvent.change(inputs[5], { target: { value: "6" } });

    // Mock time passing 5 minutes + 1 second
    dateSpy.mockReturnValue(now + 5 * 60 * 1000 + 1000);

    fireEvent.click(screen.getByRole("button", { name: /تأكيد الرمز|Confirm Code|verifySubmit/i }));

    await waitFor(() => {
      expect(screen.getByPlaceholderText("اسم المستخدم")).toBeInTheDocument();
      expect(screen.getByText("انتهت جلسة التحقق، يرجى تسجيل الدخول مرة أخرى")).toBeInTheDocument();
    });

    dateSpy.mockRestore();
  });

  it("supports recovery code mode during 2FA verification", async () => {
    vi.mocked(apiClient.post)
      .mockResolvedValueOnce({
        data: { twoFactorRequired: true, twoFactorToken: "pending_2fa_token_xyz" },
      })
      .mockResolvedValueOnce({
        data: { authMode: "cookie", csrfToken: "csrf-test" },
      });

    renderComponent();

    fireEvent.change(screen.getByPlaceholderText("اسم المستخدم"), {
      target: { value: "admin@rive.com" },
    });
    fireEvent.change(screen.getByPlaceholderText("••••••••"), {
      target: { value: "password123" },
    });

    fireEvent.click(screen.getByRole("button", { name: /تسجيل الدخول|Log In|Submit/i }));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /تأكيد الرمز|Confirm Code|verifySubmit/i })).toBeInTheDocument();
    });

    // Switch to recovery code mode
    const switchModeBtn = screen.getByRole("button", { name: /استخدام رمز الاسترداد/i });
    fireEvent.click(switchModeBtn);

    const recoveryInput = screen.getByPlaceholderText("أدخل أحد رموز الاسترداد");
    fireEvent.change(recoveryInput, { target: { value: "REC-1234-5678" } });

    const verifyBtn = screen.getByRole("button", {
      name: /تأكيد الرمز|Confirm Code|verifySubmit/i,
    });
    fireEvent.click(verifyBtn);

    await waitFor(() => {
      expect(apiClient.post).toHaveBeenLastCalledWith("/api/v1/auth/2fa/verify", {
        twoFactorToken: "pending_2fa_token_xyz",
        code: "REC-1234-5678",
      });
      expect(localStorage.getItem("rive_admin_signed_in")).toBe("1");
    });
  });

  it("handles 503 service unavailable on login", async () => {
    vi.mocked(apiClient.post).mockRejectedValueOnce({
      isAxiosError: true,
      response: {
        status: 503,
        data: { message: "Two-factor authentication is not configured on the server" },
      },
    });

    renderComponent();

    fireEvent.change(screen.getByPlaceholderText("اسم المستخدم"), {
      target: { value: "admin@rive.com" },
    });
    fireEvent.change(screen.getByPlaceholderText("••••••••"), {
      target: { value: "password123" },
    });

    fireEvent.click(screen.getByRole("button", { name: /تسجيل الدخول|Log In|Submit/i }));

    await waitFor(() => {
      expect(screen.getByText("Two-factor authentication is not configured on the server")).toBeInTheDocument();
    });
  });
});
