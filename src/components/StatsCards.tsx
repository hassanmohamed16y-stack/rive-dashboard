import React, { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Banknote, Package, RefreshCw, ShoppingBag, Users, XCircle, Wallet } from "lucide-react";
import StatCard from "./StatCard";
import { getDashboardKpis, type DashboardKpis, type KpiKey, type KpiPeriod } from "../api/statsApi";
import { cairoDayEndIso, cairoDayStartIso } from "../utils/cairoDay";
import { tr, locale } from "../i18n/tr";

interface Props {
  period: KpiPeriod;
  /** bump to reload (the page's refresh button) */
  reloadKey?: number;
}

const fmtNumber = (n: number | null, max = 0) =>
  n === null ? null : new Intl.NumberFormat(locale(), { maximumFractionDigits: max }).format(n);
const fmtMoney = (n: number | null) => (n === null ? null : `${fmtNumber(n, 2)} ${tr("auto.5c54bb48")}`);
const fmtPercent = (n: number | null) => (n === null ? null : `${fmtNumber(n, 1)}%`);

/**
 * D1: the top cards with the previous-period comparison, a trend line and a tap target that opens the matching list for the
 * same Cairo days. Loading = skeletons, failure = a message with a retry button (never zeros), no orders yet = no fake growth.
 */
export const StatsCards: React.FC<Props> = ({ period, reloadKey = 0 }) => {
  const [data, setData] = useState<DashboardKpis | null>(null);
  const [state, setState] = useState<"loading" | "error" | "ready">("loading");
  const [retry, setRetry] = useState(0);

  const load = useCallback(() => {
    let alive = true;
    setState("loading");
    getDashboardKpis(period)
      .then((d) => {
        if (!alive) return;
        setData(d);
        setState("ready");
      })
      .catch(() => {
        if (alive) setState("error");
      });
    return () => {
      alive = false;
    };
  }, [period]);

  useEffect(() => load(), [load, reloadKey, retry]);

  if (state === "loading") {
    return (
      <div
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3"
        data-testid="stats-cards-loading"
        aria-busy="true"
      >
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="min-h-[132px] rounded-[20px] bg-[#F5EBE1] dark:bg-[#342B23] animate-pulse" />
        ))}
      </div>
    );
  }

  if (state === "error" || !data) {
    return (
      <div
        role="alert"
        data-testid="stats-cards-error"
        className="p-4 bg-[#A94438]/10 border border-[#A94438]/30 rounded-[20px] text-[#A94438] flex items-center justify-between gap-3"
      >
        <span className="flex items-center gap-2 text-xs font-semibold">
          <AlertTriangle className="w-5 h-5 shrink-0" aria-hidden="true" />
          {tr("stats.cards.loadFailed")}
        </span>
        <button
          type="button"
          onClick={() => setRetry((n) => n + 1)}
          className="btn-primary text-xs inline-flex items-center gap-1.5 min-h-[40px]"
        >
          <RefreshCw className="w-4 h-4" aria-hidden="true" />
          {tr("auto.2e47b5f2")}
        </button>
      </div>
    );
  }

  const m = data.metrics;
  const range = `startDate=${encodeURIComponent(cairoDayStartIso(data.from))}&endDate=${encodeURIComponent(cairoDayEndIso(data.to))}`;
  const vals = (k: KpiKey) => m[k].series.map((p) => p.value);
  const noOrdersYet = (m.orders.current ?? 0) === 0 && (m.orders.previous ?? 0) === 0;
  const compare = data.period === "today" && data.previous.until ? tr("stats.cards.vsSameHours") : undefined;
  const emptyNote = noOrdersYet ? tr("stats.cards.noOrders") : undefined;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3" data-testid="stats-cards">
      <StatCard
        testId="card-revenue"
        label={tr("stats.cards.revenue")}
        icon={<Banknote className="w-5 h-5" />}
        value={fmtMoney(m.revenue.current)}
        changePct={m.revenue.changePct}
        series={vals("revenue")}
        compareLabel={compare}
        to={`/dashboard/orders?${range}`}
        note={emptyNote}
      />
      <StatCard
        testId="card-orders"
        label={tr("stats.cards.orders")}
        icon={<ShoppingBag className="w-5 h-5" />}
        value={fmtNumber(m.orders.current)}
        changePct={m.orders.changePct}
        series={vals("orders")}
        compareLabel={compare}
        to={`/dashboard/orders?${range}`}
        note={emptyNote}
      />
      <StatCard
        testId="card-aov"
        label={tr("stats.cards.averageOrderValue")}
        icon={<Wallet className="w-5 h-5" />}
        value={fmtMoney(m.averageOrderValue.current)}
        changePct={m.averageOrderValue.changePct}
        series={vals("averageOrderValue")}
        compareLabel={compare}
        to={`/dashboard/orders?${range}`}
        note={m.averageOrderValue.current === null ? tr("stats.cards.noPaidOrders") : undefined}
      />
      <StatCard
        testId="card-new-customers"
        label={tr("stats.cards.newCustomers")}
        icon={<Users className="w-5 h-5" />}
        value={fmtNumber(m.newCustomers.current)}
        changePct={m.newCustomers.changePct}
        series={vals("newCustomers")}
        compareLabel={compare}
        to="/dashboard/customers"
      />
      <StatCard
        testId="card-cancelled"
        label={tr("stats.cards.cancelledRate")}
        icon={<XCircle className="w-5 h-5" />}
        value={fmtPercent(m.cancelledRate.current)}
        changePct={m.cancelledRate.changePct}
        upIsBad
        series={vals("cancelledRate")}
        compareLabel={compare}
        to={`/dashboard/orders?status=cancelled&${range}`}
        note={m.cancelledRate.current === null ? tr("stats.cards.noOrders") : undefined}
      />
      <StatCard
        testId="card-low-stock"
        label={tr("stats.cards.lowStock")}
        icon={<Package className="w-5 h-5" />}
        value={fmtNumber(m.lowStock.current)}
        changePct={null}
        upIsBad
        series={[]}
        to="/dashboard/stock"
        note={tr("stats.cards.lowStockNote")}
      />
    </div>
  );
};

export default StatsCards;
