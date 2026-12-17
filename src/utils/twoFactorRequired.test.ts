import { describe, expect, it } from "vitest";
import { isTwoFactorSetupRequiredResponse } from "./twoFactorRequired";

describe("isTwoFactorSetupRequiredResponse (A3)", () => {
  it("recognises the server's 403 about 2FA setup (any letter case, string or array message)", () => {
    expect(isTwoFactorSetupRequiredResponse(403, { message: "Two-factor authentication setup is required" })).toBe(
      true,
    );
    expect(isTwoFactorSetupRequiredResponse(403, { message: "TWO-FACTOR AUTHENTICATION SETUP IS REQUIRED" })).toBe(
      true,
    );
    expect(isTwoFactorSetupRequiredResponse(403, { message: ["Two-factor authentication setup is required"] })).toBe(
      true,
    );
  });

  it.each([
    [401, { message: "Two-factor authentication setup is required" }],
    [400, { message: "Two-factor authentication setup is required" }],
    [403, { message: "Access denied" }],
    [403, { message: "Insufficient permissions to perform this action" }],
    [403, {}],
    [403, null],
    [403, "Two-factor authentication setup is required"],
    [undefined, { message: "Two-factor authentication setup is required" }],
  ])("does not treat status %s with %j as the 2FA notice (an ordinary 403 stays an ordinary 403)", (status, data) => {
    expect(isTwoFactorSetupRequiredResponse(status as number | undefined, data)).toBe(false);
  });
});
