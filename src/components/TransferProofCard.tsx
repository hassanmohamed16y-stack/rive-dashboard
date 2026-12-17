import React, { useState } from "react";
import { CheckCircle2, ExternalLink, ImageOff, Landmark } from "lucide-react";
import { confirmTransferPayment, isTransferPayment, type Order } from "../api/ordersApi";
import { useToast } from "./Toast";
import { tr } from "../i18n/tr";
import { safeHttpUrl } from "../utils/urlUtils";

interface Props {
  order: Order;
  /** The order as the server returns it after confirming. */
  onUpdated: (order: Order) => void;
  /** orders.confirm_payment: without it the card shows the proof but no "money received" button. */
  canConfirm?: boolean;
}

const when = (iso?: string | null) =>
  iso
    ? new Date(iso).toLocaleString("ar-EG", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Cairo" })
    : "";

/**
 * InstaPay / Vodafone Cash orders: the customer's transfer screenshot and the
 * owner's "money received" button. Rejecting = cancelling the order as usual.
 */
export const TransferProofCard: React.FC<Props> = ({ order, onUpdated, canConfirm = false }) => {
  const { showSuccess, showError } = useToast();
  const [confirming, setConfirming] = useState(false);

  if (!isTransferPayment(order.paymentMethod) || !order.id) return null;

  const paid = order.paymentStatus === "paid";
  const waiting = !paid && order.status === "pending";
  const proof = safeHttpUrl(order.paymentProofUrl);
  const methodName =
    String(order.paymentMethod).toUpperCase() === "INSTAPAY"
      ? tr("transferPayments.methodInstapay")
      : tr("transferPayments.methodVodafoneCash");

  const confirm = async () => {
    setConfirming(true);
    try {
      const updated = await confirmTransferPayment(order.id!);
      onUpdated(updated);
      showSuccess(tr("transferPayments.confirmed"));
    } catch (err: unknown) {
      showError(err instanceof Error ? err.message : tr("common.error"));
    } finally {
      setConfirming(false);
    }
  };

  return (
    <div
      className="print:hidden bg-surface rounded-2xl shadow-xs border border-gold/40 p-6 space-y-4"
      data-testid="transfer-proof-card"
    >
      <h2 className="font-heading text-base font-bold text-charcoal flex items-center gap-2 border-b border-slate-100 pb-3">
        <Landmark className="w-5 h-5 text-charcoal" aria-hidden />
        {tr("transferPayments.proofTitle")} — {methodName}
      </h2>

      {proof ? (
        <div className="space-y-2">
          <a href={proof} target="_blank" rel="noreferrer" className="block">
            <img
              src={proof}
              alt={tr("transferPayments.proofTitle")}
              className="max-h-80 w-auto max-w-full rounded-xl border border-slate-200 object-contain bg-ivory"
            />
          </a>
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-warm-gray">
            <span>{tr("transferPayments.proofSentAt", { v0: when(order.paymentProofAt) })}</span>
            <a
              href={proof}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-bold text-charcoal underline"
            >
              <ExternalLink className="w-3.5 h-3.5" aria-hidden />
              {tr("transferPayments.proofOpen")}
            </a>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-2 rounded-xl bg-ivory border border-slate-100 p-4 text-xs text-warm-gray">
          <ImageOff className="w-4 h-4 shrink-0" aria-hidden />
          <span>
            {tr("transferPayments.proofNone")}
            {waiting && order.reservationExpiresAt
              ? ` ${tr("transferPayments.waitingDeadline", { v0: when(order.reservationExpiresAt) })}`
              : ""}
          </span>
        </div>
      )}

      {paid ? (
        <p className="flex items-center gap-2 text-sm font-bold text-emerald-700">
          <CheckCircle2 className="w-5 h-5" aria-hidden />
          {tr("transferPayments.paid")}
        </p>
      ) : waiting && canConfirm ? (
        <div className="space-y-2">
          <button
            type="button"
            onClick={confirm}
            disabled={confirming}
            className="w-full btn-primary py-2.5 text-xs flex items-center justify-center gap-2 bg-emerald-700 hover:bg-emerald-800 text-white disabled:opacity-50"
          >
            <CheckCircle2 className="w-4 h-4" aria-hidden />
            {confirming ? tr("transferPayments.confirming") : tr("transferPayments.confirm")}
          </button>
          <p className="text-[11px] text-warm-gray leading-relaxed">{tr("transferPayments.confirmHint")}</p>
        </div>
      ) : null}
    </div>
  );
};

export default TransferProofCard;
