import React, { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { Users, Search, Filter, X, Download, Eye, Mail, SlidersHorizontal, Check } from "lucide-react";
import Table, { type Column } from "../components/Table";
import CustomerBadge from "../components/CustomerBadge";
import SendMessageModal from "../components/SendMessageModal";
import {
  getCustomersList,
  exportAllCustomers,
  exportFilteredCustomers,
  type CustomerSummary,
} from "../api/customersApi";
import { useToast } from "../components/Toast";
import { getApiErrorMessage } from "../utils/apiUtils";
import { useRole } from "../context/RoleContext";
import { tr, locale } from "../i18n/tr";
import { logSafe } from "../utils/logSafe";

export const CustomersPage: React.FC = () => {
  const navigate = useNavigate();
  const { showSuccess, showError } = useToast();
  const { hasPermission } = useRole();
  const canUpdateCustomer = hasPermission("customers.edit");

  const [customers, setCustomers] = useState<CustomerSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedTier, setSelectedTier] = useState<"NEW" | "REGULAR" | "VIP" | "all">("all");

  const [messageTargetCustomer, setMessageTargetCustomer] = useState<{
    id: string;
    name: string;
    email: string;
  } | null>(null);

  const [isColumnsDropdownOpen, setIsColumnsDropdownOpen] = useState(false);
  const ALL_CUSTOMER_COLUMNS = [
    { key: "customer", label: tr("auto.8adba91e") },
    { key: "category", label: tr("auto.079e267b") },
    { key: "ordersCount", label: tr("auto.c1ca4b9f") },
    { key: "totalSpent", label: tr("auto.d9593e9b") },
    { key: "lastOrder", label: tr("auto.8136785a") },
    { key: "actions", label: tr("auto.732b0b6a") },
  ];

  const [visibleColumnKeys, setVisibleColumnKeys] = useState<string[]>(ALL_CUSTOMER_COLUMNS.map((col) => col.key));

  const toggleColumnVisibility = (key: string) => {
    setVisibleColumnKeys((prev) => {
      if (prev.includes(key) && prev.length === 1) return prev;
      return prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key];
    });
  };

  useEffect(() => {
    let isMounted = true;
    setIsLoading(true);

    getCustomersList({
      search: searchQuery,
      tier: selectedTier,
    })
      .then((data) => {
        if (isMounted) {
          setCustomers(data);
        }
      })
      .catch((err) => {
        console.error("خطأ أثناء جلب قائمة العملاء:", logSafe(err));
        if (isMounted) {
          showError(getApiErrorMessage(err, tr("auto.f664bbd0")));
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
  }, [searchQuery, selectedTier, showError]);

  // Two separate exports, both made by the server (the same endpoint, different requests):
  //  - filtered: sends the search and tier set on screen; the server returns every match, not one page
  //  - all: sends no filter at all, whatever is set on screen
  // Success is shown only after the file was handed to the browser. A failure is an error for CSV and
  // XLSX alike; nothing is exported from the list on screen behind the user's back. One export at a time.
  const canExport = hasPermission("customers.export");
  const hasActiveFilter = searchQuery.trim() !== "" || selectedTier !== "all";
  const [exporting, setExporting] = useState<string | null>(null);
  const exportLock = useRef(false);

  const handleExportCustomers = async (scope: "filtered" | "all", format: "csv" | "xlsx") => {
    if (exportLock.current) return;
    if (scope === "filtered" && !hasActiveFilter) return;
    exportLock.current = true;
    setExporting(`${scope}-${format}`);
    const label = format.toUpperCase();
    try {
      const result =
        scope === "filtered"
          ? await exportFilteredCustomers({ search: searchQuery, tier: selectedTier }, format)
          : await exportAllCustomers(format);
      if (result?.empty) {
        showError(tr("exports.customersFilteredEmpty"));
      } else if (result?.truncated && result.count !== undefined && result.totalMatched !== undefined) {
        // The file exists, but it is not complete: say so instead of a plain success.
        showError(tr("exports.customersTruncated", { v0: result.count, v1: result.totalMatched }));
      } else if (scope === "filtered") {
        showSuccess(
          result?.totalMatched !== undefined
            ? tr("exports.customersFilteredSuccess", { v0: label, v1: result.totalMatched })
            : tr("exports.customersFilteredDone", { v0: label }),
        );
      } else {
        showSuccess(tr("exports.customersAllSuccessFile", { v0: label }));
      }
    } catch (err: unknown) {
      console.error("تعذر تصدير العملاء من الخادم:", logSafe(err));
      showError(getApiErrorMessage(err, tr("exports.customersFailed")));
    } finally {
      exportLock.current = false;
      setExporting(null);
    }
  };

  const allColumns: Column<CustomerSummary>[] = [
    {
      key: "customer",
      header: tr("auto.8adba91e"),
      render: (c) => (
        <div className="flex flex-col">
          <button
            onClick={() => navigate(`/dashboard/customers/${encodeURIComponent(c.id || c.email)}`)}
            className="font-bold text-charcoal dark:text-white hover:text-gold text-right transition-colors"
          >
            {c.name}
          </button>
          <span className="text-xs text-warm-gray dir-ltr text-right">{c.email}</span>
        </div>
      ),
    },
    {
      key: "category",
      header: tr("auto.079e267b"),
      render: (c) => <CustomerBadge category={c.category} />,
    },
    {
      key: "ordersCount",
      header: tr("auto.c1ca4b9f"),
      render: (c) => (
        <span className="font-bold text-charcoal dark:text-slate-200">
          {c.totalOrdersCount} {c.totalOrdersCount === 1 ? tr("auto.11df81d0") : tr("auto.60c0278a")}
        </span>
      ),
    },
    {
      key: "totalSpent",
      header: tr("auto.d9593e9b"),
      render: (c) => (
        <span className="font-bold text-charcoal dark:text-gold">
          {c.totalSpent} {c.currency}
        </span>
      ),
    },
    {
      key: "lastOrder",
      header: tr("auto.8136785a"),
      render: (c) => (
        <span className="text-xs text-warm-gray">
          {new Date(c.lastOrderDate).toLocaleDateString(locale(), {
            year: "numeric",
            month: "short",
            day: "numeric",
          })}
        </span>
      ),
    },
    {
      key: "actions",
      header: tr("auto.732b0b6a"),
      render: (c) => (
        <div className="flex items-center gap-2">
          <button
            onClick={() => navigate(`/dashboard/customers/${encodeURIComponent(c.id || c.email)}`)}
            className="btn-secondary text-xs flex items-center gap-1 py-1 px-2.5"
            title={tr("auto.932d8ab1")}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>{tr("auto.b2959a33")}</span>
          </button>

          {canUpdateCustomer && (
            <button
              onClick={() => setMessageTargetCustomer({ id: c.id, name: c.name, email: c.email })}
              className="btn-primary text-xs flex items-center gap-1 py-1 px-2.5"
              title={tr("auto.d9663736")}
            >
              <Mail className="w-3.5 h-3.5" />
              <span>{tr("auto.01bf0988")}</span>
            </button>
          )}
        </div>
      ),
    },
  ];

  const columns = allColumns.filter((col) => visibleColumnKeys.includes(col.key));

  return (
    <div className="space-y-6">
      {messageTargetCustomer && (
        <SendMessageModal
          isOpen={!!messageTargetCustomer}
          customerId={messageTargetCustomer.id}
          customerName={messageTargetCustomer.name}
          customerEmail={messageTargetCustomer.email}
          onClose={() => setMessageTargetCustomer(null)}
        />
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-bold text-charcoal dark:text-white flex items-center gap-2">
            <Users className="w-7 h-7 text-charcoal dark:text-gold" />
            {tr("auto.53bf06a1")}
          </h1>
          <p className="text-xs text-warm-gray dark:text-slate-400 mt-1">
            {tr("auto.38d04c4a")} {customers.length})
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
          <div className="relative">
            <button
              onClick={() => setIsColumnsDropdownOpen((prev) => !prev)}
              className="btn-secondary text-xs flex items-center gap-2"
              title={tr("auto.fe9e48fd")}
            >
              <SlidersHorizontal className="w-4 h-4" />
              <span>
                {tr("auto.87d3d85c")}
                {visibleColumnKeys.length})
              </span>
            </button>

            {isColumnsDropdownOpen && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setIsColumnsDropdownOpen(false)} />
                <div className="absolute end-0 top-full mt-2 w-56 bg-surface dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl z-40 p-3 space-y-1">
                  <div className="px-2 py-1 text-[11px] font-bold text-warm-gray border-b border-slate-100 mb-1">
                    {tr("auto.4e511bd1")}
                  </div>
                  {ALL_CUSTOMER_COLUMNS.map((col) => {
                    const isChecked = visibleColumnKeys.includes(col.key);
                    return (
                      <label
                        key={col.key}
                        className="flex items-center justify-between px-2.5 py-2 rounded-xl hover:bg-ivory cursor-pointer text-xs font-semibold text-charcoal dark:text-slate-200"
                      >
                        <span className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleColumnVisibility(col.key)}
                            className="w-4 h-4 text-charcoal rounded accent-charcoal"
                          />
                          <span>{col.label}</span>
                        </span>
                        {isChecked && <Check className="w-3.5 h-3.5 text-charcoal" />}
                      </label>
                    );
                  })}
                </div>
              </>
            )}
          </div>

          {canExport && (
            <>
              <div
                className="flex items-center gap-1.5"
                role="group"
                aria-label={tr("exports.customersFilteredGroup")}
                data-testid="export-filtered-group"
              >
                <span className="text-[11px] font-semibold text-warm-gray dark:text-slate-400">
                  {tr("exports.customersFilteredGroup")}
                </span>
                {(["csv", "xlsx"] as const).map((format) => (
                  <button
                    key={format}
                    type="button"
                    onClick={() => void handleExportCustomers("filtered", format)}
                    disabled={exporting !== null || !hasActiveFilter}
                    aria-busy={exporting === `filtered-${format}`}
                    data-testid={`export-filtered-${format}`}
                    className="btn-secondary text-xs flex items-center gap-2 disabled:opacity-50"
                    title={
                      hasActiveFilter
                        ? tr("exports.customersFilteredTitle", { v0: format.toUpperCase() })
                        : tr("exports.customersFilteredNeedsFilter")
                    }
                  >
                    <Download className="w-4 h-4" />
                    <span>
                      {exporting === `filtered-${format}` ? tr("exports.customersExporting") : format.toUpperCase()}
                    </span>
                  </button>
                ))}
              </div>

              <div
                className="flex items-center gap-1.5"
                role="group"
                aria-label={tr("exports.customersAllGroup")}
                data-testid="export-all-group"
              >
                <span className="text-[11px] font-semibold text-warm-gray dark:text-slate-400">
                  {tr("exports.customersAllGroup")}
                </span>
                {(["csv", "xlsx"] as const).map((format) => (
                  <button
                    key={format}
                    type="button"
                    onClick={() => void handleExportCustomers("all", format)}
                    disabled={exporting !== null}
                    aria-busy={exporting === `all-${format}`}
                    data-testid={`export-all-${format}`}
                    className="btn-secondary text-xs flex items-center gap-2 disabled:opacity-50"
                    title={tr("exports.customersAllTitle", { v0: format.toUpperCase() })}
                  >
                    <Download className="w-4 h-4" />
                    <span>
                      {exporting === `all-${format}` ? tr("exports.customersExporting") : format.toUpperCase()}
                    </span>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      <div className="bg-surface dark:bg-slate-900 rounded-2xl shadow-xs border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-warm-gray absolute right-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={tr("auto.eda0da35")}
              className="w-full pr-10 pl-9 py-2 bg-ivory dark:bg-slate-800 border border-slate-200 rounded-xl text-xs text-charcoal focus:outline-none focus:border-gold"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery("")}
                className="absolute left-3 top-1/2 -translate-y-1/2 p-0.5 text-warm-gray rounded-full"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-warm-gray" />
            <select
              aria-label={tr("a11y.customersTierFilter")}
              value={selectedTier}
              onChange={(e) => setSelectedTier(e.target.value as "NEW" | "REGULAR" | "VIP" | "all")}
              className="px-3 py-2 bg-ivory dark:bg-slate-800 border border-slate-200 rounded-xl text-xs font-medium text-charcoal focus:outline-none focus:border-gold"
            >
              <option value="all">{tr("auto.a8d077ff")}</option>
              <option value="VIP">{tr("auto.e9d35f38")}</option>
              <option value="NEW">{tr("auto.c20df134")}</option>
              <option value="REGULAR">{tr("auto.8e43d7fa")}</option>
            </select>
          </div>
        </div>
      </div>

      <Table
        columns={columns}
        data={customers}
        currentPage={1}
        totalPages={1}
        onPageChange={() => {}}
        isLoading={isLoading}
        getItemId={(item) => item.id}
        emptyMessage={
          searchQuery ? tr("auto.2c69cd56") : selectedTier !== "all" ? tr("auto.cd66b1fc") : tr("auto.2489ef56")
        }
      />
    </div>
  );
};

export default CustomersPage;
