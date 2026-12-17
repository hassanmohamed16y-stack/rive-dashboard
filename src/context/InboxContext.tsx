import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { getInbox } from "../api/pushApi";
import { isAuthenticated } from "../utils/auth";
import { onServiceWorkerMessage } from "../pwa/serviceWorker";
import { useVisiblePolling } from "../hooks/useVisiblePolling";

type InboxContextType = { unread: number; refreshInbox: () => Promise<boolean | void>; clearUnread: () => void };

const InboxContext = createContext<InboxContextType | undefined>(undefined);
const POLL_MS = 60_000;

/** Unread notifications count for the header bell (polled, and refreshed on every push). */
export const InboxProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [unread, setUnread] = useState(0);

  // Resolves false when the request failed (the poller then backs off); the bell just stays as it was.
  const refreshInbox = useCallback(async (): Promise<boolean> => {
    if (!isAuthenticated()) return true;
    try {
      const page = await getInbox({ limit: 1 });
      setUnread(page.unread);
      return true;
    } catch {
      return false;
    }
  }, []);

  const clearUnread = useCallback(() => setUnread(0), []);

  // D2: polled only while the tab is visible, with backoff after failures; a push refreshes it at once.
  useVisiblePolling(refreshInbox, POLL_MS);
  useEffect(() => {
    return onServiceWorkerMessage((m) => {
      if (m.type === "rive-push") void refreshInbox();
    });
  }, [refreshInbox]);

  return <InboxContext.Provider value={{ unread, refreshInbox, clearUnread }}>{children}</InboxContext.Provider>;
};

export const useInbox = (): InboxContextType => {
  const ctx = useContext(InboxContext);
  if (!ctx) return { unread: 0, refreshInbox: async () => undefined, clearUnread: () => undefined };
  return ctx;
};
