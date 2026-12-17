import React, { useState, useEffect, useCallback } from "react";
import StatsCards from "../components/StatsCards";
import VisitCards from "../components/VisitCards";
import BreakdownCards from "../components/BreakdownCards";
import AttentionBlock from "../components/AttentionBlock";
import CodSummaryCard from "../components/CodSummaryCard";
import TodaySalesCard from "../components/TodaySalesCard";
import { useNavigate } from "react-router-dom";
import {
  BarChart3,
  ShoppingBag,
  Printer,
  AlertTriangle,
  RefreshCw,
  Clock,
  Award,
  Package,
  Users,
  Plus,
  Tag,
} from "lucide-react";
import {
  getTopProductsStats,
  getLowStockProductsStats,
  getRecentOrdersStats,
  type KpiPeriod,
  type TopProductStat,
  type LowStockProduct,
  type RecentOrderStat,
} from "../api/statsApi";
import { formatDateDisplay, formatPriceDisplay } from "../utils/userUtils";
import { tr } from "../i18n/tr";

export const StatsPage: React.FC = () => {
  const navigate = useNavigate();

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Stats States from Real Endpoints
  const [topProducts, setTopProducts] = useState<TopProductStat[]>([]);
  const [lowStockProducts, setLowStockProducts] = useState<LowStockProduct[]>([]);
  const [recentOrders, setRecentOrders] = useState<RecentOrderStat[]>([]);

  const [days, setDays] = useState<number>(30);
  const [reloadKey, setReloadKey] = useState(0);
  // RIV-REV-036: a failed request is an ERROR state of its own section, never rendered as zero / "no data".
  const [failed, setFailed] = useState<Record<"top" | "lowStock" | "recent", boolean>>({
    top: false,
    lowStock: false,
    recent: false,
  });

  const fetchAllStats = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      const settled = await Promise.allSettled([
        getTopProductsStats(5),
        getLowStockProductsStats(),
        getRecentOrdersStats(5),
      ]);
      const [tp, ls, ro] = settled;
      setFailed({
        top: tp.status === "rejected",
        lowStock: ls.status === "rejected",
        recent: ro.status === "rejected",
      });
      if (settled.every((r) => r.status === "rejected")) {
        const first = settled[0] as PromiseRejectedResult;
        throw first.reason instanceof Error ? first.reason : new Error(tr("auto.89e1a6f0"));
      }

      setTopProducts(tp.status === "fulfilled" ? tp.value : []);
      setLowStockProducts(ls.status === "fulfilled" ? ls.value : []);
      setRecentOrders(ro.status === "fulfilled" ? ro.value : []);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : tr("auto.89e1a6f0");
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAllStats();
  }, [fetchAllStats]);

  const handlePrint = () => {
    window.print();
  };

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] gap-3 text-[#786556] dark:text-[#B3A294]">
        <RefreshCw className="w-8 h-8 animate-spin text-[#C9A27E]" />
        <p className="text-xs font-semibold">{tr("auto.2290efbe")}</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6 bg-[#A94438]/10 border border-[#A94438]/30 rounded-[24px] text-[#A94438] flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <AlertTriangle className="w-6 h-6 shrink-0" />
          <span className="text-xs font-semibold">{error}</span>
        </div>
        <button onClick={fetchAllStats} className="btn-primary text-xs">
          {tr("auto.2e47b5f2")}
        </button>
      </div>
    );
  }

  const sectionError = (testId: string) => (
    <div
      role="alert"
      data-testid={testId}
      className="py-6 text-center text-xs text-[#A94438] font-bold bg-[#A94438]/10 rounded-2xl border border-[#A94438]/20"
    >
      {tr("stats.sectionFailed")}
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div>
          <h1 className="font-heading text-2xl font-bold text-[#5A3E2B] dark:text-[#F3EDE7] flex items-center gap-2">
            <BarChart3 className="w-7 h-7 text-[#C9A27E]" />
            {tr("auto.f7e68b98")}
          </h1>
          <p className="text-xs text-[#786556] dark:text-[#B3A294] mt-1">{tr("auto.4007aeb7")}</p>
        </div>

        <div className="flex items-center gap-2">
          {/* Days Filter selector */}
          <div className="flex items-center gap-1 bg-[#F5EBE1] dark:bg-[#342B23] p-1 rounded-full text-xs font-semibold border border-[#EFE5DC] dark:border-slate-800">
            {[1, 7, 30, 90].map((d) => (
              <button
                key={d}
                onClick={() => setDays(d)}
                aria-pressed={days === d}
                className={`px-3 py-2 min-h-[40px] rounded-full transition-all ${
                  days === d
                    ? "bg-gradient-to-r from-[#D9B99A] to-[#C9A27E] text-white font-bold shadow-xs"
                    : "text-[#786556] dark:text-[#B3A294]"
                }`}
              >
                {d === 1 ? tr("stats.cards.today") : `${d} ${tr("auto.d39af792")}`}
              </button>
            ))}
          </div>

          <button
            onClick={() => {
              setReloadKey((k) => k + 1);
              fetchAllStats();
            }}
            className="p-2.5 bg-[#FFFBF7] dark:bg-[#27201B] border border-[#EFE5DC] dark:border-slate-800 hover:bg-[#F5EBE1] text-[#5A3E2B] dark:text-[#F3EDE7] rounded-full transition-all"
            title={tr("auto.0c93c701")}
          >
            <RefreshCw className="w-4 h-4" />
          </button>

          <button onClick={handlePrint} className="btn-primary text-xs flex items-center gap-2">
            <Printer className="w-4 h-4" />
            <span>{tr("auto.d408cdd5")}</span>
          </button>
        </div>
      </div>

      {/* D1: cards with previous-period comparison and trend lines */}
      <StatsCards period={days === 1 ? "today" : (`${days}d` as KpiPeriod)} reloadKey={reloadKey} />

      {/* D3: visitors and conversion (only visitors who agreed to analytics) */}
      <VisitCards period={days === 1 ? "today" : (`${days}d` as KpiPeriod)} reloadKey={reloadKey} />

      {/* D4: today at a glance, top products / cities, payment split */}
      <BreakdownCards period={days === 1 ? "today" : (`${days}d` as KpiPeriod)} reloadKey={reloadKey} />

      {/* D2: what needs a person now */}
      <div className="no-print">
        <AttentionBlock reloadKey={reloadKey} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <TodaySalesCard />
        <CodSummaryCard />
      </div>

      {/* Top Products */}
      <div className="grid grid-cols-1 gap-6">
        <div className="bg-[#FFFBF7] dark:bg-[#27201B] rounded-[24px] border border-[#EFE5DC]/60 dark:border-slate-800 p-6 shadow-[0_8px_30px_rgba(120,85,55,0.06)] space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[#EFE5DC] dark:border-slate-800">
            <div className="flex items-center gap-2.5">
              <Award className="w-5 h-5 text-[#C99A2E]" />
              <div>
                <h2 className="font-heading text-sm font-bold text-[#5A3E2B] dark:text-[#F3EDE7]">
                  {tr("auto.c1b12f6a")}
                </h2>
                <p className="text-[11px] text-[#786556]">{tr("auto.53464c1a")}</p>
              </div>
            </div>
          </div>

          {failed.top ? (
            sectionError("stats-top-error")
          ) : topProducts.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#786556]">{tr("auto.cd2e30ce")}</div>
          ) : (
            <div className="space-y-3">
              {topProducts.map((prod, idx) => {
                const nameText = prod.name || prod.productName || prod.productTitle || tr("auto.5401798d");
                const qtySold = prod.quantitySold ?? prod.totalSold ?? 0;
                const rev = prod.totalRevenue ?? prod.revenue ?? 0;

                return (
                  <div
                    key={prod.id || idx}
                    className="p-3.5 bg-[#FFF8F2] dark:bg-[#241E19] rounded-2xl border border-[#EFE5DC] dark:border-slate-800 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-6 h-6 shrink-0 rounded-full bg-[#5A3E2B] text-white font-heading font-bold text-xs flex items-center justify-center">
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <h4 className="text-xs font-bold text-[#5A3E2B] dark:text-[#F3EDE7] truncate">{nameText}</h4>
                        <p className="text-[11px] text-[#786556] mt-0.5">
                          {tr("auto.e68d8651")} {qtySold} {tr("auto.97e23208")}
                        </p>
                      </div>
                    </div>

                    <div className="text-left shrink-0">
                      <span className="text-xs font-bold text-[#3E6B4B] block">
                        {formatPriceDisplay(rev)} {tr("auto.5c54bb48")}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Low Stock & Recent Orders Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Low Stock Products List */}
        <div className="bg-[#FFFBF7] dark:bg-[#27201B] rounded-[24px] border border-[#EFE5DC]/60 dark:border-slate-800 p-6 shadow-[0_8px_30px_rgba(120,85,55,0.06)] space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[#EFE5DC] dark:border-slate-800">
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="w-5 h-5 text-[#A94438]" />
              <div>
                <h2 className="font-heading text-sm font-bold text-[#5A3E2B] dark:text-[#F3EDE7]">
                  {tr("auto.0bba35d2")}
                </h2>
                <p className="text-[11px] text-[#786556]">{tr("auto.1e672bc5")}</p>
              </div>
            </div>

            <button
              onClick={() => navigate("/dashboard/products")}
              className="text-xs font-bold text-[#8A6A4A] hover:underline"
            >
              {tr("auto.3fa95fb2")}
            </button>
          </div>

          {failed.lowStock ? (
            sectionError("stats-lowstock-error")
          ) : lowStockProducts.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#3E6B4B] font-bold bg-[#5E8C6A]/10 rounded-2xl border border-[#5E8C6A]/20">
              {tr("auto.3a2e5037")}
            </div>
          ) : (
            <div className="space-y-3">
              {lowStockProducts.map((prod) => {
                const stockVal = prod.stock ?? 0;
                const itemKey = [prod.productId, prod.variantId].filter(Boolean).join("-");
                return (
                  <div
                    key={itemKey}
                    className="p-3.5 bg-[#A94438]/5 dark:bg-[#A94438]/10 rounded-2xl border border-[#A94438]/20 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-7 h-7 rounded-full bg-[#A94438]/15 text-[#A94438] flex items-center justify-center shrink-0">
                        <Package className="w-3.5 h-3.5" />
                      </div>
                      <div className="min-w-0">
                        <h4 className="text-xs font-bold text-[#5A3E2B] dark:text-[#F3EDE7] truncate">
                          {prod.productTitle}
                        </h4>
                        <p className="text-[11px] text-[#786556] mt-0.5">{prod.variantName || tr("auto.9e8b6896")}</p>
                      </div>
                    </div>

                    <div className="text-left shrink-0">
                      <span className="px-2.5 py-1 bg-[#A94438]/15 text-[#A94438] font-bold text-[11px] rounded-full inline-block">
                        {tr("auto.80ae1d08")} {stockVal} {tr("auto.97e23208")}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Recent Orders List */}
        <div className="bg-[#FFFBF7] dark:bg-[#27201B] rounded-[24px] border border-[#EFE5DC]/60 dark:border-slate-800 p-6 shadow-[0_8px_30px_rgba(120,85,55,0.06)] space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[#EFE5DC] dark:border-slate-800">
            <div className="flex items-center gap-2.5">
              <Clock className="w-5 h-5 text-[#C9A27E]" />
              <div>
                <h2 className="font-heading text-sm font-bold text-[#5A3E2B] dark:text-[#F3EDE7]">
                  {tr("auto.5f225219")}
                </h2>
                <p className="text-[11px] text-[#786556]">{tr("auto.d17e0e54")}</p>
              </div>
            </div>

            <button
              onClick={() => navigate("/dashboard/orders")}
              className="text-xs font-bold text-[#8A6A4A] hover:underline"
            >
              {tr("auto.9b4430de")}
            </button>
          </div>

          {failed.recent ? (
            sectionError("stats-recent-error")
          ) : recentOrders.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#786556]">{tr("auto.08eb7b15")}</div>
          ) : (
            <div className="space-y-3">
              {recentOrders.map((ord) => {
                const orderNum = ord.orderNumber || ord.id;
                const custName = ord.customerName || ord.customerEmail || tr("auto.8898da70");
                const amount = ord.totalAmount ?? ord.total ?? 0;

                return (
                  <div
                    key={ord.id}
                    onClick={() => navigate(`/dashboard/orders/${ord.id}`)}
                    className="p-3.5 bg-[#FFF8F2] dark:bg-[#241E19] rounded-2xl border border-[#EFE5DC] dark:border-slate-800 flex items-center justify-between cursor-pointer hover:border-[#C9A27E] transition-colors"
                  >
                    <div>
                      <span className="font-bold text-xs text-[#5A3E2B] dark:text-[#F3EDE7] block">
                        {tr("auto.b0158f74")}
                        {orderNum}
                      </span>
                      <span className="text-[10px] text-[#786556] block mt-0.5">
                        {custName} • {formatDateDisplay(ord.createdAt)}
                      </span>
                    </div>

                    <div className="text-left">
                      <span className="font-bold text-xs text-[#3E6B4B] block">
                        {formatPriceDisplay(amount)} {tr("auto.5c54bb48")}
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 bg-[#C9A27E]/15 text-[#5A3E2B] dark:text-[#C9A27E] rounded-full inline-block mt-0.5">
                        {ord.status}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Quick Actions Grid */}
      <div className="bg-[#FFFBF7] dark:bg-[#27201B] rounded-[24px] border border-[#EFE5DC]/60 dark:border-slate-800 p-5 shadow-[0_8px_30px_rgba(120,85,55,0.06)] space-y-3 no-print">
        <h2 className="font-heading font-bold text-base text-[#5A3E2B] dark:text-[#F3EDE7]">{tr("auto.f2d2ff01")}</h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <button
            onClick={() => navigate("/dashboard/products")}
            className="flex items-center gap-3 p-3.5 bg-[#FFF8F2] dark:bg-[#241E19] rounded-2xl border border-[#EFE5DC] dark:border-slate-800 hover:border-[#C9A27E] transition-colors text-right"
          >
            <div className="w-9 h-9 rounded-full bg-[#C9A27E]/15 text-[#5A3E2B] dark:text-[#C9A27E] flex items-center justify-center shrink-0">
              <Plus className="w-5 h-5" />
            </div>
            <div>
              <span className="text-xs font-bold text-[#5A3E2B] dark:text-[#F3EDE7] block">{tr("auto.6216f058")}</span>
              <span className="text-[10px] text-[#786556] block">{tr("auto.aa97c2cf")}</span>
            </div>
          </button>

          <button
            onClick={() => navigate("/dashboard/orders")}
            className="flex items-center gap-3 p-3.5 bg-[#FFF8F2] dark:bg-[#241E19] rounded-2xl border border-[#EFE5DC] dark:border-slate-800 hover:border-[#C9A27E] transition-colors text-right"
          >
            <div className="w-9 h-9 rounded-full bg-[#C9A27E]/15 text-[#5A3E2B] dark:text-[#C9A27E] flex items-center justify-center shrink-0">
              <ShoppingBag className="w-5 h-5" />
            </div>
            <div>
              <span className="text-xs font-bold text-[#5A3E2B] dark:text-[#F3EDE7] block">{tr("auto.6c56c51a")}</span>
              <span className="text-[10px] text-[#786556] block">{tr("auto.9080df6b")}</span>
            </div>
          </button>

          <button
            onClick={() => navigate("/dashboard/coupons")}
            className="flex items-center gap-3 p-3.5 bg-[#FFF8F2] dark:bg-[#241E19] rounded-2xl border border-[#EFE5DC] dark:border-slate-800 hover:border-[#C9A27E] transition-colors text-right"
          >
            <div className="w-9 h-9 rounded-full bg-[#C9A27E]/15 text-[#3E6B4B] flex items-center justify-center shrink-0">
              <Tag className="w-5 h-5" />
            </div>
            <div>
              <span className="text-xs font-bold text-[#5A3E2B] dark:text-[#F3EDE7] block">{tr("auto.2d5d810a")}</span>
              <span className="text-[10px] text-[#786556] block">{tr("auto.961b5a5b")}</span>
            </div>
          </button>

          <button
            onClick={() => navigate("/dashboard/customers")}
            className="flex items-center gap-3 p-3.5 bg-[#FFF8F2] dark:bg-[#241E19] rounded-2xl border border-[#EFE5DC] dark:border-slate-800 hover:border-[#C9A27E] transition-colors text-right"
          >
            <div className="w-9 h-9 rounded-full bg-[#C9A27E]/15 text-[#5B7A94] flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <span className="text-xs font-bold text-[#5A3E2B] dark:text-[#F3EDE7] block">{tr("auto.9cd8d3b9")}</span>
              <span className="text-[10px] text-[#786556] block">{tr("auto.15dc4382")}</span>
            </div>
          </button>
        </div>
      </div>
    </div>
  );
};

export default StatsPage;
