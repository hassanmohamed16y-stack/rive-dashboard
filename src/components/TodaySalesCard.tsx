import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Target } from "lucide-react";
import { getTodaySales, type TodaySales } from "../api/pushApi";
import { locale } from "../i18n/tr";

/** Today's real sales (Cairo day) with the daily goal, if one is set. */
export const TodaySalesCard: React.FC = () => {
  const { t } = useTranslation();
  const [data, setData] = useState<TodaySales | null>(null);

  useEffect(() => {
    getTodaySales()
      .then((d) => {
        if (d && typeof d.revenue === "number" && typeof d.orders === "number") setData(d);
      })
      .catch(() => undefined);
  }, []);

  if (!data) return null;
  const money = (n: number) => `${n.toLocaleString(locale(), { maximumFractionDigits: 2 })} ${t("appCod.currency")}`;

  return (
    <section
      data-testid="today-sales"
      className="bg-surface dark:bg-slate-900 p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs"
    >
      <h2 className="font-heading text-base font-bold text-charcoal dark:text-white flex items-center gap-2 mb-3">
        <Target className="w-5 h-5 text-gold" /> {t("appReports.today")}
      </h2>
      <p className="text-2xl font-bold text-charcoal dark:text-white">{money(data.revenue)}</p>
      <p className="text-xs text-warm-gray">{t("appCod.orders", { count: data.orders })}</p>
      {data.target !== null && data.progressPercent !== null ? (
        <div className="mt-3 space-y-1">
          <div
            className="h-2 rounded-full bg-ivory dark:bg-slate-800 overflow-hidden"
            role="progressbar"
            aria-valuenow={data.progressPercent}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div className="h-full bg-gold" style={{ width: `${data.progressPercent}%` }} />
          </div>
          <p className="text-[11px] text-warm-gray">
            {t("appReports.ofTarget", { percent: data.progressPercent, target: money(data.target) })}
          </p>
        </div>
      ) : (
        <p className="text-[11px] text-warm-gray mt-2">{t("appReports.noTarget")}</p>
      )}
    </section>
  );
};

export default TodaySalesCard;
