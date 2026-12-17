import React, { useRef, useState } from "react";
import { X } from "lucide-react";
import {
  RETURN_ACTION_PERMISSION,
  RETURN_NOTE_MAX,
  RETURN_NOTE_MIN,
  RETURN_NOTE_REQUIRED,
  returnActionsFor,
  runReturnAction,
  type InspectionResult,
  type ReturnAction,
  type ReturnRequest,
} from "../api/returnsApi";
import { useRole } from "../context/RoleContext";
import { tr } from "../i18n/tr";
import { getReturnErrorMessage } from "../utils/returnErrors";

interface Props {
  row: ReturnRequest;
  /** Called after the server accepted a step; reload from the server there. */
  onDone: (updated: ReturnRequest) => void | Promise<void>;
  onError?: (message: string) => void;
}

/**
 * The next steps of a return (Phase 4C): received -> inspected -> approved / rejected -> closed.
 * Only the steps the backend allows from this state, and only those this admin's permissions
 * allow. Each step opens a small form: inspection needs a result, inspection / approval /
 * rejection need a note. One request per submit; the server decides.
 */
export const ReturnActions: React.FC<Props> = ({ row, onDone, onError }) => {
  const { hasPermission } = useRole();
  const [action, setAction] = useState<ReturnAction | null>(null);
  const [note, setNote] = useState("");
  const [result, setResult] = useState<InspectionResult | "">("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);

  const actions = returnActionsFor(row).filter((a) => hasPermission(RETURN_ACTION_PERMISSION[a]));
  if (actions.length === 0) return null;

  const open = (a: ReturnAction) => {
    setAction(a);
    setNote("");
    setResult("");
    setError(null);
  };
  const close = () => {
    if (!busy) setAction(null);
  };

  const trimmed = note.trim();
  const noteOk = action
    ? RETURN_NOTE_REQUIRED.has(action)
      ? trimmed.length >= RETURN_NOTE_MIN && trimmed.length <= RETURN_NOTE_MAX
      : trimmed.length <= RETURN_NOTE_MAX
    : false;
  const valid = Boolean(action) && noteOk && (action !== "inspect" || result !== "");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!action || !valid || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      const updated = await runReturnAction(row.id, action, {
        note: trimmed || undefined,
        result: result || undefined,
      });
      setAction(null);
      await onDone(updated);
    } catch (err) {
      const message = getReturnErrorMessage(err, tr("appReturns.failed"));
      setError(message);
      onError?.(message);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  return (
    <>
      <div className="flex flex-wrap gap-2" data-testid="return-actions">
        {actions.map((a) => (
          <button
            key={a}
            type="button"
            data-testid={`return-action-${a}`}
            className={a === "reject" ? "text-xs text-burgundy" : "btn-primary text-xs"}
            onClick={() => open(a)}
          >
            {tr(`appReturns.do.${a}`)}
          </button>
        ))}
      </div>

      {action && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby="return-action-title"
            data-testid="return-action-dialog"
            data-action={action}
            onSubmit={(e) => void submit(e)}
            className="bg-surface dark:bg-slate-900 rounded-2xl shadow-xl max-w-lg w-full overflow-hidden border border-slate-200 dark:border-slate-800 text-charcoal dark:text-slate-100 max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between p-5 border-b border-slate-100 dark:border-slate-800">
              <h3 id="return-action-title" className="font-heading font-bold text-base text-charcoal dark:text-white">
                {tr(`appReturns.do.${action}`)}
                {row.order?.orderNumber ? ` · ${row.order.orderNumber}` : ""}
              </h3>
              <button
                type="button"
                onClick={close}
                disabled={busy}
                aria-label={tr("appReturns.dialog.cancel")}
                className="p-1 rounded-lg text-warm-gray hover:text-charcoal transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs">
              <p className="text-warm-gray leading-relaxed">{tr(`appReturns.dialog.explain.${action}`)}</p>

              {action === "inspect" && (
                <fieldset className="space-y-2">
                  <legend className="font-semibold mb-1">{tr("appReturns.dialog.result")}</legend>
                  {(["PASSED", "FAILED"] as InspectionResult[]).map((r) => (
                    <label key={r} className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="radio"
                        name="inspection-result"
                        value={r}
                        checked={result === r}
                        onChange={() => setResult(r)}
                      />
                      <span>{tr(`appReturns.result${r}`)}</span>
                    </label>
                  ))}
                </fieldset>
              )}

              <label className="block space-y-1">
                <span className="font-semibold">
                  {tr(
                    RETURN_NOTE_REQUIRED.has(action)
                      ? "appReturns.dialog.noteRequired"
                      : "appReturns.dialog.noteOptional",
                  )}
                </span>
                <textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  maxLength={RETURN_NOTE_MAX}
                  rows={3}
                  className="w-full px-3 py-2 bg-ivory dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:border-gold"
                />
              </label>

              {error && (
                <p role="alert" data-testid="return-action-error" className="text-red-700 dark:text-red-300">
                  {error}
                </p>
              )}
            </div>
            <div className="flex justify-end gap-2 p-5 border-t border-slate-100 dark:border-slate-800">
              <button type="button" className="btn-secondary text-xs" onClick={close} disabled={busy}>
                {tr("appReturns.dialog.cancel")}
              </button>
              <button
                type="submit"
                className="btn-primary text-xs"
                disabled={!valid || busy}
                data-testid="return-action-submit"
              >
                {busy ? tr("appReturns.dialog.saving") : tr(`appReturns.do.${action}`)}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
};

export default ReturnActions;
