import React, { useEffect, useState, useMemo } from "react";
import { Link } from "react-router-dom";
import {
  CreditCard,
  CheckCircle2,
  Eye,
  Filter,
  Banknote,
  TrendingUp,
  AlertCircle,
  PieChart,
  Layers,
  Download,
} from "lucide-react";
import { getOrders, getPaymentsSummary, type Order, type PaymentStatus, type PaymentsSummary } from "../api/ordersApi";
import { getExpenses, getExpensesTotal } from "../api/expensesApi";
import {
  ReconciliationRequestError,
  reconcilePayments,
  reconciliationMayHaveChangedRefunds,
  type PartialReconciliation,
  type ReconciliationReport,
} from "../api/paymentsApi";
import { REFUNDS_CHANGED_EVENT } from "../utils/refundEvents";
import { useRole } from "../context/RoleContext";
import ReconciliationResultModal from "../components/ReconciliationResultModal";
import LoadingSpinner from "../components/LoadingSpinner";
import ConfirmationModal from "../components/ConfirmationModal";
import StatusBadge from "../components/StatusBadge";
import { useToast } from "../components/Toast";
import { buildPaymentsExportParams, exportOrderPayments, type ExportFormat } from "../api/exportApi";
import { tr, locale } from "../i18n/tr";
import { getApiErrorMessage } from "../utils/apiUtils";
import { logSafe } from "../utils/logSafe";

export interface OperationalExpense {
  id: string;
  description: string;
  category: string;
  amount: number;
  date: string;
}

const PAGE_SIZE = 20;

export const PaymentsPage: React.FC = () => {
  const { showSuccess, showError } = useToast();
  const { hasPermission } = useRole();
  /** Reconciling can start and recover refunds: the backend needs orders.refund (403 otherwise). The screen just does not offer it. */
  const canReconcile = hasPermission("orders.refund");
  const [orders, setOrders] = useState<Order[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  // RIV-REV-021: totals come from the server over ALL orders; the table is a real server-side page of the selected filter.
  const [summary, setSummary] = useState<PaymentsSummary | null>(null);
  const [summaryFailed, setSummaryFailed] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [filterStatus, setFilterStatus] = useState<PaymentStatus | "all">("all");
  const [activeTab, setActiveTab] = useState<"payments" | "profit" | "reconciliation" | "expenses">("payments");

  const [expenses, setExpenses] = useState<OperationalExpense[]>([]);
  // P2d-16: the sum over ALL expenses from the server; null while unknown or when the endpoint is unavailable
  const [expensesTotal, setExpensesTotal] = useState<{ totalAmount: number; totalExpensesCount: number } | null>(null);

  const [isReconcileModalOpen, setIsReconcileModalOpen] = useState(false);
  const [isReconciling, setIsReconciling] = useState(false);
  /** ADM-02: التقرير بعد التحقق من كل حقل؛ null مع رسالة خطأ = فشل الطلب نفسه */
  const [reconcileReport, setReconcileReport] = useState<ReconciliationReport | null>(null);
  const [reconcileError, setReconcileError] = useState<string | null>(null);
  /** 502 / 503 with details: the Paymob check failed, the refund recovery may have worked on its own */
  const [reconcilePartial, setReconcilePartial] = useState<PartialReconciliation | null>(null);
  const [isResultModalOpen, setIsResultModalOpen] = useState(false);

  const handleConfirmReconcile = async () => {
    if (isReconciling || !canReconcile) return;
    setIsReconciling(true);
    // The Refunds badge reloads once, after the request has ended, when refunds may have moved.
    let refundsMayHaveChanged = false;
    try {
      const report = await reconcilePayments();
      setReconcileReport(report);
      setReconcileError(null);
      setReconcilePartial(null);
      refundsMayHaveChanged = reconciliationMayHaveChangedRefunds({ report });
      // "تمت بنجاح" فقط إذا كانت النتيجة سليمة تمامًا؛ غير ذلك يظهر كتنبيه.
      if (report.outcome === "clean") showSuccess(tr("reconciliation.cleanTitle"));
      else showError(tr(`reconciliation.toast.${report.outcome}`));
    } catch (err: unknown) {
      console.error("خطأ التسوية:", logSafe(err));
      const requestError = err instanceof ReconciliationRequestError ? err : null;
      const partial = requestError?.partial ?? null;
      setReconcileReport(null);
      setReconcilePartial(partial);
      setReconcileError(err instanceof Error ? err.message : tr("auto.0213c3f9"));
      refundsMayHaveChanged = reconciliationMayHaveChangedRefunds({ error: requestError });
      // Never a success: the Paymob check did not finish. The toast says the refund recovery ran separately.
      showError(tr(partial ? "reconciliation.toast.partial" : "reconciliation.failedTitle"));
    } finally {
      setIsReconcileModalOpen(false);
      setIsResultModalOpen(true);
      setIsReconciling(false);
      if (refundsMayHaveChanged) window.dispatchEvent(new Event(REFUNDS_CHANGED_EVENT));
    }
  };

  const canViewExpenses = hasPermission("expenses.view");
  useEffect(() => {
    // Expenses need expenses.view; without it profit simply excludes them (P4-NEW-7).
    if (!canViewExpenses) return;
    let cancelled = false;
    (async () => {
      try {
        const all: OperationalExpense[] = [];
        for (let page = 1; page <= 20; page++) {
          const res = await getExpenses({ page, limit: 100 });
          for (const e of res.data) {
            all.push({
              id: e.id,
              description: e.title,
              category: e.category,
              amount: Number(e.amount) || 0,
              date: String(e.date).slice(0, 10),
            });
          }
          if (page >= res.meta.totalPages) break;
        }
        if (!cancelled) setExpenses(all);
      } catch {
        // expenses are optional here; profit simply excludes them if unavailable
      }
      try {
        const total = await getExpensesTotal();
        if (!cancelled) setExpensesTotal(total);
      } catch {
        // an older backend has no /total: the sum of the fetched rows stays in use
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [canViewExpenses]);

  useEffect(() => {
    let isMounted = true;
    getPaymentsSummary()
      .then((res) => {
        if (isMounted) {
          setSummary(res);
          setSummaryFailed(false);
        }
      })
      .catch((err) => {
        console.error("Payments summary failed:", logSafe(err));
        if (isMounted) setSummaryFailed(true);
      });
    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    let isMounted = true;
    setIsLoading(true);
    getOrders({ page, limit: PAGE_SIZE, paymentStatus: filterStatus })
      .then((res) => {
        if (isMounted) {
          setOrders(res.orders);
          setTotalPages(Math.max(1, res.totalPages));
          setTotalCount(res.totalCount);
        }
      })
      .catch((err) => {
        console.error("خطأ أثناء جلب قائمة المدفوعات:", logSafe(err));
        if (isMounted) {
          showError(tr("auto.c69e005c"));
        }
      })
      .finally(() => {
        if (isMounted) setIsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [showError, page, filterStatus]);

  const paidCount = summary?.paid.count ?? 0;
  const pendingCount = summary?.byStatus.PENDING.count ?? 0;
  const refundedCount = summary?.byStatus.REFUNDED.count ?? 0;

  const totalPaidRevenue = Number(summary?.paid.totalAmount ?? 0);

  // ملاحظة: العمولة التقديرية لبوابة الدفع (~2.9% + 3 ج.م لكل معاملة) نسبة افتراضية قد تختلف عن تسعير Paymob الفعلي.
  const estimatedGatewayFees = totalPaidRevenue * 0.029 + 3 * paidCount;

  const totalOperationalExpenses = useMemo(() => {
    if (expensesTotal) return expensesTotal.totalAmount;
    return expenses.reduce((sum, e) => sum + e.amount, 0);
  }, [expenses, expensesTotal]);
  const operationalExpensesCount = expensesTotal ? expensesTotal.totalExpensesCount : expenses.length;

  const estimatedNetProfit = totalPaidRevenue - estimatedGatewayFees - totalOperationalExpenses;

  // Reconciliation counts come from the server over every paid order.
  const reconciliationData = {
    matched: summary?.paid.withTransactionId ?? 0,
    missingTransactionId: summary?.paid.withoutTransactionId ?? 0,
    refunded: refundedCount,
    pending: pendingCount,
  };

  const filteredOrders = orders; // filtered by the server (paymentStatus), already one page

  // The screen's filter is sent as the backend's `paymentStatus` (PENDING/PAID/FAILED/REFUNDED).
  // A failure is shown as an error for CSV and XLSX alike: nothing is exported from the orders
  // already on screen in its place, since that would look like the server export worked.
  const handleExportPayments = async (format: ExportFormat) => {
    try {
      await exportOrderPayments(buildPaymentsExportParams(filterStatus), format);
      showSuccess(tr("auto.df84373d", { v0: format.toUpperCase() }));
    } catch (err: unknown) {
      console.error("تعذر تصدير المدفوعات من الخادم:", logSafe(err));
      showError(getApiErrorMessage(err, tr("exports.paymentsFailed")));
    }
  };

  return (
    <div className="space-y-6">
      {/* Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-bold text-charcoal dark:text-white flex items-center gap-2">
            <CreditCard className="w-7 h-7 text-charcoal dark:text-gold" />
            {tr("auto.e3f7afbc")}
          </h1>
          <p className="text-xs text-warm-gray dark:text-slate-400 mt-1">{tr("auto.2c4eb467")}</p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => setIsReconcileModalOpen(true)}
            disabled={!canReconcile}
            title={!canReconcile ? tr("refunds.reconcileNoPermission") : undefined}
            data-testid="reconcile-button"
            className="btn-primary text-xs flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{tr("auto.2a846a8d")}</span>
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1 bg-ivory dark:bg-slate-800 p-1 rounded-xl border border-slate-200 text-xs font-medium shrink-0">
          <button
            onClick={() => setActiveTab("payments")}
            className={`px-3 py-2 rounded-lg transition-all ${
              activeTab === "payments"
                ? "bg-surface dark:bg-slate-700 text-charcoal dark:text-gold font-bold shadow-xs"
                : "text-warm-gray"
            }`}
          >
            {tr("auto.4a01108d")}
          </button>
          <button
            onClick={() => setActiveTab("profit")}
            className={`px-3 py-2 rounded-lg transition-all ${
              activeTab === "profit"
                ? "bg-surface dark:bg-slate-700 text-charcoal dark:text-gold font-bold shadow-xs"
                : "text-warm-gray"
            }`}
          >
            {tr("auto.67906946")}
          </button>
          <button
            onClick={() => setActiveTab("reconciliation")}
            className={`px-3 py-2 rounded-lg transition-all ${
              activeTab === "reconciliation"
                ? "bg-surface dark:bg-slate-700 text-charcoal dark:text-gold font-bold shadow-xs"
                : "text-warm-gray"
            }`}
          >
            {tr("auto.8236f6a2")}
          </button>
          <button
            onClick={() => setActiveTab("expenses")}
            className={`px-3 py-2 rounded-lg transition-all ${
              activeTab === "expenses"
                ? "bg-surface dark:bg-slate-700 text-charcoal dark:text-gold font-bold shadow-xs"
                : "text-warm-gray"
            }`}
          >
            {tr("auto.faffd946")}
          </button>
        </div>
      </div>

      {summaryFailed && (
        <div
          role="alert"
          data-testid="payments-summary-error"
          className="p-3 rounded-xl border border-red-200 bg-red-50 text-red-700 text-xs font-medium"
        >
          {tr("payments.summaryUnavailable")}
        </div>
      )}

      {/* Overview Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-surface dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs flex items-center justify-between">
          <div className="space-y-1">
            <p className="text-xs font-medium text-warm-gray">{tr("auto.b3c05b92")}</p>
            <p className="font-heading text-2xl font-bold text-charcoal dark:text-white">
              {totalPaidRevenue.toLocaleString(locale())} {tr("auto.5c54bb48")}
            </p>
            <p className="text-[11px] text-[#3F6B4C] dark:text-sage font-bold">
              {paidCount} {tr("auto.651eb925")}
            </p>
          </div>
          <div className="w-10 h-10 rounded-full bg-sage/10 text-sage flex items-center justify-center">
            <Banknote className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-surface dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs flex items-center justify-between">
          <div className="space-y-1">
            <p className="text-xs font-medium text-warm-gray">{tr("auto.013e81c4")}</p>
            <p className="font-heading text-2xl font-bold text-charcoal dark:text-white">
              -{Math.round(estimatedGatewayFees).toLocaleString(locale())} {tr("auto.5c54bb48")}
            </p>
            <p className="text-[11px] text-warm-gray">{tr("auto.3890e8ed")}</p>
          </div>
          <div className="w-10 h-10 rounded-full bg-shipped-blue/10 text-shipped-blue flex items-center justify-center">
            <PieChart className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-surface dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs flex items-center justify-between">
          <div className="space-y-1">
            <p className="text-xs font-medium text-warm-gray">{tr("auto.378ecfdd")}</p>
            <p className="font-heading text-2xl font-bold text-[#8A6414] dark:text-amber-gold">
              -{totalOperationalExpenses.toLocaleString(locale())} {tr("auto.5c54bb48")}
            </p>
            <p className="text-[11px] text-warm-gray">
              {operationalExpensesCount} {tr("auto.5a5f1852")}
            </p>
          </div>
          <div className="w-10 h-10 rounded-full bg-amber-gold/10 text-amber-gold flex items-center justify-center">
            <Layers className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-surface dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs flex items-center justify-between">
          <div className="space-y-1">
            <p className="text-xs font-medium text-warm-gray">{tr("auto.8db7c1a4")}</p>
            <p className="font-heading text-2xl font-bold text-sage">
              {Math.round(estimatedNetProfit).toLocaleString(locale())} {tr("auto.5c54bb48")}
            </p>
            <p className="text-[11px] text-[#3F6B4C] dark:text-sage font-bold">{tr("auto.472fb553")}</p>
          </div>
          <div className="w-10 h-10 rounded-full bg-sage/10 text-sage flex items-center justify-center">
            <TrendingUp className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* TAB 1: Payments List */}
      {activeTab === "payments" && (
        <div className="bg-surface dark:bg-slate-900 rounded-2xl shadow-xs border border-slate-200/80 dark:border-slate-800 p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
            <h2 className="font-heading text-base font-bold text-charcoal dark:text-white flex items-center gap-2">
              <Banknote className="w-5 h-5 text-charcoal" />
              {tr("auto.9c862782")}
            </h2>

            <div className="flex items-center gap-2">
              <Filter className="w-4 h-4 text-warm-gray" />
              <select
                aria-label={tr("a11y.paymentsStatusFilter")}
                value={filterStatus}
                onChange={(e) => {
                  setFilterStatus(e.target.value as PaymentStatus | "all");
                  setPage(1);
                }}
                className="px-3 py-1.5 bg-ivory dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-charcoal dark:text-slate-200 focus:outline-none focus:border-gold"
              >
                <option value="all">{tr("auto.cdc5458c")}</option>
                <option value="paid">{tr("auto.a49bd76b")}</option>
                <option value="pending">{tr("auto.d6e7dcde")}</option>
                <option value="refunded">{tr("auto.425adea9")}</option>
              </select>

              <button
                onClick={() => handleExportPayments("csv")}
                className="btn-secondary text-xs flex items-center gap-1.5 py-1.5 px-3"
                title={tr("auto.3987a128")}
              >
                <Download className="w-3.5 h-3.5" />
                <span>CSV</span>
              </button>

              <button
                onClick={() => handleExportPayments("xlsx")}
                className="btn-secondary text-xs flex items-center gap-1.5 py-1.5 px-3"
                title={tr("auto.aea9d7eb")}
              >
                <Download className="w-3.5 h-3.5" />
                <span>XLSX</span>
              </button>
            </div>
          </div>

          {isLoading ? (
            <div className="py-12 flex justify-center">
              <LoadingSpinner />
            </div>
          ) : filteredOrders.length === 0 ? (
            <div className="text-center py-12 text-warm-gray text-xs">{tr("auto.804a6bc9")}</div>
          ) : (
            <div className="overflow-x-auto" tabIndex={0}>
              <table className="w-full text-right text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-warm-gray font-medium bg-ivory">
                    <th className="py-3 px-4">{tr("auto.d4630f17")}</th>
                    <th className="py-3 px-4">{tr("auto.8adba91e")}</th>
                    <th className="py-3 px-4 text-center">{tr("auto.070521f0")}</th>
                    <th className="py-3 px-4 text-center">{tr("auto.612fcc0b")}</th>
                    <th className="py-3 px-4 text-center">{tr("auto.bac27a76")}</th>
                    <th className="py-3 px-4 text-center">{tr("auto.d94d702d")}</th>
                    <th className="py-3 px-4 text-left">{tr("auto.b2959a33")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-charcoal dark:text-slate-200">
                  {filteredOrders.map((order) => (
                    <tr key={order.id} className="hover:bg-ivory/60 transition-colors">
                      <td className="py-3.5 px-4 font-bold text-charcoal dark:text-white">
                        {order.orderNumber || "-"}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-charcoal dark:text-slate-200">
                          {order.customerName || order.customer?.name || "-"}
                        </div>
                        <div className="text-[10px] text-warm-gray">
                          {order.customerEmail || order.customer?.email || "-"}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-center font-bold text-charcoal dark:text-white">
                        {Number(order.totalAmount || 0)} {order.currency || tr("auto.5c54bb48")}
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <StatusBadge status={order.paymentStatus || "pending"} />
                      </td>
                      <td className="py-3.5 px-4 text-center font-mono text-[10px] text-warm-gray dir-ltr">
                        {order.refundId || order.paymobTransactionId || order.stripePaymentIntentId || "-"}
                      </td>
                      <td className="py-3.5 px-4 text-center text-[11px] text-warm-gray">
                        {order.createdAt ? new Date(order.createdAt).toLocaleDateString(locale()) : "-"}
                      </td>
                      <td className="py-3.5 px-4 text-left">
                        <Link
                          to={`/dashboard/orders/${order.id}`}
                          className="btn-secondary text-xs inline-flex items-center gap-1 py-1 px-2.5"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          {tr("auto.3c77984f")}
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div
                className="flex items-center justify-between pt-4 text-xs text-warm-gray"
                data-testid="payments-pagination"
              >
                <span>{tr("payments.pageOf", { page, total: totalPages, count: totalCount })}</span>
                <div className="flex gap-2">
                  <button
                    className="btn-secondary text-xs py-1 px-3"
                    disabled={page <= 1 || isLoading}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    {tr("payments.prevPage")}
                  </button>
                  <button
                    className="btn-secondary text-xs py-1 px-3"
                    disabled={page >= totalPages || isLoading}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    {tr("payments.nextPage")}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Net Profit Report */}
      {activeTab === "profit" && (
        <div className="bg-surface dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-6 space-y-6">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
            <div>
              <h2 className="font-heading text-base font-bold text-charcoal dark:text-white flex items-center gap-2">
                <TrendingUp className="w-5 h-5 text-charcoal" />
                <span>{tr("auto.21aa97c5")}</span>
              </h2>
              <p className="text-xs text-warm-gray mt-0.5">{tr("auto.164e4e59")}</p>
            </div>
          </div>

          <div className="p-4 bg-amber-gold/10 border border-amber-gold/30 rounded-xl text-xs text-amber-gold flex items-start gap-3">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-bold">{tr("auto.47558e7b")}</p>
              <p className="leading-relaxed text-charcoal dark:text-slate-200">{tr("auto.b178a15f")}</p>
            </div>
          </div>

          <div className="p-6 bg-ivory dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-700 space-y-4 text-xs">
            <div className="flex items-center justify-between py-2 border-b border-slate-200">
              <span className="font-bold text-charcoal dark:text-slate-300">{tr("auto.9a6382ec")}</span>
              <span className="font-black text-sage text-sm">
                +{totalPaidRevenue.toLocaleString(locale())} {tr("auto.5c54bb48")}
              </span>
            </div>

            <div className="flex items-center justify-between py-2 border-b border-slate-200">
              <span className="font-bold text-charcoal dark:text-slate-300">{tr("auto.a6fac537")}</span>
              <span className="font-black text-burgundy text-sm">
                -{Math.round(estimatedGatewayFees).toLocaleString(locale())} {tr("auto.5c54bb48")}
              </span>
            </div>

            <div className="flex items-center justify-between py-2 border-b border-slate-200">
              <span className="font-bold text-charcoal dark:text-slate-300">{tr("auto.b9c33798")}</span>
              <span className="font-black text-amber-gold text-sm">
                -{totalOperationalExpenses.toLocaleString(locale())} {tr("auto.5c54bb48")}
              </span>
            </div>

            <div className="flex items-center justify-between py-3 bg-surface dark:bg-slate-800 p-4 rounded-xl border border-gold/40">
              <span className="font-heading font-bold text-charcoal dark:text-white text-sm">
                {tr("auto.b8ca3117")}
              </span>
              <span className="font-heading font-bold text-sage text-lg">
                {Math.round(estimatedNetProfit).toLocaleString(locale())} {tr("auto.5c54bb48")}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Stripe Reconciliation */}
      {activeTab === "reconciliation" && (
        <div className="bg-surface dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div>
              <h2 className="font-heading text-base font-bold text-charcoal dark:text-white flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-charcoal" />
                <span>{tr("auto.e6c7e23b")}</span>
              </h2>
            </div>
            <button
              onClick={() => setIsReconcileModalOpen(true)}
              className="btn-primary text-xs flex items-center gap-2 w-fit"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{tr("auto.15451208")}</span>
            </button>
          </div>

          <p className="text-[11px] text-warm-gray">{tr("payments.reconcileCountsNote")}</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="p-4 bg-sage/10 rounded-xl border border-sage/20 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-sage">{tr("auto.35ce560e")}</span>
                <span className="px-2.5 py-0.5 bg-sage text-white font-bold rounded-full">
                  {reconciliationData.matched}
                </span>
              </div>
            </div>

            <div className="p-4 bg-amber-gold/10 rounded-xl border border-amber-gold/20 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-amber-gold">{tr("auto.ef6fffca")}</span>
                <span className="px-2.5 py-0.5 bg-amber-gold text-white font-bold rounded-full">
                  {reconciliationData.missingTransactionId}
                </span>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto text-xs">
            <table className="w-full text-right">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 font-medium bg-ivory">
                  <th className="p-3">{tr("auto.d4630f17")}</th>
                  <th className="p-3">{tr("auto.8adba91e")}</th>
                  <th className="p-3 text-center">{tr("auto.070521f0")}</th>
                  <th className="p-3 text-center">{tr("auto.bac27a76")}</th>
                  <th className="p-3 text-center">{tr("auto.623fda6e")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {orders.map((o) => {
                  const isMatched =
                    o.paymentStatus === "paid" && Boolean(o.paymobTransactionId || o.stripePaymentIntentId);
                  return (
                    <tr key={o.id} className="hover:bg-ivory/60">
                      <td className="p-3 font-bold">{o.orderNumber || "-"}</td>
                      <td className="p-3 font-semibold">{o.customerName || o.customer?.name || "-"}</td>
                      <td className="p-3 text-center font-bold">
                        {Number(o.totalAmount || 0)} {o.currency || tr("auto.5c54bb48")}
                      </td>
                      <td className="p-3 text-center font-mono dir-ltr">
                        {o.refundId || o.paymobTransactionId || o.stripePaymentIntentId || "-"}
                      </td>
                      <td className="p-3 text-center">
                        {isMatched ? (
                          <span className="px-2.5 py-0.5 bg-sage/10 text-sage font-bold rounded-md">
                            {tr("auto.4334d329")}
                          </span>
                        ) : o.paymentStatus === "paid" ? (
                          <span className="px-2.5 py-0.5 bg-amber-gold/10 text-amber-gold font-bold rounded-md">
                            {tr("auto.0dc9f7aa")}
                          </span>
                        ) : (
                          <span className="px-2.5 py-0.5 bg-slate-100 text-warm-gray font-bold rounded-md">
                            {tr("auto.513945f8")}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: Operational Expenses Manager */}
      {activeTab === "expenses" && (
        <div className="bg-surface dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-6 space-y-6">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
            <div>
              <h2 className="font-heading text-base font-bold text-charcoal dark:text-white flex items-center gap-2">
                <Layers className="w-5 h-5 text-charcoal" />
                <span>{tr("auto.c6a73ab2")}</span>
              </h2>
            </div>
          </div>

          <p className="text-xs text-warm-gray">
            {tr("payments.expensesFromPage")}{" "}
            <Link to="/dashboard/expenses" className="font-bold text-amber-gold underline">
              {tr("payments.expensesPageLink")}
            </Link>
          </p>

          <div className="overflow-x-auto text-xs">
            <table className="w-full text-right">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 font-medium bg-ivory">
                  <th className="p-3">{tr("auto.e74fa70f")}</th>
                  <th className="p-3">{tr("auto.3246ec13")}</th>
                  <th className="p-3">{tr("auto.7c75fec5")}</th>
                  <th className="p-3 text-center">{tr("auto.070521f0")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {expenses.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-warm-gray">
                      {tr("auto.f21dc326")}
                    </td>
                  </tr>
                ) : (
                  expenses.map((exp) => (
                    <tr key={exp.id} className="hover:bg-ivory/60">
                      <td className="p-3 font-semibold text-warm-gray">{exp.date}</td>
                      <td className="p-3 font-bold text-charcoal dark:text-white">{exp.description}</td>
                      <td className="p-3">
                        <span className="px-2.5 py-0.5 bg-ivory text-charcoal font-medium rounded-md border border-slate-200">
                          {exp.category}
                        </span>
                      </td>
                      <td className="p-3 text-center font-bold text-amber-gold">
                        {exp.amount} {tr("auto.5c54bb48")}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
      <ConfirmationModal
        isOpen={isReconcileModalOpen}
        title={tr("auto.cf438212")}
        message={tr("auto.5f3b49c9")}
        confirmText={tr("auto.1286f5bf")}
        cancelText={tr("auto.e776b020")}
        isLoading={isReconciling}
        onConfirm={handleConfirmReconcile}
        onClose={() => setIsReconcileModalOpen(false)}
      />

      {isResultModalOpen && (reconcileReport || reconcileError) && (
        <ReconciliationResultModal
          report={reconcileReport}
          errorMessage={reconcileError}
          partial={reconcilePartial}
          onClose={() => setIsResultModalOpen(false)}
        />
      )}
    </div>
  );
};

export default PaymentsPage;
