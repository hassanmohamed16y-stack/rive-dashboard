import apiClient from "./apiClient";
import { tr } from "../i18n/tr";

const getErrorMessage = (err: unknown, fallback: string): string => {
  const errObj = err as {
    response?: { data?: { message?: string | string[]; error?: string | string[] } };
  };
  const raw = errObj?.response?.data?.message ?? errObj?.response?.data?.error;
  if (Array.isArray(raw)) return raw.join(", ");
  if (typeof raw === "string" && raw.trim()) return raw.trim();
  return err instanceof Error && err.message ? err.message : fallback;
};

export interface Permission {
  id?: string;
  key: string;
  description?: string;
  category?: string;
}

export interface PermissionGroup {
  department: string;
  permissions: Array<Permission & { label: string; department: string }>;
}

export interface Role {
  id: string;
  name: string;
  description?: string;
  permissions?: Permission[] | string[];
  userCount?: number;
  isProtected?: boolean;
  label?: string;
}

export interface CreateRolePayload {
  name: string;
  description?: string;
  permissionIds?: string[];
  label?: string;
}

const unwrapArray = (data: unknown, key: string): unknown[] => {
  if (Array.isArray(data)) return data;
  if (data && typeof data === "object") {
    const obj = data as Record<string, unknown>;
    if (Array.isArray(obj.items)) return obj.items;
    if (Array.isArray(obj[key])) return obj[key];
    if (Array.isArray(obj.data)) return obj.data;
  }
  return [];
};

/**
 * الباك اند بيرجّع الصلاحيات كـ object مجمّع بالقسم: { orders: [...], customers: [...] }
 * فنحوله لمصفوفة مجموعات { department, permissions } قبل التطبيع.
 */
const toGroupList = (data: unknown): unknown[] => {
  if (data && typeof data === "object" && !Array.isArray(data)) {
    const obj = data as Record<string, unknown>;
    const isWrapped = Array.isArray(obj.items) || Array.isArray(obj.permissions) || Array.isArray(obj.data);
    if (!isWrapped) {
      const groups = Object.entries(obj).filter(([, value]) => Array.isArray(value));
      if (groups.length > 0) {
        return groups.map(([department, permissions]) => ({ department, permissions }));
      }
    }
  }
  return unwrapArray(data, "permissions");
};

export const normalizePermissionsGrouped = (data: unknown): PermissionGroup[] => {
  const permissions: Array<{ permission: unknown; category: string }> = toGroupList(data).flatMap((item) => {
    if (item && typeof item === "object" && Array.isArray((item as Record<string, unknown>).permissions)) {
      const group = item as Record<string, unknown>;
      return (group.permissions as unknown[]).map((permission) => ({
        permission,
        category: String(group.category || group.department || tr("auto.17859487")),
      }));
    }
    return [{ permission: item, category: "عام" }];
  });

  const grouped: Record<string, Array<Permission & { label: string; department: string }>> = {};
  permissions.forEach(({ permission, category }, idx) => {
    if (!permission || typeof permission !== "object") return;
    const p = permission as Permission & { label?: string };
    const groupName = p.category || category || tr("auto.17859487");
    const normalized = {
      id: p.id || p.key || `perm-${idx}`,
      key: p.key || p.id || `perm-${idx}`,
      description: p.description ?? p.label,
      category: groupName,
      label: p.label || p.description || p.key || "",
      department: groupName,
    };
    grouped[groupName] = [...(grouped[groupName] || []), normalized];
  });

  return Object.entries(grouped).map(([department, perms]) => ({ department, permissions: perms }));
};

export const normalizeRole = (rawRole: Record<string, unknown>): Role => {
  const id = String(rawRole.id || rawRole.name || "");
  const name = String(rawRole.name || rawRole.id || "");
  const description =
    typeof rawRole.label === "string" && rawRole.label.trim()
      ? rawRole.label
      : typeof rawRole.description === "string"
        ? rawRole.description
        : undefined;
  const userCount =
    typeof rawRole.userCount === "number"
      ? rawRole.userCount
      : typeof rawRole.usersCount === "number"
        ? rawRole.usersCount
        : rawRole._count && typeof (rawRole._count as Record<string, unknown>).users === "number"
          ? ((rawRole._count as Record<string, unknown>).users as number)
          : 0;

  return {
    id,
    name,
    description,
    label: description || name,
    permissions: Array.isArray(rawRole.permissions) ? (rawRole.permissions as Permission[] | string[]) : undefined,
    userCount,
    isProtected: Boolean(rawRole.isProtected || name === "full_admin" || id === "full_admin"),
  };
};

export const parseRolesResponse = (data: unknown): Role[] =>
  unwrapArray(data, "roles")
    .map((item) => normalizeRole(item as Record<string, unknown>))
    .filter((role) => Boolean(role.id || role.name));

export const getRolesList = async (): Promise<Role[]> => {
  const res = await apiClient.get("/api/v1/roles");
  return parseRolesResponse(res.data);
};

export const createRole = async (payload: CreateRolePayload): Promise<Role> => {
  try {
    const body = {
      name: payload.name.trim(),
      label: (payload.label ?? payload.description ?? "").trim(),
      permissionIds: payload.permissionIds ?? [],
    };
    const res = await apiClient.post("/api/v1/roles", body);
    return normalizeRole(res.data?.role || res.data?.data || res.data);
  } catch (err: unknown) {
    throw new Error(getErrorMessage(err, tr("auto.0bb2d23c")), { cause: err });
  }
};

export const updateRoleLabel = async (id: string, description: string): Promise<Role> => {
  try {
    const res = await apiClient.patch(`/api/v1/roles/${encodeURIComponent(id)}`, { label: description.trim() });
    return normalizeRole(res.data?.role || res.data?.data || res.data);
  } catch (err: unknown) {
    throw new Error(getErrorMessage(err, tr("auto.5d90fa2f")), { cause: err });
  }
};

export const deleteRole = async (id: string): Promise<void> => {
  try {
    await apiClient.delete(`/api/v1/roles/${encodeURIComponent(id)}`);
  } catch (err: unknown) {
    throw new Error(getErrorMessage(err, tr("auto.74d8183a")), { cause: err });
  }
};

export const getPermissionsList = async (): Promise<PermissionGroup[]> => {
  const res = await apiClient.get("/api/v1/permissions");
  return normalizePermissionsGrouped(res.data);
};

export const updateRolePermissions = async (roleId: string, permissionIds: string[]): Promise<Role> => {
  try {
    const res = await apiClient.put(`/api/v1/roles/${encodeURIComponent(roleId)}/permissions`, { permissionIds });
    return normalizeRole(res.data?.role || res.data?.data || res.data);
  } catch (err: unknown) {
    throw new Error(getErrorMessage(err, tr("auto.d1725fa6")), { cause: err });
  }
};

export default {
  getRolesList,
  createRole,
  updateRoleLabel,
  deleteRole,
  getPermissionsList,
  updateRolePermissions,
};
