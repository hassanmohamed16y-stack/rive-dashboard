import React from "react";
import { CreditCard, Landmark, Smartphone } from "lucide-react";
import type { StoreSettings } from "../api/settingsApi";
import { tr } from "../i18n/tr";

const WALLET_RE = /^01[0125]\d{8}$/;

/** Why the payment settings cannot be saved yet, or null when they are fine. */
export function transferSettingsProblem(s: StoreSettings): string | null {
  if (s.instapayEnabled && !s.instapayAddress?.trim()) return tr("transferPayments.needInstapay");
  const wallet = (s.vodafoneCashNumber ?? "").replace(/\s+/g, "");
  if (s.vodafoneCashEnabled && !wallet) return tr("transferPayments.needWallet");
  if (wallet && !WALLET_RE.test(wallet)) return tr("transferPayments.badWallet");
  return null;
}

export type CardPaymentStatus = "available" | "gateClosed" | "switchOff" | "unknown";

/**
 * What customers really get, as the server reported it. The dashboard switch is only the
 * business half: card payment also needs the server payment gate, which is not set from here.
 * Anything the server did not say clearly is "unknown", never "available".
 */
export function cardPaymentStatus(s: StoreSettings): CardPaymentStatus {
  if (s.cardPaymentGateOpen === false) return "gateClosed";
  if (s.cardPaymentGateOpen !== true) return "unknown";
  if (!s.cardPaymentEnabled) return "switchOff";
  return s.cardPaymentAvailable === true ? "available" : "unknown";
}

const STATUS_CLASS: Record<CardPaymentStatus, string> = {
  available:
    "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200",
  gateClosed:
    "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200",
  switchOff: "border-slate-200 bg-surface text-warm-gray dark:border-slate-700 dark:text-slate-400",
  unknown: "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200",
};

interface Props {
  settings: StoreSettings;
  onChange: (next: StoreSettings) => void;
}

const rowClass =
  "flex items-start justify-between gap-3 p-3.5 bg-ivory dark:bg-slate-800/80 rounded-xl border border-slate-200 dark:border-slate-700";
const inputClass =
  "mt-2 w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-surface text-charcoal text-xs focus:outline-none focus:border-gold";

/** Card / InstaPay / Vodafone Cash switches in the store settings. */
export const PaymentMethodsSettings: React.FC<Props> = ({ settings, onChange }) => {
  const set = (patch: Partial<StoreSettings>) => onChange({ ...settings, ...patch });

  return (
    <section className="space-y-3 pt-2" aria-labelledby="payment-methods-title">
      <div>
        <h3 id="payment-methods-title" className="text-sm font-bold text-charcoal dark:text-slate-100">
          {tr("transferPayments.sectionTitle")}
        </h3>
        <p className="text-[11px] text-warm-gray dark:text-slate-400 mt-0.5 leading-relaxed">
          {tr("transferPayments.sectionHint")}
        </p>
      </div>

      <label className={rowClass}>
        <span className="flex items-start gap-2.5 min-w-0">
          <CreditCard className="w-4 h-4 mt-0.5 shrink-0 text-warm-gray" aria-hidden />
          <span className="min-w-0">
            <span className="block text-xs font-bold text-charcoal dark:text-slate-100">
              {tr("transferPayments.card")}
            </span>
            <span className="block text-[11px] text-warm-gray dark:text-slate-400 mt-0.5">
              {tr("transferPayments.cardHint")}
            </span>
          </span>
        </span>
        <input
          type="checkbox"
          checked={Boolean(settings.cardPaymentEnabled)}
          onChange={(e) => set({ cardPaymentEnabled: e.target.checked })}
          aria-label={tr("transferPayments.card")}
          aria-describedby="card-payment-status"
          className="w-5 h-5 shrink-0 accent-charcoal dark:accent-gold rounded cursor-pointer"
        />
      </label>
      <p
        id="card-payment-status"
        role="status"
        data-testid="card-payment-status"
        data-status={cardPaymentStatus(settings)}
        className={`-mt-1 px-3.5 py-2.5 rounded-xl border text-[11px] leading-relaxed ${STATUS_CLASS[cardPaymentStatus(settings)]}`}
      >
        <span className="font-bold">{tr(`transferPayments.cardStatus.${cardPaymentStatus(settings)}.title`)}</span>{" "}
        {tr(`transferPayments.cardStatus.${cardPaymentStatus(settings)}.body`)}
      </p>

      <div className={rowClass}>
        <div className="flex items-start gap-2.5 min-w-0 flex-1">
          <Landmark className="w-4 h-4 mt-0.5 shrink-0 text-warm-gray" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-charcoal dark:text-slate-100">{tr("transferPayments.instapay")}</p>
            <p className="text-[11px] text-warm-gray dark:text-slate-400 mt-0.5">
              {tr("transferPayments.instapayHint")}
            </p>
            <input
              type="text"
              dir="ltr"
              maxLength={100}
              value={settings.instapayAddress ?? ""}
              onChange={(e) => set({ instapayAddress: e.target.value })}
              placeholder="name@instapay"
              aria-label={tr("transferPayments.instapayAddress")}
              className={inputClass}
            />
          </div>
        </div>
        <input
          type="checkbox"
          checked={Boolean(settings.instapayEnabled)}
          onChange={(e) => set({ instapayEnabled: e.target.checked })}
          aria-label={tr("transferPayments.instapay")}
          className="w-5 h-5 shrink-0 accent-charcoal dark:accent-gold rounded cursor-pointer"
        />
      </div>

      <div className={rowClass}>
        <div className="flex items-start gap-2.5 min-w-0 flex-1">
          <Smartphone className="w-4 h-4 mt-0.5 shrink-0 text-warm-gray" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-charcoal dark:text-slate-100">{tr("transferPayments.vodafoneCash")}</p>
            <p className="text-[11px] text-warm-gray dark:text-slate-400 mt-0.5">
              {tr("transferPayments.vodafoneCashHint")}
            </p>
            <input
              type="tel"
              dir="ltr"
              inputMode="numeric"
              value={settings.vodafoneCashNumber ?? ""}
              onChange={(e) => set({ vodafoneCashNumber: e.target.value.replace(/\D/g, "").slice(0, 11) })}
              placeholder="01012345678"
              aria-label={tr("transferPayments.vodafoneCashNumber")}
              className={inputClass}
            />
          </div>
        </div>
        <input
          type="checkbox"
          checked={Boolean(settings.vodafoneCashEnabled)}
          onChange={(e) => set({ vodafoneCashEnabled: e.target.checked })}
          aria-label={tr("transferPayments.vodafoneCash")}
          className="w-5 h-5 shrink-0 accent-charcoal dark:accent-gold rounded cursor-pointer"
        />
      </div>
    </section>
  );
};

export default PaymentMethodsSettings;
