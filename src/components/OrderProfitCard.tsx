import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { TrendingUp } from "lucide-react";
import { getOrderProfit, type OrderProfit } from "../api/pushApi";
import { locale } from "../i18n/tr";

/** Order profit after product cost (admins with products.edit). Never guesses a missing cost. */
export const OrderProfitCard: React.FC<{ orderId: string }> = ({ orderId }) => {
  const { t } = useTranslation();
  const [data, setData] = useState<OrderProfit | null>(null);

  useEffect(() => {
    getOrderProfit(orderId)
      .then((d) => {
        // Only show a real answer from the server; anything else hides the card.
        if (d && typeof d.revenue === "number" && typeof d.cost === "number" && Array.isArray(d.missingCostProducts))
          setData(d);
      })
      .catch(() => undefined);
  }, [orderId]);

  if (!data) return null;
  const money = (n: number) => `${n.toLocaleString(locale(), { maximumFractionDigits: 2 })} ${t("appCod.currency")}`;

  return (
    <section
      data-testid="order-profit"
      className="bg-surface rounded-2xl p-5 border border-slate-200/80 shadow-xs space-y-2 print:hidden"
    >
      <h3 className="font-heading text-sm font-bold text-charcoal flex items-center gap-2">
        <TrendingUp className="w-4 h-4 text-gold" /> {t("appReports.profitTitle")}
      </h3>
      {data.profit === null ? (
        <p className="text-xs text-amber-gold">
          {t("appReports.missingCost", { names: data.missingCostProducts.join("، ") })}
        </p>
      ) : (
        <>
          <p className="text-lg font-bold text-charcoal">
            {money(data.profit)} {/* P2d-16: no margin from the server = show nothing, never a made-up 0% */}
            {typeof data.marginPercent === "number" && (
              <span className="text-xs text-warm-gray">({data.marginPercent}%)</span>
            )}
          </p>
          <p className="text-[11px] text-warm-gray">
            {t("appReports.profitDetail", { revenue: money(data.revenue), cost: money(data.cost) })}
          </p>
        </>
      )}
    </section>
  );
};

export default OrderProfitCard;
