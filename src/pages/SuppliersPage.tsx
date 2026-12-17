import React, { useState, useEffect, useCallback } from "react";
import {
  Truck,
  Plus,
  Edit2,
  Trash2,
  AlertOctagon,
  RefreshCw,
  X,
  CheckCircle,
  Loader2,
  ChevronRight,
  ChevronLeft,
  Phone,
  Mail,
  MapPin,
  FileText,
} from "lucide-react";
import axios from "axios";
import { useToast } from "../components/Toast";
import LoadingSpinner from "../components/LoadingSpinner";
import ConfirmationModal from "../components/ConfirmationModal";
import { useRole } from "../context/RoleContext";
import {
  getSuppliers,
  createSupplier,
  updateSupplier,
  deleteSupplier,
  type Supplier,
  type CreateSupplierInput,
  type UpdateSupplierInput,
  type SupplierMeta,
} from "../api/suppliersApi";
import { getApiErrorMessage } from "../utils/apiUtils";
import { tr } from "../i18n/tr";

export const SuppliersPage: React.FC = () => {
  const { showError, showSuccess } = useToast();
  const { currentRole, hasPermission } = useRole();

  // Suppliers List State
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [meta, setMeta] = useState<SupplierMeta>({ page: 1, limit: 20, total: 0, totalPages: 0 });
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [accessDenied, setAccessDenied] = useState<boolean>(false);

  // Search & Pagination State
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [activeSearch, setActiveSearch] = useState<string>("");
  const [page, setPage] = useState<number>(1);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);

  // Form State
  const [formData, setFormData] = useState({
    name: "",
    contactName: "",
    email: "",
    phone: "",
    address: "",
    notes: "",
  });
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Delete Confirmation State
  const [deletingSupplier, setDeletingSupplier] = useState<Supplier | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  // Fetch Suppliers List
  const fetchSuppliers = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    setAccessDenied(false);

    const isAdmin = currentRole === "full_admin";

    if (!isAdmin && !hasPermission("suppliers.view")) {
      setAccessDenied(true);
      setIsLoading(false);
      return;
    }

    try {
      const res = await getSuppliers({
        page,
        limit: 20,
        search: activeSearch.trim() || undefined,
      });
      setSuppliers(res.data);
      setMeta(res.meta);
    } catch (err: unknown) {
      if (axios.isAxiosError(err) && err.response?.status === 403) {
        setAccessDenied(true);
      } else {
        const msg = getApiErrorMessage(err, tr("auto.d41d127b"));
        setError(msg);
        showError(msg);
      }
    } finally {
      setIsLoading(false);
    }
  }, [currentRole, hasPermission, page, activeSearch, showError]);

  useEffect(() => {
    fetchSuppliers();
  }, [fetchSuppliers]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    setActiveSearch(searchQuery);
  };

  const handleClearSearch = () => {
    setSearchQuery("");
    setActiveSearch("");
    setPage(1);
  };

  const handleOpenAddModal = () => {
    setEditingSupplier(null);
    setFormData({
      name: "",
      contactName: "",
      email: "",
      phone: "",
      address: "",
      notes: "",
    });
    setFormErrors({});
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (sup: Supplier) => {
    setEditingSupplier(sup);
    setFormData({
      name: sup.name || "",
      contactName: sup.contactName || "",
      email: sup.email || "",
      phone: sup.phone || "",
      address: sup.address || "",
      notes: sup.notes || "",
    });
    setFormErrors({});
    setIsModalOpen(true);
  };

  const validateForm = () => {
    const errors: Record<string, string> = {};

    if (!formData.name.trim()) {
      errors.name = tr("auto.7d31bdfa");
    }

    if (formData.email.trim()) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(formData.email.trim())) {
        errors.email = tr("auto.f212f08c");
      }
    }

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSaveSupplier = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validateForm()) {
      return;
    }

    setIsSubmitting(true);
    try {
      if (editingSupplier) {
        const updatePayload: UpdateSupplierInput = {
          name: formData.name.trim(),
          contactName: formData.contactName.trim() || undefined,
          email: formData.email.trim() || undefined,
          phone: formData.phone.trim() || undefined,
          address: formData.address.trim() || undefined,
          notes: formData.notes.trim() || undefined,
        };
        await updateSupplier(editingSupplier.id, updatePayload);
        showSuccess(tr("auto.c63d2694"));
      } else {
        const createPayload: CreateSupplierInput = {
          name: formData.name.trim(),
          contactName: formData.contactName.trim() || undefined,
          email: formData.email.trim() || undefined,
          phone: formData.phone.trim() || undefined,
          address: formData.address.trim() || undefined,
          notes: formData.notes.trim() || undefined,
        };
        await createSupplier(createPayload);
        showSuccess(tr("auto.6513d37c"));
      }

      setIsModalOpen(false);
      fetchSuppliers();
    } catch (err: unknown) {
      const msg = getApiErrorMessage(err, tr("auto.9f84b058"));
      showError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deletingSupplier) return;
    setIsDeleting(true);

    try {
      await deleteSupplier(deletingSupplier.id);
      showSuccess(tr("auto.9e72c3b6"));
      setDeletingSupplier(null);
      fetchSuppliers();
    } catch (err: unknown) {
      const msg = getApiErrorMessage(err, tr("auto.48d4ebeb"));
      showError(msg);
    } finally {
      setIsDeleting(false);
    }
  };

  const isAdminUser = currentRole === "full_admin";

  if (accessDenied || (!isAdminUser && !hasPermission("suppliers.view"))) {
    return (
      <div className="min-h-[400px] flex flex-col items-center justify-center text-center p-8 bg-[#FFFBF7] dark:bg-[#27201B] rounded-[24px] border border-[#EFE5DC]/80 dark:border-slate-800 space-y-4">
        <div className="w-16 h-16 rounded-full bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 flex items-center justify-center">
          <AlertOctagon className="w-8 h-8" />
        </div>
        <div>
          <h2 className="text-xl font-bold font-heading text-[#5A3E2B] dark:text-[#F3EDE7]">{tr("auto.ec854b2d")}</h2>
          <p className="text-xs text-[#786556] dark:text-[#B3A294] mt-2 max-w-md">
            {tr("auto.c8feabea")}
            <code className="font-mono bg-[#F5EBE1] dark:bg-slate-800 px-1.5 py-0.5 rounded text-[#5A3E2B] dark:text-slate-200">
              suppliers.view
            </code>
            ).
          </p>
        </div>
        <button onClick={fetchSuppliers} className="btn-secondary text-xs flex items-center gap-2 mt-4">
          <RefreshCw className="w-4 h-4" />
          <span>{tr("auto.2e47b5f2")}</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#FFFBF7] dark:bg-[#27201B] p-6 rounded-[24px] border border-[#EFE5DC]/80 dark:border-slate-800 shadow-[0_8px_30px_rgba(120,85,55,0.06)]">
        <div>
          <h1 className="font-heading text-2xl font-bold text-[#5A3E2B] dark:text-[#F3EDE7] flex items-center gap-2">
            <Truck className="w-7 h-7 text-[#C9A27E]" />
            {tr("auto.34281d9c")}
          </h1>
          <p className="text-xs text-[#786556] dark:text-[#B3A294] mt-1">{tr("auto.c983faba")}</p>
        </div>

        {hasPermission("suppliers.create") && (
          <button
            onClick={handleOpenAddModal}
            className="btn-primary text-xs flex items-center justify-center gap-2 w-fit"
          >
            <Plus className="w-4 h-4" />
            <span>{tr("auto.3a7b3d43")}</span>
          </button>
        )}
      </div>

      {/* Search Box */}
      <div className="bg-[#FFFBF7] dark:bg-[#27201B] p-5 rounded-[24px] border border-[#EFE5DC]/80 dark:border-slate-800 shadow-[0_8px_30px_rgba(120,85,55,0.06)]">
        <form onSubmit={handleSearchSubmit} className="flex flex-col sm:flex-row items-center gap-3">
          <div className="relative flex-1 w-full">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={tr("auto.5ecad10e")}
              className="w-full pl-9 pr-4 py-2 rounded-xl border border-[#EFE5DC] dark:border-slate-700 bg-[#F5EBE1]/60 dark:bg-slate-800 text-xs text-[#5A3E2B] dark:text-[#F3EDE7] focus:outline-none focus:border-[#C9A27E]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={handleClearSearch}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-[#786556] hover:text-[#5A3E2B]"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <button type="submit" className="btn-primary text-xs w-full sm:w-auto">
            {tr("auto.ba3add14")}
          </button>
        </form>
      </div>

      {error && (
        <div className="p-4 bg-red-500/15 border border-red-500/40 rounded-[20px] text-xs text-red-700 dark:text-red-300 flex items-center justify-between">
          <span>{error}</span>
          <button onClick={fetchSuppliers} className="underline font-bold">
            {tr("auto.2e47b5f2")}
          </button>
        </div>
      )}

      {/* Suppliers Table */}
      {isLoading ? (
        <div className="py-20 flex flex-col items-center justify-center gap-3 bg-[#FFFBF7] dark:bg-[#27201B] rounded-[24px] border border-[#EFE5DC]">
          <LoadingSpinner />
          <p className="text-xs text-[#786556]">{tr("auto.43151f03")}</p>
        </div>
      ) : suppliers.length === 0 ? (
        <div className="bg-[#FFFBF7] dark:bg-[#27201B] p-12 rounded-[24px] border border-[#EFE5DC] text-center space-y-3">
          <Truck className="w-12 h-12 text-[#C9A27E] mx-auto opacity-60" />
          <p className="text-sm font-bold text-[#5A3E2B] dark:text-[#F3EDE7]">{tr("auto.ba430ac7")}</p>
          <p className="text-xs text-[#786556]">{tr("auto.1a206e2a")}</p>
        </div>
      ) : (
        <div className="bg-[#FFFBF7] dark:bg-[#27201B] rounded-[24px] border border-[#EFE5DC]/80 dark:border-slate-800 shadow-[0_8px_30px_rgba(120,85,55,0.06)] overflow-hidden">
          <div className="overflow-x-auto" tabIndex={0}>
            <table className="w-full text-xs text-right text-[#5A3E2B] dark:text-[#F3EDE7]">
              <thead className="bg-[#F5EBE1]/60 dark:bg-slate-800/60 border-b border-[#EFE5DC] dark:border-slate-800 text-[#786556] font-bold">
                <tr>
                  <th className="p-4">{tr("auto.655ec77a")}</th>
                  <th className="p-4">{tr("auto.53da28bb")}</th>
                  <th className="p-4">{tr("auto.211cce4c")}</th>
                  <th className="p-4">{tr("auto.0915ef8e")}</th>
                  <th className="p-4 text-center">{tr("auto.732b0b6a")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFE5DC]/60 dark:divide-slate-800">
                {suppliers.map((sup) => (
                  <tr key={sup.id} className="hover:bg-[#F5EBE1]/30 dark:hover:bg-slate-800/30 transition-colors">
                    <td className="p-4 font-bold">{sup.name}</td>
                    <td className="p-4 text-[#786556]">{sup.contactName || "-"}</td>
                    <td className="p-4 font-mono text-[11px] text-[#786556] dir-ltr text-right">{sup.phone || "-"}</td>
                    <td className="p-4 font-mono text-[11px] text-[#786556] dir-ltr text-right">{sup.email || "-"}</td>
                    <td className="p-4 text-center">
                      <div className="flex items-center justify-center gap-2">
                        {hasPermission("suppliers.edit") && (
                          <button
                            onClick={() => handleOpenEditModal(sup)}
                            className="p-1.5 text-[#5A3E2B] hover:bg-[#F5EBE1] dark:hover:bg-slate-800 rounded-xl transition-colors"
                            title={tr("auto.80630273")}
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                        )}
                        {hasPermission("suppliers.delete") && (
                          <button
                            onClick={() => setDeletingSupplier(sup)}
                            className="p-1.5 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-xl transition-colors"
                            title={tr("auto.ec378d57")}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination Controls */}
          {meta.totalPages > 1 && (
            <div className="p-4 bg-[#F5EBE1]/40 dark:bg-slate-800/40 border-t border-[#EFE5DC]/60 flex items-center justify-between text-xs">
              <span className="text-[#786556]">
                {tr("auto.d7c1bd63")} {meta.page} {tr("auto.aa7099e2")} {meta.totalPages} {tr("auto.98977597")}{" "}
                {meta.total} {tr("auto.6160a088")}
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

      {/* Add / Edit Supplier Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-[#FFFBF7] dark:bg-[#27201B] rounded-[28px] border border-[#EFE5DC] dark:border-slate-800 shadow-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto animate-in fade-in zoom-in-95 duration-200">
            <div className="p-6 pb-4 border-b border-[#EFE5DC] dark:border-slate-800 flex items-center justify-between sticky top-0 bg-[#FFFBF7] dark:bg-[#27201B] z-10">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-[#F5EBE1] dark:bg-slate-800 border border-[#EFE5DC] dark:border-slate-700 flex items-center justify-center text-[#C9A27E]">
                  <Truck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-heading font-bold text-lg text-[#5A3E2B] dark:text-[#F3EDE7]">
                    {editingSupplier ? tr("auto.47cd3c89") : tr("auto.3a7b3d43")}
                  </h3>
                  <p className="text-xs text-[#786556]">
                    {editingSupplier ? tr("auto.139deea9") : tr("auto.77c31b19")}
                  </p>
                </div>
              </div>

              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-full hover:bg-[#F5EBE1] text-[#786556]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveSupplier} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-bold text-[#5A3E2B] dark:text-[#F3EDE7] mb-1.5">
                  {tr("auto.65c2041b")}
                </label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  aria-label={tr("auto.65c2041b")}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#EFE5DC] dark:border-slate-700 bg-[#F5EBE1]/60 dark:bg-slate-800 text-[#5A3E2B] dark:text-[#F3EDE7] focus:outline-none focus:border-[#C9A27E]"
                />
                {formErrors.name && <p className="text-[11px] font-bold text-red-600 mt-1">{formErrors.name}</p>}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-[#5A3E2B] dark:text-[#F3EDE7] mb-1.5 flex items-center gap-1">
                    <Phone className="w-3.5 h-3.5 text-[#C9A27E]" />
                    <span>{tr("auto.cb8667d3")}</span>
                  </label>
                  <input
                    type="text"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    placeholder="+20 100 000 0000"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#EFE5DC] dark:border-slate-700 bg-[#F5EBE1]/60 dark:bg-slate-800 text-[#5A3E2B] dark:text-[#F3EDE7] focus:outline-none focus:border-[#C9A27E] dir-ltr text-right"
                  />
                </div>

                <div>
                  <label className="block font-bold text-[#5A3E2B] dark:text-[#F3EDE7] mb-1.5 flex items-center gap-1">
                    <Mail className="w-3.5 h-3.5 text-[#C9A27E]" />
                    <span>{tr("auto.73698845")}</span>
                  </label>
                  <input
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    aria-label={tr("auto.73698845")}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#EFE5DC] dark:border-slate-700 bg-[#F5EBE1]/60 dark:bg-slate-800 text-[#5A3E2B] dark:text-[#F3EDE7] focus:outline-none focus:border-[#C9A27E] dir-ltr text-right"
                  />
                  {formErrors.email && <p className="text-[11px] font-bold text-red-600 mt-1">{formErrors.email}</p>}
                </div>
              </div>

              <div>
                <label className="block font-bold text-[#5A3E2B] dark:text-[#F3EDE7] mb-1.5">
                  {tr("auto.8b1fcc97")}
                </label>
                <input
                  type="text"
                  value={formData.contactName}
                  onChange={(e) => setFormData({ ...formData, contactName: e.target.value })}
                  aria-label={tr("auto.8b1fcc97")}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#EFE5DC] dark:border-slate-700 bg-[#F5EBE1]/60 dark:bg-slate-800 text-[#5A3E2B] dark:text-[#F3EDE7] focus:outline-none focus:border-[#C9A27E]"
                />
              </div>

              <div>
                <label className="block font-bold text-[#5A3E2B] dark:text-[#F3EDE7] mb-1.5 flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-[#C9A27E]" />
                  <span>{tr("auto.ddb9dbdc")}</span>
                </label>
                <input
                  type="text"
                  value={formData.address}
                  onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                  aria-label={tr("auto.ddb9dbdc")}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#EFE5DC] dark:border-slate-700 bg-[#F5EBE1]/60 dark:bg-slate-800 text-[#5A3E2B] dark:text-[#F3EDE7] focus:outline-none focus:border-[#C9A27E]"
                />
              </div>

              <div>
                <label className="block font-bold text-[#5A3E2B] dark:text-[#F3EDE7] mb-1.5 flex items-center gap-1">
                  <FileText className="w-3.5 h-3.5 text-[#C9A27E]" />
                  <span>{tr("auto.46e5ed98")}</span>
                </label>
                <textarea
                  rows={3}
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  placeholder={tr("auto.977e3d53")}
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
                      <span>{editingSupplier ? tr("auto.41097c7f") : tr("auto.ce26b598")}</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirmation Modal for Soft Delete */}
      <ConfirmationModal
        isOpen={!!deletingSupplier}
        title={tr("auto.ec378d57")}
        message={tr("auto.2993993f")}
        confirmText={tr("auto.107bd070")}
        cancelText={tr("auto.e776b020")}
        isLoading={isDeleting}
        onConfirm={handleDeleteConfirm}
        onClose={() => setDeletingSupplier(null)}
      />
    </div>
  );
};

export default SuppliersPage;
