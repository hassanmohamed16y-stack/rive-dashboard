import { describe, it, expect, vi, beforeEach } from "vitest";
import apiClient from "./apiClient";
import { getUsers, getRoles, createUser, updateUser, disableUser } from "./usersApi";

vi.mock("./apiClient", () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn() },
}));

describe("usersApi", () => {
  beforeEach(() => vi.clearAllMocks());

  it("fetches users from /api/v1/users and unwraps items", async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce({
      data: {
        items: [{ id: "1", fullName: "Admin User", email: "admin@test.com", role: "full_admin", isBlocked: false }],
      },
    });

    const result = await getUsers();
    expect(apiClient.get).toHaveBeenCalledWith("/api/v1/users");
    expect(result[0]).toMatchObject({ fullName: "Admin User", name: "Admin User", disabled: false });
  });

  it("fetches roles from /api/v1/roles", async () => {
    const mockRoles = [{ id: "full_admin", name: "full_admin", description: "Full Admin" }];
    vi.mocked(apiClient.get).mockResolvedValueOnce({ data: { items: mockRoles } });

    await expect(getRoles()).resolves.toEqual(mockRoles);
    expect(apiClient.get).toHaveBeenCalledWith("/api/v1/roles");
  });

  it("creates user with /users contract fields strictly (name, email, password, roleId)", async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: { id: "2", email: "new@test.com" } });

    await createUser({ name: "New User", email: "new@test.com", password: "password123", roleId: "role-123" });
    expect(apiClient.post).toHaveBeenCalledWith("/api/v1/users", {
      name: "New User",
      email: "new@test.com",
      password: "password123",
      roleId: "role-123",
    });
  });

  it("updates user with PATCH /users/:id sending only name, roleId, isActive", async () => {
    vi.mocked(apiClient.patch).mockResolvedValueOnce({ data: { id: "usr-1", name: "Updated Name" } });

    await updateUser("usr-1", { name: "Updated Name", roleId: "role-456", isActive: true });
    expect(apiClient.patch).toHaveBeenCalledWith("/api/v1/users/usr-1", {
      name: "Updated Name",
      roleId: "role-456",
      isActive: true,
    });
  });

  it("disables user with PATCH /users/:id/disable without body", async () => {
    vi.mocked(apiClient.patch).mockResolvedValueOnce({ data: { id: "usr-1", disabled: true } });

    await disableUser("usr-1");
    expect(apiClient.patch).toHaveBeenCalledWith("/api/v1/users/usr-1/disable");
  });
});
