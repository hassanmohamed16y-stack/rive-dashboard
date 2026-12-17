import React, { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import axios from "axios";
import apiClient from "../api/apiClient";
import { AUTH_TOKEN_STORAGE_KEY, SESSION_CLEARED_EVENT, isAuthenticated } from "../utils/auth";
import { tr } from "../i18n/tr";

export type UserRole = "full_admin" | "sales" | "inventory" | "support";

export interface RoleInfo {
  key: UserRole;
  label: string;
  description: string;
  allowedPaths: string[];
}

export interface UserProfile {
  id?: string;
  email?: string;
  fullName?: string;
  name?: string;
  role?: string;
  roleName?: string;
  permissions?: string[];
  roleKey?: string;
  [key: string]: unknown;
}

export const ROLES: Record<UserRole, RoleInfo> = {
  full_admin: {
    key: "full_admin",
    get label() {
      return tr("auto.ef40d06f");
    },
    get description() {
      return tr("auto.313c171a");
    },
    allowedPaths: ["*"],
  },
  support: {
    key: "support" as UserRole,
    get label() {
      return tr("auto.1e68ade8");
    },
    get description() {
      return tr("auto.492a0740");
    },
    allowedPaths: ["/dashboard/stats", "/dashboard/customers", "/dashboard/orders"],
  },
  sales: {
    key: "sales",
    get label() {
      return tr("auto.fb6b591e");
    },
    get description() {
      return tr("auto.bfb71d49");
    },
    allowedPaths: ["/dashboard/stats", "/dashboard/orders", "/dashboard/customers"],
  },
  inventory: {
    key: "inventory",
    get label() {
      return tr("auto.29dbdf56");
    },
    get description() {
      return tr("auto.94394b6a");
    },
    allowedPaths: ["/dashboard/stats", "/dashboard/products", "/dashboard/suppliers"],
  },
};

/**
 * أي صفحة تحتاج أي صلاحية (الصلاحيات نفسها بيحددها السيرفر لكل دور).
 * الترتيب هنا هو ترتيب الصفحات في القائمة الجانبية، وبيستخدم لتحديد أول صفحة متاحة.
 */
export const PATH_PERMISSIONS: ReadonlyArray<readonly [string, string]> = [
  ["/dashboard/stats", "stats.view"],
  ["/dashboard/customers", "customers.view"],
  ["/dashboard/products", "products.view"],
  ["/dashboard/stock", "products.view"],
  ["/dashboard/categories", "categories.view"],
  ["/dashboard/shipping-zones", "zones.view"],
  ["/dashboard/reviews", "reviews.view"],
  ["/dashboard/conversations", "conversations.view"],
  ["/dashboard/abandoned-carts", "abandoned_carts.view"],
  ["/dashboard/collections", "collections.view"],
  ["/dashboard/bundles", "bundles.view"],
  ["/dashboard/orders", "orders.view"],
  ["/dashboard/payments", "orders.view"],
  ["/dashboard/returns", "orders.view"],
  ["/dashboard/refunds", "refunds.view"],
  ["/dashboard/coupons", "coupons.view"],
  ["/dashboard/expenses", "expenses.view"],
  ["/dashboard/suppliers", "suppliers.view"],
  ["/dashboard/users", "users.view"],
  ["/dashboard/automation", "automation.view"],
  ["/dashboard/audit-log", "audit.view"],
  ["/dashboard/system-lists", "lists.view"],
  ["/dashboard/message-templates", "templates.view"],
  ["/dashboard/static-pages", "pages.view"],
  ["/dashboard/banners", "banners.view"],
  ["/dashboard/settings", "settings.view"],
  // P2b-S4-12: same permission as the backend route (@RequirePermission("orders.view")).
  ["/dashboard/notification-outbox", "orders.view"],
];

/**
 * P2b-S4-12: pages that need no permission on purpose. The backend routes behind them are `@AnyAdmin` and only
 * touch the signed-in person's own data (their notifications inbox, device registration, sessions).
 */
export const SELF_SERVICE_PATHS: ReadonlyArray<string> = ["/dashboard/inbox", "/dashboard/app", "/dashboard/security"];

const requiredPermissionForPath = (path: string): string | undefined =>
  PATH_PERMISSIONS.find(([prefix]) => path === prefix || path.startsWith(`${prefix}/`))?.[1];

/**
 * What the server said about the signed-in session (Phase 4D, SEC-A2). Only "authenticated" with
 * a staff profile can open the dashboard; every other state shows no privileged navigation.
 * - loading: not answered yet
 * - unauthenticated: no token, or the server refused it (401) and it could not be refreshed
 * - forbidden: the server answered 403, or the account is not staff
 * - error: no usable answer (network error, server error, malformed profile)
 */
export type AuthStatus = "loading" | "authenticated" | "unauthenticated" | "forbidden" | "error";

interface RoleContextType {
  /** 'full_admin' only when the server says so; 'none' otherwise (no client-side role). */
  currentRole: UserRole | "none";
  /** Kept for compatibility; it no longer changes what the signed-in person may do. */
  setRole: (role: UserRole) => void;
  roleInfo: RoleInfo;
  hasAccessToPath: (path: string) => boolean;
  firstAccessiblePath: () => string | null;
  currentUser: UserProfile | null;
  role: string;
  roleName: string;
  permissions: string[];
  hasPermission: (permissionKey: string) => boolean;
  isLoadingUser: boolean;
  authStatus: AuthStatus;
  /** Loads the signed-in person from the server; resolves to null when there is none. */
  refreshCurrentUser: () => Promise<UserProfile | null>;
  /** False once the server says the signed-in account is not staff (e.g. a store customer). */
  isStaff: boolean;
}

export function isStaffProfile(user: { role?: unknown } | null | undefined): boolean {
  return typeof user?.role === "string" && user.role.toUpperCase() === "ADMIN";
}

/** A profile the dashboard can use: an object with a string role; permissions, if present, a string array. */
function readProfile(body: unknown): UserProfile | null {
  const raw = body as { data?: unknown; user?: unknown } | null;
  const candidate = (raw && typeof raw === "object" ? (raw.data ?? raw.user ?? raw) : null) as UserProfile | null;
  if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) return null;
  if (typeof candidate.role !== "string" || candidate.role.length === 0) return null;
  if (
    candidate.permissions !== undefined &&
    !(Array.isArray(candidate.permissions) && candidate.permissions.every((p) => typeof p === "string"))
  ) {
    return null;
  }
  if (candidate.roleName !== undefined && candidate.roleName !== null && typeof candidate.roleName !== "string")
    return null;
  return candidate;
}

export { SESSION_CLEARED_EVENT };

const NO_ROLE_INFO: RoleInfo = { key: "support", label: "", description: "", allowedPaths: [] };

const RoleContext = createContext<RoleContextType | undefined>(undefined);

export const RoleProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [authStatus, setAuthStatus] = useState<AuthStatus>(() => (isAuthenticated() ? "loading" : "unauthenticated"));
  // Only the latest request may set the profile: an answer for a previous session (logout and
  // another login meanwhile) is dropped.
  const generation = useRef(0);
  const profileRef = useRef<UserProfile | null>(null);
  // Layout effect: up to date before any child's effect of the same commit (e.g. the route guard
  // ending the session) can fire the session-cleared event.
  useLayoutEffect(() => {
    profileRef.current = currentUser;
  }, [currentUser]);

  const refreshCurrentUser = useCallback(async (): Promise<UserProfile | null> => {
    const mine = ++generation.current;
    if (!isAuthenticated()) {
      setCurrentUser(null);
      setAuthStatus("unauthenticated");
      return null;
    }
    setAuthStatus("loading");
    try {
      const res = await apiClient.get("/api/v1/auth/me");
      if (mine !== generation.current) return null;
      const profile = readProfile(res.data);
      if (!profile) {
        setCurrentUser(null);
        setAuthStatus("error");
        return null;
      }
      setCurrentUser(profile);
      setAuthStatus(isStaffProfile(profile) ? "authenticated" : "forbidden");
      return profile;
    } catch (err) {
      if (mine !== generation.current) return null;
      // Never keep the previous person's profile after a failed check.
      setCurrentUser(null);
      const status = axios.isAxiosError(err) ? err.response?.status : undefined;
      if (status === 401) setAuthStatus("unauthenticated");
      else if (status === 403) setAuthStatus("forbidden");
      else setAuthStatus("error");
      console.warn("تعذر تجديد بيانات المستخدم عبر GET /api/v1/auth/me", status ?? "network");
      return null;
    }
  }, []);

  useEffect(() => {
    void refreshCurrentUser();
    const onCleared = () => {
      generation.current += 1;
      // A non-staff profile grants nothing and is replaced by the next login; keeping it avoids a
      // second redirect racing the "not an admin" one. Any staff profile is dropped at once.
      if (profileRef.current && !isStaffProfile(profileRef.current)) return;
      setCurrentUser(null);
      setAuthStatus("unauthenticated");
    };
    // Another tab signed out or signed in as someone else: follow it.
    const onStorage = (e: Event) => {
      const key = (e as Event & { key?: string | null }).key;
      if (key === null || key === undefined || key === AUTH_TOKEN_STORAGE_KEY) void refreshCurrentUser();
    };
    window.addEventListener(SESSION_CLEARED_EVENT, onCleared);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(SESSION_CLEARED_EVENT, onCleared);
      window.removeEventListener("storage", onStorage);
    };
  }, [refreshCurrentUser]);

  const setRole = useCallback(() => {
    // The role comes from the server only (SEC-A2); a client-side choice changes nothing.
  }, []);

  // Exactly the backend's rule (PermissionsGuard): staff only; full_admin may do everything;
  // anyone else needs the exact key. No wildcard, no client-side role, no "ADMIN means all".
  const isVerifiedStaff = authStatus === "authenticated" && isStaffProfile(currentUser);
  const roleName = isVerifiedStaff && typeof currentUser?.roleName === "string" ? currentUser.roleName : "";
  const permissions = isVerifiedStaff && Array.isArray(currentUser?.permissions) ? currentUser!.permissions! : [];
  const isFullAdmin = roleName === "full_admin";
  const currentRole: UserRole | "none" = isFullAdmin ? "full_admin" : "none";
  const role = typeof currentUser?.role === "string" ? currentUser.role : "";

  const hasPermission = (permissionKey: string): boolean => {
    if (!isVerifiedStaff || !roleName) return false;
    if (!permissionKey) return true;
    return isFullAdmin || permissions.includes(permissionKey);
  };

  const hasAccessToPath = (path: string): boolean => {
    if (!isVerifiedStaff || !roleName) return false;
    const required = requiredPermissionForPath(path);
    return required ? hasPermission(required) : true;
  };

  // False only for a profile the server returned that is not staff (a store customer). An
  // unknown profile is not "staff" either: it gets no permission above and no dashboard.
  const isStaff = currentUser ? isStaffProfile(currentUser) : true;

  const firstAccessiblePath = (): string | null =>
    PATH_PERMISSIONS.map(([path]) => path).find((path) => hasAccessToPath(path)) ?? null;

  return (
    <RoleContext.Provider
      value={{
        currentRole,
        setRole,
        roleInfo: isFullAdmin ? ROLES.full_admin : NO_ROLE_INFO,
        hasAccessToPath,
        firstAccessiblePath,
        currentUser,
        role,
        roleName,
        permissions,
        hasPermission,
        isLoadingUser: authStatus === "loading",
        authStatus,
        refreshCurrentUser,
        isStaff,
      }}
    >
      {children}
    </RoleContext.Provider>
  );
};

export const useRole = (): RoleContextType => {
  const context = useContext(RoleContext);
  if (!context) {
    throw new Error("useRole must be used within a RoleProvider");
  }
  return context;
};
