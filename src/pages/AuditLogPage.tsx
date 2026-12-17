import React, { useState, useEffect, useCallback } from "react";
import {
  History,
  Search,
  Filter,
  RefreshCw,
  AlertTriangle,
  ChevronRight,
  ChevronLeft,
  Loader2,
  Server,
} from "lucide-react";
import StatusBadge from "../components/StatusBadge";
import { formatUserDisplay, formatDateDisplay } from "../utils/userUtils";
import type { AuditLogItem, AuditLogMeta } from "../api/auditLogApi";
import { getAuditLogs } from "../api/auditLogApi";
import { translateAuditAction, translateEntityType, formatChangesDisplay } from "../utils/auditLogUtils";
import { getApiErrorMessage } from "../utils/apiUtils";
import { tr } from "../i18n/tr";

const ENTITY_TYPE_OPTIONS = [
  {
    value: "all",
    get label() {
      return tr("auto.a3c8947e");
    },
  },
  {
    value: "Product",
    get label() {
      return tr("auto.96ef1a38");
    },
  },
  {
    value: "ProductVariant",
    get label() {
      return tr("auto.5f2f73de");
    },
  },
  {
    value: "ProductImage",
    get label() {
      return tr("auto.fc5dbab1");
    },
  },
  {
    value: "Category",
    get label() {
      return tr("auto.9a631aa9");
    },
  },
  {
    value: "Collection",
    get label() {
      return tr("auto.45b133d3");
    },
  },
  {
    value: "Bundle",
    get label() {
      return tr("auto.3e0601d3");
    },
  },
  {
    value: "Order",
    get label() {
      return tr("auto.381aafc1");
    },
  },
  {
    value: "Payment",
    get label() {
      return tr("auto.d02b7e55");
    },
  },
  {
    value: "Coupon",
    get label() {
      return tr("auto.1a5841fe");
    },
  },
  {
    value: "BANNER",
    get label() {
      return tr("auto.68502b4e");
    },
  },
  {
    value: "StaticPage",
    get label() {
      return tr("auto.cd9c8263");
    },
  },
  {
    value: "ShippingZone",
    get label() {
      return tr("auto.0cf32b52");
    },
  },
  {
    value: "ListItem",
    get label() {
      return tr("auto.69e4c6c8");
    },
  },
  {
    value: "MessageTemplate",
    get label() {
      return tr("auto.8b40bc99");
    },
  },
  {
    value: "Review",
    get label() {
      return tr("auto.6f207901");
    },
  },
  {
    value: "User",
    get label() {
      return tr("auto.7fac456c");
    },
  },
  {
    value: "Role",
    get label() {
      return tr("auto.44fe790c");
    },
  },
  {
    value: "Permission",
    get label() {
      return tr("auto.1100b31d");
    },
  },
  {
    value: "Workflow",
    get label() {
      return tr("auto.b30a18b2");
    },
  },
  {
    value: "PendingApproval",
    get label() {
      return tr("auto.5dce98a8");
    },
  },
];

export const AuditLogPage: React.FC = () => {
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [meta, setMeta] = useState<AuditLogMeta | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState<string>("");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [page, setPage] = useState<number>(1);
  const limit = 20;

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await getAuditLogs({
        page,
        limit,
        entityType: selectedCategory !== "all" ? selectedCategory : undefined,
        action: searchQuery ? searchQuery : undefined,
      });
      setLogs(response.items || []);
      setMeta(response.meta || null);
    } catch (err: unknown) {
      const msg = getApiErrorMessage(err, tr("auto.63331897"));
      setError(msg);
      setLogs([]);
      setMeta(null);
    } finally {
      setLoading(false);
    }
  }, [page, selectedCategory, searchQuery, limit]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchQuery(e.target.value);
    setPage(1);
  };

  const handleCategoryChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setSelectedCategory(e.target.value);
    setPage(1);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-bold text-charcoal dark:text-white flex items-center gap-2">
            <History className="w-7 h-7 text-charcoal dark:text-gold" />
            {tr("auto.6dc7a15d")}
          </h1>
          <p className="text-xs text-warm-gray dark:text-slate-400 mt-1">{tr("auto.5b9f4baa")}</p>
        </div>

        <button
          onClick={fetchLogs}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-charcoal dark:bg-gold dark:text-charcoal text-white rounded-xl text-xs font-semibold hover:bg-black dark:hover:bg-gold-dark transition-colors disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          {tr("auto.4d4c38a7")}
        </button>
      </div>

      {/* Error Alert Message */}
      {error && (
        <div className="p-4 bg-red-500/10 border border-red-500/30 rounded-2xl text-xs text-red-700 dark:text-red-300 flex items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-3">
            <AlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0" />
            <span className="font-medium">{error}</span>
          </div>
          <button
            onClick={fetchLogs}
            className="px-3 py-1 bg-red-600 text-white rounded-lg text-xs font-semibold hover:bg-red-700 transition-colors shrink-0"
          >
            {tr("auto.2e47b5f2")}
          </button>
        </div>
      )}

      {/* Search and Filters Bar */}
      <div className="bg-surface dark:bg-slate-900 rounded-2xl shadow-xs border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-warm-gray absolute right-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={handleSearchChange}
              placeholder={tr("auto.3496ec2e")}
              className="w-full pr-10 pl-4 py-2 bg-ivory dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-charcoal dark:text-slate-100 focus:outline-none focus:border-gold"
            />
          </div>

          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-warm-gray shrink-0" />
            <select
              aria-label={tr("a11y.auditCategoryFilter")}
              value={selectedCategory}
              onChange={handleCategoryChange}
              className="px-3 py-2 bg-ivory dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-charcoal dark:text-slate-100 focus:outline-none focus:border-gold"
            >
              {ENTITY_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Audit Logs Table */}
      <div className="bg-surface dark:bg-slate-900 rounded-2xl shadow-xs border border-slate-200/80 dark:border-slate-800 p-6 space-y-4">
        <div className="overflow-x-auto" tabIndex={0}>
          <table className="w-full text-right text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-warm-gray font-medium bg-ivory dark:bg-slate-800/50">
                <th className="py-3.5 px-4">{tr("auto.9dbaa941")}</th>
                <th className="py-3.5 px-4">{tr("auto.2a2620f0")}</th>
                <th className="py-3.5 px-4">{tr("auto.3b0975be")}</th>
                <th className="py-3.5 px-4">{tr("auto.b2959a33")}</th>
                <th className="py-3.5 px-4 text-center">{tr("auto.a7bc8a43")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-charcoal dark:text-slate-200">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-warm-gray">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <Loader2 className="w-6 h-6 animate-spin text-gold" />
                      <span>{tr("auto.618ba7a7")}</span>
                    </div>
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-warm-gray">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <History className="w-8 h-8 text-warm-gray/50" />
                      <span>{tr("auto.b17e7404")}</span>
                    </div>
                  </td>
                </tr>
              ) : (
                logs.map((entry) => {
                  const isSystem = entry.user === null;
                  const adminName = isSystem ? tr("auto.eb7fcf48") : formatUserDisplay(entry.user?.fullName);
                  const adminRole = isSystem ? tr("auto.bbf6d1eb") : entry.user?.role || tr("auto.4b9ba453");

                  const actionText = translateAuditAction(entry.action);
                  const entityText = translateEntityType(entry.entityType);
                  const detailsText = formatChangesDisplay(entry.changes);

                  return (
                    <tr key={entry.id} className="hover:bg-ivory/60 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-charcoal dark:text-white flex items-center gap-1.5">
                          {isSystem && <Server className="w-3.5 h-3.5 text-blue-500 shrink-0" />}
                          <span>{adminName}</span>
                        </div>
                        <div className="text-[10px] text-warm-gray dark:text-slate-400 font-medium mt-0.5">
                          {adminRole}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusBadge status={isSystem ? "processing" : "paid"} label={entityText} />
                      </td>
                      <td className="py-3.5 px-4 font-bold text-charcoal dark:text-slate-200 dir-ltr text-right">
                        <span>{actionText}</span>
                        {actionText !== entry.action && (
                          <span className="block text-[10px] text-warm-gray font-mono font-normal">
                            ({entry.action})
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-warm-gray dark:text-slate-300 max-w-sm font-mono text-[11px] leading-relaxed break-words">
                        {detailsText}
                      </td>
                      <td className="py-3.5 px-4 text-center text-[11px] text-warm-gray dark:text-slate-400 dir-ltr">
                        {formatDateDisplay(entry.createdAt)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Controls */}
        {meta && meta.totalPages > 1 && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-4 border-t border-slate-200 dark:border-slate-800 text-xs">
            <div className="text-warm-gray dark:text-slate-400">
              {tr("auto.3c77984f")} {logs.length} {tr("auto.e4ce3865")} {meta.total} {tr("auto.1e96229a")}
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setPage((prev) => Math.max(prev - 1, 1))}
                disabled={!meta.hasPrevPage || page <= 1 || loading}
                className="inline-flex items-center gap-1 px-3 py-1.5 bg-ivory dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-charcoal dark:text-slate-200 font-medium disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
                {tr("auto.f533ebab")}
              </button>

              <span className="px-3 py-1.5 font-bold text-charcoal dark:text-white">
                {tr("auto.d7c1bd63")} {meta.page} {tr("auto.aa7099e2")} {meta.totalPages}
              </span>

              <button
                onClick={() => setPage((prev) => prev + 1)}
                disabled={!meta.hasNextPage || page >= meta.totalPages || loading}
                className="inline-flex items-center gap-1 px-3 py-1.5 bg-ivory dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-charcoal dark:text-slate-200 font-medium disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
              >
                {tr("auto.2fa61978")}
                <ChevronLeft className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default AuditLogPage;
