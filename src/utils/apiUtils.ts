import axios from "axios";
import { tr } from "../i18n/tr";

/**
 * Checks if a string contains NestJS validation keywords or patterns.
 */
function isValidationMessage(msg: string): boolean {
  const lower = msg.toLowerCase();
  return (
    lower.includes("should not exist") ||
    lower.includes("should be") ||
    lower.includes("must be") ||
    lower.includes("must not") ||
    lower.startsWith("property ")
  );
}

/**
 * Checks if the request URL corresponds to user / auth / customer creation endpoints.
 */
function isUserCreationEndpoint(url?: string): boolean {
  if (!url) return false;
  const lowerUrl = url.toLowerCase();
  return (
    lowerUrl.includes("/users") ||
    lowerUrl.includes("/register") ||
    lowerUrl.includes("/customers") ||
    lowerUrl.includes("/auth/register") ||
    lowerUrl.includes("/auth/signup")
  );
}

/**
 * Checks if a message clearly means a duplicate email/user account.
 */
function isDuplicateEmailMessage(msg: string): boolean {
  if (isValidationMessage(msg)) return false;
  const lower = msg.toLowerCase();
  return (
    lower.includes("email already exists") ||
    lower.includes("email already in use") ||
    lower.includes("email is already taken") ||
    lower.includes("user already exists") ||
    lower.includes("email address already exists") ||
    lower.includes("email has already been taken") ||
    (lower.includes("email") && (lower.includes("already") || lower.includes("exist") || lower.includes("taken")))
  );
}

/**
 * Extracts a clear, user-friendly error message from API / Axios errors or standard Errors.
 */
export const getApiErrorMessage = (err: unknown, fallbackMessage: string = tr("auto.af702b5e")): string => {
  if (axios.isAxiosError(err)) {
    const status = err.response?.status;
    const data = err.response?.data;
    const url = err.config?.url || err.response?.config?.url;

    // Rate limit: the server's text is technical, show a plain message instead
    if (status === 429) {
      return tr("common.tooManyRequests");
    }

    // Server down or restarting (the proxy answers with an empty or HTML body)
    if (status === 502 || status === 503 || status === 504) {
      const msg = data && typeof data === "object" ? (data as { message?: unknown }).message : undefined;
      if (typeof msg !== "string" || !msg.trim()) return tr("common.serverDown");
    }

    // 1. Try to extract specific error message from response body
    if (data) {
      if (Array.isArray(data.message) && data.message.length > 0) {
        const firstMsg = typeof data.message[0] === "string" ? data.message[0].trim() : JSON.stringify(data.message[0]);
        if (firstMsg) {
          if (isDuplicateEmailMessage(firstMsg)) {
            return tr("auto.037f5e19");
          }
          return firstMsg.startsWith("بيانات غير صالحة:") || firstMsg.startsWith("Invalid data:")
            ? firstMsg
            : tr("auto.40466236", { v0: firstMsg });
        }
      }

      if (typeof data.message === "string" && data.message.trim()) {
        return translateOrReturnMessage(data.message.trim(), status, url);
      }
      if (typeof data.error === "string" && data.error.trim()) {
        return translateOrReturnMessage(data.error.trim(), status, url);
      }
      if (typeof data.detail === "string" && data.detail.trim()) {
        return translateOrReturnMessage(data.detail.trim(), status, url);
      }
      if (typeof data.msg === "string" && data.msg.trim()) {
        return translateOrReturnMessage(data.msg.trim(), status, url);
      }
    }

    // 2. Status code based fallback if no specific body text was provided
    if (status === 409) {
      if (isUserCreationEndpoint(url)) {
        return tr("auto.037f5e19");
      }
      return tr("auto.e4eb6cb8");
    }
    if (status === 403) {
      return tr("auto.093e1ad9");
    }
    if (status === 401) {
      return tr("auto.6b74a01a");
    }
    if (status === 400 || status === 422) {
      return tr("auto.a5addd9e");
    }
    if (status === 500) {
      return tr("auto.546e078b");
    }

    // Network error (no response received from server)
    if (!err.response) {
      return tr("auto.b508db9c");
    }
  }

  if (err instanceof Error && err.message) {
    return translateOrReturnMessage(err.message, undefined, undefined);
  }

  return fallbackMessage;
};

/**
 * Known English messages from the API, mapped to keys under `serverErrors`.
 * More specific patterns come first.
 */
const SERVER_MESSAGES: Array<[RegExp, string]> = [
  [/^invalid credentials$/i, "invalidCredentials"],
  [/current password is incorrect/i, "currentPasswordWrong"],
  [/^invalid or expired two-factor token$/i, "twoFactorExpired"],
  [/^invalid two-factor code$/i, "invalidTwoFactor"],
  [/staff accounts cannot be blocked or deleted/i, "staffCannotBeBlocked"],
  [/cannot modify their own role/i, "ownRole"],
  [/order cannot be cancelled/i, "orderCannotBeCancelled"],
  [/coupon has expired/i, "couponExpired"],
  [/coupon usage limit reached/i, "couponLimit"],
  [/coupon is invalid or inactive/i, "couponInvalid"],
  [/excel file is required/i, "excelRequired"],
  [/invalid or corrupted excel file/i, "excelInvalid"],
  [/excel file contains no worksheets/i, "excelEmpty"],
  [/endsat must be after startsat/i, "endBeforeStart"],
  [/insufficient stock/i, "insufficientStock"],
  [/^invalid (start|end)date/i, "invalidDate"],
  [/has already been processed/i, "deletionProcessed"],
  [/\bnot found$/i, "notFound"],
  [/already exists$/i, "alreadyExists"],
];

/**
 * Translates common English error strings from backend to Arabic when appropriate.
 */
export function translateOrReturnMessage(msg: string, status?: number, url?: string): string {
  if (isDuplicateEmailMessage(msg) || (status === 409 && isUserCreationEndpoint(url))) {
    return tr("auto.037f5e19");
  }

  const known = SERVER_MESSAGES.find(([pattern]) => pattern.test(msg));
  if (known) {
    return tr(`serverErrors.${known[1]}`);
  }

  if (isValidationMessage(msg)) {
    return msg.startsWith("بيانات غير صالحة:") || msg.startsWith("Invalid data:")
      ? msg
      : tr("auto.40466236", { v0: msg });
  }

  const lower = msg.toLowerCase();

  if (lower.startsWith("cannot transition order")) {
    return tr("auto.9385374a");
  }

  if (lower.includes("forbidden") || lower.includes("permission")) {
    return tr("auto.093e1ad9");
  }

  if (lower.includes("unauthorized")) {
    return tr("auto.6b74a01a");
  }

  return msg;
}
