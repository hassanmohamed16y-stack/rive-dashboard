/**
 * Service worker registration + messages from it (notification clicks, pushes).
 * Registered only in production builds so local development stays simple.
 */
import { logSafe } from "../utils/logSafe";

export const isServiceWorkerSupported = (): boolean => typeof window !== "undefined" && "serviceWorker" in navigator;

export function registerServiceWorker(): void {
  if (!isServiceWorkerSupported() || !import.meta.env.PROD) return;
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch((error) => {
      console.warn("تعذر تسجيل service worker:", logSafe(error));
    });
  });
}

export async function getRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (!isServiceWorkerSupported()) return null;
  try {
    const existing = await navigator.serviceWorker.getRegistration("/");
    if (existing) return existing;
    return await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  } catch {
    return null;
  }
}

type SwMessage = { type?: string; url?: string; payload?: unknown };

/** Listens to messages the service worker posts to open pages. Returns an unsubscribe function. */
export function onServiceWorkerMessage(handler: (message: SwMessage) => void): () => void {
  if (!isServiceWorkerSupported()) return () => undefined;
  const listener = (event: MessageEvent) => handler((event.data ?? {}) as SwMessage);
  navigator.serviceWorker.addEventListener("message", listener);
  return () => navigator.serviceWorker.removeEventListener("message", listener);
}

/** Number on the installed app's icon (where the platform supports it). */
export function setAppBadge(count: number): void {
  try {
    const nav = navigator as Navigator & {
      setAppBadge?: (n?: number) => Promise<void>;
      clearAppBadge?: () => Promise<void>;
    };
    if (count > 0) void nav.setAppBadge?.(count)?.catch?.(() => undefined);
    else void nav.clearAppBadge?.()?.catch?.(() => undefined);
  } catch {
    /* badges are optional */
  }
}
