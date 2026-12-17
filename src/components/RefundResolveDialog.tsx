import React, { useRef, useState } from "react";
import { AlertTriangle, X } from "lucide-react";
import { resolveRefund, type AdminRefund, type ResolveRefundOutcome } from "../api/refundsApi";
import { tr } from "../i18n/tr";

interface Props {
  refund: AdminRefund;
  onClose: () => void;
  /** Called after any answer from the server, so the caller reloads the refund and the order. */
  onFinished: (outcome: ResolveRefundOutcome) => void;
}

const NOTE_MIN = 5;
const NOTE_MAX = 500;
const REFERENCE_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
const inputCls =
  "w-full px-3 py-2 bg-ivory dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-charcoal dark:text-white focus:outline-none focus:border-gold";

/**
 * Records what the Paymob dashboard shows for a refund whose outcome is unknown. Sends one
 * request per click (never retries) and never calls Paymob: it only records a decision.
 */
export const RefundResolveDialog: React.FC<Props> = ({ refund, onClose, onFinished }) => {
  const [outcome, setOutcome] = useState<"CONFIRMED" | "FAILED" | null>(null);
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ResolveRefundOutcome | null>(null);
  const inFlight = useRef(false);

  const noteOk = note.trim().length >= NOTE_MIN && note.trim().length <= NOTE_MAX;
  const referenceOk = outcome !== "CONFIRMED" || REFERENCE_PATTERN.test(reference.trim());
  const canSubmit = outcome !== null && noteOk && referenceOk && checked && !busy && result?.kind !== "resolved";

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit || !outcome || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    try {
      const res = await resolveRefund(refund.orderId, refund.id, {
        outcome,
        note,
        paymobReference: outcome === "CONFIRMED" ? reference : undefined,
        confirmVerified: checked,
      });
      setResult(res);
      onFinished(res);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  const resultView = (() => {
    if (!result) return null;
    if (result.kind === "resolved") {
      return {
        tone:
          result.status === "CONFIRMED"
            ? "border-sage/30 bg-sage/10 text-sage"
            : "border-slate-200 bg-ivory text-charcoal",
        text: tr(result.status === "CONFIRMED" ? "refunds.resolve.doneConfirmed" : "refunds.resolve.doneFailed"),
      };
    }
    if (result.kind === "ambiguous")
      return { tone: "border-amber-gold/30 bg-amber-gold/10 text-amber-gold", text: result.message };
    return {
      tone: "border-red-200 bg-red-50 text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300",
      text: result.kind === "conflict" ? `${tr("refunds.resolve.conflict")} ${result.message}` : result.message,
    };
  })();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="refund-resolve-title"
        data-testid="refund-resolve-dialog"
        onSubmit={(e) => void submit(e)}
        className="bg-surface dark:bg-slate-900 rounded-2xl shadow-xl max-w-lg w-full overflow-hidden border border-slate-200 dark:border-slate-800 text-charcoal dark:text-slate-100 max-h-[92vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between p-5 border-b border-slate-100 dark:border-slate-800">
          <h3 id="refund-resolve-title" className="font-heading font-bold text-base text-charcoal dark:text-white">
            {tr("refunds.resolve.title")}
          </h3>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label={tr("refunds.resolve.close")}
            className="p-1 rounded-lg text-warm-gray hover:text-charcoal transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          <dl className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-ivory dark:bg-slate-800 p-3">
            <dt className="text-warm-gray">{tr("refunds.order")}</dt>
            <dd className="font-bold" data-testid="resolve-order">
              {refund.orderNumber}
            </dd>
            <dt className="text-warm-gray">{tr("refunds.amount")}</dt>
            <dd className="font-bold" data-testid="resolve-amount">
              {refund.amount} {refund.currency}
            </dd>
            <dt className="text-warm-gray">{tr("refunds.paymobTransaction")}</dt>
            <dd dir="ltr" className="font-mono text-start break-all">
              {refund.paymobTransactionId || "—"}
            </dd>
          </dl>

          <p className="flex items-start gap-2 rounded-xl border border-amber-gold/30 bg-amber-gold/10 p-3 text-amber-gold">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{tr("refunds.resolve.checkFirst")}</span>
          </p>

          <fieldset className="space-y-2">
            <legend className="font-bold mb-1">{tr("refunds.resolve.question")}</legend>
            <label className="flex items-start gap-2 rounded-xl border border-slate-200 dark:border-slate-700 p-3 cursor-pointer">
              <input
                type="radio"
                name="refund-outcome"
                value="CONFIRMED"
                checked={outcome === "CONFIRMED"}
                onChange={() => setOutcome("CONFIRMED")}
                disabled={busy}
              />
              <span>
                <span className="font-bold block">{tr("refunds.resolve.confirmedLabel")}</span>
                <span className="text-warm-gray">{tr("refunds.resolve.confirmedHint")}</span>
              </span>
            </label>
            <label className="flex items-start gap-2 rounded-xl border border-slate-200 dark:border-slate-700 p-3 cursor-pointer">
              <input
                type="radio"
                name="refund-outcome"
                value="FAILED"
                checked={outcome === "FAILED"}
                onChange={() => setOutcome("FAILED")}
                disabled={busy}
              />
              <span>
                <span className="font-bold block">{tr("refunds.resolve.failedLabel")}</span>
                <span className="text-warm-gray">{tr("refunds.resolve.failedHint")}</span>
              </span>
            </label>
          </fieldset>

          {outcome === "CONFIRMED" && (
            <div className="space-y-1">
              <label htmlFor="refund-paymob-reference" className="font-bold block">
                {tr("refunds.resolve.referenceLabel")}
              </label>
              <input
                id="refund-paymob-reference"
                dir="ltr"
                className={`${inputCls} font-mono`}
                value={reference}
                maxLength={64}
                onChange={(e) => setReference(e.target.value)}
                disabled={busy}
                aria-invalid={reference !== "" && !referenceOk}
              />
              {reference !== "" && !referenceOk && (
                <p className="text-red-700">{tr("refunds.resolve.referenceInvalid")}</p>
              )}
            </div>
          )}

          <div className="space-y-1">
            <label htmlFor="refund-resolution-note" className="font-bold block">
              {tr("refunds.resolve.noteLabel")}
            </label>
            <textarea
              id="refund-resolution-note"
              rows={3}
              className={inputCls}
              value={note}
              maxLength={NOTE_MAX}
              onChange={(e) => setNote(e.target.value)}
              disabled={busy}
            />
            <p className="text-warm-gray">{tr("refunds.resolve.noteHint", { v0: NOTE_MIN })}</p>
          </div>

          <label className="flex items-start gap-2">
            <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} disabled={busy} />
            <span className="font-semibold">{tr("refunds.resolve.verifiedCheckbox")}</span>
          </label>

          {resultView && (
            <p
              role="alert"
              data-testid="resolve-result"
              data-kind={result?.kind}
              className={`rounded-xl border p-3 ${resultView.tone}`}
            >
              {resultView.text}
            </p>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 p-5 bg-ivory/50 dark:bg-slate-800/40 border-t border-slate-100 dark:border-slate-800">
          <button type="button" onClick={onClose} disabled={busy} className="btn-secondary text-xs">
            {result?.kind === "resolved" ? tr("refunds.resolve.close") : tr("refunds.resolve.cancel")}
          </button>
          {result?.kind !== "resolved" && (
            <button type="submit" disabled={!canSubmit} className="btn-primary text-xs disabled:opacity-50">
              {busy ? tr("refunds.resolve.saving") : tr("refunds.resolve.submit")}
            </button>
          )}
        </div>
      </form>
    </div>
  );
};

export default RefundResolveDialog;
