import React from "react";
import { Link } from "react-router-dom";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import Sparkline from "./Sparkline";
import { tr, locale } from "../i18n/tr";

import { directionOf } from "../utils/direction";

interface Props {
  testId: string;
  label: string;
  icon: React.ReactNode;
  /** already formatted; null = no value (shows an em dash, never a fake zero) */
  value: string | null;
  changePct: number | null;
  /** true when a rise is bad news (cancelled rate, low stock): the colours swap */
  upIsBad?: boolean;
  series: Array<number | null>;
  to: string;
  /** a short caption such as "no orders in this period" shown under the number */
  note?: string;
  /** replaces the default "vs the previous period" caption (e.g. "same hours of yesterday") */
  compareLabel?: string;
}

const TONE = {
  good: "bg-[#3E6B4B]/15 text-[#3E6B4B]",
  bad: "bg-[#A94438]/15 text-[#A94438]",
  flat: "bg-[#786556]/10 text-[#786556]",
};

export const StatCard: React.FC<Props> = ({
  testId,
  label,
  icon,
  value,
  changePct,
  upIsBad,
  series,
  to,
  note,
  compareLabel,
}) => {
  const dir = directionOf(changePct);
  const tone = dir === "none" || dir === "flat" ? TONE.flat : (dir === "up") !== !!upIsBad ? TONE.good : TONE.bad;
  const pct =
    changePct === null ? "" : new Intl.NumberFormat(locale(), { maximumFractionDigits: 1 }).format(Math.abs(changePct));
  const Icon = dir === "up" ? ArrowUpRight : dir === "down" ? ArrowDownRight : Minus;
  const dirText =
    dir === "up"
      ? tr("stats.cards.up")
      : dir === "down"
        ? tr("stats.cards.down")
        : dir === "flat"
          ? tr("stats.cards.flat")
          : tr("stats.cards.noPrevious");
  return (
    <Link
      to={to}
      data-testid={testId}
      className="block min-h-[132px] rounded-[20px] border border-[#EFE5DC]/70 dark:border-slate-800 bg-[#FFFBF7] dark:bg-[#27201B] p-4 shadow-[0_6px_24px_rgba(120,85,55,0.06)] active:scale-[0.99] transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A27E]"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-[#786556] dark:text-[#B3A294]">{label}</span>
        <span
          className="w-9 h-9 rounded-full bg-[#C9A27E]/15 text-[#5A3E2B] dark:text-[#C9A27E] flex items-center justify-center"
          aria-hidden="true"
        >
          {icon}
        </span>
      </div>
      <div className="mt-2 flex items-end justify-between gap-2">
        <span
          className="font-heading text-2xl sm:text-3xl font-bold text-[#5A3E2B] dark:text-[#F3EDE7] leading-none"
          data-testid={`${testId}-value`}
        >
          {value ?? "—"}
        </span>
        <span
          className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-bold ${tone}`}
          data-testid={`${testId}-badge`}
          data-direction={dir}
        >
          {dir === "none" ? (
            <span aria-label={dirText}>—</span>
          ) : (
            <>
              <Icon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {dir === "flat" ? "0" : pct}%<span className="sr-only"> {dirText}</span>
              </span>
            </>
          )}
        </span>
      </div>
      {note ? (
        <p className="mt-1 text-[11px] text-[#786556] dark:text-[#B3A294]">{note}</p>
      ) : (
        <p className="mt-1 text-[11px] text-[#786556] dark:text-[#B3A294]">
          {compareLabel ?? tr("stats.cards.vsPrevious")}
        </p>
      )}
      <div className="mt-2">
        <Sparkline values={series} stroke={tone === TONE.bad ? "#A94438" : "#C9A27E"} />
      </div>
    </Link>
  );
};

export default StatCard;
