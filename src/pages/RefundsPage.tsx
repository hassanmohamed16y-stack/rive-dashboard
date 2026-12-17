import React, { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { RotateCcw, ShieldAlert } from "lucide-react";
import {
  listRefunds,
  REFUND_STATES,
  RefundsRequestError,
  type AdminRefund,
  type RefundListResult,
  type RefundState,
  type ResolveRefundOutcome,
} from "../api/refundsApi";
import RefundAttemptCard from "../components/RefundAttemptCard";
import RefundResolveDialog from "../components/RefundResolveDialog";
import { useToast } from "../components/Toast";
import { useRole } from "../context/RoleContext";
import { tr } from "../i18n/tr";
import { REFUNDS_CHANGED_EVENT } from "../utils/refundEvents";

/** Tabs: "needs review" first (the work queue), then each state, then everything. */
const FILTERS = ["needs_review", ...REFUND_STATES, "all"] as const;
type Filter = (typeof FILTERS)[number];
const PAGE_SIZE = 20;
const card = "bg-surface dark:bg-slate-900 p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs";

const readFilter = (raw: string | null): Filter =>
  raw && (FILTERS as readonly string[]).includes(raw) ? (raw as Filter) : "needs_review";

/**
 * Refunds to check (Phase 4B): refund attempts that need a person, with what to check in
 * Paymob. Resolving is limited to refunds whose outcome is UNKNOWN and to refunds.resolve.
 */
export const RefundsPage: React.FC = () => {
  const { hasPermission } = useRole();
  const canView = hasPermission("refunds.view");
  const canResolve = hasPermission("refunds.resolve");
  const { showSuccess, showError } = useToast();
  const [params, setParams] = useSearchParams();
  const filter = readFilter(params.get("filter"));
  const page = Math.max(1, Number.parseInt(params.get("page") ?? "1", 10) || 1);
  const [result, setResult] = useState<RefundListResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ denied: boolean; message: string } | null>(null);
  const [resolving, setResolving] = useState<AdminRefund | null>(null);

  const load = useCallback(async () => {
    if (!canView) return;
    setLoading(true);
    setError(null);
    try {
      setResult(
        await listRefunds({
          page,
          limit: PAGE_SIZE,
          ...(filter === "needs_review" ? { needsReview: true } : {}),
          ...(filter !== "needs_review" && filter !== "all" ? { status: [filter as RefundState] } : {}),
        }),
      );
    } catch (err: unknown) {
      const denied = err instanceof RefundsRequestError && (err.httpStatus === 403 || err.httpStatus === 401);
      setResult(null);
      setError({ denied, message: err instanceof Error ? err.message : tr("refunds.errors.load") });
    } finally {
      setLoading(false);
    }
  }, [canView, filter, page]);

  useEffect(() => {
    void load();
  }, [load]);

  const go = (next: { filter?: Filter; page?: number }) => {
    setParams({ filter: next.filter ?? filter, page: String(next.page ?? 1) });
  };

  const onResolved = (outcome: ResolveRefundOutcome) => {
    if (outcome.kind === "resolved") {
      showSuccess(tr(outcome.status === "CONFIRMED" ? "refunds.resolve.doneConfirmed" : "refunds.resolve.doneFailed"));
    } else {
      showError(outcome.message);
    }
    // Whatever the answer, show the refund as the server now has it.
    window.dispatchEvent(new Event(REFUNDS_CHANGED_EVENT));
    void load();
  };

  if (!canView || error?.denied) {
    return (
      <div className={`${card} flex items-start gap-3`} data-testid="refunds-denied">
        <ShieldAlert className="w-5 h-5 text-burgundy shrink-0" aria-hidden="true" />
        <p className="text-sm text-charcoal dark:text-white">{tr("refunds.denied")}</p>
      </div>
    );
  }

  const totalPages = result?.meta.totalPages ?? 0;

  return (
    <div className="space-y-6 pb-10">
      <div className={card}>
        <h1 className="font-heading text-2xl font-bold text-charcoal dark:text-white flex items-center gap-2">
          <RotateCcw className="w-6 h-6 text-gold" aria-hidden="true" /> {tr("refunds.title")}
        </h1>
        <p className="text-xs text-warm-gray dark:text-slate-400 mt-1">{tr("refunds.subtitle")}</p>
      </div>

      <div className="flex flex-wrap gap-2" role="tablist" aria-label={tr("refunds.filterLabel")}>
        {FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            role="tab"
            aria-selected={filter === f}
            data-testid={`refund-filter-${f}`}
            onClick={() => go({ filter: f, page: 1 })}
            className={`text-xs px-3 py-1.5 rounded-full border ${
              filter === f ? "bg-charcoal text-white border-charcoal" : "border-slate-200 text-warm-gray"
            }`}
          >
            {tr(`refunds.filter.${f}`)}
          </button>
        ))}
      </div>

      {loading && (
        <p className="text-sm text-warm-gray" role="status" data-testid="refunds-loading">
          {tr("refunds.loading")}
        </p>
      )}

      {!loading && error && (
        <div className={`${card} space-y-3`} role="alert" data-testid="refunds-error">
          <p className="text-sm text-red-700 dark:text-red-300">{error.message}</p>
          <button type="button" className="btn-secondary text-xs" onClick={() => void load()}>
            {tr("refunds.retry")}
          </button>
        </div>
      )}

      {!loading && !error && result && result.data.length === 0 && (
        <p className="text-sm text-warm-gray" data-testid="refunds-empty">
          {tr(filter === "needs_review" ? "refunds.emptyReview" : "refunds.empty")}
        </p>
      )}

      {!loading && !error && result && result.data.length > 0 && (
        <ul className="space-y-3">
          {result.data.map((r) => (
            <li key={r.id}>
              <RefundAttemptCard
                refund={r}
                actions={
                  r.status === "UNKNOWN" && canResolve ? (
                    <button type="button" className="btn-primary text-xs" onClick={() => setResolving(r)}>
                      {tr("refunds.resolveButton")}
                    </button>
                  ) : r.status === "UNKNOWN" ? (
                    <p className="text-warm-gray">{tr("refunds.resolveNoPermission")}</p>
                  ) : null
                }
              />
            </li>
          ))}
        </ul>
      )}

      {!loading && !error && totalPages > 1 && (
        <nav className="flex items-center justify-center gap-3 text-xs" aria-label={tr("refunds.pagination")}>
          <button
            type="button"
            className="btn-secondary text-xs"
            disabled={page <= 1}
            onClick={() => go({ page: page - 1 })}
          >
            {tr("refunds.previous")}
          </button>
          <span data-testid="refunds-page">{tr("refunds.pageOf", { v0: page, v1: totalPages })}</span>
          <button
            type="button"
            className="btn-secondary text-xs"
            disabled={page >= totalPages}
            onClick={() => go({ page: page + 1 })}
          >
            {tr("refunds.next")}
          </button>
        </nav>
      )}

      {resolving && (
        <RefundResolveDialog refund={resolving} onClose={() => setResolving(null)} onFinished={onResolved} />
      )}
    </div>
  );
};

export default RefundsPage;
