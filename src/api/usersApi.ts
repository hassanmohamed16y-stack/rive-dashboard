import apiClient from "./apiClient";
import { tr } from "../i18n/tr";

const USERS_ENDPOINT = "/api/v1/users";

const getErrorMessage = (err: unknown, fallback: string): string => {
  const errObj = err as {
    response?: { data?: { message?: string | string[]; error?: string | string[] } };
  };
  const raw = errObj?.response?.data?.message ?? errObj?.response?.data?.error;
  if (Array.isArray(raw)) return raw.join(", ");
  if (typeof raw === "string" && raw.trim()) return raw.trim();
  return err instanceof Error && err.message ? err.message : fallback;
};

export interface User {
  id?: string;
  email?: string;
  username?: string;
  firstName?: string;
  lastName?: string;
  fullName?: string;
  name?: string;
  roleId?: string;
  role?: string | Role | { id?: string; name?: string; description?: string; label?: string };
  isActive?: boolean;
  isBlocked?: boolean;
  disabled?: boolean;
  status?: string;
  createdAt?: string;
}

export interface Role {
  id?: string;
  name?: string;
  description?: string;
  label?: string;
}

export interface CreateUserPayload {
  name: string;
  username?: string;
  email?: string;
  password: string;
  roleId?: string;
}

export interface UpdateUserPayload {
  name?: string;
  roleId?: string;
  isActive?: boolean;
}

const unwrapList = <T>(data: unknown, key: "items" | "users" | "roles" | "data"): T[] => {
  if (Array.isArray(data)) return data as T[];
  if (data && typeof data === "object") {
    const obj = data as Record<string, unknown>;
    if (Array.isArray(obj.items)) return obj.items as T[];
    if (Array.isArray(obj[key])) return obj[key] as T[];
    if (Array.isArray(obj.data)) return obj.data as T[];
  }
  return [];
};

const normalizeUser = (user: User): User & { fullName: string; name: string; disabled: boolean } => {
  const name = (
    user?.name ||
    user?.fullName ||
    [user?.firstName, user?.lastName].filter(Boolean).join(" ") ||
    ""
  ).trim();

  let extractedRoleId = "";
  if (typeof user?.roleId === "string" && user.roleId) {
    extractedRoleId = user.roleId;
  } else if (typeof user?.role === "object" && user?.role !== null && (user.role as Role).id) {
    extractedRoleId = (user.role as Role).id || "";
  } else if (typeof user?.role === "string") {
    extractedRoleId = user.role;
  }

  const disabled = Boolean(
    user?.isActive === false ||
    user?.isBlocked ||
    user?.disabled ||
    user?.status === "disabled" ||
    user?.status === "INACTIVE",
  );

  return {
    ...user,
    id: user?.id || "",
    email: user?.email || "",
    name,
    fullName: name,
    roleId: extractedRoleId,
    disabled,
  };
};

export const getUsers = async (): Promise<Array<User & { fullName: string; name: string; disabled: boolean }>> => {
  const response = await apiClient.get(USERS_ENDPOINT);
  return unwrapList<User>(response.data, "users").map(normalizeUser);
};

export const getRoles = async (): Promise<Role[]> => {
  const response = await apiClient.get("/api/v1/roles");
  return unwrapList<Role>(response.data, "roles");
};

export const createUser = async (payload: CreateUserPayload): Promise<User> => {
  try {
    const body: Record<string, unknown> = {
      name: payload.name.trim(),
      password: payload.password,
    };
    if (payload.username && payload.username.trim()) {
      body.username = payload.username.trim();
    }
    if (payload.email && payload.email.trim()) {
      body.email = payload.email.trim();
    }
    if (payload.roleId && payload.roleId.trim()) {
      body.roleId = payload.roleId.trim();
    }
    const response = await apiClient.post(USERS_ENDPOINT, body);
    return response.data?.user || response.data?.data || response.data;
  } catch (err: unknown) {
    throw new Error(getErrorMessage(err, tr("auto.351c3f46")), { cause: err });
  }
};

export const updateUser = async (id: string, payload: UpdateUserPayload): Promise<User> => {
  try {
    const body: Record<string, unknown> = {};
    if (payload.name !== undefined && payload.name.trim()) {
      body.name = payload.name.trim();
    }
    if (payload.roleId !== undefined && payload.roleId.trim()) {
      body.roleId = payload.roleId.trim();
    }
    if (payload.isActive !== undefined) {
      body.isActive = payload.isActive;
    }
    const response = await apiClient.patch(`${USERS_ENDPOINT}/${encodeURIComponent(id)}`, body);
    return response.data?.user || response.data?.data || response.data;
  } catch (err: unknown) {
    throw new Error(getErrorMessage(err, tr("auto.72e1b8f9")), { cause: err });
  }
};

export const disableUser = async (id: string): Promise<User> => {
  try {
    const response = await apiClient.patch(`${USERS_ENDPOINT}/${encodeURIComponent(id)}/disable`);
    return response.data?.user || response.data?.data || response.data;
  } catch (err: unknown) {
    throw new Error(getErrorMessage(err, tr("auto.97c17770")), { cause: err });
  }
};

export default {
  getUsers,
  getRoles,
  createUser,
  updateUser,
  disableUser,
};
