import React from "react";
import { Link } from "react-router-dom";
import { AlertCircle, AlertTriangle, CheckCircle2, XCircle } from "lucide-react";
import {
  orderDetailPath,
  RECONCILIATION_COUNT_FIELDS,
  type ReconciliationCountField,
  type ReconciliationOutcome,
  type PartialReconciliation,
  type ReconciliationReport,
  type RefundRecovery,
  type UnconfirmedRefund,
} from "../api/paymentsApi";
import { tr } from "../i18n/tr";

interface Props {
  /** null عند فشل الطلب نفسه */
  report: ReconciliationReport | null;
  /** رسالة فشل الطلب (عندما report = null) */
  errorMessage?: string | null;
  /** 502 / 503: ما تقوله الاستجابة عن استعادة الاستردادات المستقلة عن فحص Paymob (عندما report = null) */
  partial?: PartialReconciliation | null;
  onClose: () => void;
}

const COUNT_LABEL_KEYS: Record<ReconciliationCountField, string> = {
  checkedCount: "reconciliation.checked",
  repairedCount: "reconciliation.repaired",
  manualReviewCount: "reconciliation.manualReview",
  mismatchesCount: "reconciliation.mismatches",
  unlinkedIntentions: "reconciliation.unlinkedIntentions",
  failedChecks: "reconciliation.failedChecks",
};

/** الحقول التي تعني قيمتها > 0 وجود مشكلة */
const ATTENTION_FIELDS: ReconciliationCountField[] = [
  "manualReviewCount",
  "mismatchesCount",
  "unlinkedIntentions",
  "failedChecks",
];

type Tone = "success" | "warning" | "error";

const OUTCOME_VIEW: Record<ReconciliationOutcome | "failed", { tone: Tone; titleKey: string; bodyKey: string }> = {
  clean: { tone: "success", titleKey: "reconciliation.cleanTitle", bodyKey: "reconciliation.cleanBody" },
  discrepancies: {
    tone: "warning",
    titleKey: "reconciliation.discrepanciesTitle",
    bodyKey: "reconciliation.discrepanciesBody",
  },
  manual_review: {
    tone: "warning",
    titleKey: "reconciliation.manualReviewTitle",
    bodyKey: "reconciliation.manualReviewBody",
  },
  incomplete: { tone: "error", titleKey: "reconciliation.incompleteTitle", bodyKey: "reconciliation.incompleteBody" },
  failed: { tone: "error", titleKey: "reconciliation.failedTitle", bodyKey: "reconciliation.failedBody" },
};

const TONE_CLASSES: Record<Tone, string> = {
  success: "border-sage/30 bg-sage/10 text-sage",
  warning: "border-amber-gold/30 bg-amber-gold/10 text-amber-gold",
  error: "border-red-200 bg-red-50 text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300",
};

const ToneIcon: React.FC<{ tone: Tone }> = ({ tone }) =>
  tone === "success" ? (
    <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
  ) : tone === "warning" ? (
    <AlertTriangle className="w-5 h-5 shrink-0" aria-hidden="true" />
  ) : (
    <XCircle className="w-5 h-5 shrink-0" aria-hidden="true" />
  );

const OrderRef: React.FC<{ orderId: string; orderNumber: string }> = ({ orderId, orderNumber }) => {
  const path = orderDetailPath(orderId);
  const label = orderNumber || orderId || tr("reconciliation.unknownOrder");
  return path ? (
    <Link to={path} className="font-bold text-charcoal dark:text-white underline underline-offset-2">
      {label}
    </Link>
  ) : (
    <span className="font-bold text-charcoal dark:text-white">{label}</span>
  );
};

type RecoveryView = RefundRecovery | "failed" | null;

/** Refund recovery: the counts (released = never sent, closed as FAILED; markedUnknown = outcome unknown), or why there is none. */
/** F-03 / F-10: why the result is not complete even though every check that ran worked (more to scan, more to recover, unusable records). */
const ProgressNotes: React.FC<{ report: ReconciliationReport }> = ({ report }) => {
  const notes: Array<{ key: string; text: string }> = [];
  if (report.scan?.hasMore)
    notes.push({ key: "scan", text: tr("reconciliation.scanHasMore", { v0: report.scan.scanned }) });
  if (report.scan?.resumed && !report.scan.hasMore)
    notes.push({ key: "resumed", text: tr("reconciliation.scanResumed") });
  if (report.scan?.stoppedReason === "rate_limited")
    notes.push({ key: "rate", text: tr("reconciliation.stoppedRateLimited") });
  if (report.scan?.stoppedReason === "time_budget")
    notes.push({ key: "time", text: tr("reconciliation.stoppedTimeBudget") });
  if ((report.deferredChecks ?? 0) > 0)
    notes.push({ key: "deferred", text: tr("reconciliation.deferredChecks", { v0: report.deferredChecks ?? 0 }) });
  if ((report.providerRejected ?? 0) > 0)
    notes.push({ key: "rejected", text: tr("reconciliation.providerRejected", { v0: report.providerRejected ?? 0 }) });
  if ((report.invalidRecords ?? 0) > 0)
    notes.push({ key: "invalid", text: tr("reconciliation.invalidRecords", { v0: report.invalidRecords ?? 0 }) });
  if (report.refundRecovery?.hasMore) notes.push({ key: "recMore", text: tr("reconciliation.recoveryHasMore") });
  if ((report.refundRecovery?.failed ?? 0) > 0)
    notes.push({
      key: "recFailed",
      text: tr("reconciliation.recoveryFailedRows", { v0: report.refundRecovery?.failed ?? 0 }),
    });
  if (notes.length === 0) return null;
  return (
    <ul
      className="space-y-1 rounded border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100"
      data-testid="reconciliation-progress-notes"
    >
      {notes.map((n) => (
        <li key={n.key}>{n.text}</li>
      ))}
    </ul>
  );
};

const RecoveryBlock: React.FC<{ recovery: RecoveryView }> = ({ recovery }) => (
  <section className="space-y-2 text-xs" aria-labelledby="rec-recovery-title">
    <h4 id="rec-recovery-title" className="font-bold text-charcoal dark:text-white">
      {tr("reconciliation.refundRecoveryTitle")}
    </h4>
    {recovery && recovery !== "failed" ? (
      <p className="text-charcoal dark:text-slate-200" data-testid="reconciliation-recovery">
        {tr("reconciliation.refundRecoveryBody", { v0: recovery.released, v1: recovery.markedUnknown })}
      </p>
    ) : (
      <p className="text-red-700 dark:text-red-300" data-testid="reconciliation-recovery">
        {tr(recovery === "failed" ? "reconciliation.refundRecoveryFailed" : "reconciliation.refundRecoveryUnavailable")}
      </p>
    )}
  </section>
);

/** Refunds still not confirmed. null = could not be read, which is never shown as "none". */
const UnconfirmedBlock: React.FC<{ list: UnconfirmedRefund[] | null }> = ({ list }) => (
  <section className="space-y-2 text-xs" aria-labelledby="rec-unconfirmed-title">
    <h4 id="rec-unconfirmed-title" className="font-bold text-charcoal dark:text-white">
      {tr("reconciliation.unconfirmedRefundsTitle")}
    </h4>
    {list === null ? (
      <p className="text-red-700 dark:text-red-300" data-testid="reconciliation-unconfirmed">
        {tr("reconciliation.unconfirmedRefundsUnavailable")}
      </p>
    ) : list.length === 0 ? (
      <p className="text-warm-gray" data-testid="reconciliation-unconfirmed">
        {tr("reconciliation.none")}
      </p>
    ) : (
      <>
        <Link
          to="/dashboard/refunds?filter=needs_review"
          data-testid="reconciliation-open-refunds"
          className="inline-block font-bold text-charcoal dark:text-white underline underline-offset-2"
        >
          {tr("reconciliation.openRefundsScreen")}
        </Link>
        <ul className="space-y-2" data-testid="reconciliation-unconfirmed">
          {list.map((r, i) => (
            <li
              key={`${r.refundId ?? r.orderId}-${i}`}
              className="rounded-xl border border-amber-gold/30 bg-amber-gold/10 p-3 space-y-1"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <OrderRef orderId={r.orderId} orderNumber={r.orderNumber} />
                {r.status && (
                  <span dir="ltr" className="font-mono text-[11px] text-amber-gold">
                    {r.status}
                  </span>
                )}
              </div>
              <p className="text-warm-gray">{tr("reconciliation.unconfirmedRefundHint")}</p>
            </li>
          ))}
        </ul>
      </>
    )}
  </section>
);

/**
 * نتيجة التسوية مع Paymob (ADM-02). لا تعرض "سليمة" إلا إذا قُرئت كل الحقول ولم توجد أي فروقات.
 */
export const ReconciliationResultModal: React.FC<Props> = ({ report, errorMessage, partial, onClose }) => {
  const outcome: ReconciliationOutcome | "failed" = report ? report.outcome : "failed";
  const view =
    !report && partial ? { ...OUTCOME_VIEW.failed, titleKey: "reconciliation.partialTitle" } : OUTCOME_VIEW[outcome];

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="reconciliation-result-title"
        data-testid="reconciliation-result"
        data-outcome={outcome}
        className="bg-surface dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 max-w-lg w-full p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <h3
            id="reconciliation-result-title"
            className="font-heading font-bold text-base text-charcoal dark:text-white"
          >
            {tr("auto.1f08aa70")}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label={tr("reconciliation.close")}
            className="text-warm-gray hover:text-charcoal text-sm"
          >
            ✕
          </button>
        </div>

        <div
          data-testid="reconciliation-outcome"
          role={view.tone === "success" ? "status" : "alert"}
          className={`flex items-start gap-3 rounded-xl border p-3 text-xs ${TONE_CLASSES[view.tone]}`}
        >
          <ToneIcon tone={view.tone} />
          <div className="space-y-1">
            <p className="font-bold">{tr(view.titleKey)}</p>
            <p className="leading-relaxed">{outcome === "failed" && errorMessage ? errorMessage : tr(view.bodyKey)}</p>
          </div>
        </div>

        {report && (
          <>
            {report.unreadable.length > 0 && (
              <div
                data-testid="reconciliation-unreadable"
                className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <p>
                  {tr("reconciliation.unreadable")}{" "}
                  <span dir="ltr" className="font-mono">
                    {report.unreadable.join(", ")}
                  </span>
                </p>
              </div>
            )}

            <dl className="grid grid-cols-2 gap-2 text-xs" data-testid="reconciliation-counts">
              {RECONCILIATION_COUNT_FIELDS.map((field) => {
                const value = report.counts[field];
                const attention = value === null || (ATTENTION_FIELDS.includes(field) && value > 0);
                return (
                  <div
                    key={field}
                    data-testid={`count-${field}`}
                    className={`rounded-xl border p-3 flex flex-col gap-1 ${
                      attention
                        ? "border-amber-gold/30 bg-amber-gold/10"
                        : "border-slate-200 dark:border-slate-700 bg-ivory dark:bg-slate-800"
                    }`}
                  >
                    <dt className="text-warm-gray">{tr(COUNT_LABEL_KEYS[field])}</dt>
                    <dd className="font-bold text-charcoal dark:text-white text-sm">
                      {value === null ? tr("reconciliation.notAvailable") : value.toLocaleString("en")}
                    </dd>
                  </div>
                );
              })}
            </dl>

            <ProgressNotes report={report} />

            <RecoveryBlock recovery={report.refundRecovery} />

            <UnconfirmedBlock list={report.unconfirmedRefunds} />

            <section className="space-y-2 text-xs" aria-labelledby="rec-mismatch-title">
              <h4 id="rec-mismatch-title" className="font-bold text-charcoal dark:text-white">
                {tr("reconciliation.mismatchDetailsTitle")}
              </h4>
              {report.mismatches === null ? (
                <p className="text-red-700 dark:text-red-300" data-testid="reconciliation-mismatch-list">
                  {tr("reconciliation.mismatchesUnavailable")}
                </p>
              ) : report.mismatches.length === 0 ? (
                <p className="text-warm-gray" data-testid="reconciliation-mismatch-list">
                  {tr("reconciliation.none")}
                </p>
              ) : (
                <ul className="space-y-2" data-testid="reconciliation-mismatch-list">
                  {report.mismatches.map((m, i) => (
                    <li
                      key={`${m.orderId}-${i}`}
                      className="rounded-xl border border-slate-200 dark:border-slate-700 bg-ivory dark:bg-slate-800 p-3 space-y-1"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <OrderRef orderId={m.orderId} orderNumber={m.orderNumber} />
                        <span dir="ltr" className="font-mono text-[11px] text-warm-gray">
                          {[m.dbStatus, m.dbPaymentStatus].filter(Boolean).join(" / ")}
                          {m.paymobStatus ? ` → Paymob ${m.paymobStatus}` : ""}
                        </span>
                      </div>
                      {m.details && (
                        <p dir="ltr" className="text-charcoal dark:text-slate-200 break-words text-start">
                          {m.details}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}

        {!report && partial && (
          <div
            className="space-y-4"
            data-testid="reconciliation-partial"
            data-paymob={partial.phases?.paymob ?? "unknown"}
            data-recovery={partial.recoveryState}
          >
            <div
              data-testid="reconciliation-paymob-phase"
              role="alert"
              className={`rounded-xl border p-3 text-xs ${TONE_CLASSES.error}`}
            >
              {tr(
                partial.phases?.paymob === "not_configured"
                  ? "reconciliation.paymobNotConfiguredPhase"
                  : "reconciliation.paymobFailedPhase",
              )}
            </div>
            <p className="text-xs text-warm-gray" data-testid="reconciliation-partial-note">
              {tr("reconciliation.partialRecoveryNote")}
            </p>
            <RecoveryBlock
              recovery={
                partial.recoveryState === "ok"
                  ? partial.refundRecovery
                  : partial.recoveryState === "failed"
                    ? "failed"
                    : null
              }
            />
            <UnconfirmedBlock list={partial.unconfirmedRefunds} />
          </div>
        )}

        <button type="button" onClick={onClose} className="w-full btn-primary text-xs py-2.5 mt-2">
          {tr("auto.5bf826c5")}
        </button>
      </div>
    </div>
  );
};

export default ReconciliationResultModal;
