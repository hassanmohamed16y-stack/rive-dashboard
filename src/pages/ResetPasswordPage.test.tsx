import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import ResetPasswordPage from "./ResetPasswordPage";
import { ToastProvider } from "../components/Toast";
import { ThemeProvider } from "../context/ThemeContext";
import apiClient from "../api/apiClient";

vi.mock("../api/apiClient", () => ({
  default: {
    post: vi.fn(),
  },
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    i18n: {
      language: "ar",
      changeLanguage: vi.fn(),
    },
    t: (key: string) => key,
  }),
}));

describe("ResetPasswordPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const renderComponent = (token = "valid-token") => {
    return render(
      <MemoryRouter initialEntries={[`/reset-password?token=${token}`]}>
        <ThemeProvider>
          <ToastProvider>
            <Routes>
              <Route path="/reset-password" element={<ResetPasswordPage />} />
            </Routes>
          </ToastProvider>
        </ThemeProvider>
      </MemoryRouter>,
    );
  };

  it("rejects password if less than 8 characters", async () => {
    renderComponent();

    const inputs = screen.getAllByPlaceholderText("••••••••");
    const newPwdInput = inputs[0];
    const confirmPwdInput = inputs[1];

    fireEvent.change(newPwdInput, { target: { value: "Ab1" } });
    fireEvent.change(confirmPwdInput, { target: { value: "Ab1" } });

    const submitBtn = screen.getByRole("button", { name: /حفظ كلمة المرور الجديدة/i });
    fireEvent.click(submitBtn);

    expect(apiClient.post).not.toHaveBeenCalled();
  });

  it("rejects password if missing uppercase letter", async () => {
    renderComponent();

    const inputs = screen.getAllByPlaceholderText("••••••••");
    fireEvent.change(inputs[0], { target: { value: "password123" } });
    fireEvent.change(inputs[1], { target: { value: "password123" } });

    const submitBtn = screen.getByRole("button", { name: /حفظ كلمة المرور الجديدة/i });
    fireEvent.click(submitBtn);

    expect(apiClient.post).not.toHaveBeenCalled();
  });

  it("rejects password if missing lowercase letter", async () => {
    renderComponent();

    const inputs = screen.getAllByPlaceholderText("••••••••");
    fireEvent.change(inputs[0], { target: { value: "PASSWORD123" } });
    fireEvent.change(inputs[1], { target: { value: "PASSWORD123" } });

    const submitBtn = screen.getByRole("button", { name: /حفظ كلمة المرور الجديدة/i });
    fireEvent.click(submitBtn);

    expect(apiClient.post).not.toHaveBeenCalled();
  });

  it("rejects password if missing digit", async () => {
    renderComponent();

    const inputs = screen.getAllByPlaceholderText("••••••••");
    fireEvent.change(inputs[0], { target: { value: "Password" } });
    fireEvent.change(inputs[1], { target: { value: "Password" } });

    const submitBtn = screen.getByRole("button", { name: /حفظ كلمة المرور الجديدة/i });
    fireEvent.click(submitBtn);

    expect(apiClient.post).not.toHaveBeenCalled();
  });

  it("submits valid password and sends strictly { token, newPassword }", async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: { success: true } });

    renderComponent("test-reset-token");

    const inputs = screen.getAllByPlaceholderText("••••••••");
    fireEvent.change(inputs[0], { target: { value: "Pass1234" } });
    fireEvent.change(inputs[1], { target: { value: "Pass1234" } });

    const submitBtn = screen.getByRole("button", { name: /حفظ كلمة المرور الجديدة/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(apiClient.post).toHaveBeenCalledWith("/api/v1/auth/reset-password", {
        token: "test-reset-token",
        newPassword: "Pass1234",
      });
    });
  });

  it("P3-6-S4-6: the token is removed from the address bar after mount but the form still submits it", async () => {
    vi.mocked(apiClient.post).mockResolvedValue({ data: {} });
    window.history.replaceState(null, "", "/reset-password?token=secret-tok");
    renderComponent("secret-tok");
    await waitFor(() => expect(window.location.search).not.toContain("token"));

    const inputs = screen.getAllByPlaceholderText("••••••••");
    fireEvent.change(inputs[0], { target: { value: "Password123" } });
    fireEvent.change(inputs[1], { target: { value: "Password123" } });
    fireEvent.click(screen.getByRole("button", { name: /حفظ كلمة المرور الجديدة/i }));
    await waitFor(() => expect(apiClient.post).toHaveBeenCalled());
    expect(JSON.stringify(vi.mocked(apiClient.post).mock.calls[0])).toContain("secret-tok");
  });

  it("P3-6-S4-6: the page asks the browser to send no referrer while it is open", () => {
    const { unmount } = renderComponent("t");
    expect(document.head.querySelector('meta[name="referrer"]')?.getAttribute("content")).toBe("no-referrer");
    unmount();
    expect(document.head.querySelector('meta[name="referrer"]')).toBeNull();
  });
});
