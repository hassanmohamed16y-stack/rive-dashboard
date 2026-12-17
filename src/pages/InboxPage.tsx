import React, { useCallback, useEffect, useState } from "react";
import { isInternalPath } from "../utils/urlUtils";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { AlertTriangle, Bell, Info, OctagonAlert } from "lucide-react";
import { getInbox, markInboxRead, type InboxItem } from "../api/pushApi";
import { useInbox } from "../context/InboxContext";
import { locale } from "../i18n/tr";

const levelStyle: Record<InboxItem["level"], { icon: React.ElementType; cls: string }> = {
  critical: { icon: OctagonAlert, cls: "text-burgundy bg-burgundy/10" },
  warning: { icon: AlertTriangle, cls: "text-amber-gold bg-amber-gold/10" },
  info: { icon: Info, cls: "text-sage bg-sage/10" },
};

/** Every admin notification the user may see, newest first. Opening the page marks them read. */
export const InboxPage: React.FC = () => {
  const { t } = useTranslation();
  const { clearUnread } = useInbox();
  const [items, setItems] = useState<InboxItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [hasMore, setHasMore] = useState(false);

  const PAGE = 30;

  const load = useCallback(
    async (before?: string) => {
      setLoading(true);
      setError(false);
      try {
        const page = await getInbox({ limit: PAGE, before });
        // An unexpected answer must not blank the page.
        const got = Array.isArray(page?.items) ? page.items : [];
        setItems((prev) => (before ? [...prev, ...got] : got));
        setHasMore(got.length === PAGE);
        if (!before) {
          await markInboxRead().catch(() => undefined);
          clearUnread();
        }
      } catch {
        setError(true);
      } finally {
        setLoading(false);
      }
    },
    [clearUnread],
  );

  useEffect(() => {
    void load();
  }, [load]);

  const fmt = (iso: string) =>
    new Date(iso).toLocaleString(locale(), {
      timeZone: "Africa/Cairo",
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });

  return (
    <div className="space-y-6 pb-10">
      <div className="bg-surface dark:bg-slate-900 p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs">
        <h1 className="font-heading text-2xl font-bold text-charcoal dark:text-white flex items-center gap-2">
          <Bell className="w-6 h-6 text-gold" /> {t("appInbox.title")}
        </h1>
        <p className="text-xs text-warm-gray dark:text-slate-400 mt-1">{t("appInbox.subtitle")}</p>
      </div>

      {error && <p className="text-sm text-burgundy">{t("appInbox.loadFailed")}</p>}
      {!loading && !error && items.length === 0 && (
        <p className="text-sm text-warm-gray dark:text-slate-400">{t("appInbox.empty")}</p>
      )}

      <ul className="space-y-3">
        {items.map((item) => {
          const style = levelStyle[item.level] ?? levelStyle.info;
          const Icon = style.icon;
          const content = (
            <div
              className={`flex gap-3 p-4 rounded-2xl border ${
                item.unread
                  ? "border-gold/60 bg-gold-light/40 dark:bg-slate-800"
                  : "border-slate-200/80 dark:border-slate-800 bg-surface dark:bg-slate-900"
              }`}
            >
              <span className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${style.cls}`}>
                <Icon className="w-5 h-5" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <p className="min-w-0 text-sm font-bold text-charcoal dark:text-white [overflow-wrap:anywhere]">
                    {item.title}
                  </p>
                  <time className="text-[11px] text-warm-gray shrink-0" dateTime={item.createdAt}>
                    {fmt(item.createdAt)}
                  </time>
                </div>
                {item.body && (
                  <p className="text-xs text-warm-gray dark:text-slate-400 whitespace-pre-line mt-1 [overflow-wrap:anywhere]">
                    {item.body}
                  </p>
                )}
              </div>
            </div>
          );
          return (
            <li key={item.id} data-testid="inbox-item">
              {isInternalPath(item.url) ? <Link to={item.url}>{content}</Link> : content}
            </li>
          );
        })}
      </ul>

      {hasMore && (
        <button
          type="button"
          className="btn-secondary text-xs"
          disabled={loading}
          onClick={() => void load(items[items.length - 1]?.createdAt)}
        >
          {t("appInbox.more")}
        </button>
      )}
    </div>
  );
};

export default InboxPage;
