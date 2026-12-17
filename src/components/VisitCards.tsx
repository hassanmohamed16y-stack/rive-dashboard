import React, { useEffect, useState } from "react";
import { Percent, Users } from "lucide-react";
import StatCard from "./StatCard";
import { getDashboardVisits, type DashboardVisits, type KpiPeriod } from "../api/statsApi";
import { tr, locale } from "../i18n/tr";

interface Props {
  period: KpiPeriod;
  reloadKey?: number;
}

const fmt = (n: number | null, max = 0) =>
  n === null ? null : new Intl.NumberFormat(locale(), { maximumFractionDigits: max }).format(n);

/**
 * D3: visitors and conversion rate with the same badge and trend as the D1 cards. Only visitors who accepted analytics are counted, so the
 * conversion note says the rate reads higher than the truth; below the minimum number of visitors the rate is replaced by "not enough
 * data" (never a misleading figure). A failure or an empty counter shows nothing alarming: the cards simply stay out of the way.
 */
export const VisitCards: React.FC<Props> = ({ period, reloadKey = 0 }) => {
  const [data, setData] = useState<DashboardVisits | null>(null);
  const [state, setState] = useState<"loading" | "error" | "ready">("loading");

  useEffect(() => {
    let alive = true;
    setState("loading");
    getDashboardVisits(period)
      .then((d) => {
        if (!alive) return;
        setData(d);
        setState("ready");
      })
      .catch(() => alive && setState("error"));
    return () => {
      alive = false;
    };
  }, [period, reloadKey]);

  if (state === "loading") {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" data-testid="visit-cards-loading" aria-busy="true">
        {[0, 1].map((i) => (
          <div key={i} className="min-h-[132px] rounded-[20px] bg-[#F5EBE1] dark:bg-[#342B23] animate-pulse" />
        ))}
      </div>
    );
  }
  if (state === "error" || !data) {
    return (
      <p role="status" data-testid="visit-cards-error" className="text-xs text-[#786556]">
        {tr("stats.cards.visitsOff")}
      </p>
    );
  }

  const m = data.metrics;
  const nothing = (m.visitors.current ?? 0) === 0 && (m.visitors.previous ?? 0) === 0;
  const compare = data.previous === null ? tr("stats.cards.noPrevious") : undefined;
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" data-testid="visit-cards">
      <StatCard
        testId="card-visitors"
        label={tr("stats.cards.visitors")}
        icon={<Users className="w-5 h-5" />}
        value={fmt(m.visitors.current)}
        changePct={m.visitors.changePct}
        series={m.visitors.series.map((p) => p.value)}
        compareLabel={compare}
        to="/dashboard/orders"
        note={nothing ? tr("stats.cards.visitsOff") : undefined}
      />
      <StatCard
        testId="card-conversion"
        label={tr("stats.cards.conversionRate")}
        icon={<Percent className="w-5 h-5" />}
        value={data.enoughData ? `${fmt(m.conversionRate.current, 2)}%` : null}
        changePct={data.enoughData ? m.conversionRate.changePct : null}
        series={data.enoughData ? m.conversionRate.series.map((p) => p.value) : []}
        compareLabel={compare}
        to="/dashboard/orders"
        note={
          data.enoughData
            ? tr("stats.cards.conversionNote")
            : tr("stats.cards.notEnoughVisitors", { n: data.minVisitorsForRate })
        }
      />
    </div>
  );
};

export default VisitCards;
