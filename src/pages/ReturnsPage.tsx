import React, { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router-dom";
import { Undo2 } from "lucide-react";
import { createReturn, getReturns, type ReturnRequest, type ReturnStatus, type ReturnType } from "../api/returnsApi";
import ReturnActions from "../components/ReturnActions";
import ReturnSummary from "../components/ReturnSummary";
import { useToast } from "../components/Toast";
import { useRole } from "../context/RoleContext";
import { locale } from "../i18n/tr";
import { getReturnErrorMessage } from "../utils/returnErrors";
import { whatsAppLink } from "../utils/whatsapp";

const card = "bg-surface dark:bg-slate-900 p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs";
const inputCls =
  "px-3 py-2 bg-ivory dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-charcoal dark:text-white focus:outline-none focus:border-gold";
const STATUSES: ReturnStatus[] = ["REQUESTED", "RECEIVED", "INSPECTED", "APPROVED", "REJECTED", "CLOSED"];

/**
 * Return / exchange requests: open one for a shipped or delivered order, then record that the goods
 * came back, inspect them and approve or reject (Phase 4C order, enforced by the backend).
 */
export const ReturnsPage: React.FC = () => {
  const { t } = useTranslation();
  const { showSuccess, showError } = useToast();
  const { hasPermission } = useRole();
  const canAct = hasPermission("orders.update_status");
  const [params] = useSearchParams();
  const [filter, setFilter] = useState<ReturnStatus | "">("");
  const [rows, setRows] = useState<ReturnRequest[]>([]);
  const [loading, setLoading] = useState(true);
  // A failed request is its own state: it is never shown as "no requests".
  const [loadError, setLoadError] = useState<"failed" | "denied" | null>(null);
  const [form, setForm] = useState({ order: params.get("order") ?? "", type: "RETURN" as ReturnType, reason: "" });
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      setRows((await getReturns({ status: filter || undefined, limit: 50 })).data);
    } catch (error) {
      // No list of unknown age stays on screen after a failure.
      setRows([]);
      const status = axios.isAxiosError(error) ? error.response?.status : undefined;
      setLoadError(status === 401 || status === 403 ? "denied" : "failed");
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    void load();
  }, [load]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.order.trim() || form.reason.trim().length < 2) {
      showError(t("appReturns.fillForm"));
      return;
    }
    setBusy(true);
    try {
      await createReturn({ order: form.order.trim(), type: form.type, reason: form.reason.trim() });
      showSuccess(t("appReturns.created"));
      setForm({ order: "", type: "RETURN", reason: "" });
      await load();
    } catch (error) {
      showError(getReturnErrorMessage(error, t("appReturns.failed")));
    } finally {
      setBusy(false);
    }
  };

  const onStepDone = async () => {
    showSuccess(t("appReturns.updated"));
    await load(); // the list as the server has it now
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
    <div className="space-y-6 pb-10">
      <div className={card}>
        <h1 className="font-heading text-2xl font-bold text-charcoal dark:text-white flex items-center gap-2">
          <Undo2 className="w-6 h-6 text-gold" /> {t("appReturns.title")}
        </h1>
        <p className="text-xs text-warm-gray dark:text-slate-400 mt-1">{t("appReturns.subtitle")}</p>
      </div>

      {canAct && (
        <form className={`${card} space-y-3`} onSubmit={(e) => void submit(e)} aria-label={t("appReturns.newTitle")}>
          <h2 className="font-heading text-base font-bold text-charcoal dark:text-white">{t("appReturns.newTitle")}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              className={inputCls}
              placeholder={t("appReturns.orderPlaceholder")}
              aria-label={t("appReturns.orderPlaceholder")}
              value={form.order}
              onChange={(e) => setForm({ ...form, order: e.target.value })}
            />
            <select
              className={inputCls}
              aria-label={t("appReturns.type")}
              value={form.type}
              onChange={(e) => setForm({ ...form, type: e.target.value as ReturnType })}
            >
              <option value="RETURN">{t("appReturns.typeRETURN")}</option>
              <option value="EXCHANGE">{t("appReturns.typeEXCHANGE")}</option>
            </select>
            <input
              className={inputCls}
              placeholder={t("appReturns.reasonPlaceholder")}
              aria-label={t("appReturns.reasonPlaceholder")}
              value={form.reason}
              maxLength={500}
              onChange={(e) => setForm({ ...form, reason: e.target.value })}
            />
          </div>
          <button type="submit" className="btn-primary text-xs" disabled={busy}>
            {t("appReturns.create")}
          </button>
          <p className="text-[11px] text-warm-gray">{t("appReturns.moneyNote")}</p>
        </form>
      )}

      <div className="flex flex-wrap gap-2" role="tablist">
        {(["", ...STATUSES] as Array<ReturnStatus | "">).map((s) => (
          <button
            key={s || "all"}
            type="button"
            role="tab"
            aria-selected={filter === s}
            onClick={() => setFilter(s)}
            className={`text-xs px-3 py-1.5 rounded-full border ${
              filter === s ? "bg-charcoal text-white border-charcoal" : "border-slate-200 text-warm-gray"
            }`}
          >
            {s ? t(`appReturns.status${s}`) : t("appReturns.all")}
          </button>
        ))}
      </div>

      {loading && (
        <p className="text-sm text-warm-gray" role="status" data-testid="returns-loading">
          {t("common.loading")}
        </p>
      )}

      {!loading && loadError === "denied" && (
        <div className={card} role="alert" data-testid="returns-denied">
          <p className="text-sm text-charcoal dark:text-white">{t("appReturns.denied")}</p>
        </div>
      )}

      {!loading && loadError === "failed" && (
        <div className={`${card} space-y-3`} role="alert" data-testid="returns-error">
          <p className="text-sm text-red-700 dark:text-red-300">{t("appReturns.loadFailed")}</p>
          <button type="button" className="btn-secondary text-xs" onClick={() => void load()}>
            {t("appReturns.retry")}
          </button>
        </div>
      )}

      {!loading && !loadError && rows.length === 0 && (
        <p className="text-sm text-warm-gray" data-testid="returns-empty">
          {t("appReturns.empty")}
        </p>
      )}

      <ul className="space-y-3">
        {rows.map((row) => (
          <li key={row.id} data-testid="return-row" className={`${card} !p-4 space-y-2`}>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs px-2 py-0.5 rounded-lg bg-gold-light text-charcoal">
                {t(`appReturns.type${row.type}`)}
              </span>
              <span className="text-xs px-2 py-0.5 rounded-lg bg-ivory text-warm-gray">
                {t(`appReturns.status${row.status}`)}
              </span>
              {row.order && (
                <Link
                  to={`/dashboard/orders/${row.order.id}`}
                  className="text-sm font-bold text-charcoal dark:text-white underline"
                >
                  {row.order.orderNumber}
                </Link>
              )}
              {row.order?.customerName && <span className="text-xs text-warm-gray">{row.order.customerName}</span>}
              <time className="text-[11px] text-warm-gray ms-auto">{fmt(row.createdAt)}</time>
            </div>
            <p className="text-sm text-charcoal dark:text-slate-300">{row.reason}</p>
            <ReturnSummary row={row} />
            <div className="flex flex-wrap items-center gap-2">
              {whatsAppLink(row.order?.shippingPhone) && (
                <a
                  href={whatsAppLink(row.order?.shippingPhone) ?? undefined}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-secondary text-xs"
                >
                  {t("appStock.whatsapp")}
                </a>
              )}
              <ReturnActions row={row} onDone={onStepDone} onError={showError} />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
};

export default ReturnsPage;
