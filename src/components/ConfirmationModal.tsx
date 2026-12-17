import React from "react";
import { AlertTriangle, X } from "lucide-react";
import { tr } from "../i18n/tr";

interface ConfirmationModalProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  isLoading?: boolean;
  requireDoubleConfirmation?: boolean;
  requiredConfirmationWord?: string;
  onConfirm: () => void;
  onClose: () => void;
}

export const ConfirmationModal: React.FC<ConfirmationModalProps> = ({
  isOpen,
  title,
  message,
  confirmText = tr("auto.911aafd4"),
  cancelText = tr("auto.e776b020"),
  isLoading = false,
  requireDoubleConfirmation = false,
  requiredConfirmationWord = tr("auto.911aafd4"),
  onConfirm,
  onClose,
}) => {
  const [typedWord, setTypedWord] = React.useState("");

  React.useEffect(() => {
    if (!isOpen) {
      setTypedWord("");
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const isButtonDisabled = isLoading || (requireDoubleConfirmation && typedWord.trim() !== requiredConfirmationWord);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div className="bg-surface dark:bg-slate-900 rounded-2xl shadow-xl max-w-md w-full overflow-hidden border border-slate-200 dark:border-slate-800 text-charcoal dark:text-slate-100">
        <div className="flex items-center justify-between p-5 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-burgundy/10 text-burgundy flex items-center justify-center">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <h3 className="font-heading font-bold text-base text-charcoal dark:text-white">{title}</h3>
          </div>
          <button
            onClick={onClose}
            disabled={isLoading}
            className="p-1 rounded-lg text-warm-gray hover:text-charcoal transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-3">
          <p className="text-xs text-warm-gray dark:text-slate-300 leading-relaxed">{message}</p>

          {requireDoubleConfirmation && (
            <div className="pt-2 border-t border-slate-100 space-y-1.5">
              <label className="block text-xs font-bold text-burgundy">{tr("auto.e5acd29a")}</label>
              <p className="text-[11px] text-warm-gray">
                {tr("auto.b7760ed6")} <strong className="text-charcoal">"{requiredConfirmationWord}"</strong>{" "}
                {tr("auto.f935041c")}
              </p>
              <input
                type="text"
                value={typedWord}
                onChange={(e) => setTypedWord(e.target.value)}
                placeholder={tr("auto.680b256f", { v0: requiredConfirmationWord })}
                className="w-full px-3 py-2 bg-ivory border border-slate-200 rounded-xl text-xs font-bold text-charcoal focus:outline-none focus:border-gold"
              />
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 p-5 bg-ivory/50 dark:bg-slate-800/40 border-t border-slate-100 dark:border-slate-800">
          <button type="button" onClick={onClose} disabled={isLoading} className="btn-secondary text-xs">
            {cancelText}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isButtonDisabled}
            className="btn-primary text-xs bg-burgundy hover:bg-red-800 disabled:opacity-50"
          >
            {isLoading ? tr("auto.06c685d2") : confirmText}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ConfirmationModal;
