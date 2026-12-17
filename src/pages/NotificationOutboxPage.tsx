import React, { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { MessageSquareWarning, ShieldAlert } from "lucide-react";
import {
  getOutboxSummary,
  listOutbox,
  markOutboxDelivered,
  OUTBOX_STATES,
  OutboxRequestError,
  requeueOutbox,
  type OutboxList,
  type OutboxRow,
  type OutboxState,
  type OutboxSummary,
} from "../api/notificationOutboxApi";
import { useToast } from "../components/Toast";
import { useRole } from "../context/RoleContext";
import { tr } from "../i18n/tr";

const FILTERS = ["attention", ...OUTBOX_STATES, "all"] as const;
type Filter = (typeof FILTERS)[number];
const PAGE_SIZE = 20;
const card = "bg-surface dark:bg-slate-900 p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs";
const readFilter = (raw: string | null): Filter =>
  raw && (FILTERS as readonly string[]).includes(raw) ? (raw as Filter) : "attention";
const tone: Record<OutboxState, string> = {
  PENDING: "border-slate-200 text-warm-gray",
  SENDING: "border-slate-200 text-warm-gray",
  SENT: "border-sage/40 text-sage",
  FAILED: "border-red-300 text-red-700 dark:text-red-300",
  UNKNOWN: "border-amber-400 text-amber-800 dark:text-amber-200",
};
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString("en-GB") : "—");

type Action = { row: OutboxRow; kind: "requeue" | "delivered" };

/**
 * Customer notifications that the system queued (today: the late "payment verified" WhatsApp message). The worker sends them; this page
 * shows what is waiting, what failed and what nobody can be sure about (UNKNOWN), and lets a person decide about the last two. It never
 * offers a way to call something "sent" without the provider's message id.
 */
export const NotificationOutboxPage: React.FC = () => {
  const { hasPermission } = useRole();
  const canView = hasPermission("orders.view");
  const canAct = hasPermission("orders.update_status");
  const { showSuccess, showError } = useToast();
  const [params, setParams] = useSearchParams();
  const filter = readFilter(params.get("filter"));
  const page = Math.max(1, Number.parseInt(params.get("page") ?? "1", 10) || 1);
  const search = params.get("order") ?? "";
  const [searchInput, setSearchInput] = useState(search);
  const [result, setResult] = useState<OutboxList | null>(null);
  const [summary, setSummary] = useState<OutboxSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ denied: boolean; message: string } | null>(null);
  const [action, setAction] = useState<Action | null>(null);
  const [note, setNote] = useState("");
  const [evidence, setEvidence] = useState("");
  const [acceptDuplicate, setAcceptDuplicate] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!canView) return;
    setLoading(true);
    setError(null);
    try {
      // "attention" = FAILED and UNKNOWN: two requests, FAILED first (the server filters by one state)
      const status = filter === "all" || filter === "attention" ? undefined : filter;
      const [list, sum] = await Promise.all([
        filter === "attention"
          ? Promise.all([
              listOutbox({ status: "UNKNOWN", orderNumber: search, page, limit: PAGE_SIZE }),
              listOutbox({ status: "FAILED", orderNumber: search, page, limit: PAGE_SIZE }),
            ]).then(([u, f]) => ({
              data: [...u.data, ...f.data],
              unreadable: u.unreadable + f.unreadable,
              meta: {
                page,
                limit: PAGE_SIZE,
                total: u.meta.total + f.meta.total,
                totalPages: Math.max(u.meta.totalPages, f.meta.totalPages),
              },
            }))
          : listOutbox({ status, orderNumber: search, page, limit: PAGE_SIZE }),
        getOutboxSummary(),
      ]);
      setResult(list);
      setSummary(sum);
    } catch (err: unknown) {
      const denied = err instanceof OutboxRequestError && (err.httpStatus === 403 || err.httpStatus === 401);
      setResult(null);
      setSummary(null);
      setError({ denied, message: err instanceof Error ? err.message : tr("outbox.errors.load") });
    } finally {
      setLoading(false);
    }
  }, [canView, filter, page, search]);

  useEffect(() => {
    void load();
  }, [load]);

  const go = (next: { filter?: Filter; page?: number; order?: string }) => {
    const order = next.order ?? search;
    setParams({ filter: next.filter ?? filter, page: String(next.page ?? 1), ...(order ? { order } : {}) });
  };

  const open = (row: OutboxRow, kind: Action["kind"]) => {
    setAction({ row, kind });
    setNote("");
    setEvidence("");
    setAcceptDuplicate(false);
  };

  const submit = async () => {
    if (!action || busy) return;
    setBusy(true);
    try {
      if (action.kind === "requeue") {
        await requeueOutbox(action.row.id, {
          note: note.trim(),
          acceptPossibleDuplicate: action.row.status === "UNKNOWN" ? acceptDuplicate : undefined,
        });
        showSuccess(tr("outbox.done.requeued"));
      } else {
        await markOutboxDelivered(action.row.id, { note: note.trim(), providerMessageId: evidence.trim() });
        showSuccess(tr("outbox.done.delivered"));
      }
      setAction(null);
    } catch (err: unknown) {
      showError(err instanceof Error ? err.message : tr("outbox.errors.action"));
    } finally {
      setBusy(false);
      void load(); // whatever happened, show the rows as the server now has them
    }
  };

  if (!canView || error?.denied) {
    return (
      <div className={`${card} flex items-start gap-3`} data-testid="outbox-denied">
        <ShieldAlert className="w-5 h-5 text-burgundy shrink-0" aria-hidden="true" />
        <p className="text-sm text-charcoal dark:text-white">{tr("outbox.denied")}</p>
      </div>
    );
  }

  const totalPages = result?.meta.totalPages ?? 0;
  const requeueBlocked = !note.trim() || (action?.row.status === "UNKNOWN" && !acceptDuplicate);
  const deliveredBlocked = !note.trim() || !/^wamid\..{8,}$/.test(evidence.trim());

  return (
    <div className="space-y-6 pb-10">
      <div className={card}>
        <h1 className="font-heading text-2xl font-bold text-charcoal dark:text-white flex items-center gap-2">
          <MessageSquareWarning className="w-6 h-6 text-gold" aria-hidden="true" /> {tr("outbox.title")}
        </h1>
        <p className="text-xs text-warm-gray dark:text-slate-400 mt-1">{tr("outbox.subtitle")}</p>
      </div>

      {summary && (
        <dl className="grid grid-cols-2 md:grid-cols-5 gap-3" data-testid="outbox-summary">
          {OUTBOX_STATES.map((s) => (
            <div key={s} className={`${card} !p-4 border ${tone[s]}`}>
              <dt className="text-xs">{tr(`outbox.state.${s}`)}</dt>
              <dd className="text-xl font-bold" data-testid={`outbox-count-${s}`}>
                {summary.counts[s]}
              </dd>
            </div>
          ))}
        </dl>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label={tr("outbox.filterLabel")}>
          {FILTERS.map((f) => (
            <button
              key={f}
              type="button"
              role="tab"
              aria-selected={filter === f}
              data-testid={`outbox-filter-${f}`}
              onClick={() => go({ filter: f, page: 1 })}
              className={`text-xs px-3 py-1.5 rounded-full border ${filter === f ? "bg-charcoal text-white border-charcoal" : "border-slate-200 text-warm-gray"}`}
            >
              {f === "attention" || f === "all" ? tr(`outbox.filter.${f}`) : tr(`outbox.state.${f}`)}
            </button>
          ))}
        </div>
        <form
          className="flex items-center gap-2 ms-auto"
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            go({ order: searchInput.trim(), page: 1 });
            if (!searchInput.trim()) setParams({ filter, page: "1" });
          }}
        >
          <label htmlFor="outbox-order" className="sr-only">
            {tr("outbox.searchLabel")}
          </label>
          <input
            id="outbox-order"
            dir="ltr"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder={tr("outbox.searchLabel")}
            className="input-field text-xs"
            maxLength={64}
          />
          <button type="submit" className="btn-secondary text-xs">
            {tr("outbox.search")}
          </button>
        </form>
      </div>

      {loading && (
        <p className="text-sm text-warm-gray" role="status" data-testid="outbox-loading">
          {tr("outbox.loading")}
        </p>
      )}

      {!loading && error && (
        <div className={`${card} space-y-3`} role="alert" data-testid="outbox-error">
          <p className="text-sm text-red-700 dark:text-red-300">{error.message}</p>
          <button type="button" className="btn-secondary text-xs" onClick={() => void load()}>
            {tr("outbox.retryLoad")}
          </button>
        </div>
      )}

      {!loading && !error && result && result.unreadable > 0 && (
        <p className="text-xs text-red-700 dark:text-red-300" role="alert" data-testid="outbox-unreadable">
          {tr("outbox.unreadable", { v0: result.unreadable })}
        </p>
      )}

      {!loading && !error && result && result.data.length === 0 && (
        <p className="text-sm text-warm-gray" data-testid="outbox-empty">
          {tr(filter === "attention" ? "outbox.emptyAttention" : "outbox.empty")}
        </p>
      )}

      {!loading && !error && result && result.data.length > 0 && (
        <ul className="space-y-3">
          {result.data.map((r) => (
            <li
              key={r.id}
              className={`${card} !p-4 space-y-2 text-xs`}
              data-testid={`outbox-row-${r.id}`}
              data-status={r.status}
            >
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`px-2 py-0.5 rounded-full border font-bold ${tone[r.status]}`}
                  data-testid="outbox-status"
                >
                  {tr(`outbox.state.${r.status}`)}
                </span>
                <bdi className="font-bold text-charcoal dark:text-white">{r.orderNumber || r.orderId}</bdi>
                <span className="text-warm-gray">{tr(`outbox.type.${r.type}`, { defaultValue: r.type })}</span>
              </div>
              {r.status === "UNKNOWN" && (
                <p className="text-amber-800 dark:text-amber-200 font-bold" role="note">
                  {tr("outbox.unknownExplained")}
                </p>
              )}
              <dl className="grid grid-cols-2 md:grid-cols-4 gap-x-4 gap-y-1 text-warm-gray">
                <div>
                  <dt className="inline">{tr("outbox.attempts")}: </dt>
                  <dd className="inline text-charcoal dark:text-white">{r.attempts}</dd>
                </div>
                <div>
                  <dt className="inline">{tr("outbox.createdAt")}: </dt>
                  <dd className="inline text-charcoal dark:text-white" dir="ltr">
                    {when(r.createdAt)}
                  </dd>
                </div>
                <div>
                  <dt className="inline">{tr("outbox.lastAttempt")}: </dt>
                  <dd className="inline text-charcoal dark:text-white" dir="ltr">
                    {r.attempts > 0 ? when(r.updatedAt) : "—"}
                  </dd>
                </div>
                {r.lastError && (
                  <div>
                    <dt className="inline">{tr("outbox.reason")}: </dt>
                    <dd className="inline text-red-700 dark:text-red-300" dir="ltr" data-testid="outbox-reason">
                      {tr(`outbox.reasons.${r.lastError.split(":")[0]}`, { defaultValue: r.lastError })}
                    </dd>
                  </div>
                )}
                {r.providerMessageId && (
                  <div className="col-span-2">
                    <dt className="inline">{tr("outbox.providerId")}: </dt>
                    <dd
                      className="inline text-charcoal dark:text-white break-all"
                      dir="ltr"
                      data-testid="outbox-provider-id"
                    >
                      {r.providerMessageId}
                    </dd>
                  </div>
                )}
              </dl>
              {canAct && (r.status === "FAILED" || r.status === "UNKNOWN") && (
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    className="btn-secondary text-xs"
                    onClick={() => open(r, "requeue")}
                    data-testid="outbox-requeue"
                  >
                    {tr(r.status === "UNKNOWN" ? "outbox.requeueUnknown" : "outbox.requeue")}
                  </button>
                  {r.status === "UNKNOWN" && (
                    <button
                      type="button"
                      className="btn-secondary text-xs"
                      onClick={() => open(r, "delivered")}
                      data-testid="outbox-mark-delivered"
                    >
                      {tr("outbox.markDelivered")}
                    </button>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {!loading && !error && totalPages > 1 && (
        <nav className="flex items-center justify-center gap-3 text-xs" aria-label={tr("outbox.pagination")}>
          <button
            type="button"
            className="btn-secondary text-xs"
            disabled={page <= 1}
            onClick={() => go({ page: page - 1 })}
          >
            {tr("outbox.previous")}
          </button>
          <span data-testid="outbox-page">{tr("outbox.pageOf", { v0: page, v1: totalPages })}</span>
          <button
            type="button"
            className="btn-secondary text-xs"
            disabled={page >= totalPages}
            onClick={() => go({ page: page + 1 })}
          >
            {tr("outbox.next")}
          </button>
        </nav>
      )}

      {action && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="outbox-dialog-title"
          data-testid="outbox-dialog"
        >
          <div className={`${card} w-full max-w-md space-y-3`}>
            <h2 id="outbox-dialog-title" className="font-bold text-charcoal dark:text-white">
              {tr(
                action.kind === "delivered"
                  ? "outbox.markDelivered"
                  : action.row.status === "UNKNOWN"
                    ? "outbox.requeueUnknown"
                    : "outbox.requeue",
              )}{" "}
              — <bdi>{action.row.orderNumber}</bdi>
            </h2>
            {action.kind === "requeue" && action.row.status === "UNKNOWN" && (
              <label className="flex items-start gap-2 text-xs text-amber-800 dark:text-amber-200">
                <input
                  type="checkbox"
                  checked={acceptDuplicate}
                  onChange={(e) => setAcceptDuplicate(e.target.checked)}
                  data-testid="outbox-accept-duplicate"
                />
                <span>{tr("outbox.acceptDuplicate")}</span>
              </label>
            )}
            {action.kind === "delivered" && (
              <div className="space-y-1">
                <label htmlFor="outbox-evidence" className="text-xs text-charcoal dark:text-white">
                  {tr("outbox.evidenceLabel")}
                </label>
                <input
                  id="outbox-evidence"
                  dir="ltr"
                  className="input-field text-xs w-full"
                  value={evidence}
                  onChange={(e) => setEvidence(e.target.value)}
                  placeholder="wamid...."
                  maxLength={300}
                />
                <p className="text-[11px] text-warm-gray">{tr("outbox.evidenceHint")}</p>
              </div>
            )}
            <div className="space-y-1">
              <label htmlFor="outbox-note" className="text-xs text-charcoal dark:text-white">
                {tr("outbox.noteLabel")}
              </label>
              <textarea
                id="outbox-note"
                className="input-field text-xs w-full"
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={500}
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-secondary text-xs" onClick={() => setAction(null)} disabled={busy}>
                {tr("outbox.cancel")}
              </button>
              <button
                type="button"
                className="btn-primary text-xs"
                onClick={() => void submit()}
                disabled={busy || (action.kind === "requeue" ? requeueBlocked : deliveredBlocked)}
                data-testid="outbox-confirm"
              >
                {tr("outbox.confirm")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default NotificationOutboxPage;
