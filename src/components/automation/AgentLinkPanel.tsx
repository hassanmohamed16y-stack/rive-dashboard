import React, { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { Bot, RefreshCw, RotateCcw } from "lucide-react";
import { useToast } from "../Toast";
import {
  getAgentEvents,
  getAgentLinkStats,
  resendAgentEvent,
  type AgentEventRow,
  type AgentEventStatus,
  type AgentLinkStats,
} from "../../api/agentEventsApi";
import { getApiErrorMessage } from "../../utils/apiUtils";
import { tr, locale } from "../../i18n/tr";

const STATUSES: AgentEventStatus[] = ["pending", "sending", "delivered", "failed"];

const statusClass: Record<string, string> = {
  pending: "bg-gold/15 text-gold",
  sending: "bg-sky-500/15 text-sky-600 dark:text-sky-400",
  delivered: "bg-sage/15 text-sage",
  failed: "bg-burgundy/15 text-burgundy dark:text-red-400",
};

const t = (key: string) => tr(`agentLink.${key}`);

/** Status of the backend → AI agent link: counts, recent events, resend failed ones. */
export const AgentLinkPanel: React.FC = () => {
  const { showSuccess, showError } = useToast();
  const [stats, setStats] = useState<AgentLinkStats | null>(null);
  const [events, setEvents] = useState<AgentEventRow[]>([]);
  const [filter, setFilter] = useState<AgentEventStatus | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resending, setResending] = useState<Record<string, boolean>>({});

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [s, page] = await Promise.all([getAgentLinkStats(), getAgentEvents({ status: filter, limit: 20 })]);
      setStats(s);
      setEvents(page.data);
      setUnavailable(false);
    } catch (err: unknown) {
      if (axios.isAxiosError(err) && err.response?.status === 404) {
        setUnavailable(true);
      } else {
        setError(getApiErrorMessage(err, t("loadError")));
      }
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    load();
  }, [load]);

  const onResend = async (id: string) => {
    setResending((r) => ({ ...r, [id]: true }));
    try {
      await resendAgentEvent(id);
      showSuccess(t("resent"));
      await load();
    } catch (err: unknown) {
      showError(getApiErrorMessage(err, t("loadError")));
    } finally {
      setResending((r) => ({ ...r, [id]: false }));
    }
  };

  if (unavailable) {
    return (
      <div className="bg-surface dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 text-xs text-warm-gray dark:text-slate-400 flex items-center gap-2">
        <Bot className="w-5 h-5" />
        {t("unavailable")}
      </div>
    );
  }

  return (
    <section
      aria-label={t("title")}
      className="bg-surface dark:bg-slate-900 rounded-2xl shadow-xs border border-slate-200/80 dark:border-slate-800 p-6 space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-heading font-bold text-lg text-charcoal dark:text-white flex items-center gap-2">
            <Bot className="w-5 h-5 text-gold" />
            {t("title")}
          </h2>
          <p className="text-xs text-warm-gray dark:text-slate-400 mt-1">{t("subtitle")}</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {stats && (
            <span
              data-testid="agent-sending-badge"
              className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                stats.sending_enabled ? "bg-sage/15 text-sage" : "bg-slate-500/15 text-warm-gray"
              }`}
            >
              {stats.sending_enabled ? t("sendingOn") : t("sendingOff")}
            </span>
          )}
          {stats?.test_mode && (
            <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-gold/15 text-gold">{t("testMode")}</span>
          )}
          <button
            onClick={load}
            disabled={loading}
            className="btn-secondary text-xs flex items-center gap-1"
            aria-label={t("refresh")}
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {stats && !stats.sending_enabled && (
        <p className="text-xs text-warm-gray dark:text-slate-400">{t("sendingOffHint")}</p>
      )}

      {error && (
        <div className="p-3 bg-red-500/15 border border-red-500/40 rounded-xl text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {STATUSES.map((s) => (
            <button
              key={s}
              onClick={() => setFilter((f) => (f === s ? undefined : s))}
              className={`p-3 rounded-xl border text-start transition-colors ${
                filter === s
                  ? "border-gold bg-gold/5"
                  : "border-slate-200 dark:border-slate-700 bg-ivory dark:bg-slate-800/60"
              }`}
            >
              <p className="text-xs text-warm-gray dark:text-slate-400">{t(s)}</p>
              <p
                className="text-xl font-bold font-heading text-charcoal dark:text-white"
                data-testid={`agent-count-${s}`}
              >
                {stats.counts?.[s] ?? 0}
              </p>
            </button>
          ))}
        </div>
      )}

      <div>
        <h3 className="text-sm font-semibold text-charcoal dark:text-white mb-2">
          {t("recent")}
          {filter ? ` · ${t(filter)}` : ""}
        </h3>
        {events.length === 0 && !loading ? (
          <p className="text-xs text-warm-gray py-4 text-center">{t("empty")}</p>
        ) : (
          <div className="overflow-x-auto" tabIndex={0}>
            <table className="w-full text-xs">
              <thead>
                <tr className="text-warm-gray dark:text-slate-400 text-start">
                  <th className="py-2 text-start font-medium">{t("type")}</th>
                  <th className="py-2 text-start font-medium">{t("status")}</th>
                  <th className="py-2 text-start font-medium">{t("attempts")}</th>
                  <th className="py-2 text-start font-medium">{t("time")}</th>
                  <th className="py-2" />
                </tr>
              </thead>
              <tbody>
                {events.map((e) => (
                  <tr key={e.id} className="border-t border-slate-200/70 dark:border-slate-800">
                    <td className="py-2 font-mono text-charcoal dark:text-slate-200">{e.type}</td>
                    <td className="py-2">
                      <span
                        className={`px-2 py-0.5 rounded-full font-semibold ${statusClass[e.status] ?? ""}`}
                        title={e.lastError ? `${t("lastError")}: ${e.lastError}` : undefined}
                      >
                        {STATUSES.includes(e.status as AgentEventStatus) ? t(e.status) : e.status}
                      </span>
                    </td>
                    <td className="py-2 text-charcoal dark:text-slate-200">{e.attempts}</td>
                    <td className="py-2 text-warm-gray whitespace-nowrap">
                      {new Date(e.createdAt).toLocaleString(locale())}
                    </td>
                    <td className="py-2 text-end">
                      {e.status === "failed" && (
                        <button
                          onClick={() => onResend(e.id)}
                          disabled={resending[e.id]}
                          className="px-2.5 py-1 rounded-lg border border-gold/50 text-gold hover:bg-gold/10 font-semibold inline-flex items-center gap-1"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          {t("resend")}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
};

export default AgentLinkPanel;
