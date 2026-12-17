import { describe, it, expect, beforeEach } from "vitest";
import {
  AUTH_TOKEN_STORAGE_KEY,
  clearSession,
  getCsrfToken,
  isAuthenticated,
  markSignedIn,
  purgeLegacyTokens,
} from "./auth";

describe("Auth Utils (cookie session)", () => {
  beforeEach(() => {
    localStorage.clear();
    clearSession();
  });

  it("is signed out by default", () => {
    expect(isAuthenticated()).toBe(false);
    expect(getCsrfToken()).toBeNull();
  });

  it("remembers a session as a flag plus the CSRF value in memory only", () => {
    markSignedIn("csrf-123");
    expect(isAuthenticated()).toBe(true);
    expect(getCsrfToken()).toBe("csrf-123");
    expect(localStorage.getItem(AUTH_TOKEN_STORAGE_KEY)).toBe("1");
    // Nothing secret is written: the flag is "1" and the CSRF value is not in any storage.
    const everything = JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage });
    expect(everything).not.toContain("csrf-123");
  });

  it("clears the flag and the CSRF value on logout", () => {
    markSignedIn("csrf-123");
    clearSession();
    expect(isAuthenticated()).toBe(false);
    expect(getCsrfToken()).toBeNull();
  });

  it("removes tokens an older build left in localStorage", () => {
    localStorage.setItem("rive_admin_token", "old-access");
    localStorage.setItem("rive_admin_refresh_token", "old-refresh");
    purgeLegacyTokens();
    expect(localStorage.getItem("rive_admin_token")).toBeNull();
    expect(localStorage.getItem("rive_admin_refresh_token")).toBeNull();
  });

  it("a flag with any other value is not a session", () => {
    localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, "true");
    expect(isAuthenticated()).toBe(false);
  });
});
