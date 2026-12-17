import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Keyboard, X } from "lucide-react";
import { tr } from "../i18n/tr";

export interface ShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  const shortcutsList = [
    { key: "1", action: tr("auto.6f7e6cca") },
    { key: "2", action: tr("auto.b1de33ec") },
    { key: "3", action: tr("auto.d8330ba8") },
    { key: "4", action: tr("auto.574ba243") },
    { key: "5", action: tr("auto.93ad0659") },
    { key: "6", action: tr("auto.b9414e1d") },
    { key: "7", action: tr("auto.69253b1d") },
    { key: "?", action: tr("auto.783c3b55") },
    { key: "Esc", action: tr("auto.e0b894d8") },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div className="bg-surface dark:bg-slate-900 rounded-2xl max-w-lg w-full border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden flex flex-col text-charcoal dark:text-slate-100">
        <div className="p-5 bg-ivory dark:bg-slate-800 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-charcoal text-gold flex items-center justify-center">
              <Keyboard className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-heading font-bold text-base text-charcoal dark:text-white">{tr("auto.982f509d")}</h3>
              <p className="text-xs text-warm-gray">{tr("auto.b353309e")}</p>
            </div>
          </div>

          <button onClick={onClose} className="p-1 rounded-lg text-warm-gray hover:text-charcoal transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-3 text-xs">
          {shortcutsList.map((item, idx) => (
            <div
              key={idx}
              className="flex items-center justify-between p-3 bg-ivory dark:bg-slate-800/60 rounded-xl border border-slate-200"
            >
              <span className="font-bold text-charcoal dark:text-slate-300">{item.action}</span>
              <kbd className="px-2.5 py-1 bg-surface border border-slate-300 rounded-lg text-charcoal font-mono font-bold">
                {item.key}
              </kbd>
            </div>
          ))}
        </div>

        <div className="p-4 bg-ivory border-t border-slate-100 flex justify-end">
          <button onClick={onClose} className="btn-primary text-xs">
            {tr("auto.a659a682")}
          </button>
        </div>
      </div>
    </div>
  );
};

export const useKeyboardShortcuts = () => {
  const [isShortcutsOpen, setIsShortcutsOpen] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable) {
        return;
      }

      if (e.key === "?" || (e.key === "/" && e.shiftKey)) {
        e.preventDefault();
        setIsShortcutsOpen((prev) => !prev);
        return;
      }

      if (e.key === "Escape") {
        setIsShortcutsOpen(false);
        return;
      }

      if (e.key === "1") navigate("/dashboard/stats");
      else if (e.key === "2") navigate("/dashboard/customers");
      else if (e.key === "3") navigate("/dashboard/products");
      else if (e.key === "4") navigate("/dashboard/orders");
      else if (e.key === "5") navigate("/dashboard/payments");
      else if (e.key === "6") navigate("/dashboard/coupons");
      else if (e.key === "7") navigate("/dashboard/settings");
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [navigate]);

  return {
    isShortcutsOpen,
    openShortcuts: () => setIsShortcutsOpen(true),
    closeShortcuts: () => setIsShortcutsOpen(false),
  };
};

export default ShortcutsModal;
