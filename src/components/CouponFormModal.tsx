import React, { useState } from "react";
import { parseMoneyInput } from "../utils/numberInput";
import { X, Tag, Percent, Banknote, Calendar, Hash, Loader2 } from "lucide-react";
import type { CouponInput, CouponType } from "../api/couponsApi";
import { tr } from "../i18n/tr";

import DateInput from "./DateInput";
interface CouponFormModalProps {
  isOpen: boolean;
  isLoading?: boolean;
  onSubmit: (data: CouponInput) => Promise<void>;
  onClose: () => void;
}

export const CouponFormModal: React.FC<CouponFormModalProps> = ({ isOpen, isLoading = false, onSubmit, onClose }) => {
  const [code, setCode] = useState("");
  const [type, setType] = useState<CouponType>("PERCENTAGE");
  const [value, setValue] = useState("");
  const [minOrderAmount, setMinOrderAmount] = useState("");
  const [usagePerCustomer, setUsagePerCustomer] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [usageLimit, setUsageLimit] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  if (!isOpen) return null;

  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {};

    if (!code.trim()) {
      newErrors.code = tr("auto.a0933a08");
    } else if (code.trim().length < 3) {
      newErrors.code = tr("auto.39a709f1");
    }

    const val = parseMoneyInput(value, { allowZero: false }) ?? NaN; // P2d-14
    if (isNaN(val)) {
      newErrors.value = tr("auto.87865bbf");
    } else if (type === "PERCENTAGE" && val > 100) {
      newErrors.value = tr("auto.75797fd8");
    }

    if (minOrderAmount.trim() !== "" && parseMoneyInput(minOrderAmount) === null) {
      newErrors.minOrderAmount = tr("p39.invalidMoney");
    }

    if (usageLimit.trim() !== "") {
      const uses = Number(usageLimit);
      if (isNaN(uses) || uses < 1 || !Number.isInteger(uses)) {
        newErrors.usageLimit = tr("auto.113808d5");
      }
    }

    if (usagePerCustomer.trim() !== "") {
      const usesPerCust = Number(usagePerCustomer);
      if (isNaN(usesPerCust) || usesPerCust < 1 || !Number.isInteger(usesPerCust)) {
        newErrors.usagePerCustomer = tr("auto.fa0c3df0");
      }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validateForm()) {
      return;
    }

    const payload: CouponInput = {
      code: code.trim().toUpperCase(),
      type,
      value: Number(value),
      minOrderAmount: minOrderAmount.trim() !== "" ? Number(minOrderAmount) : undefined,
      usagePerCustomer: usagePerCustomer.trim() !== "" ? Number(usagePerCustomer) : undefined,
      expiresAt: expiresAt.trim() !== "" ? expiresAt : undefined,
      usageLimit: usageLimit.trim() !== "" ? Number(usageLimit) : undefined,
    };

    await onSubmit(payload);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div className="bg-surface dark:bg-slate-900 rounded-2xl shadow-xl max-w-lg w-full max-h-[90vh] overflow-y-auto border border-slate-200 dark:border-slate-800 text-charcoal dark:text-slate-100">
        <div className="flex items-center justify-between p-5 border-b border-slate-100 dark:border-slate-800 sticky top-0 bg-surface dark:bg-slate-900 z-10">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-ivory text-charcoal flex items-center justify-center border border-slate-200">
              <Tag className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-heading font-bold text-base text-charcoal dark:text-white">{tr("auto.e656202b")}</h3>
              <p className="text-xs text-warm-gray">{tr("auto.e3e4e86f")}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={isLoading}
            className="p-1 rounded-lg text-warm-gray hover:text-charcoal transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
          <div>
            <label className="block font-medium text-warm-gray mb-1">{tr("auto.daa19036")}</label>
            <div className="relative">
              <Tag className="w-4 h-4 text-warm-gray absolute right-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                aria-label={tr("auto.daa19036")}
                className={`w-full pr-10 pl-4 py-2.5 bg-ivory border ${
                  errors.code ? "border-burgundy" : "border-slate-200"
                } rounded-xl text-xs font-mono font-bold uppercase focus:outline-none focus:border-gold text-charcoal`}
              />
            </div>
            {errors.code && <p className="text-[11px] font-bold text-burgundy mt-1">{errors.code}</p>}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-medium text-warm-gray mb-1">{tr("auto.43ea215a")}</label>
              <div className="grid grid-cols-2 gap-2 p-1 bg-ivory rounded-xl border border-slate-200">
                <button
                  type="button"
                  onClick={() => setType("PERCENTAGE")}
                  className={`flex items-center justify-center gap-1.5 py-2 text-xs font-bold rounded-lg transition-all ${
                    type === "PERCENTAGE" ? "bg-surface text-charcoal shadow-xs" : "text-warm-gray"
                  }`}
                >
                  <Percent className="w-3.5 h-3.5" />
                  <span>{tr("auto.90227f64")}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setType("FIXED_AMOUNT")}
                  className={`flex items-center justify-center gap-1.5 py-2 text-xs font-bold rounded-lg transition-all ${
                    type === "FIXED_AMOUNT" ? "bg-surface text-charcoal shadow-xs" : "text-warm-gray"
                  }`}
                >
                  <Banknote className="w-3.5 h-3.5" />
                  <span>{tr("auto.98046ae9")}</span>
                </button>
              </div>
            </div>

            <div>
              <label className="block font-medium text-warm-gray mb-1">
                {tr("auto.1bf7e60d")}
                {type === "PERCENTAGE" ? "%" : tr("auto.5c54bb48")}) *
              </label>
              <div className="relative">
                <input
                  type="number"
                  step={type === "PERCENTAGE" ? "1" : "0.5"}
                  min="1"
                  max={type === "PERCENTAGE" ? "100" : undefined}
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                  placeholder={type === "PERCENTAGE" ? tr("auto.b756f8fd") : tr("auto.218b2d4d")}
                  className={`w-full pr-4 pl-4 py-2.5 bg-ivory border ${
                    errors.value ? "border-burgundy" : "border-slate-200"
                  } rounded-xl text-xs focus:outline-none focus:border-gold text-charcoal`}
                />
              </div>
              {errors.value && <p className="text-[11px] font-bold text-burgundy mt-1">{errors.value}</p>}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-medium text-warm-gray mb-1">{tr("auto.2bf83f99")}</label>
              <input
                type="number"
                min="0"
                value={minOrderAmount}
                onChange={(e) => setMinOrderAmount(e.target.value)}
                placeholder="0"
                className="w-full px-4 py-2.5 bg-ivory border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-gold text-charcoal"
              />
              {errors.minOrderAmount && <p className="text-red-600 text-[11px] mt-1">{errors.minOrderAmount}</p>}
            </div>

            <div>
              <label className="block font-medium text-warm-gray mb-1">{tr("auto.50b53f24")}</label>
              <input
                type="number"
                min="1"
                value={usagePerCustomer}
                onChange={(e) => setUsagePerCustomer(e.target.value)}
                aria-label={tr("auto.50b53f24")}
                className="w-full px-4 py-2.5 bg-ivory border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-gold text-charcoal"
              />
              {errors.usagePerCustomer && (
                <p className="text-[11px] font-bold text-burgundy mt-1">{errors.usagePerCustomer}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-medium text-warm-gray mb-1">{tr("auto.fd173b6d")}</label>
              <div className="relative">
                <Calendar className="w-4 h-4 text-warm-gray absolute right-3.5 top-1/2 -translate-y-1/2" />
                <DateInput
                  type="date"
                  value={expiresAt}
                  onChange={(e) => setExpiresAt(e.target.value)}
                  className="w-full pr-10 pl-4 py-2.5 bg-ivory border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-gold text-charcoal"
                />
              </div>
            </div>

            <div>
              <label className="block font-medium text-warm-gray mb-1">{tr("auto.849b4337")}</label>
              <div className="relative">
                <Hash className="w-4 h-4 text-warm-gray absolute right-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="number"
                  min="1"
                  value={usageLimit}
                  onChange={(e) => setUsageLimit(e.target.value)}
                  placeholder={tr("auto.98ff41e9")}
                  className={`w-full pr-10 pl-4 py-2.5 bg-ivory border ${
                    errors.usageLimit ? "border-burgundy" : "border-slate-200"
                  } rounded-xl text-xs focus:outline-none focus:border-gold text-charcoal`}
                />
              </div>
              {errors.usageLimit && <p className="text-[11px] font-bold text-burgundy mt-1">{errors.usageLimit}</p>}
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
            <button type="button" onClick={onClose} disabled={isLoading} className="btn-secondary text-xs">
              {tr("auto.e776b020")}
            </button>
            <button type="submit" disabled={isLoading} className="btn-primary text-xs flex items-center gap-2">
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{tr("auto.fb54c5e4")}</span>
                </>
              ) : (
                <span>{tr("auto.9d4d0783")}</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default CouponFormModal;
