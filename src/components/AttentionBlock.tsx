import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, CheckCircle2, RefreshCw } from "lucide-react";
import { getDashboardAttention, type DashboardAttention } from "../api/statsApi";
import { useVisiblePolling } from "../hooks/useVisiblePolling";
import { isInternalPath } from "../utils/urlUtils";
import { tr, locale } from "../i18n/tr";

const LABELS: Record<string, string> = {
  ordersAwaitingConfirmation: "stats.attention.ordersAwaitingConfirmation",
  transferProofsToReview: "stats.attention.transferProofsToReview",
  returnsOpen: "stats.attention.returnsOpen",
  refundsNeedReview: "stats.attention.refundsNeedReview",
  lowStock: "stats.attention.lowStock",
  failedNotifications: "stats.attention.failedNotifications",
};

const POLL_MS = 60_000;

/**
 * D2: "needs attention now". Real counts from the database (only the groups this role may open), refreshed once a minute while the tab
 * is visible. A failed request is an error with a retry, never "all clear".
 */
export const AttentionBlock: React.FC<{ reloadKey?: number }> = ({ reloadKey = 0 }) => {
  const [data, setData] = useState<DashboardAttention | null>(null);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadedAt, setLoadedAt] = useState(0);

  const load = useCallback(async (): Promise<boolean> => {
    try {
      setData(await getDashboardAttention());
      setLoadedAt(Date.now());
      setFailed(false);
      return true;
    } catch {
      setFailed(true);
      return false;
    } finally {
      setLoading(false);
    }
  }, []);

  useVisiblePolling(load, POLL_MS);
  useEffect(() => {
    if (reloadKey > 0) void load();
  }, [reloadKey, load]);

  const shell = "rounded-[20px] border border-[#EFE5DC]/70 dark:border-slate-800 bg-[#FFFBF7] dark:bg-[#27201B] p-4";

  if (loading && !data) {
    return <div className={`${shell} min-h-[96px] animate-pulse`} data-testid="attention-loading" aria-busy="true" />;
  }
  if (failed && !data) {
    return (
      <div
        role="alert"
        data-testid="attention-error"
        className={`${shell} flex items-center justify-between gap-3 text-[#A94438]`}
      >
        <span className="flex items-center gap-2 text-xs font-semibold">
          <AlertTriangle className="w-5 h-5 shrink-0" aria-hidden="true" />
          {tr("stats.attention.loadFailed")}
        </span>
        <button
          type="button"
          onClick={() => void load()}
          className="btn-primary text-xs inline-flex items-center gap-1.5 min-h-[40px]"
        >
          <RefreshCw className="w-4 h-4" aria-hidden="true" />
          {tr("auto.2e47b5f2")}
        </button>
      </div>
    );
  }

  const rows = (data?.items ?? []).filter((i) => i.count > 0 && isInternalPath(i.url));
  const ago = (iso?: string | null) => {
    if (!iso) return null;
    const h = Math.max(0, Math.floor((loadedAt - new Date(iso).getTime()) / 3_600_000));
    return h < 1
      ? tr("stats.attention.lessThanHour")
      : tr("stats.attention.hoursAgo", { n: new Intl.NumberFormat(locale()).format(h) });
  };

  return (
    <section className={shell} data-testid="attention-block" aria-labelledby="attention-title">
      <h2 id="attention-title" className="font-heading text-sm font-bold text-[#5A3E2B] dark:text-[#F3EDE7] mb-3">
        {tr("stats.attention.title")}
      </h2>
      {failed ? (
        <p role="alert" data-testid="attention-stale" className="text-[11px] text-[#A94438] mb-2">
          {tr("stats.attention.stale")}
        </p>
      ) : null}
      {rows.length === 0 ? (
        <p data-testid="attention-clear" className="flex items-center gap-2 text-xs text-[#5E8C6A] font-semibold">
          <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
          {tr("stats.attention.allClear")}
        </p>
      ) : (
        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {rows.map((i) => (
            <li key={i.key}>
              <Link
                to={i.url}
                data-testid={`attention-${i.key}`}
                className="flex items-center justify-between gap-3 min-h-[48px] rounded-2xl bg-[#FFF8F2] dark:bg-[#241E19] border border-[#EFE5DC] dark:border-slate-800 px-3 py-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A27E]"
              >
                <span className="text-xs font-semibold text-[#5A3E2B] dark:text-[#F3EDE7]">
                  {tr(LABELS[i.key] ?? "stats.attention.other")}
                  {i.key === "ordersAwaitingConfirmation" && ago(i.oldestAt) ? (
                    <span className="block text-[10px] font-normal text-[#786556]">
                      {tr("stats.attention.oldest", { when: ago(i.oldestAt) })}
                    </span>
                  ) : null}
                </span>
                <span className="min-w-7 text-center rounded-full bg-[#A94438] text-white text-xs font-bold px-2 py-0.5">
                  {new Intl.NumberFormat(locale()).format(i.count)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};

export default AttentionBlock;
