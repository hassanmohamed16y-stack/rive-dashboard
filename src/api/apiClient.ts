import { announceTwoFactorSetupRequired, isTwoFactorSetupRequiredResponse } from "../utils/twoFactorRequired";
import axios from "axios";
import type { InternalAxiosRequestConfig, AxiosError } from "axios";
import { getCsrfToken, setCsrfToken, markSignedIn, isAuthenticated, clearSession } from "../utils/auth";

/**
 * عميل Axios الموحد لطلبات API
 *
 * Cookie session: the browser sends the HttpOnly cookies by itself (withCredentials); this client never sees a token. Every change
 * (POST/PUT/PATCH/DELETE) also carries X-CSRF-Token, the value the API gave at login / refresh.
 */

const BASE_URL = import.meta.env.VITE_API_URL || "";
const SESSION_HEADERS = { "X-Auth-Mode": "cookie" } as const;
const UNSAFE = new Set(["post", "put", "patch", "delete"]);

export const apiClient = axios.create({
  baseURL: BASE_URL,
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
    ...SESSION_HEADERS,
  },
});

/** The CSRF value of the current session, asked from the API when this page was reloaded (it is kept in memory only). */
async function ensureCsrfToken(): Promise<string | null> {
  const known = getCsrfToken();
  if (known) return known;
  try {
    const res = await axios.get(`${BASE_URL}/api/v1/auth/session/csrf`, {
      withCredentials: true,
      headers: SESSION_HEADERS,
    });
    const value = (res.data?.data || res.data)?.csrfToken;
    if (typeof value === "string" && value) {
      setCsrfToken(value);
      return value;
    }
  } catch {
    // no session: the request below will be refused by the server and handled as a 401
  }
  return null;
}

/** Forgets a CSRF value the server no longer accepts (another tab renewed the session) and asks for the current one. */
async function refreshCsrfToken(): Promise<string | null> {
  setCsrfToken(null);
  return ensureCsrfToken();
}

// إرفاق قيمة CSRF مع كل طلب تغيير
apiClient.interceptors.request.use(
  async (config) => {
    if (UNSAFE.has(String(config.method ?? "get").toLowerCase()) && isAuthenticated()) {
      const csrf = await ensureCsrfToken();
      if (csrf) config.headers["X-CSRF-Token"] = csrf;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  },
);

interface CustomAxiosRequestConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
  _csrfRetry?: boolean;
}

let refreshing: Promise<void> | null = null;

/** One refresh at a time for all requests of this tab; the cookies are shared with the other tabs, so a refresh done there counts too. */
function refreshSession(): Promise<void> {
  if (!refreshing) {
    refreshing = (async () => {
      const csrf = await ensureCsrfToken();
      const res = await axios.post(
        `${BASE_URL}/api/v1/auth/session/refresh`,
        {},
        { withCredentials: true, headers: { ...SESSION_HEADERS, ...(csrf ? { "X-CSRF-Token": csrf } : {}) } },
      );
      const data = res.data?.data || res.data;
      if (typeof data?.csrfToken !== "string") throw new Error("No session");
      markSignedIn(data.csrfToken);
    })().finally(() => {
      refreshing = null;
    });
  }
  return refreshing;
}

const toLogin = () => {
  clearSession();
  if (window.location.pathname !== "/login") {
    window.location.href = "/login";
  }
};

// معالجة خطأ انتهاء صلاحية الجلسة (401) وإعادة التحديث التلقائي للجلسة
apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as CustomAxiosRequestConfig;

    // The server asks this admin to set up 2FA: tell the dashboard (it shows a notice with the
    // way to the setup screen). The error is still passed on to the caller unchanged.
    if (isTwoFactorSetupRequiredResponse(error.response?.status, error.response?.data)) {
      announceTwoFactorSetupRequired();
    }

    // Another tab renewed the session and the CSRF value changed: fetch the current one and try once more.
    if (
      error.response?.status === 403 &&
      originalRequest &&
      !originalRequest._csrfRetry &&
      JSON.stringify(error.response.data ?? "").includes("CSRF_TOKEN")
    ) {
      originalRequest._csrfRetry = true;
      const csrf = await refreshCsrfToken();
      if (csrf) {
        originalRequest.headers["X-CSRF-Token"] = csrf;
        return apiClient(originalRequest);
      }
    }

    if (error.response && error.response.status === 401 && originalRequest) {
      const isAuthUrl =
        originalRequest.url?.includes("/api/v1/auth/session/") ||
        originalRequest.url?.includes("/api/v1/auth/login") ||
        originalRequest.url?.includes("/api/v1/auth/2fa/verify");

      // No session in this browser (the login page, a signed-out tab): there is nothing to renew, so no refresh / CSRF calls
      // (the refresh route allows only 10 a minute and a polling widget would burn them).
      if (originalRequest._retry || isAuthUrl || !isAuthenticated()) {
        toLogin();
        return Promise.reject(error);
      }
      originalRequest._retry = true;

      try {
        await refreshSession();
        const csrf = getCsrfToken();
        if (csrf) originalRequest.headers["X-CSRF-Token"] = csrf;
        return apiClient(originalRequest);
      } catch (refreshErr) {
        // Another tab may have just rotated the refresh cookie (one use per token): the cookies are shared, so
        // the original request is worth one more try with whatever the browser holds now.
        if (axios.isAxiosError(refreshErr) && refreshErr.response?.status === 401) {
          try {
            const csrf = await refreshCsrfToken();
            if (csrf) originalRequest.headers["X-CSRF-Token"] = csrf;
            return await apiClient(originalRequest);
          } catch {
            // really signed out
          }
        }
        toLogin();
        return Promise.reject(refreshErr);
      }
    }

    return Promise.reject(error);
  },
);

/**
 * الحصول على مسار Endpoint تسجيل الدخول
 */
export const getLoginEndpoint = (): string => {
  return import.meta.env.VITE_LOGIN_ENDPOINT || "/api/v1/auth/login";
};

export default apiClient;
