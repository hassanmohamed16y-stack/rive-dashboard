import { describe, it, expect, vi, beforeEach } from "vitest";
import apiClient from "./apiClient";
import { getTwoFactorStatus, setupTwoFactor, enableTwoFactor, verifyTwoFactor, disableTwoFactor } from "./twoFactorApi";

vi.mock("./apiClient", () => ({
  default: { get: vi.fn(), post: vi.fn() },
}));

describe("twoFactorApi", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("reads status from GET /2fa/status", async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce({
      data: { enabled: true, recoveryCodesRemaining: 8, enforced: false },
    });
    const res = await getTwoFactorStatus();
    expect(apiClient.get).toHaveBeenCalledWith("/api/v1/auth/2fa/status");
    expect(res).toEqual({ enabled: true, recoveryCodesRemaining: 8, enforced: false });
  });

  it("starts setup with POST /2fa/setup", async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({
      data: { secret: "ABC", otpauthUri: "otpauth://totp/x" },
    });
    const res = await setupTwoFactor("current-pass");
    expect(apiClient.post).toHaveBeenCalledWith("/api/v1/auth/2fa/setup", { password: "current-pass" });
    expect(res.secret).toBe("ABC");
  });

  it("enables with the first code and returns recovery codes", async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: { recoveryCodes: ["a", "b"] } });
    const res = await enableTwoFactor("123456", "current-pass");
    expect(apiClient.post).toHaveBeenCalledWith("/api/v1/auth/2fa/enable", {
      code: "123456",
      password: "current-pass",
    });
    expect(res.recoveryCodes).toEqual(["a", "b"]);
  });

  it("verifies login with twoFactorToken + code", async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: { accessToken: "at" } });
    const res = await verifyTwoFactor("tok", "123456");
    expect(apiClient.post).toHaveBeenCalledWith("/api/v1/auth/2fa/verify", {
      twoFactorToken: "tok",
      code: "123456",
    });
    expect(res.accessToken).toBe("at");
  });

  it("disables with password + code", async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: { message: "ok" } });
    await disableTwoFactor("pw", "123456");
    expect(apiClient.post).toHaveBeenCalledWith("/api/v1/auth/2fa/disable", {
      password: "pw",
      code: "123456",
    });
  });

  it("throws the backend message on verify failure", async () => {
    vi.mocked(apiClient.post).mockRejectedValueOnce({
      isAxiosError: true,
      response: { status: 401, data: { message: "Invalid token" } },
    });
    await expect(verifyTwoFactor("tok", "000000")).rejects.toThrow("Invalid token");
  });
});
