/**
 * "Enforce 2FA" (server side): an admin who has not set up two-factor authentication gets HTTP 403
 * "Two-factor authentication setup is required" from every admin route except the 2FA setup routes.
 * The backend does this; the dashboard only has to say so clearly and point to the setup screen.
 * Nothing here relaxes the server's rule or hides the 403.
 */
export const TWO_FACTOR_SETUP_REQUIRED_EVENT = "rive:2fa-setup-required";
/** Fired when the admin finishes setting up 2FA, so the notice goes away without a reload. */
export const TWO_FACTOR_ENABLED_EVENT = "rive:2fa-enabled";

/** Where the 2FA setup card lives. */
export const TWO_FACTOR_SETUP_PATH = "/dashboard/settings";

const SETUP_REQUIRED_MESSAGE = /two-factor authentication setup is required/i;

/** True for the server's 403 that asks the admin to set up 2FA (status AND message must match). */
export function isTwoFactorSetupRequiredResponse(status: number | undefined, data: unknown): boolean {
  if (status !== 403 || typeof data !== "object" || data === null) return false;
  const message = (data as { message?: unknown }).message;
  const text = Array.isArray(message) ? message.join(" ") : message;
  return typeof text === "string" && SETUP_REQUIRED_MESSAGE.test(text);
}

export function announceTwoFactorSetupRequired(): void {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(TWO_FACTOR_SETUP_REQUIRED_EVENT));
}

export function announceTwoFactorEnabled(): void {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(TWO_FACTOR_ENABLED_EVENT));
}
