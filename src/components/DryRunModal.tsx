import React from "react";
import { AlertTriangle, CheckCircle, X, Eye, ArrowLeftRight } from "lucide-react";
import { formatTextDisplay } from "../utils/userUtils";
import { tr } from "../i18n/tr";

export interface DryRunItemPreview {
  id: string;
  name: unknown;
  oldValue?: unknown;
  newValue?: unknown;
}

export interface DryRunModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description?: string;
  actionType: "delete" | "update_price" | "update_status" | "custom";
  affectedCount: number;
  itemsPreview?: DryRunItemPreview[];
  isLoading?: boolean;
}

export const DryRunModal: React.FC<DryRunModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  title,
  description,
  actionType,
  affectedCount,
  itemsPreview = [],
  isLoading = false,
}) => {
  if (!isOpen) return null;

  const isDelete = actionType === "delete";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div className="bg-surface dark:bg-slate-900 rounded-2xl max-w-xl w-full border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden flex flex-col max-h-[90vh] text-charcoal dark:text-slate-100">
        <div className="p-5 flex items-center justify-between border-b border-slate-100 dark:border-slate-800 bg-ivory dark:bg-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-charcoal text-gold flex items-center justify-center">
              <Eye className="w-4 h-4" />
            </div>
            <div>
              <span className="text-[10px] font-bold text-warm-gray uppercase tracking-wider block">
                {tr("auto.c17ea83a")}
              </span>
              <h3 className="font-heading font-bold text-base text-charcoal dark:text-white mt-0.5">{title}</h3>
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

        <div className="p-6 space-y-4 overflow-y-auto flex-1 text-xs">
          {description && <p className="text-warm-gray dark:text-slate-300 leading-relaxed">{description}</p>}

          <div className="p-4 bg-ivory dark:bg-slate-800/60 rounded-xl border border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertTriangle className={`w-4 h-4 ${isDelete ? "text-burgundy" : "text-amber-gold"}`} />
              <span className="font-bold text-charcoal dark:text-slate-300">{tr("auto.67c08302")}</span>
            </div>
            <span
              className={`px-3 py-1 font-bold text-xs rounded-full ${
                isDelete ? "bg-burgundy/10 text-burgundy" : "bg-amber-gold/10 text-amber-gold"
              }`}
            >
              {affectedCount} {tr("auto.931f9151")}
            </span>
          </div>

          {itemsPreview.length > 0 && (
            <div className="space-y-2">
              <span className="font-bold text-warm-gray block">{tr("auto.0de32f5e")}</span>

              <div className="max-h-48 overflow-y-auto space-y-2 pr-1">
                {itemsPreview.map((item, idx) => {
                  const itemId = formatTextDisplay(item.id) || `item-${idx}`;
                  const itemName = formatTextDisplay(item.name, tr("auto.130b66bd"));
                  const oldValText = item.oldValue !== undefined ? formatTextDisplay(item.oldValue) : undefined;
                  const newValText = item.newValue !== undefined ? formatTextDisplay(item.newValue) : undefined;

                  return (
                    <div
                      key={itemId}
                      className="p-3 bg-ivory dark:bg-slate-800/80 rounded-xl border border-slate-200 text-xs flex items-center justify-between gap-3"
                    >
                      <span className="font-bold text-charcoal dark:text-slate-200 truncate max-w-[200px]">
                        {itemName}
                      </span>

                      {(oldValText !== undefined || newValText !== undefined) && (
                        <div className="flex items-center gap-2 text-[11px] shrink-0 font-mono">
                          {oldValText !== undefined && (
                            <span className="line-through text-warm-gray">{oldValText}</span>
                          )}
                          <ArrowLeftRight className="w-3 h-3 text-warm-gray" />
                          {newValText !== undefined && (
                            <span className="font-bold text-charcoal dark:text-gold">{newValText}</span>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="p-5 bg-ivory dark:bg-slate-800/50 border-t border-slate-100 flex items-center justify-end gap-3">
          <button type="button" onClick={onClose} disabled={isLoading} className="btn-secondary text-xs">
            {tr("auto.e776b020")}
          </button>

          <button
            type="button"
            onClick={onConfirm}
            disabled={isLoading}
            className={`btn-primary text-xs flex items-center gap-2 ${isDelete ? "bg-burgundy hover:bg-red-800" : ""}`}
          >
            {isLoading ? (
              <span>{tr("auto.06c685d2")}</span>
            ) : (
              <>
                <CheckCircle className="w-4 h-4" />
                <span>{tr("auto.2768de9e")}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

export default DryRunModal;
