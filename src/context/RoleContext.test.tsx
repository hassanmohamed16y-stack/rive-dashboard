/**
 * Phase 4D (SEC-A2): the dashboard's permissions come only from GET /api/v1/auth/me and follow
 * the backend's rule exactly; anything else fails closed. (Replaces the old tests that expected
 * "full_admin by default" and a client-side role switch - the vulnerability itself.)
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import React from "react";
import { AxiosError } from "axios";
import apiClient from "../api/apiClient";
import { RoleProvider, useRole } from "./RoleContext";
import { clearSession } from "../utils/auth";
import { FULL_ADMIN_PROFILE, staffProfile } from "../test/session";

vi.mock("../api/apiClient", () => ({ default: { get: vi.fn() } }));

const axiosError = (status?: number) =>
  new AxiosError(
    "x",
    status ? "ERR_BAD_RESPONSE" : "ERR_NETWORK",
    undefined,
    undefined,
    status === undefined ? undefined : ({ status, data: {}, statusText: "", headers: {}, config: {} } as never),
  );

const wrapper = ({ children }: { children: React.ReactNode }) => <RoleProvider>{children}</RoleProvider>;
const ALL_PATHS = [
  "/dashboard/stats",
  "/dashboard/orders",
  "/dashboard/settings",
  "/dashboard/users",
  "/dashboard/refunds",
];

async function settled() {
  const hook = renderHook(() => useRole(), { wrapper });
  await waitFor(() => expect(hook.result.current.authStatus).not.toBe("loading"));
  return hook.result;
}
const noAccessAnywhere = (r: ReturnType<typeof useRole>) => {
  for (const p of ALL_PATHS) expect(r.hasAccessToPath(p)).toBe(false);
  expect(r.hasPermission("orders.view")).toBe(false);
  expect(r.hasPermission("settings.edit")).toBe(false);
  expect(r.currentRole).toBe("none");
  expect(r.firstAccessiblePath()).toBeNull();
};

describe("RoleContext (Phase 4D, SEC-A2): server-only, fail closed", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.mocked(apiClient.get).mockReset();
    localStorage.setItem("rive_admin_signed_in", "1");
  });

  it("no token: unauthenticated, no permission, /auth/me not even asked", async () => {
    localStorage.removeItem("rive_admin_signed_in");
    const r = await settled();
    expect(r.current.authStatus).toBe("unauthenticated");
    noAccessAnywhere(r.current);
    expect(apiClient.get).not.toHaveBeenCalled();
  });

  it("a full_admin profile from the server allows everything", async () => {
    vi.mocked(apiClient.get).mockResolvedValue({ data: FULL_ADMIN_PROFILE });
    const r = await settled();
    expect(r.current.authStatus).toBe("authenticated");
    expect(r.current.currentRole).toBe("full_admin");
    for (const p of ALL_PATHS) expect(r.current.hasAccessToPath(p)).toBe(true);
    expect(r.current.hasPermission("returns.approve")).toBe(true);
  });

  it("a custom role sees exactly its permissions (deep links included)", async () => {
    vi.mocked(apiClient.get).mockResolvedValue({ data: staffProfile(["orders.view", "customers.view"], "cashier") });
    const r = await settled();
    expect(r.current.currentRole).toBe("none");
    expect(r.current.hasAccessToPath("/dashboard/orders/ord-1")).toBe(true);
    expect(r.current.hasAccessToPath("/dashboard/settings")).toBe(false);
    expect(r.current.hasAccessToPath("/dashboard/users")).toBe(false);
    expect(r.current.hasPermission("orders.refund")).toBe(false);
    expect(r.current.firstAccessiblePath()).toBe("/dashboard/customers"); // menu order
  });

  it.each([
    ["401", axiosError(401), "unauthenticated"],
    ["403", axiosError(403), "forbidden"],
    ["a network failure", axiosError(undefined), "error"],
    ["a server error (500)", axiosError(500), "error"],
  ])("/auth/me answering %s: %s, never the dashboard", async (_label, error, status) => {
    vi.mocked(apiClient.get).mockRejectedValue(error);
    const r = await settled();
    expect(r.current.authStatus).toBe(status);
    expect(r.current.currentUser).toBeNull();
    noAccessAnywhere(r.current);
  });

  it.each([
    ["an empty body", {}],
    ["null", null],
    ["an array", [FULL_ADMIN_PROFILE]],
    ["no role", { roleName: "full_admin", permissions: [] }],
    ["permissions that are not a string list", { role: "ADMIN", roleName: "cashier", permissions: "orders.view" }],
    ["a non-string roleName", { role: "ADMIN", roleName: { name: "full_admin" }, permissions: [] }],
  ])("a malformed profile (%s) is an error, not a pass", async (_label, body) => {
    vi.mocked(apiClient.get).mockResolvedValue({ data: body });
    const r = await settled();
    expect(r.current.authStatus).toBe("error");
    noAccessAnywhere(r.current);
  });

  it("an ADMIN without a roleName fails closed (the backend refuses it too)", async () => {
    vi.mocked(apiClient.get).mockResolvedValue({ data: { id: "u9", role: "ADMIN", permissions: ["orders.view"] } });
    const r = await settled();
    expect(r.current.authStatus).toBe("authenticated");
    noAccessAnywhere(r.current);
  });

  it("neither a '*' permission, a client-side role in localStorage nor setRole() grants anything", async () => {
    localStorage.setItem("rive_admin_active_role_v1", "full_admin");
    vi.mocked(apiClient.get).mockResolvedValue({ data: staffProfile(["*", "all"], "cashier") });
    const r = await settled();
    act(() => r.current.setRole("full_admin"));
    noAccessAnywhere(r.current);
  });

  it("a store customer is not staff: forbidden, isStaff false", async () => {
    vi.mocked(apiClient.get).mockResolvedValue({ data: { id: "c1", role: "CUSTOMER", permissions: [] } });
    const r = await settled();
    expect(r.current.authStatus).toBe("forbidden");
    expect(r.current.isStaff).toBe(false);
    noAccessAnywhere(r.current);
  });

  it("a failed re-check drops the previous profile (no stale permissions)", async () => {
    vi.mocked(apiClient.get)
      .mockResolvedValueOnce({ data: FULL_ADMIN_PROFILE })
      .mockRejectedValueOnce(axiosError(undefined));
    const r = await settled();
    expect(r.current.hasPermission("settings.edit")).toBe(true);
    await act(async () => {
      await r.current.refreshCurrentUser();
    });
    expect(r.current.authStatus).toBe("error");
    noAccessAnywhere(r.current);
  });

  it("logout then another login: the first person's permissions do not survive, and a late answer is ignored", async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce({ data: FULL_ADMIN_PROFILE });
    const r = await settled();
    expect(r.current.currentRole).toBe("full_admin");

    // A slow /auth/me of the first session is still running when the person logs out.
    let lateAnswer!: (v: unknown) => void;
    vi.mocked(apiClient.get).mockReturnValueOnce(
      new Promise((resolve) => {
        lateAnswer = resolve;
      }) as never,
    );
    let slow!: Promise<unknown>;
    act(() => {
      slow = r.current.refreshCurrentUser();
    });
    act(() => clearSession()); // logout
    expect(r.current.authStatus).toBe("unauthenticated");
    noAccessAnywhere(r.current);

    // Second person logs in with a limited role.
    localStorage.setItem("rive_admin_signed_in", "1");
    vi.mocked(apiClient.get).mockResolvedValueOnce({ data: staffProfile(["orders.view"], "packer") });
    await act(async () => {
      await r.current.refreshCurrentUser();
    });
    await act(async () => {
      lateAnswer({ data: FULL_ADMIN_PROFILE }); // the first session's answer arrives now
      await slow;
    });
    expect(r.current.roleName).toBe("packer");
    expect(r.current.hasPermission("settings.edit")).toBe(false);
    expect(r.current.hasPermission("orders.view")).toBe(true);
  });

  it("another tab signing out (token removed) is followed", async () => {
    vi.mocked(apiClient.get).mockResolvedValue({ data: FULL_ADMIN_PROFILE });
    const r = await settled();
    localStorage.removeItem("rive_admin_signed_in");
    act(() => {
      window.dispatchEvent(new window.StorageEvent("storage", { key: "rive_admin_signed_in", newValue: null }));
    });
    await waitFor(() => expect(r.current.authStatus).toBe("unauthenticated"));
    noAccessAnywhere(r.current);
  });
});
