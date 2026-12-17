import { describe, it, expect, vi, beforeEach } from "vitest";
import apiClient from "../api/apiClient";
import { signOut } from "./signOut";
import { markSignedIn } from "./auth";
import { unsubscribeThisDevice } from "../pwa/push";

vi.mock("../api/apiClient", () => ({ default: { post: vi.fn() } }));
vi.mock("../pwa/push", () => ({ unsubscribeThisDevice: vi.fn() }));

describe("signOut", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.clearAllMocks();
  });

  it("ends the session on the server, stops notifications and wipes the session", async () => {
    markSignedIn("csrf-abc");
    localStorage.setItem("rive_admin_active_role_v1", "sales");
    localStorage.setItem("rive_admin_hidden_at", "123");
    localStorage.setItem("rive_admin_last_seen_order_id", "o1");
    localStorage.setItem("rive_admin_theme", "dark");
    sessionStorage.setItem("anything", "1");
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: {} });
    vi.mocked(unsubscribeThisDevice).mockResolvedValueOnce(undefined);

    await signOut();

    // Through apiClient: it adds the CSRF header (and fetches it after a reload), see signOut.ts.
    expect(apiClient.post).toHaveBeenCalledWith(
      "/api/v1/auth/session/logout",
      {},
      expect.objectContaining({ timeout: 5000 }),
    );
    expect(unsubscribeThisDevice).toHaveBeenCalled();
    expect(localStorage.getItem("rive_admin_signed_in")).toBeNull();
    expect(localStorage.getItem("rive_admin_active_role_v1")).toBeNull();
    expect(localStorage.getItem("rive_admin_hidden_at")).toBeNull();
    expect(localStorage.getItem("rive_admin_last_seen_order_id")).toBeNull();
    expect(sessionStorage.length).toBe(0);
    // Device preferences stay.
    expect(localStorage.getItem("rive_admin_theme")).toBe("dark");
  });

  it("still signs out on this device when the server cannot be reached", async () => {
    markSignedIn("csrf-abc");
    vi.mocked(apiClient.post).mockRejectedValueOnce(new Error("Network Error"));
    vi.mocked(unsubscribeThisDevice).mockRejectedValueOnce(new Error("no sw"));

    await expect(signOut()).resolves.toBeUndefined();
    expect(localStorage.getItem("rive_admin_signed_in")).toBeNull();
  });

  it("with no session it does not call the server", async () => {
    vi.mocked(unsubscribeThisDevice).mockResolvedValueOnce(undefined);
    await signOut();
    expect(apiClient.post).not.toHaveBeenCalled();
  });
});
