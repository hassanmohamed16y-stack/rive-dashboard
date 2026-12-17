import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Bell } from "lucide-react";
import { getInbox, markInboxRead, markNotificationRead, type InboxItem } from "../api/pushApi";
import { useInbox } from "../context/InboxContext";
import { isInternalPath } from "../utils/urlUtils";
import { locale } from "../i18n/tr";

interface Props {
  /** the dot used by the orders poller when the inbox count is 0 */
  hasUnreadOrders?: boolean;
}

/**
 * D2: the header bell. Shows the unread count; a tap opens a small panel with the latest notifications (each opens the right page),
 * "mark all as read" and a link to the full inbox. Notification texts hold order numbers and amounts only (the backend draft rule).
 */
export const NotificationBell: React.FC<Props> = ({ hasUnreadOrders }) => {
  const { t } = useTranslation();
  const { unread, refreshInbox, clearUnread } = useInbox();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<InboxItem[]>([]);
  const [state, setState] = useState<"idle" | "loading" | "error">("idle");
  const box = useRef<React.ElementRef<"div">>(null);
  const location = useLocation();

  const load = useCallback(async () => {
    setState("loading");
    try {
      const page = await getInbox({ limit: 6 });
      setItems(Array.isArray(page?.items) ? page.items : []);
      setState("idle");
    } catch {
      setState("error");
    }
  }, []);

  useEffect(() => {
    if (open) void load();
  }, [open, load]);

  // close on route change, outside tap and Escape
  useEffect(() => setOpen(false), [location.pathname]);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: { target: unknown }) => {
      if (box.current && !box.current.contains(e.target as Parameters<typeof box.current.contains>[0])) setOpen(false);
    };
    const onKey = (e: { key: string }) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const markAll = async () => {
    try {
      await markInboxRead();
      clearUnread();
      setItems((prev) => prev.map((i) => ({ ...i, unread: false })));
      void refreshInbox();
    } catch {
      setState("error");
    }
  };

  const markOne = async (id: string) => {
    try {
      await markNotificationRead(id);
      setItems((prev) => prev.map((i) => (i.id === id ? { ...i, unread: false } : i)));
      void refreshInbox();
    } catch {
      setState("error");
    }
  };

  const fmt = (iso: string) =>
    new Date(iso).toLocaleString(locale(), {
      timeZone: "Africa/Cairo",
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });

  return (
    <div className="relative" ref={box}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={`${t("appInbox.bellOpen")}${unread > 0 ? `: ${t("appInbox.unreadCount", { n: unread })}` : ""}`}
        aria-expanded={open}
        aria-haspopup="dialog"
        data-testid="bell-button"
        className="w-9 h-9 rounded-full bg-[#F5EBE1] dark:bg-[#342B23] text-[#5A3E2B] dark:text-[#E8DCD1] flex items-center justify-center relative cursor-pointer hover:bg-[#EFE5DC] transition-colors"
      >
        <Bell className="w-4 h-4" aria-hidden="true" />
        {unread > 0 ? (
          <span
            data-testid="bell-count"
            className="min-w-4 h-4 px-1 rounded-full bg-[#A94438] text-white text-[10px] leading-4 text-center absolute -top-1 -right-1"
          >
            {unread > 99 ? "99+" : unread}
          </span>
        ) : (
          hasUnreadOrders && <span className="w-2 h-2 rounded-full bg-[#A94438] absolute top-2 right-2 animate-pulse" />
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={t("appInbox.bellPanel")}
          data-testid="bell-panel"
          className="absolute end-0 mt-2 w-[min(92vw,22rem)] z-50 rounded-2xl border border-[#EFE5DC] dark:border-slate-700 bg-[#FFFBF7] dark:bg-[#27201B] shadow-[0_12px_40px_rgba(90,62,43,0.18)] p-3"
        >
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#EFE5DC] dark:border-slate-700">
            <span className="text-xs font-bold text-[#5A3E2B] dark:text-[#F3EDE7]">{t("appInbox.bellPanel")}</span>
            <button
              type="button"
              onClick={() => void markAll()}
              disabled={unread === 0 && !items.some((i) => i.unread)}
              data-testid="bell-mark-all"
              className="text-[11px] font-bold text-[#8A6A4A] min-h-[36px] px-2 disabled:opacity-40"
            >
              {t("appInbox.markAll")}
            </button>
          </div>
          <div className="max-h-[60vh] overflow-y-auto py-2" aria-live="polite">
            {state === "loading" && items.length === 0 && <p className="text-xs text-[#786556] p-2">…</p>}
            {state === "error" && (
              <p role="alert" className="text-xs text-[#A94438] p-2">
                {t("appInbox.loadFailed")}{" "}
                <button type="button" className="underline font-bold" onClick={() => void load()}>
                  ↻
                </button>
              </p>
            )}
            {state === "idle" && items.length === 0 && (
              <p className="text-xs text-[#786556] p-2">{t("appInbox.empty")}</p>
            )}
            <ul className="space-y-1.5">
              {items.map((item) => {
                const inner = (
                  <div
                    className={`rounded-xl px-3 py-2 border ${item.unread ? "border-[#C9A27E]/60 bg-[#C9A27E]/10" : "border-transparent"}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-bold text-[#5A3E2B] dark:text-[#F3EDE7] [overflow-wrap:anywhere]">
                        {item.title}
                      </p>
                      <time className="text-[10px] text-[#786556] shrink-0" dateTime={item.createdAt}>
                        {fmt(item.createdAt)}
                      </time>
                    </div>
                    {item.body ? (
                      <p className="text-[11px] text-[#786556] mt-0.5 line-clamp-2 [overflow-wrap:anywhere]">
                        {item.body}
                      </p>
                    ) : null}
                  </div>
                );
                return (
                  <li key={item.id} data-testid="bell-item">
                    {isInternalPath(item.url) ? (
                      <Link
                        to={item.url}
                        className="block focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A27E] rounded-xl"
                      >
                        {inner}
                      </Link>
                    ) : (
                      inner
                    )}
                    {item.unread && (
                      <button
                        type="button"
                        onClick={() => void markOne(item.id)}
                        data-testid="bell-mark-one"
                        aria-label={`${t("appInbox.markOne")}: ${item.title}`}
                        className="text-[11px] font-bold text-[#8A6A4A] min-h-[36px] px-3"
                      >
                        {t("appInbox.markOne")}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
          <Link
            to="/dashboard/inbox"
            className="block text-center text-xs font-bold text-[#8A6A4A] pt-2 border-t border-[#EFE5DC] dark:border-slate-700 min-h-[40px] leading-[40px]"
          >
            {t("appInbox.seeAll")}
          </Link>
        </div>
      )}
    </div>
  );
};

export default NotificationBell;
