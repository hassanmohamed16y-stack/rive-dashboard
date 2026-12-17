import apiClient from "../api/apiClient";
import { isAuthenticated, clearSession } from "./auth";
import { unsubscribeThisDevice } from "../pwa/push";

/**
 * Full sign-out: ends the session on the server (the refresh token is revoked and the cookies are cleared),
 * stops order notifications on this device, then wipes everything stored for the session. Never throws: a dead
 * network must not keep the person signed in on this device.
 *
 * The request goes through apiClient on purpose: it adds the CSRF header, and fetches the value first when this page
 * was reloaded (the value lives in memory only). Without it the server would refuse the logout and keep the session.
 */
export async function signOut(): Promise<void> {
  const tasks: Promise<unknown>[] = [unsubscribeThisDevice().catch(() => undefined)];
  if (isAuthenticated()) {
    tasks.push(apiClient.post("/api/v1/auth/session/logout", {}, { timeout: 5000 }).catch(() => undefined));
  }
  await Promise.all(tasks);
  clearSession();
}
