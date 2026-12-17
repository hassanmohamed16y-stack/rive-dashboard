/**
 * جلسة لوحة التحكم (Cookie session)
 *
 * The access and refresh tokens live in HttpOnly cookies set by the API: no script on this page (an XSS) can read them, and nothing
 * secret is kept in localStorage any more. What is kept here is only:
 *  - a flag that says "this browser has a session" (so the UI knows whether to show the login page; the API still decides),
 *  - the CSRF value, in memory only, sent back in the X-CSRF-Token header on every change (see apiClient.ts).
 */

/** Storage key of the "signed in" flag (other tabs watch it to follow a sign-out / sign-in). */
export const AUTH_TOKEN_STORAGE_KEY = "rive_admin_signed_in";
/** Fired by clearSession(): the session ended in this tab (logout, refused session). */
export const SESSION_CLEARED_EVENT = "rive:session-cleared";
/** Keys of the old localStorage tokens: removed on sight, so an upgrade leaves nothing readable behind. */
const LEGACY_TOKEN_KEYS = ["rive_admin_token", "rive_admin_refresh_token"];

let csrfToken: string | null = null;

/** Removes tokens that an older build kept in localStorage. Safe to call any time. */
export const purgeLegacyTokens = (): void => {
  for (const key of LEGACY_TOKEN_KEYS) {
    try {
      localStorage.removeItem(key);
    } catch {
      // storage can be blocked
    }
  }
};
purgeLegacyTokens();

export const getCsrfToken = (): string | null => csrfToken;
export const setCsrfToken = (value: string | null): void => {
  csrfToken = value;
};

/** The API accepted the login: remember that this browser has a session (the cookies themselves are invisible to scripts). */
export const markSignedIn = (csrf?: string | null): void => {
  if (csrf) csrfToken = csrf;
  try {
    localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, "1");
  } catch {
    // storage can be blocked; the cookie session still works for this tab
  }
};

/** Drops the flag and the CSRF value (the server clears the cookies on logout). */
export const removeToken = (): void => {
  csrfToken = null;
  try {
    localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
  } catch {
    // ignore
  }
  purgeLegacyTokens();
};

/**
 * مسح كل بيانات الجلسة
 */
// Keys tied to the signed-in person. Device preferences (theme, font size,
// app lock, onboarding) are kept so the next login looks the same.
const SESSION_KEYS = [
  "rive_admin_active_role_v1",
  "rive_admin_hidden_at",
  "rive_admin_last_seen_order_id",
  "rive_admin_last_seen_order_timestamp",
];

export const clearSession = (): void => {
  removeToken();
  for (const key of SESSION_KEYS) {
    try {
      localStorage.removeItem(key);
    } catch {
      // storage can be blocked; nothing else to clear
    }
  }
  try {
    sessionStorage.clear();
  } catch {
    // ignore
  }
  // The signed-in profile and its permissions must not outlive the session (account switch).
  try {
    window.dispatchEvent(new Event(SESSION_CLEARED_EVENT));
  } catch {
    // no window (tests / workers)
  }
};

/**
 * التحقق من تسجيل الدخول
 */
export const isAuthenticated = (): boolean => {
  try {
    return localStorage.getItem(AUTH_TOKEN_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
};
