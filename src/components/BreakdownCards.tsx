import React, { useEffect, useState } from "react";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { getDashboardBreakdowns, type BreakdownItem, type DashboardBreakdowns, type KpiPeriod } from "../api/statsApi";
import { directionOf } from "../utils/direction";
import { tr, locale } from "../i18n/tr";

interface Props {
  period: KpiPeriod;
  reloadKey?: number;
}

const nf = (n: number, max = 0) => new Intl.NumberFormat(locale(), { maximumFractionDigits: max }).format(n);

const Change: React.FC<{ pct: number | null }> = ({ pct }) => {
  const dir = directionOf(pct);
  if (dir === "none")
    return (
      <span className="text-[11px] text-[#786556]" aria-label={tr("stats.cards.noPrevious")}>
        —
      </span>
    );
  const tone = dir === "up" ? "text-[#3E6B4B]" : dir === "down" ? "text-[#A94438]" : "text-[#786556]";
  const Icon = dir === "up" ? ArrowUpRight : dir === "down" ? ArrowDownRight : Minus;
  return (
    <span className={`inline-flex items-center text-[11px] font-bold ${tone}`} data-direction={dir}>
      <Icon className="w-3.5 h-3.5" aria-hidden="true" />
      {dir === "flat" ? "0" : nf(Math.abs(pct ?? 0), 1)}%
    </span>
  );
};

const List: React.FC<{
  testId: string;
  title: string;
  rows: BreakdownItem[];
  format: (r: BreakdownItem) => string;
  label?: (r: BreakdownItem) => string;
}> = ({ testId, title, rows, format, label }) => (
  <section
    data-testid={testId}
    aria-label={title}
    className="rounded-[20px] border border-[#EFE5DC]/70 dark:border-slate-800 bg-[#FFFBF7] dark:bg-[#27201B] p-4 shadow-[0_6px_24px_rgba(120,85,55,0.06)]"
  >
    <h3 className="text-xs font-semibold text-[#786556] dark:text-[#B3A294] mb-2">{title}</h3>
    {rows.length === 0 ? (
      <p className="text-xs text-[#786556]">{tr("stats.cards.noRows")}</p>
    ) : (
      <ol className="space-y-2">
        {rows.map((r) => (
          <li key={r.key} className="flex items-center justify-between gap-2 text-sm" data-testid={`${testId}-row`}>
            <span className="min-w-0 truncate text-[#5A3E2B] dark:text-[#F3EDE7]">{label ? label(r) : r.label}</span>
            <span className="flex items-center gap-2 shrink-0">
              <span className="font-bold text-[#5A3E2B] dark:text-[#F3EDE7]">{format(r)}</span>
              <Change pct={r.changePct} />
            </span>
          </li>
        ))}
      </ol>
    )}
  </section>
);

/**
 * D4: "today at a glance" strip, then best sellers, top cities and the payment split, all with the previous-period change.
 * A failed request shows nothing alarming (the main cards above carry the error state).
 */
export const BreakdownCards: React.FC<Props> = ({ period, reloadKey = 0 }) => {
  const [data, setData] = useState<DashboardBreakdowns | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    setFailed(false);
    getDashboardBreakdowns(period)
      .then((d) => alive && setData(d))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [period, reloadKey]);

  if (failed || !data) return null;
  const t = data.today;
  const lastOrder = t.lastOrderAt
    ? new Date(t.lastOrderAt).toLocaleTimeString(locale(), {
        timeZone: "Africa/Cairo",
        hour: "2-digit",
        minute: "2-digit",
      })
    : null;
  const method = (r: BreakdownItem) => {
    const k = `stats.cards.method.${r.key}`;
    const text = tr(k);
    return text === k ? r.key : text;
  };

  return (
    <div className="space-y-3" data-testid="breakdowns">
      <div
        data-testid="today-glance"
        className="rounded-[20px] border border-[#C9A27E]/40 bg-[#C9A27E]/10 p-4 flex flex-wrap items-center justify-between gap-3"
      >
        <span className="text-xs font-bold text-[#5A3E2B] dark:text-[#F3EDE7]">{tr("stats.cards.todayGlance")}</span>
        <span className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-[#5A3E2B] dark:text-[#F3EDE7]">
          <span data-testid="today-glance-revenue" className="font-bold">
            {nf(t.revenue, 2)} {tr("auto.5c54bb48")}
          </span>
          <span data-testid="today-glance-orders">
            {nf(t.orders)} {tr("stats.cards.orders")}
          </span>
          <span data-testid="today-glance-last" className="text-[#786556]">
            {lastOrder ? tr("stats.cards.lastOrder", { time: lastOrder }) : tr("stats.cards.noOrderToday")}
          </span>
        </span>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        <List
          testId="top-products"
          title={tr("stats.cards.topProducts")}
          rows={data.topProducts}
          format={(r) => nf(r.current)}
        />
        <List
          testId="top-cities"
          title={tr("stats.cards.topCities")}
          rows={data.topCities}
          format={(r) => `${nf(r.current, 2)} ${tr("auto.5c54bb48")}`}
        />
        <List
          testId="payment-split"
          title={tr("stats.cards.paymentSplit")}
          rows={data.paymentSplit}
          label={method}
          format={(r) => `${nf(r.current)} (${nf(r.sharePct ?? 0, 1)}%)`}
        />
      </div>
    </div>
  );
};

export default BreakdownCards;
