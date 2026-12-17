import React from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, CheckCircle2, Clock, HelpCircle, XCircle } from "lucide-react";
import { refundDisplayState, type AdminRefund, type RefundDisplayState } from "../api/refundsApi";
import { orderDetailPath } from "../api/paymentsApi";
import { locale, tr } from "../i18n/tr";

const STATE_STYLE: Record<RefundDisplayState, { cls: string; Icon: React.FC<{ className?: string }> }> = {
  automatic: {
    cls: "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700",
    Icon: Clock,
  },
  investigate: { cls: "bg-amber-gold/10 text-amber-gold border-amber-gold/30", Icon: AlertTriangle },
  unverified: { cls: "bg-amber-gold/10 text-amber-gold border-amber-gold/30", Icon: HelpCircle },
  confirmed: { cls: "bg-sage/10 text-sage border-sage/30", Icon: CheckCircle2 },
  failed: {
    cls: "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/30 dark:text-red-300 dark:border-red-900/50",
    Icon: XCircle,
  },
};

const formatRefundTime = (iso: string | null): string =>
  iso
    ? new Date(iso).toLocaleString(locale(), {
        timeZone: "Africa/Cairo",
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";

/** State chip: UNKNOWN reads "could not be verified", never as done. */
export const RefundStateBadge: React.FC<{ refund: Pick<AdminRefund, "status" | "requiresManualReview"> }> = ({
  refund,
}) => {
  const state = refundDisplayState(refund);
  const { cls, Icon } = STATE_STYLE[state];
  return (
    <span
      data-testid="refund-state"
      data-state={state}
      className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-lg border ${cls}`}
    >
      <Icon className="w-3.5 h-3.5" aria-hidden="true" />
      {tr(`refunds.state.${state}`)}
      <span dir="ltr" className="font-mono font-normal opacity-80">
        ({refund.status})
      </span>
    </span>
  );
};

interface Props {
  refund: AdminRefund;
  /** Show the order number as a link (refunds screen) */
  showOrder?: boolean;
  /** Extra controls (e.g. the resolve button) */
  actions?: React.ReactNode;
}

/** One refund attempt with what an admin needs to check it in Paymob. */
export const RefundAttemptCard: React.FC<Props> = ({ refund, showOrder = true, actions }) => {
  const orderPath = orderDetailPath(refund.orderId);
  return (
    <article
      data-testid="refund-row"
      data-refund-id={refund.id}
      className="bg-surface dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-3 text-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <RefundStateBadge refund={refund} />
          {showOrder &&
            (orderPath ? (
              <Link
                to={orderPath}
                className="text-sm font-bold text-charcoal dark:text-white underline underline-offset-2"
              >
                {refund.orderNumber}
              </Link>
            ) : (
              <span className="text-sm font-bold text-charcoal dark:text-white">{refund.orderNumber}</span>
            ))}
          {refund.legacy && (
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-ivory text-warm-gray border border-slate-200">
              {tr("refunds.legacy")}
            </span>
          )}
        </div>
        <span className="text-sm font-bold text-charcoal dark:text-white" data-testid="refund-amount">
          {refund.amount} {refund.currency}
        </span>
      </div>

      {refund.reviewReason && (
        <p className="text-amber-gold font-semibold" data-testid="refund-review-reason">
          {tr(`refunds.reviewReason.${refund.reviewReason}`)}
        </p>
      )}

      <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-warm-gray">
        <div className="flex gap-1">
          <dt>{tr("refunds.paymobTransaction")}:</dt>
          <dd dir="ltr" className="font-mono text-charcoal dark:text-slate-200 break-all">
            {refund.paymobTransactionId || "—"}
          </dd>
        </div>
        <div className="flex gap-1">
          <dt>{tr("refunds.paymobRefund")}:</dt>
          <dd dir="ltr" className="font-mono text-charcoal dark:text-slate-200 break-all">
            {refund.paymobRefundId || "—"}
          </dd>
        </div>
        <div className="flex gap-1">
          <dt>{tr("refunds.created")}:</dt>
          <dd>{formatRefundTime(refund.createdAt)}</dd>
        </div>
        <div className="flex gap-1">
          <dt>{tr("refunds.updated")}:</dt>
          <dd>{formatRefundTime(refund.updatedAt)}</dd>
        </div>
        {refund.requestedBy && (
          <div className="flex gap-1">
            <dt>{tr("refunds.requestedBy")}:</dt>
            <dd>{refund.requestedBy.fullName}</dd>
          </div>
        )}
      </dl>

      {refund.failureReason && (
        <p className="text-charcoal dark:text-slate-200 break-words">
          <span className="text-warm-gray">{tr("refunds.reason")}: </span>
          {refund.failureReason}
        </p>
      )}

      {refund.history.length > 0 && (
        <details className="group">
          <summary className="cursor-pointer text-warm-gray font-semibold select-none">
            {tr("refunds.history", { v0: refund.history.length })}
          </summary>
          <ol
            className="mt-2 space-y-1.5 border-s border-slate-200 dark:border-slate-700 ps-3"
            data-testid="refund-history"
          >
            {refund.history.map((h, i) => (
              <li key={`${h.action}-${h.at}-${i}`} className="space-y-0.5">
                <p className="text-charcoal dark:text-slate-200">
                  <span className="font-semibold">
                    {tr(`refunds.journal.${h.action.replace("payment.refund_", "")}`)}
                  </span>
                  {h.manual && <span className="text-warm-gray"> · {tr("refunds.manualDecision")}</span>}
                  <span className="text-warm-gray"> · {formatRefundTime(h.at)}</span>
                  {h.actor && <span className="text-warm-gray"> · {h.actor.fullName}</span>}
                </p>
                {h.note && <p className="text-warm-gray break-words">“{h.note}”</p>}
                {h.paymobReference && (
                  <p className="text-warm-gray">
                    {tr("refunds.paymobRefund")}:{" "}
                    <span dir="ltr" className="font-mono">
                      {h.paymobReference}
                    </span>
                  </p>
                )}
                {(h.error || h.reason) && (
                  <p dir="ltr" className="text-warm-gray break-words text-start font-mono text-[11px]">
                    {h.error ?? h.reason}
                  </p>
                )}
              </li>
            ))}
          </ol>
        </details>
      )}

      {actions && <div className="flex flex-wrap gap-2 pt-1">{actions}</div>}
    </article>
  );
};

export default RefundAttemptCard;
