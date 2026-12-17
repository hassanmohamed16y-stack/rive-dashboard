import { announceTwoFactorEnabled } from "../utils/twoFactorRequired";
import apiClient from "./apiClient";
import { getApiErrorMessage } from "../utils/apiUtils";
import { tr } from "../i18n/tr";

const NOT_CONFIGURED_MSG = "Two-factor authentication is not configured";

const twoFactorError = (err: unknown, fallback: string): Error => {
  const msg = getApiErrorMessage(err, fallback);
  if (msg === NOT_CONFIGURED_MSG) return new Error(tr("auto.42a3e2a8"));
  return new Error(msg);
};

export interface TwoFactorVerifyResponse {
  /** Cookie session: the tokens are in HttpOnly cookies, the body carries the CSRF value instead. */
  authMode?: "cookie";
  csrfToken?: string;
  user?: Record<string, unknown>;
  requires2FA?: boolean;
  message?: string;
}

export interface TwoFactorStatus {
  enabled: boolean;
  recoveryCodesRemaining: number;
  enforced: boolean;
}

export interface TwoFactorSetupResponse {
  secret: string;
  otpauthUri: string;
}

/**
 * GET /api/v1/auth/2fa/status (auth, ADMIN)
 */
export const getTwoFactorStatus = async (): Promise<TwoFactorStatus> => {
  try {
    const response = await apiClient.get("/api/v1/auth/2fa/status");
    const data = response.data?.data || response.data;
    return {
      enabled: Boolean(data?.enabled),
      recoveryCodesRemaining: Number(data?.recoveryCodesRemaining ?? 0),
      enforced: Boolean(data?.enforced),
    };
  } catch (err: unknown) {
    throw twoFactorError(err, tr("auto.9aa2724b"));
  }
};

/**
 * POST /api/v1/auth/2fa/setup (auth, ADMIN) — returns secret + otpauth URI for the QR code.
 * The backend re-checks the current password (P2b-S2-10).
 */
export const setupTwoFactor = async (password: string): Promise<TwoFactorSetupResponse> => {
  try {
    const response = await apiClient.post("/api/v1/auth/2fa/setup", { password });
    return response.data?.data || response.data;
  } catch (err: unknown) {
    throw twoFactorError(err, tr("auto.9aa2724b"));
  }
};

/**
 * POST /api/v1/auth/2fa/enable (auth, ADMIN) — confirms the first code, returns recovery codes.
 * The backend re-checks the current password (P2b-S2-10).
 */
export const enableTwoFactor = async (code: string, password: string): Promise<{ recoveryCodes: string[] }> => {
  try {
    const response = await apiClient.post("/api/v1/auth/2fa/enable", { code, password });
    const data = response.data?.data || response.data;
    announceTwoFactorEnabled();
    return { recoveryCodes: Array.isArray(data?.recoveryCodes) ? data.recoveryCodes : [] };
  } catch (err: unknown) {
    throw twoFactorError(err, tr("auto.9aa2724b"));
  }
};

/**
 * POST /api/v1/auth/2fa/verify (login step 2) — twoFactorToken from login + TOTP/recovery code
 */
export const verifyTwoFactor = async (twoFactorToken: string, code: string): Promise<TwoFactorVerifyResponse> => {
  try {
    const response = await apiClient.post("/api/v1/auth/2fa/verify", { twoFactorToken, code });
    return response.data?.data || response.data;
  } catch (err: unknown) {
    throw twoFactorError(err, tr("auto.28ed4e2b"));
  }
};

/**
 * POST /api/v1/auth/2fa/disable (auth, ADMIN) — needs current password + code
 */
export const disableTwoFactor = async (password: string, code: string): Promise<{ message?: string }> => {
  try {
    const response = await apiClient.post("/api/v1/auth/2fa/disable", { password, code });
    return response.data?.data || response.data;
  } catch (err: unknown) {
    throw twoFactorError(err, tr("auto.b29ccae7"));
  }
};

export default {
  getTwoFactorStatus,
  setupTwoFactor,
  enableTwoFactor,
  verifyTwoFactor,
  disableTwoFactor,
};
