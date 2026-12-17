/**
 * Phase 4D (SEC-A2): the dashboard trusts only the profile GET /api/v1/auth/me returns, so a test
 * that renders the real RoleProvider says who is signed in. signInAs() stores a token and answers
 * /auth/me with the given profile; every other GET keeps working as before (real or mocked).
 */
import { vi } from "vitest";
import apiClient from "../api/apiClient";
import type { UserProfile } from "../context/RoleContext";

export const FULL_ADMIN_PROFILE: UserProfile = {
  id: "u-admin",
  email: "admin@rive.test",
  fullName: "QA Admin",
  role: "ADMIN",
  roleName: "full_admin",
  permissions: [],
};

/** A custom role: only these permission keys. */
export const staffProfile = (permissions: string[], roleName = "custom_role"): UserProfile => ({
  id: `u-${roleName}`,
  email: `${roleName}@rive.test`,
  fullName: `QA ${roleName}`,
  role: "ADMIN",
  roleName,
  permissions,
});

export function signInAs(profile: UserProfile | null = FULL_ADMIN_PROFILE): void {
  localStorage.setItem("rive_admin_signed_in", "1");
  const get = apiClient.get as unknown as (...args: unknown[]) => Promise<unknown>;
  const previous = vi.isMockFunction(apiClient.get)
    ? vi.mocked(apiClient.get).getMockImplementation()
    : get.bind(apiClient);
  const answer = (url: unknown, ...rest: unknown[]) =>
    url === "/api/v1/auth/me"
      ? Promise.resolve({ data: profile })
      : previous
        ? (previous as (...a: unknown[]) => Promise<unknown>)(url, ...rest)
        : Promise.resolve({ data: {} });
  if (vi.isMockFunction(apiClient.get)) vi.mocked(apiClient.get).mockImplementation(answer as never);
  else vi.spyOn(apiClient, "get").mockImplementation(answer as never);
}
