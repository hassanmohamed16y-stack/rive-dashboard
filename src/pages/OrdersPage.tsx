import React, { useState, useEffect, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useRole } from "../context/RoleContext";
import {
  ShoppingCart,
  Eye,
  Search,
  AlertTriangle,
  Filter,
  X,
  Download,
  SlidersHorizontal,
  Check,
  CheckCircle2,
} from "lucide-react";
import Table, { type Column } from "../components/Table";
import DryRunModal, { type DryRunItemPreview } from "../components/DryRunModal";
import StatusBadge from "../components/StatusBadge";
import {
  getOrders,
  type Order,
  type OrderStatus,
  ORDER_STATUS_LABELS,
  ALL_ORDER_STATUSES,
  updateOrderStatus,
} from "../api/ordersApi";
import {
  getAlertSettings,
  isHighValueOrderNeedingReview,
  type AlertSettings,
  DEFAULT_ALERT_SETTINGS,
} from "../api/alertsApi";
import CustomerBadge from "../components/CustomerBadge";
import { calculateCustomerCategory } from "../utils/customerUtils";
import { useToast } from "../components/Toast";
import { getApiErrorMessage } from "../utils/apiUtils";
import { useOrdersNotification } from "../context/OrdersNotificationContext";
import { buildOrdersExportParams, exportOrders, type ExportFormat } from "../api/exportApi";
import { tr, locale } from "../i18n/tr";
import { logSafe } from "../utils/logSafe";

/** P2d-18: the bulk status change sends one request per order */
export const MAX_BULK_STATUS_ORDERS = 50;

export const OrdersPage: React.FC = () => {
  const navigate = useNavigate();
  const { hasPermission } = useRole();
  const { showSuccess, showError } = useToast();
  const { markOrdersAsSeen } = useOrdersNotification();

  const [orders, setOrders] = useState<Order[]>([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isFallbackData, setIsFallbackData] = useState(false);

  const [selectedOrderIds, setSelectedOrderIds] = useState<string[]>([]);
  const [bulkTargetStatus, setBulkTargetStatus] = useState<OrderStatus>("processing");
  const bulkRunningRef = useRef(false);
  const [isBulkProcessing, setIsBulkProcessing] = useState<boolean>(false);

  const [dryRunConfig, setDryRunConfig] = useState<{
    isOpen: boolean;
    title: string;
    description: string;
    actionType: "delete" | "update_price" | "update_status" | "custom";
    affectedCount: number;
    itemsPreview: DryRunItemPreview[];
    onConfirm: () => Promise<void>;
  }>({
    isOpen: false,
    title: "",
    description: "",
    actionType: "update_status",
    affectedCount: 0,
    itemsPreview: [],
    onConfirm: async () => {},
  });

  const [searchQuery, setSearchQuery] = useState("");
  // D1: the dashboard cards open this list for the same Cairo days (?startDate=&endDate=&status=)
  const [searchParams, setSearchParams] = useSearchParams();
  const startDate = searchParams.get("startDate") || undefined;
  const endDate = searchParams.get("endDate") || undefined;
  const statusParam = searchParams.get("status");
  const [selectedStatus, setSelectedStatus] = useState<OrderStatus | "all">(
    statusParam && ALL_ORDER_STATUSES.some((st) => st.value === statusParam) ? (statusParam as OrderStatus) : "all",
  );
  const [reviewOnlyFilter, setReviewOnlyFilter] = useState<boolean>(false);
  const [alertSettings, setAlertSettings] = useState<AlertSettings>(DEFAULT_ALERT_SETTINGS);

  // Needs settings.view; without it the defaults stay (P4-NEW-7).
  const canViewSettings = hasPermission("settings.view");
  useEffect(() => {
    if (!canViewSettings) return;
    getAlertSettings().then((settings) => {
      setAlertSettings(settings);
    });
  }, [canViewSettings]);
  const [isColumnsDropdownOpen, setIsColumnsDropdownOpen] = useState<boolean>(false);

  const ALL_ORDER_COLUMNS = [
    { key: "orderNumber", label: tr("auto.d4630f17") },
    { key: "customer", label: tr("auto.12cad035") },
    { key: "status", label: tr("auto.d6370401") },
    { key: "paymentMethod", label: tr("auto.c3766274") },
    { key: "createdAt", label: tr("auto.d94d702d") },
    { key: "totalAmount", label: tr("auto.c7cd020c") },
    { key: "actions", label: tr("auto.732b0b6a") },
  ];

  const [visibleColumnKeys, setVisibleColumnKeys] = useState<string[]>(ALL_ORDER_COLUMNS.map((col) => col.key));

  const toggleColumnVisibility = (key: string) => {
    setVisibleColumnKeys((prev) => {
      if (prev.includes(key) && prev.length === 1) return prev;
      return prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key];
    });
  };

  useEffect(() => {
    markOrdersAsSeen();
  }, [markOrdersAsSeen]);

  useEffect(() => {
    let isMounted = true;

    getOrders({
      page: currentPage,
      limit: 10,
      search: searchQuery,
      status: selectedStatus,
      startDate,
      endDate,
    })
      .then((data) => {
        if (isMounted) {
          setOrders(data.orders);
          setTotalPages(data.totalPages);
          setTotalCount(data.totalCount);
          setIsFallbackData(Boolean(data.isFallback));
        }
      })
      .catch((err: unknown) => {
        console.error("خطأ أثناء جلب قائمة الطلبات:", logSafe(err));
        if (isMounted) {
          showError(getApiErrorMessage(err, tr("auto.8ace6b59")));
        }
      })
      .finally(() => {
        if (isMounted) {
          setIsLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [currentPage, searchQuery, selectedStatus, startDate, endDate, showError]);

  const handleSearchChange = (val: string) => {
    setIsLoading(true);
    setSearchQuery(val);
    setCurrentPage(1);
  };

  const handleStatusFilter = (status: OrderStatus | "all") => {
    setIsLoading(true);
    setSelectedStatus(status);
    setCurrentPage(1);
  };

  const handlePageChange = (page: number) => {
    setIsLoading(true);
    setCurrentPage(page);
  };

  const handleSelectRow = (id: string) => {
    setSelectedOrderIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const handleSelectAll = () => {
    const currentPageIds = orders.map((o) => o.id);
    const allCurrentSelected = currentPageIds.every((id) => selectedOrderIds.includes(id));

    if (allCurrentSelected) {
      setSelectedOrderIds((prev) => prev.filter((id) => !currentPageIds.includes(id)));
    } else {
      setSelectedOrderIds((prev) => Array.from(new Set([...prev, ...currentPageIds])));
    }
  };

  const handleOpenBulkStatusDryRun = () => {
    if (selectedOrderIds.length === 0) return;
    // P2d-18: one PATCH per order, so the batch size is capped
    if (selectedOrderIds.length > MAX_BULK_STATUS_ORDERS) {
      showError(tr("p39.bulkTooMany", { max: MAX_BULK_STATUS_ORDERS }));
      return;
    }

    const selectedOrders = orders.filter((o) => selectedOrderIds.includes(o.id));
    const targetStatusLabel = ORDER_STATUS_LABELS[bulkTargetStatus] || bulkTargetStatus;

    const itemsPreview: DryRunItemPreview[] = selectedOrders.map((o) => ({
      id: o.id,
      name: tr("auto.598ec16c", {
        v0: o.orderNumber || "-",
        v1: o.customerName || o.customer?.name || "-",
      }),
      oldValue: ORDER_STATUS_LABELS[o.status] || o.status,
      newValue: targetStatusLabel,
    }));

    setDryRunConfig({
      isOpen: true,
      title: tr("auto.e80c1bb4"),
      description: tr("auto.1c7d75d6", { v0: selectedOrderIds.length, v1: targetStatusLabel }),
      actionType: "update_status",
      affectedCount: selectedOrderIds.length,
      itemsPreview,
      onConfirm: async () => {
        if (bulkRunningRef.current) return; // P2d-18: a double click must not run the batch twice
        bulkRunningRef.current = true;
        setIsBulkProcessing(true);
        let successCount = 0;
        let failCount = 0;

        for (const id of selectedOrderIds) {
          try {
            await updateOrderStatus(id, bulkTargetStatus);
            successCount++;
          } catch (err) {
            console.error(`فشل تحديث حالة الطلب ${id}:`, logSafe(err));
            failCount++;
          }
        }

        bulkRunningRef.current = false;
        setIsBulkProcessing(false);
        setDryRunConfig((prev) => ({ ...prev, isOpen: false }));
        setSelectedOrderIds([]);

        try {
          const fresh = await getOrders({
            page: currentPage,
            limit: 10,
            search: searchQuery,
            status: selectedStatus,
            startDate,
            endDate,
          });
          setOrders(fresh.orders);
          setTotalPages(fresh.totalPages);
          setTotalCount(fresh.totalCount);
        } catch (refreshErr) {
          console.error("تعذر تحديث قائمة الطلبات بعد التغيير الجماعي:", logSafe(refreshErr));
          showError(tr("p39.refreshFailed"));
        }

        if (failCount === 0) {
          showSuccess(tr("auto.2d821976", { v0: successCount, v1: targetStatusLabel }));
        } else {
          showError(tr("auto.779bec30", { v0: successCount, v1: failCount }));
        }
      },
    });
  };

  // RIV-REV-034: the server exports the orders that match the screen's filters (status + search), not the page on screen.
  // When it fails the user is told so: nothing is silently replaced by a file holding only the current page.
  const handleExportOrders = async (format: ExportFormat) => {
    try {
      const result = await exportOrders(
        buildOrdersExportParams({ search: searchQuery, status: selectedStatus }),
        format,
      );
      if (result?.truncated && result.count !== undefined && result.totalMatched !== undefined) {
        showError(tr("exports.ordersTruncated", { v0: result.count, v1: result.totalMatched }));
      } else {
        showSuccess(tr("auto.da41507d", { v0: format.toUpperCase() }));
      }
    } catch (err: unknown) {
      console.error("تعذر تصدير الطلبات من الخادم:", logSafe(err));
      showError(getApiErrorMessage(err, tr("auto.3ded15e8")));
    }
  };

  const allColumns: Column<Order>[] = [
    {
      key: "orderNumber",
      header: tr("auto.d4630f17"),
      render: (order) => (
        <span className="font-bold text-[#5A3E2B] dark:text-[#F3EDE7] dir-ltr inline-block">
          {order.orderNumber || "-"}
        </span>
      ),
    },
    {
      key: "customer",
      header: tr("auto.12cad035"),
      render: (order) => {
        const orderEmail = (order.customerEmail || order.customer?.email || "").toLowerCase();
        const customerOrders = orders.filter(
          (o) => orderEmail && (o.customerEmail || o.customer?.email || "").toLowerCase() === orderEmail,
        );
        const category = calculateCustomerCategory(customerOrders);
        const displayName = order.customerName || order.customer?.name || "-";
        const displayEmail = order.customerEmail || order.customer?.email || "-";

        return (
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-bold text-[#5A3E2B] dark:text-[#F3EDE7]">{displayName}</span>
              <CustomerBadge category={category} showIcon={false} className="text-[10px] px-2 py-0" />
            </div>
            <span className="text-xs text-[#786556] dark:text-[#B3A294] dir-ltr text-right">{displayEmail}</span>
          </div>
        );
      },
    },
    {
      key: "status",
      header: tr("auto.3360850a"),
      render: (order) => {
        const needsReview = isHighValueOrderNeedingReview(order, alertSettings);
        return (
          <div className="flex flex-col gap-1 items-start">
            <StatusBadge status={order.status} label={ORDER_STATUS_LABELS[order.status] || order.status} />
            {needsReview && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 text-[10px] font-bold rounded-full bg-[#C99A2E]/15 text-[#9A7420] dark:text-[#E6C265] border border-[#C99A2E]/30">
                <AlertTriangle className="w-3 h-3 shrink-0" />
                <span>{tr("auto.0a7ad48a")}</span>
              </span>
            )}
          </div>
        );
      },
    },
    {
      key: "paymentMethod",
      header: tr("auto.c3766274"),
      render: (order) => {
        const pm = (order.paymentMethod || "").toLowerCase();
        const isCod = pm === "cod" || pm === "cash_on_delivery" || pm === "cash-on-delivery";
        return (
          <span
            className={`text-xs font-semibold px-2.5 py-1 rounded-full border inline-block ${
              isCod
                ? "bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/30"
                : "bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border-emerald-500/30"
            }`}
          >
            {isCod
              ? tr("auto.5860a436")
              : pm === "instapay"
                ? tr("transferPayments.methodInstapay")
                : pm === "vodafone_cash"
                  ? tr("transferPayments.methodVodafoneCash")
                  : tr("auto.180d9533")}
          </span>
        );
      },
    },
    {
      key: "createdAt",
      header: tr("auto.d94d702d"),
      render: (order) => (
        <span className="text-xs text-[#786556] dark:text-[#B3A294]">
          {new Date(order.createdAt).toLocaleDateString(locale(), {
            year: "numeric",
            month: "short",
            day: "numeric",
          })}
        </span>
      ),
    },
    {
      key: "totalAmount",
      header: tr("auto.c7cd020c"),
      render: (order) => (
        <span className="font-bold text-[#5A3E2B] dark:text-[#C9A27E]">
          {Number(order.totalAmount || 0)} {order.currency || tr("auto.5c54bb48")}
        </span>
      ),
    },
    {
      key: "actions",
      header: tr("auto.732b0b6a"),
      render: (order) => (
        <button
          onClick={() => navigate(`/dashboard/orders/${order.id}`)}
          className="btn-secondary text-xs flex items-center gap-1.5 py-1 px-3"
          title={tr("auto.dfe0b7b0")}
        >
          <Eye className="w-3.5 h-3.5" />
          <span>{tr("auto.b2959a33")}</span>
        </button>
      ),
    },
  ];

  const columns = allColumns.filter((col) => visibleColumnKeys.includes(col.key));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-bold text-[#5A3E2B] dark:text-[#F3EDE7] flex items-center gap-2">
            <ShoppingCart className="w-7 h-7 text-[#C9A27E]" />
            {tr("auto.c75a7442")}
            {totalCount})
          </h1>
          <p className="text-xs text-[#786556] dark:text-[#B3A294] mt-1">{tr("auto.1e826fad")}</p>
        </div>
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
          {hasPermission("orders.create") && (
            <button onClick={() => navigate("/dashboard/orders/new")} className="btn-primary text-xs">
              طلب يدوي
            </button>
          )}
          <div className="relative">
            <button
              onClick={() => setIsColumnsDropdownOpen((prev) => !prev)}
              className="btn-secondary text-xs flex items-center gap-2"
            >
              <SlidersHorizontal className="w-4 h-4 text-[#5A3E2B]" />
              <span>
                {tr("auto.87d3d85c")}
                {visibleColumnKeys.length})
              </span>
            </button>

            {isColumnsDropdownOpen && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setIsColumnsDropdownOpen(false)} />
                <div className="absolute end-0 top-full mt-2 w-56 bg-[#FFFBF7] dark:bg-[#27201B] border border-[#EFE5DC] dark:border-slate-800 rounded-[20px] shadow-xl z-40 p-3 space-y-1">
                  {ALL_ORDER_COLUMNS.map((col) => {
                    const isChecked = visibleColumnKeys.includes(col.key);
                    return (
                      <label
                        key={col.key}
                        className="flex items-center justify-between px-2.5 py-2 rounded-xl text-xs font-semibold text-[#5A3E2B] dark:text-[#F3EDE7] cursor-pointer hover:bg-[#F5EBE1] dark:hover:bg-[#342B23]"
                      >
                        <span className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleColumnVisibility(col.key)}
                            className="w-4 h-4 text-[#5A3E2B] rounded accent-[#C9A27E]"
                          />
                          <span>{col.label}</span>
                        </span>
                        {isChecked && <Check className="w-3.5 h-3.5 text-[#C9A27E]" />}
                      </label>
                    );
                  })}
                </div>
              </>
            )}
          </div>

          {/* P2d-8: the server needs orders.export for both */}
          {hasPermission("orders.export") && (
            <>
              <button
                onClick={() => handleExportOrders("csv")}
                className="btn-secondary text-xs flex items-center gap-2"
                title={tr("auto.41e824c1")}
              >
                <Download className="w-4 h-4" />
                CSV
              </button>

              <button
                onClick={() => handleExportOrders("xlsx")}
                className="btn-secondary text-xs flex items-center gap-2"
                title={tr("auto.b1b0d6ca")}
              >
                <Download className="w-4 h-4" />
                XLSX
              </button>
            </>
          )}
        </div>
      </div>

      {isFallbackData && (
        <div className="p-4 rounded-[20px] bg-[#C99A2E]/15 border border-[#C99A2E]/30 text-[#9A7420] text-xs flex items-center gap-3">
          <AlertTriangle className="w-5 h-5 shrink-0" />
          <div>
            <p className="font-bold text-sm">{tr("auto.4a2fa15d")}</p>
            <p className="mt-0.5 text-[#5A3E2B] dark:text-[#F3EDE7]">{tr("auto.53fe0198")}</p>
          </div>
        </div>
      )}

      {(startDate || endDate) && (
        <div
          className="flex items-center justify-between gap-3 rounded-2xl border border-[#EFE5DC] bg-[#FFF8F2] px-4 py-2 text-xs text-[#5A3E2B] no-print"
          data-testid="orders-period-filter"
        >
          <span>
            {tr("stats.cards.periodLabel")}:{" "}
            {startDate ? new Date(startDate).toLocaleDateString(locale(), { timeZone: "Africa/Cairo" }) : "…"} →{" "}
            {endDate ? new Date(endDate).toLocaleDateString(locale(), { timeZone: "Africa/Cairo" }) : "…"}
          </span>
          <button
            type="button"
            className="min-h-[36px] px-3 font-bold text-[#A94438]"
            onClick={() => {
              const next = new window.URLSearchParams(searchParams);
              next.delete("startDate");
              next.delete("endDate");
              setSearchParams(next, { replace: true });
              setCurrentPage(1);
            }}
          >
            {tr("stats.cards.clearPeriod")}
          </button>
        </div>
      )}

      {/* Filter Bar */}
      <div className="bg-[#FFFBF7] dark:bg-[#27201B] rounded-[24px] shadow-[0_8px_30px_rgba(120,85,55,0.06)] border border-[#EFE5DC]/60 dark:border-slate-800 p-4 space-y-3">
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#786556] absolute right-4 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder={tr("auto.f3732c12")}
              className="w-full pr-10 pl-9 py-2 bg-[#F5EBE1] dark:bg-[#342B23] border border-[#EFE5DC] dark:border-slate-700 rounded-full text-xs text-[#5A3E2B] dark:text-[#F3EDE7] focus:outline-none focus:border-[#C9A27E]"
            />
          </div>

          <div className="flex items-center gap-2">
            {alertSettings.highOrderValueReviewRuleEnabled && (
              <button
                onClick={() => setReviewOnlyFilter((prev) => !prev)}
                className={`px-3.5 py-2 rounded-full text-xs font-bold transition-all border flex items-center gap-1.5 ${
                  reviewOnlyFilter
                    ? "bg-[#C9A27E] text-white border-[#C9A27E]"
                    : "bg-[#C99A2E]/15 text-[#9A7420] dark:text-[#E6C265] border-[#C99A2E]/30"
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>{tr("auto.15552026")}</span>
              </button>
            )}

            <Filter className="w-4 h-4 text-[#786556]" />
            <select
              aria-label={tr("a11y.ordersStatusFilter")}
              value={selectedStatus}
              onChange={(e) => handleStatusFilter(e.target.value as OrderStatus | "all")}
              className="px-3.5 py-2 bg-[#F5EBE1] dark:bg-[#342B23] border border-[#EFE5DC] dark:border-slate-700 rounded-full text-xs font-bold text-[#5A3E2B] dark:text-[#F3EDE7] focus:outline-none focus:border-[#C9A27E]"
            >
              <option value="all">{tr("auto.8029f660")}</option>
              {ALL_ORDER_STATUSES.map((st) => (
                <option key={st.value} value={st.value}>
                  {st.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Bulk Action Bar */}
      {selectedOrderIds.length > 0 && hasPermission("orders.update_status") && (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-4 bg-[#5A3E2B] text-white rounded-[24px] shadow-md border border-[#C9A27E]/40">
          <div className="flex items-center gap-3">
            <span className="px-3 py-1 bg-[#C9A27E]/20 text-[#D9B99A] rounded-full text-xs font-bold">
              {tr("auto.59a6a9aa")} {selectedOrderIds.length} {tr("auto.60c0278a")}
            </span>
            <span className="text-xs text-[#E8DCD1]">{tr("auto.d4304d2e")}</span>
          </div>

          <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end">
            <select
              aria-label={tr("a11y.ordersBulkStatus")}
              value={bulkTargetStatus}
              onChange={(e) => setBulkTargetStatus(e.target.value as OrderStatus)}
              className="px-3.5 py-2 bg-[#3E2E23] text-white border border-[#EFE5DC]/20 rounded-full text-xs font-bold"
            >
              {/* BL-01: "مسترجع" ليس تغيير حالة جماعي؛ الاسترداد يتم لكل طلب على حدة */}
              {ALL_ORDER_STATUSES.filter((st) => st.value !== "refunded").map((st) => (
                <option key={st.value} value={st.value} className="bg-[#3E2E23] text-white">
                  {tr("auto.99c698d8")} {st.label}
                </option>
              ))}
            </select>

            <button
              onClick={handleOpenBulkStatusDryRun}
              disabled={isBulkProcessing}
              className="flex items-center justify-center gap-1.5 px-4 py-2 btn-primary text-xs rounded-full disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{tr("auto.0c270297")}</span>
            </button>

            <button
              onClick={() => setSelectedOrderIds([])}
              className="p-2 text-slate-300 hover:text-white rounded-full"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Table */}
      <Table
        columns={columns}
        data={reviewOnlyFilter ? orders.filter((o) => isHighValueOrderNeedingReview(o, alertSettings)) : orders}
        currentPage={currentPage}
        totalPages={totalPages}
        onPageChange={handlePageChange}
        isLoading={isLoading}
        selectable={true}
        selectedIds={selectedOrderIds}
        getItemId={(item) => item.id}
        onSelectAll={handleSelectAll}
        onSelectRow={handleSelectRow}
        emptyMessage={tr("auto.0e3d2e0b")}
      />

      <DryRunModal
        isOpen={dryRunConfig.isOpen}
        title={dryRunConfig.title}
        description={dryRunConfig.description}
        actionType={dryRunConfig.actionType}
        affectedCount={dryRunConfig.affectedCount}
        itemsPreview={dryRunConfig.itemsPreview}
        isLoading={isBulkProcessing}
        onConfirm={dryRunConfig.onConfirm}
        onClose={() => setDryRunConfig((prev) => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
};

export default OrdersPage;
