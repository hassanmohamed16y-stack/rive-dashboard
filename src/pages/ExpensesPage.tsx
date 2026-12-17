import React, { useState, useEffect, useCallback } from "react";
import {
  Receipt,
  Plus,
  Edit2,
  Trash2,
  AlertOctagon,
  RefreshCw,
  X,
  CheckCircle,
  Calendar,
  Banknote,
  Loader2,
  Filter,
  ChevronRight,
  ChevronLeft,
  Truck,
} from "lucide-react";
import axios from "axios";
import { useToast } from "../components/Toast";
import LoadingSpinner from "../components/LoadingSpinner";
import ConfirmationModal from "../components/ConfirmationModal";
import { useRole } from "../context/RoleContext";
import {
  getExpenses,
  createExpense,
  updateExpense,
  deleteExpense,
  getMonthlyExpenseTotal,
  type Expense,
  type ExpenseInput,
  type MonthlyExpenseTotal,
  type ExpenseMeta,
} from "../api/expensesApi";
import { getSuppliers, type Supplier } from "../api/suppliersApi";
import { getApiErrorMessage } from "../utils/apiUtils";
import { formatDateDisplay, formatPriceDisplay } from "../utils/userUtils";
import { tr } from "../i18n/tr";

import DateInput from "../components/DateInput";
import { logSafe } from "../utils/logSafe";
const getMonthNames = (): string[] => [
  tr("auto.1f3dc893"),
  tr("auto.36e82573"),
  tr("auto.452ec922"),
  tr("auto.aa57db81"),
  tr("auto.391eb76a"),
  tr("auto.3131fb25"),
  tr("auto.cf519ecc"),
  tr("auto.70667b3f"),
  tr("auto.c7013f99"),
  tr("auto.3dd64344"),
  tr("auto.ba5e1d7c"),
  tr("auto.8e5dbca7"),
];

export const ExpensesPage: React.FC = () => {
  const { showError, showSuccess } = useToast();
  const { currentRole, hasPermission } = useRole();

  // Monthly summary state
  const currentDate = new Date();
  const [selectedMonth, setSelectedMonth] = useState<number>(currentDate.getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState<number>(currentDate.getFullYear());
  const [monthlySummary, setMonthlySummary] = useState<MonthlyExpenseTotal | null>(null);
  const [isSummaryLoading, setIsSummaryLoading] = useState<boolean>(false);

  // Expense List State
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [meta, setMeta] = useState<ExpenseMeta>({ page: 1, limit: 20, total: 0, totalPages: 0 });
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [accessDenied, setAccessDenied] = useState<boolean>(false);

  // Suppliers Picker State
  const [suppliersList, setSuppliersList] = useState<Supplier[]>([]);
  const [isLoadingSuppliers, setIsLoadingSuppliers] = useState<boolean>(false);

  // Filters State
  const [categoryFilter, setCategoryFilter] = useState<string>("");
  const [supplierFilter, setSupplierFilter] = useState<string>("");
  const [startDateFilter, setStartDateFilter] = useState<string>("");
  const [endDateFilter, setEndDateFilter] = useState<string>("");
  const [page, setPage] = useState<number>(1);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);

  // Form State
  const [formData, setFormData] = useState({
    title: "",
    category: "",
    amount: "",
    date: new Date().toISOString().substring(0, 10),
    supplierId: "",
    notes: "",
  });
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Delete Confirmation State
  const [deletingExpense, setDeletingExpense] = useState<Expense | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  // Fetch Suppliers for Picker/Filter
  const fetchSuppliersList = useCallback(async () => {
    setIsLoadingSuppliers(true);
    try {
      const res = await getSuppliers({ limit: 100 });
      setSuppliersList(res.data);
    } catch (err: unknown) {
      console.error("تعذر جلب قائمة الموردين للمصروفات:", logSafe(err));
    } finally {
      setIsLoadingSuppliers(false);
    }
  }, []);

  useEffect(() => {
    fetchSuppliersList();
  }, [fetchSuppliersList]);

  // Fetch Monthly Total
  const fetchMonthlySummary = useCallback(async (year: number, month: number) => {
    setIsSummaryLoading(true);
    try {
      const summary = await getMonthlyExpenseTotal(year, month);
      setMonthlySummary(summary);
    } catch (err: unknown) {
      console.error("تعذر جلب إجمالي المصروفات الشهرية:", logSafe(err));
    } finally {
      setIsSummaryLoading(false);
    }
  }, []);

  // Fetch Expenses List
  const fetchExpenses = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    setAccessDenied(false);

    const isAdmin = currentRole === "full_admin";

    if (!isAdmin && !hasPermission("expenses.view")) {
      setAccessDenied(true);
      setIsLoading(false);
      return;
    }

    try {
      const res = await getExpenses({
        page,
        limit: 20,
        category: categoryFilter.trim() || undefined,
        supplierId: supplierFilter || undefined,
        startDate: startDateFilter ? new Date(startDateFilter).toISOString() : undefined,
        endDate: endDateFilter ? new Date(endDateFilter).toISOString() : undefined,
      });
      setExpenses(res.data);
      setMeta(res.meta);
    } catch (err: unknown) {
      if (axios.isAxiosError(err) && err.response?.status === 403) {
        setAccessDenied(true);
      } else {
        const msg = getApiErrorMessage(err, tr("auto.04eb8cb6"));
        setError(msg);
        showError(msg);
      }
    } finally {
      setIsLoading(false);
    }
  }, [currentRole, hasPermission, page, categoryFilter, supplierFilter, startDateFilter, endDateFilter, showError]);

  useEffect(() => {
    fetchExpenses();
  }, [fetchExpenses]);

  useEffect(() => {
    fetchMonthlySummary(selectedYear, selectedMonth);
  }, [fetchMonthlySummary, selectedYear, selectedMonth]);

  const handleOpenAddModal = () => {
    setEditingExpense(null);
    setFormData({
      title: "",
      category: "",
      amount: "",
      date: new Date().toISOString().substring(0, 10),
      supplierId: "",
      notes: "",
    });
    setFormErrors({});
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (exp: Expense) => {
    setEditingExpense(exp);
    const dateStr = exp.date ? exp.date.substring(0, 10) : new Date().toISOString().substring(0, 10);
    const amountVal = formatPriceDisplay(exp.amount, 0);

    const isDeletedSupplier = exp.supplier?.deletedAt !== null && exp.supplier?.deletedAt !== undefined;

    setFormData({
      title: exp.title || "",
      category: exp.category || "",
      amount: String(amountVal),
      date: dateStr,
      supplierId: isDeletedSupplier ? "" : exp.supplierId || "",
      notes: exp.notes || "",
    });
    setFormErrors({});
    setIsModalOpen(true);
  };

  const handleSaveExpense = async (e: React.FormEvent) => {
    e.preventDefault();

    const errors: Record<string, string> = {};
    if (!formData.title.trim()) {
      errors.title = tr("auto.30f059b7");
    }
    if (!formData.category.trim()) {
      errors.category = tr("auto.30181970");
    }

    const numAmount = parseFloat(formData.amount);
    if (isNaN(numAmount) || numAmount < 0) {
      errors.amount = tr("auto.ee229da2");
    }

    if (!formData.date) {
      errors.date = tr("auto.1548653e");
    }

    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      return;
    }

    setIsSubmitting(true);
    try {
      const isoDate = new Date(formData.date).toISOString();
      const payload: ExpenseInput = {
        title: formData.title.trim(),
        category: formData.category.trim(),
        amount: numAmount,
        date: isoDate,
        supplierId: formData.supplierId.trim() || undefined,
        notes: formData.notes.trim() || undefined,
      };

      if (editingExpense) {
        await updateExpense(editingExpense.id, payload);
        showSuccess(tr("auto.05a0f6a5"));
      } else {
        await createExpense(payload);
        showSuccess(tr("auto.61d3a5c5"));
      }

      setIsModalOpen(false);
      fetchExpenses();
      fetchMonthlySummary(selectedYear, selectedMonth);
    } catch (err: unknown) {
      const msg = getApiErrorMessage(err, tr("auto.d3930a38"));
      showError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deletingExpense) return;
    setIsDeleting(true);

    try {
      await deleteExpense(deletingExpense.id);
      showSuccess(tr("auto.c4942e31"));
      setDeletingExpense(null);
      fetchExpenses();
      fetchMonthlySummary(selectedYear, selectedMonth);
    } catch (err: unknown) {
      const msg = getApiErrorMessage(err, tr("auto.0c2523c3"));
      showError(msg);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleResetFilters = () => {
    setCategoryFilter("");
    setSupplierFilter("");
    setStartDateFilter("");
    setEndDateFilter("");
    setPage(1);
  };

  const yearsOptions = Array.from({ length: 7 }, (_, i) => currentDate.getFullYear() - 5 + i);

  const isAdminUser = currentRole === "full_admin";

  if (accessDenied || (!isAdminUser && !hasPermission("expenses.view"))) {
    return (
      <div className="min-h-[400px] flex flex-col items-center justify-center text-center p-8 bg-[#FFFBF7] dark:bg-[#27201B] rounded-[24px] border border-[#EFE5DC]/80 dark:border-slate-800 space-y-4">
        <div className="w-16 h-16 rounded-full bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 flex items-center justify-center">
          <AlertOctagon className="w-8 h-8" />
        </div>
        <div>
          <h2 className="text-xl font-bold font-heading text-[#5A3E2B] dark:text-[#F3EDE7]">{tr("auto.ec854b2d")}</h2>
          <p className="text-xs text-[#786556] dark:text-[#B3A294] mt-2 max-w-md">
            {tr("auto.058cf1da")}
            <code className="font-mono bg-[#F5EBE1] dark:bg-slate-800 px-1.5 py-0.5 rounded text-[#5A3E2B] dark:text-slate-200">
              expenses.view
            </code>
            ).
          </p>
        </div>
        <button onClick={fetchExpenses} className="btn-secondary text-xs flex items-center gap-2 mt-4">
          <RefreshCw className="w-4 h-4" />
          <span>{tr("auto.2e47b5f2")}</span>
        </button>
      </div>
    );
  }

  // Check if current expense has a deleted supplier attached
  const isDeletedSupplierAttached =
    editingExpense?.supplier?.deletedAt !== null && editingExpense?.supplier?.deletedAt !== undefined;
  const deletedSupplierName = editingExpense?.supplier?.name;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#FFFBF7] dark:bg-[#27201B] p-6 rounded-[24px] border border-[#EFE5DC]/80 dark:border-slate-800 shadow-[0_8px_30px_rgba(120,85,55,0.06)]">
        <div>
          <h1 className="font-heading text-2xl font-bold text-[#5A3E2B] dark:text-[#F3EDE7] flex items-center gap-2">
            <Receipt className="w-7 h-7 text-[#C9A27E]" />
            {tr("auto.fec17f1e")}
          </h1>
          <p className="text-xs text-[#786556] dark:text-[#B3A294] mt-1">{tr("auto.eaf0d4a6")}</p>
        </div>

        {hasPermission("expenses.create") && (
          <button
            onClick={handleOpenAddModal}
            className="btn-primary text-xs flex items-center justify-center gap-2 w-fit"
          >
            <Plus className="w-4 h-4" />
            <span>{tr("auto.2c31c776")}</span>
          </button>
        )}
      </div>

      {/* Monthly Total Summary Card */}
      <div className="bg-[#FFFBF7] dark:bg-[#27201B] p-6 rounded-[24px] border border-[#EFE5DC]/80 dark:border-slate-800 shadow-[0_8px_30px_rgba(120,85,55,0.06)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#EFE5DC]/60 pb-4">
          <div className="flex items-center gap-2">
            <div className="w-10 h-10 rounded-2xl bg-[#F5EBE1] dark:bg-slate-800 border border-[#EFE5DC] dark:border-slate-700 flex items-center justify-center text-[#C9A27E]">
              <Banknote className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-heading font-bold text-base text-[#5A3E2B] dark:text-[#F3EDE7]">
                {tr("auto.255e8e46")}
              </h2>
              <p className="text-xs text-[#786556] dark:text-[#B3A294]">{tr("auto.04f130d0")}</p>
            </div>
          </div>

          {/* Month and Year Selectors */}
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5">
              <Calendar className="w-4 h-4 text-[#C9A27E]" />
              <select
                aria-label={tr("a11y.expensesMonth")}
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(Number(e.target.value))}
                className="bg-[#F5EBE1]/60 dark:bg-slate-800 border border-[#EFE5DC] dark:border-slate-700 rounded-xl px-3 py-1.5 text-xs font-bold text-[#5A3E2B] dark:text-[#F3EDE7] focus:outline-none focus:border-[#C9A27E]"
              >
                {getMonthNames().map((mName, idx) => (
                  <option key={idx + 1} value={idx + 1}>
                    {mName} ({idx + 1})
                  </option>
                ))}
              </select>
            </div>

            <select
              aria-label={tr("a11y.expensesYear")}
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="bg-[#F5EBE1]/60 dark:bg-slate-800 border border-[#EFE5DC] dark:border-slate-700 rounded-xl px-3 py-1.5 text-xs font-bold text-[#5A3E2B] dark:text-[#F3EDE7] focus:outline-none focus:border-[#C9A27E]"
            >
              {yearsOptions.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>
        </div>

        {isSummaryLoading ? (
          <div className="py-6 flex items-center justify-center gap-2 text-xs text-[#786556]">
            <Loader2 className="w-4 h-4 animate-spin text-[#C9A27E]" />
            <span>{tr("auto.9b28fa52")}</span>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <div className="p-4 bg-[#F5EBE1]/40 dark:bg-slate-800/40 rounded-2xl border border-[#EFE5DC]/60 flex items-center justify-between">
              <div>
                <span className="text-xs text-[#786556] dark:text-[#B3A294]">
                  {tr("auto.b7548c44")} {getMonthNames()[selectedMonth - 1]} {selectedYear}
                </span>
                <p className="font-heading font-extrabold text-2xl text-[#5A3E2B] dark:text-[#F3EDE7] mt-1">
                  {formatPriceDisplay(monthlySummary?.totalAmount ?? 0).toFixed(2)}{" "}
                  <span className="text-sm font-normal text-[#786556]">{tr("auto.5c54bb48")}</span>
                </p>
              </div>
              <Banknote className="w-8 h-8 text-[#C9A27E] opacity-50" />
            </div>

            <div className="p-4 bg-[#F5EBE1]/40 dark:bg-slate-800/40 rounded-2xl border border-[#EFE5DC]/60 flex items-center justify-between">
              <div>
                <span className="text-xs text-[#786556] dark:text-[#B3A294]">{tr("auto.132ec99e")}</span>
                <p className="font-heading font-extrabold text-2xl text-[#5A3E2B] dark:text-[#F3EDE7] mt-1">
                  {monthlySummary?.totalExpensesCount ?? 0}{" "}
                  <span className="text-sm font-normal text-[#786556]">{tr("auto.f4830727")}</span>
                </p>
              </div>
              <Receipt className="w-8 h-8 text-[#C9A27E] opacity-50" />
            </div>
          </div>
        )}
      </div>

      {/* Filters Section */}
      <div className="bg-[#FFFBF7] dark:bg-[#27201B] p-5 rounded-[24px] border border-[#EFE5DC]/80 dark:border-slate-800 shadow-[0_8px_30px_rgba(120,85,55,0.06)] space-y-3">
        <div className="flex items-center gap-2 text-xs font-bold text-[#5A3E2B] dark:text-[#F3EDE7]">
          <Filter className="w-4 h-4 text-[#C9A27E]" />
          <span>{tr("auto.6df468bb")}</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] font-bold text-[#786556] mb-1">{tr("auto.03a6c7d0")}</label>
            <input
              type="text"
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setPage(1);
              }}
              aria-label={tr("auto.03a6c7d0")}
              className="w-full px-3 py-2 rounded-xl border border-[#EFE5DC] dark:border-slate-700 bg-[#F5EBE1]/60 dark:bg-slate-800 text-xs text-[#5A3E2B] dark:text-[#F3EDE7] focus:outline-none focus:border-[#C9A27E]"
            />
          </div>

          <div>
            <label htmlFor="expense-supplier-filter" className="block text-[11px] font-bold text-[#786556] mb-1">
              {tr("auto.0e874b78")}
            </label>
            <select
              id="expense-supplier-filter"
              value={supplierFilter}
              onChange={(e) => {
                setSupplierFilter(e.target.value);
                setPage(1);
              }}
              className="w-full px-3 py-2 rounded-xl border border-[#EFE5DC] dark:border-slate-700 bg-[#F5EBE1]/60 dark:bg-slate-800 text-xs text-[#5A3E2B] dark:text-[#F3EDE7] focus:outline-none focus:border-[#C9A27E]"
            >
              <option value="">{tr("auto.1914715e")}</option>
              {suppliersList.map((sup) => (
                <option key={sup.id} value={sup.id}>
                  {sup.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="expense-start-date" className="block text-[11px] font-bold text-[#786556] mb-1">
              {tr("auto.bf836bdd")}
            </label>
            <DateInput
              id="expense-start-date"
              type="date"
              value={startDateFilter}
              onChange={(e) => {
                setStartDateFilter(e.target.value);
                setPage(1);
              }}
              className="w-full px-3 py-2 rounded-xl border border-[#EFE5DC] dark:border-slate-700 bg-[#F5EBE1]/60 dark:bg-slate-800 text-xs text-[#5A3E2B] dark:text-[#F3EDE7] focus:outline-none focus:border-[#C9A27E]"
            />
          </div>

          <div>
            <label htmlFor="expense-end-date" className="block text-[11px] font-bold text-[#786556] mb-1">
              {tr("auto.167159cf")}
            </label>
            <DateInput
              id="expense-end-date"
              type="date"
              value={endDateFilter}
              onChange={(e) => {
                setEndDateFilter(e.target.value);
                setPage(1);
              }}
              className="w-full px-3 py-2 rounded-xl border border-[#EFE5DC] dark:border-slate-700 bg-[#F5EBE1]/60 dark:bg-slate-800 text-xs text-[#5A3E2B] dark:text-[#F3EDE7] focus:outline-none focus:border-[#C9A27E]"
            />
          </div>
        </div>

        {(categoryFilter || supplierFilter || startDateFilter || endDateFilter) && (
          <div className="flex justify-end pt-1">
            <button
              onClick={handleResetFilters}
              className="text-xs text-[#C9A27E] hover:underline font-bold flex items-center gap-1"
            >
              <X className="w-3.5 h-3.5" />
              <span>{tr("auto.9065b114")}</span>
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="p-4 bg-red-500/15 border border-red-500/40 rounded-[20px] text-xs text-red-700 dark:text-red-300 flex items-center justify-between">
          <span>{error}</span>
          <button onClick={fetchExpenses} className="underline font-bold">
            {tr("auto.2e47b5f2")}
          </button>
        </div>
      )}

      {/* Expenses Table */}
      {isLoading ? (
        <div className="py-20 flex flex-col items-center justify-center gap-3 bg-[#FFFBF7] dark:bg-[#27201B] rounded-[24px] border border-[#EFE5DC]">
          <LoadingSpinner />
          <p className="text-xs text-[#786556]">{tr("auto.c52a7311")}</p>
        </div>
      ) : expenses.length === 0 ? (
        <div className="bg-[#FFFBF7] dark:bg-[#27201B] p-12 rounded-[24px] border border-[#EFE5DC] text-center space-y-3">
          <Receipt className="w-12 h-12 text-[#C9A27E] mx-auto opacity-60" />
          <p className="text-sm font-bold text-[#5A3E2B] dark:text-[#F3EDE7]">{tr("auto.38bddfe4")}</p>
          <p className="text-xs text-[#786556]">{tr("auto.26bb80cc")}</p>
        </div>
      ) : (
        <div className="bg-[#FFFBF7] dark:bg-[#27201B] rounded-[24px] border border-[#EFE5DC]/80 dark:border-slate-800 shadow-[0_8px_30px_rgba(120,85,55,0.06)] overflow-hidden">
          <div className="overflow-x-auto" tabIndex={0}>
            <table className="w-full text-xs text-right text-[#5A3E2B] dark:text-[#F3EDE7]">
              <thead className="bg-[#F5EBE1]/60 dark:bg-slate-800/60 border-b border-[#EFE5DC] dark:border-slate-800 text-[#786556] font-bold">
                <tr>
                  <th className="p-4">{tr("auto.d94d702d")}</th>
                  <th className="p-4">{tr("auto.baffa49c")}</th>
                  <th className="p-4">{tr("auto.7c75fec5")}</th>
                  <th className="p-4">{tr("auto.70ff5f7b")}</th>
                  <th className="p-4">{tr("auto.070521f0")}</th>
                  <th className="p-4 text-center">{tr("auto.732b0b6a")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFE5DC]/60 dark:divide-slate-800">
                {expenses.map((exp) => {
                  const supplierName = exp.supplier?.name || "-";
                  const numericAmount = formatPriceDisplay(exp.amount, 0);

                  return (
                    <tr key={exp.id} className="hover:bg-[#F5EBE1]/30 dark:hover:bg-slate-800/30 transition-colors">
                      <td className="p-4 font-mono text-[11px] text-[#786556]">{formatDateDisplay(exp.date)}</td>
                      <td className="p-4 font-bold">{exp.title}</td>
                      <td className="p-4">
                        <span className="px-2.5 py-1 rounded-full bg-[#F5EBE1] dark:bg-slate-800 text-[#5A3E2B] dark:text-[#E8DCD1] font-medium text-[11px]">
                          {exp.category}
                        </span>
                      </td>
                      <td className="p-4 text-[#786556]">{supplierName}</td>
                      <td className="p-4 font-bold text-[#A94438] dark:text-red-400">
                        {numericAmount.toFixed(2)} {tr("auto.5c54bb48")}
                      </td>
                      <td className="p-4 text-center">
                        <div className="flex items-center justify-center gap-2">
                          {hasPermission("expenses.edit") && (
                            <button
                              onClick={() => handleOpenEditModal(exp)}
                              className="p-1.5 text-[#5A3E2B] hover:bg-[#F5EBE1] dark:hover:bg-slate-800 rounded-xl transition-colors"
                              title={tr("auto.9523f684")}
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                          )}
                          {hasPermission("expenses.delete") && (
                            <button
                              onClick={() => setDeletingExpense(exp)}
                              className="p-1.5 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-xl transition-colors"
                              title={tr("auto.ecada762")}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination Controls */}
          {meta.totalPages > 1 && (
            <div className="p-4 bg-[#F5EBE1]/40 dark:bg-slate-800/40 border-t border-[#EFE5DC]/60 flex items-center justify-between text-xs">
              <span className="text-[#786556]">
                {tr("auto.d7c1bd63")} {meta.page} {tr("auto.aa7099e2")} {meta.totalPages} {tr("auto.98977597")}{" "}
                {meta.total} {tr("auto.68da129a")}
              </span>

              <div className="flex items-center gap-2">
                <button
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(p - 1, 1))}
                  className="btn-secondary text-xs p-1.5 disabled:opacity-40"
                  title={tr("auto.f42b4ef4")}
                >
                  <ChevronRight className="w-4 h-4" />
                </button>

                <button
                  disabled={page >= meta.totalPages}
                  onClick={() => setPage((p) => Math.min(p + 1, meta.totalPages))}
                  className="btn-secondary text-xs p-1.5 disabled:opacity-40"
                  title={tr("auto.daebc81b")}
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Add / Edit Expense Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-[#FFFBF7] dark:bg-[#27201B] rounded-[28px] border border-[#EFE5DC] dark:border-slate-800 shadow-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto animate-in fade-in zoom-in-95 duration-200">
            <div className="p-6 pb-4 border-b border-[#EFE5DC] dark:border-slate-800 flex items-center justify-between sticky top-0 bg-[#FFFBF7] dark:bg-[#27201B] z-10">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-[#F5EBE1] dark:bg-slate-800 border border-[#EFE5DC] dark:border-slate-700 flex items-center justify-center text-[#C9A27E]">
                  <Receipt className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-heading font-bold text-lg text-[#5A3E2B] dark:text-[#F3EDE7]">
                    {editingExpense ? tr("auto.9523f684") : tr("auto.2c31c776")}
                  </h3>
                  <p className="text-xs text-[#786556]">{editingExpense ? tr("auto.dfc3ad96") : tr("auto.5da920dc")}</p>
                </div>
              </div>

              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-full hover:bg-[#F5EBE1] text-[#786556]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveExpense} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-bold text-[#5A3E2B] dark:text-[#F3EDE7] mb-1.5">
                  {tr("auto.8aa268d0")}
                </label>
                <input
                  type="text"
                  required
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  aria-label={tr("auto.8aa268d0")}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#EFE5DC] dark:border-slate-700 bg-[#F5EBE1]/60 dark:bg-slate-800 text-[#5A3E2B] dark:text-[#F3EDE7] focus:outline-none focus:border-[#C9A27E]"
                />
                {formErrors.title && <p className="text-[11px] font-bold text-red-600 mt-1">{formErrors.title}</p>}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-[#5A3E2B] dark:text-[#F3EDE7] mb-1.5">
                    {tr("auto.9868f316")}
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                    aria-label={tr("auto.9868f316")}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#EFE5DC] dark:border-slate-700 bg-[#F5EBE1]/60 dark:bg-slate-800 text-[#5A3E2B] dark:text-[#F3EDE7] focus:outline-none focus:border-[#C9A27E]"
                  />
                  {formErrors.category && (
                    <p className="text-[11px] font-bold text-red-600 mt-1">{formErrors.category}</p>
                  )}
                </div>

                <div>
                  <label className="block font-bold text-[#5A3E2B] dark:text-[#F3EDE7] mb-1.5">
                    {tr("auto.0951f1ba")}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={formData.amount}
                    onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                    placeholder="1500.50"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#EFE5DC] dark:border-slate-700 bg-[#F5EBE1]/60 dark:bg-slate-800 text-[#5A3E2B] dark:text-[#F3EDE7] focus:outline-none focus:border-[#C9A27E]"
                  />
                  {formErrors.amount && <p className="text-[11px] font-bold text-red-600 mt-1">{formErrors.amount}</p>}
                </div>
              </div>

              <div>
                <label className="block font-bold text-[#5A3E2B] dark:text-[#F3EDE7] mb-1.5 flex items-center gap-1">
                  <Truck className="w-3.5 h-3.5 text-[#C9A27E]" />
                  <span>{tr("auto.21425efb")}</span>
                </label>

                {isDeletedSupplierAttached && (
                  <div className="mb-2 p-2.5 bg-amber-500/15 border border-amber-500/40 rounded-xl text-[11px] text-amber-800 dark:text-amber-300 font-bold">
                    {tr("auto.57d22c6f")} {deletedSupplierName} {tr("auto.22f3416c")}
                  </div>
                )}

                <select
                  value={formData.supplierId}
                  onChange={(e) => setFormData({ ...formData, supplierId: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#EFE5DC] dark:border-slate-700 bg-[#F5EBE1]/60 dark:bg-slate-800 text-[#5A3E2B] dark:text-[#F3EDE7] focus:outline-none focus:border-[#C9A27E]"
                >
                  <option value="">{tr("auto.9922698b")}</option>
                  {suppliersList.map((sup) => (
                    <option key={sup.id} value={sup.id}>
                      {sup.name}
                    </option>
                  ))}
                </select>
                {isLoadingSuppliers && <p className="text-[10px] text-[#786556] mt-1">{tr("auto.43151f03")}</p>}
              </div>

              <div>
                <label className="block font-bold text-[#5A3E2B] dark:text-[#F3EDE7] mb-1.5">
                  {tr("auto.04689663")}
                </label>
                <DateInput
                  type="date"
                  required
                  value={formData.date}
                  onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#EFE5DC] dark:border-slate-700 bg-[#F5EBE1]/60 dark:bg-slate-800 text-[#5A3E2B] dark:text-[#F3EDE7] focus:outline-none focus:border-[#C9A27E]"
                />
                {formErrors.date && <p className="text-[11px] font-bold text-red-600 mt-1">{formErrors.date}</p>}
              </div>

              <div>
                <label className="block font-bold text-[#5A3E2B] dark:text-[#F3EDE7] mb-1.5">
                  {tr("auto.46e5ed98")}
                </label>
                <textarea
                  rows={3}
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  placeholder={tr("auto.c064ebc2")}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#EFE5DC] dark:border-slate-700 bg-[#F5EBE1]/60 dark:bg-slate-800 text-[#5A3E2B] dark:text-[#F3EDE7] focus:outline-none focus:border-[#C9A27E]"
                />
              </div>

              <div className="pt-4 border-t border-[#EFE5DC] dark:border-slate-800 flex items-center justify-end gap-3">
                <button type="button" onClick={() => setIsModalOpen(false)} className="btn-secondary text-xs">
                  {tr("auto.e776b020")}
                </button>
                <button type="submit" disabled={isSubmitting} className="btn-primary text-xs flex items-center gap-2">
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>{tr("auto.898769fc")}</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle className="w-4 h-4" />
                      <span>{editingExpense ? tr("auto.41097c7f") : tr("auto.5b644797")}</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirmation Modal for Delete */}
      <ConfirmationModal
        isOpen={!!deletingExpense}
        title={tr("auto.ecada762")}
        message={tr("auto.74fb31c2", { v0: deletingExpense?.title })}
        confirmText={tr("auto.107bd070")}
        cancelText={tr("auto.e776b020")}
        isLoading={isDeleting}
        onConfirm={handleDeleteConfirm}
        onClose={() => setDeletingExpense(null)}
      />
    </div>
  );
};

export default ExpensesPage;
