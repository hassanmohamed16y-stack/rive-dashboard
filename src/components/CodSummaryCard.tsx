import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Banknote, Truck } from "lucide-react";
import { getCodSummary, type CodSummary } from "../api/returnsApi";
import { locale } from "../i18n/tr";

/** Cash on delivery: money still with the carrier vs delivered in the last 30 days. Real totals only. */
export const CodSummaryCard: React.FC = () => {
  const { t } = useTranslation();
  const [data, setData] = useState<CodSummary | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    getCodSummary()
      .then((d) => {
        if (d && typeof d.inTransit?.amount === "number" && typeof d.deliveredLast30Days?.amount === "number")
          setData(d);
        else setFailed(true);
      })
      .catch(() => setFailed(true));
  }, []);

  const money = (n: number) => `${n.toLocaleString(locale(), { maximumFractionDigits: 2 })} ${t("appCod.currency")}`;

  return (
    <section
      className="bg-surface dark:bg-slate-900 p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs"
      aria-labelledby="cod-title"
      data-testid="cod-summary"
    >
      <h2 id="cod-title" className="font-heading text-base font-bold text-charcoal dark:text-white mb-4">
        {t("appCod.title")}
      </h2>
      {failed ? (
        <p className="text-xs text-warm-gray">{t("appCod.failed")}</p>
      ) : !data ? (
        <p className="text-xs text-warm-gray">…</p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="flex items-start gap-3">
            <Truck className="w-6 h-6 text-amber-gold shrink-0" />
            <div>
              <p className="text-xs text-warm-gray">{t("appCod.inTransit")}</p>
              <p className="text-lg font-bold text-charcoal dark:text-white">{money(data.inTransit.amount)}</p>
              <p className="text-[11px] text-warm-gray">{t("appCod.orders", { count: data.inTransit.orders })}</p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <Banknote className="w-6 h-6 text-sage shrink-0" />
            <div>
              <p className="text-xs text-warm-gray">{t("appCod.delivered")}</p>
              <p className="text-lg font-bold text-charcoal dark:text-white">
                {money(data.deliveredLast30Days.amount)}
              </p>
              <p className="text-[11px] text-warm-gray">
                {t("appCod.orders", { count: data.deliveredLast30Days.orders })}
              </p>
            </div>
          </div>
        </div>
      )}
      <p className="text-[11px] text-warm-gray mt-3">{t("appCod.note")}</p>
    </section>
  );
};

export default CodSummaryCard;
