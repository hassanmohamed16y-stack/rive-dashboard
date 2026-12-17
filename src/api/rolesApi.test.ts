import { describe, it, expect, vi, beforeEach } from "vitest";
import apiClient from "./apiClient";
import {
  getRolesList,
  createRole,
  updateRoleLabel,
  deleteRole,
  getPermissionsList,
  updateRolePermissions,
  normalizePermissionsGrouped,
  normalizeRole,
} from "./rolesApi";

vi.mock("./apiClient", () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));

describe("rolesApi", () => {
  beforeEach(() => vi.clearAllMocks());

  it("normalizes role objects from contract fields", () => {
    expect(normalizeRole({ id: "r-1", name: "full_admin", description: "أدمن كامل", usersCount: 5 })).toMatchObject({
      id: "r-1",
      name: "full_admin",
      description: "أدمن كامل",
      label: "أدمن كامل",
      userCount: 5,
      isProtected: true,
    });
  });

  it("groups contract permission objects by category", () => {
    const result = normalizePermissionsGrouped([
      { id: "p1", key: "orders.view", description: "عرض الطلبات", category: "الطلبات" },
      { id: "p2", key: "users.manage", description: "إدارة المستخدمين", category: "المستخدمين" },
    ]);
    expect(result).toHaveLength(2);
    expect(result[0].permissions[0]).toMatchObject({ key: "orders.view", label: "عرض الطلبات", department: "الطلبات" });
  });

  it("reads the real backend shape: an object keyed by department", () => {
    const created = "2026-10-22T00:00:00.000Z";
    const result = normalizePermissionsGrouped({
      customers: [{ id: "p3", key: "customers.view", label: "عرض العملاء", createdAt: created }],
      orders: [
        { id: "p1", key: "orders.refund", label: "استرداد الأموال", createdAt: created },
        { id: "p2", key: "orders.view", label: "عرض الطلبات", createdAt: created },
      ],
    });
    expect(result.map((g) => g.department)).toEqual(["customers", "orders"]);
    expect(result[1].permissions).toHaveLength(2);
    expect(result[1].permissions[0]).toMatchObject({ id: "p1", key: "orders.refund", label: "استرداد الأموال" });
  });

  it("fetches roles list from /api/v1/roles", async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce({
      data: { items: [{ id: "2", name: "sales", description: "مبيعات", userCount: 4 }] },
    });

    const result = await getRolesList();
    expect(apiClient.get).toHaveBeenCalledWith("/api/v1/roles");
    expect(result[0]).toMatchObject({ name: "sales", userCount: 4 });
  });

  it("reads the backend role label", () => {
    expect(normalizeRole({ id: "r-9", name: "sales", label: "مدير المبيعات" })).toMatchObject({
      label: "مدير المبيعات",
    });
  });

  it("creates role with name, description, permissionIds", async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({
      data: { id: "r-3", name: "sales_manager", description: "مدير المبيعات" },
    });

    await createRole({ name: "sales_manager", description: "مدير المبيعات", permissionIds: ["p1"] });
    expect(apiClient.post).toHaveBeenCalledWith("/api/v1/roles", {
      name: "sales_manager",
      label: "مدير المبيعات",
      permissionIds: ["p1"],
    });
  });

  it("updates role description", async () => {
    vi.mocked(apiClient.patch).mockResolvedValueOnce({
      data: { id: "r-1", name: "sales", description: "مشرف المبيعات" },
    });

    await updateRoleLabel("r-1", "مشرف المبيعات");
    expect(apiClient.patch).toHaveBeenCalledWith("/api/v1/roles/r-1", { label: "مشرف المبيعات" });
  });

  it("deletes role", async () => {
    vi.mocked(apiClient.delete).mockResolvedValueOnce({ data: { success: true } });
    await deleteRole("r-1");
    expect(apiClient.delete).toHaveBeenCalledWith("/api/v1/roles/r-1");
  });

  it("fetches permissions and groups them", async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce({
      data: { items: [{ id: "p-1", key: "products.view", description: "عرض المنتجات", category: "المنتجات" }] },
    });

    const result = await getPermissionsList();
    expect(apiClient.get).toHaveBeenCalledWith("/api/v1/permissions");
    expect(result[0].department).toBe("المنتجات");
  });

  it("assigns role permissions via PUT", async () => {
    vi.mocked(apiClient.put).mockResolvedValueOnce({ data: { id: "r-1", name: "sales", permissions: ["p1", "p2"] } });

    await updateRolePermissions("r-1", ["p1", "p2"]);
    expect(apiClient.put).toHaveBeenCalledWith("/api/v1/roles/r-1/permissions", { permissionIds: ["p1", "p2"] });
  });
});
