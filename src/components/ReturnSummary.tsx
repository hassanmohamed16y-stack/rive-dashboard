import React from "react";
import type { ReturnRequest } from "../api/returnsApi";
import { locale, tr } from "../i18n/tr";

const when = (iso?: string | null) =>
  iso
    ? new Date(iso).toLocaleString(locale(), {
        timeZone: "Africa/Cairo",
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      })
    : null;

/** What happened to a return so far: receipt, inspection and decision, each with its time and note. */
export const ReturnSummary: React.FC<{ row: ReturnRequest }> = ({ row }) => {
  const steps: Array<{ key: string; at: string | null; text: string | null; extra?: string }> = [
    { key: "received", at: when(row.receivedAt), text: row.receivedNote ?? null },
    {
      key: "inspected",
      at: when(row.inspectedAt),
      text: row.inspectionNote ?? null,
      extra: row.inspectionResult ? tr(`appReturns.result${row.inspectionResult}`) : undefined,
    },
    {
      key: row.status === "REJECTED" ? "rejected" : "approved",
      // Before Phase 4C a decision could come before receipt: shown only with a decision note.
      at: row.decisionNote || row.status === "REJECTED" ? when(row.decidedAt) : null,
      text: row.decisionNote ?? null,
    },
  ];
  const done = steps.filter((s) => s.at);
  if (done.length === 0) return null;
  return (
    <ol className="space-y-1 text-xs" data-testid="return-summary">
      {done.map((s) => (
        <li key={s.key} data-step={s.key} className="text-charcoal dark:text-slate-200">
          <span className="font-semibold">{tr(`appReturns.step.${s.key}`)}</span>
          {s.extra && <span className="font-semibold"> · {s.extra}</span>}
          <span className="text-warm-gray"> · {s.at}</span>
          {s.text && <span className="block text-warm-gray break-words">“{s.text}”</span>}
        </li>
      ))}
    </ol>
  );
};

export default ReturnSummary;
