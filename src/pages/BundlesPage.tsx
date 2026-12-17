import React, { useState, useEffect, useCallback } from "react";
import { parseMoneyInput } from "../utils/numberInput";
import {
  Gift,
  Plus,
  Search,
  RefreshCw,
  Edit2,
  Trash2,
  X,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Banknote,
} from "lucide-react";
import { getBundles, createBundle, updateBundle, deleteBundle, type Bundle, type BundleInput } from "../api/bundlesApi";
import { getAllProducts, type Product } from "../api/productsApi";
import ConfirmationModal from "../components/ConfirmationModal";
import { useToast } from "../components/Toast";
import { formatPriceDisplay } from "../utils/userUtils";
import { tr } from "../i18n/tr";
import { getApiErrorMessage } from "../utils/apiUtils";
import { useRole } from "../context/RoleContext";
import { logSafe } from "../utils/logSafe";

export const BundlesPage: React.FC = () => {
  const { hasPermission } = useRole();
  const { showSuccess, showError } = useToast();

  const [bundles, setBundles] = useState<Bundle[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Products for multi-select picker
  const [availableProducts, setAvailableProducts] = useState<Product[]>([]);
  const [isLoadingProducts, setIsLoadingProducts] = useState<boolean>(false);

  const [searchTerm, setSearchTerm] = useState<string>("");

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [bundleToEdit, setBundleToEdit] = useState<Bundle | null>(null);
  const [isSaving, setIsSaving] = useState<boolean>(false);

  // Form fields
  const [name, setName] = useState<string>("");
  const [bundlePrice, setBundlePrice] = useState<string>("0");
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [isActive, setIsActive] = useState<boolean>(true);

  // Delete Confirmation State
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState<boolean>(false);
  const [bundleToDelete, setBundleToDelete] = useState<Bundle | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  const loadBundles = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const list = await getBundles(1, 100);
      setBundles(list);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : tr("auto.e365c8ad");
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const loadProducts = useCallback(async () => {
    setIsLoadingProducts(true);
    try {
      setAvailableProducts(await getAllProducts());
    } catch (err: unknown) {
      console.warn("تعذر تحميل المنتجات لاختيار الباقات:", logSafe(err));
      // An empty picker must not look like an empty store: say why the products are missing.
      showError(getApiErrorMessage(err, tr("products.listLoadFailed")));
    } finally {
      setIsLoadingProducts(false);
    }
  }, [showError]);

  useEffect(() => {
    loadBundles();
    loadProducts();
  }, [loadBundles, loadProducts]);

  const handleOpenAddModal = () => {
    setBundleToEdit(null);
    setName("");
    setBundlePrice("0");
    setSelectedProductIds([]);
    setIsActive(true);
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (bun: Bundle) => {
    setBundleToEdit(bun);
    setName(bun.name || bun.title || "");
    setBundlePrice(String(bun.bundlePrice ?? bun.price ?? 0));
    setSelectedProductIds(bun.productIds || []);
    setIsActive(bun.isActive ?? true);
    setIsModalOpen(true);
  };

  const handleProductToggle = (productId: string) => {
    setSelectedProductIds((prev) =>
      prev.includes(productId) ? prev.filter((id) => id !== productId) : [...prev, productId],
    );
  };

  const handleSubmitModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      showError(tr("auto.9750c9a0"));
      return;
    }

    if (selectedProductIds.length === 0) {
      showError(tr("auto.f250ae89"));
      return;
    }

    const numPrice = parseMoneyInput(bundlePrice, { allowZero: false }) ?? NaN; // P2d-14: "" must not become a free bundle
    if (isNaN(numPrice)) {
      showError(tr("auto.e139dac4"));
      return;
    }

    setIsSaving(true);
    const payload: BundleInput = {
      name: name.trim(),
      productIds: selectedProductIds,
      bundlePrice: numPrice,
      isActive,
    };

    try {
      if (bundleToEdit) {
        await updateBundle(bundleToEdit.id, payload);
        showSuccess(tr("auto.644499da"));
      } else {
        await createBundle(payload);
        showSuccess(tr("auto.6b927910"));
      }
      setIsModalOpen(false);
      loadBundles();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : tr("auto.cde81848");
      showError(msg);
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!bundleToDelete) return;
    setIsDeleting(true);
    try {
      await deleteBundle(bundleToDelete.id);
      showSuccess(tr("auto.37145935"));
      setIsDeleteModalOpen(false);
      setBundleToDelete(null);
      loadBundles();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : tr("auto.af4cd87f");
      showError(msg);
    } finally {
      setIsDeleting(false);
    }
  };

  const filteredBundles = bundles.filter((bun) => {
    const term = searchTerm.toLowerCase();
    const bundleName = (bun.name || bun.title || "").toLowerCase();
    return bundleName.includes(term) || bun.id.toLowerCase().includes(term);
  });

  return (
    <div className="space-y-6 text-[#5A3E2B] dark:text-[#F3EDE7]">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-bold flex items-center gap-2">
            <Gift className="w-7 h-7 text-[#C9A27E]" />
            <span>{tr("auto.4df52f42")}</span>
          </h1>
          <p className="text-xs text-[#786556] dark:text-[#B3A294] mt-1">{tr("auto.a9cfcf38")}</p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={loadBundles}
            className="p-2.5 bg-[#FFFBF7] dark:bg-[#27201B] border border-[#EFE5DC] dark:border-slate-800 hover:bg-[#F5EBE1] text-[#5A3E2B] dark:text-[#F3EDE7] rounded-full transition-all"
            title={tr("auto.bfa05035")}
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`} />
          </button>

          {hasPermission("bundles.create") && (
            <button onClick={handleOpenAddModal} className="btn-primary text-xs flex items-center gap-2">
              <Plus className="w-4 h-4" />
              <span>{tr("auto.43c3916b")}</span>
            </button>
          )}
        </div>
      </div>

      {/* Search & Filter */}
      <div className="bg-[#FFFBF7] dark:bg-[#27201B] p-4 rounded-[24px] border border-[#EFE5DC]/60 dark:border-slate-800 shadow-[0_8px_30px_rgba(120,85,55,0.06)] flex items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#786556] absolute right-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={tr("auto.085aaa76")}
            className="w-full pr-10 pl-4 py-2 bg-[#FFF8F2] dark:bg-[#241E19] border border-[#EFE5DC] dark:border-slate-800 rounded-xl text-xs focus:outline-none focus:border-[#C9A27E]"
          />
        </div>
        <span className="text-xs font-semibold text-[#786556]">
          {tr("auto.69501583")} {filteredBundles.length}
        </span>
      </div>

      {/* Content State */}
      {isLoading ? (
        <div className="py-16 text-center text-[#786556] space-y-3">
          <Loader2 className="w-8 h-8 animate-spin mx-auto text-[#C9A27E]" />
          <p className="text-xs font-semibold">{tr("auto.61bc7365")}</p>
        </div>
      ) : error ? (
        <div className="p-6 bg-[#A94438]/10 border border-[#A94438]/30 rounded-[24px] text-[#A94438] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <AlertTriangle className="w-6 h-6 shrink-0" />
            <span className="text-xs font-semibold">{error}</span>
          </div>
          <button onClick={loadBundles} className="btn-primary text-xs">
            {tr("auto.2e47b5f2")}
          </button>
        </div>
      ) : filteredBundles.length === 0 ? (
        <div className="py-16 bg-[#FFFBF7] dark:bg-[#27201B] rounded-[24px] border border-[#EFE5DC]/60 dark:border-slate-800 text-center space-y-3">
          <Gift className="w-10 h-10 text-[#C9A27E] mx-auto opacity-50" />
          <p className="text-sm font-bold">{tr("auto.8152e93c")}</p>
          <p className="text-xs text-[#786556]">{tr("auto.02cf357c")}</p>
        </div>
      ) : (
        <div className="bg-[#FFFBF7] dark:bg-[#27201B] rounded-[24px] border border-[#EFE5DC]/60 dark:border-slate-800 shadow-[0_8px_30px_rgba(120,85,55,0.06)] overflow-hidden">
          <div className="overflow-x-auto" tabIndex={0}>
            <table className="w-full text-right text-xs">
              <thead className="bg-[#F5EBE1] dark:bg-[#342B23] text-[#786556] dark:text-[#B3A294] font-semibold border-b border-[#EFE5DC] dark:border-slate-800">
                <tr>
                  <th className="p-3.5">{tr("auto.9b29e967")}</th>
                  <th className="p-3.5">{tr("auto.e98af35b")}</th>
                  <th className="p-3.5">{tr("auto.49d5d443")}</th>
                  <th className="p-3.5">{tr("auto.d6370401")}</th>
                  <th className="p-3.5 text-center">{tr("auto.8edfb81a")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFE5DC]/60 dark:divide-slate-800">
                {filteredBundles.map((bun) => (
                  <tr key={bun.id} className="hover:bg-[#F5EBE1]/40 dark:hover:bg-[#342B23]/40 transition-colors">
                    <td className="p-3.5">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-[#C9A27E]/15 text-[#C9A27E] flex items-center justify-center font-bold">
                          <Gift className="w-5 h-5" />
                        </div>
                        <span className="font-bold text-[#5A3E2B] dark:text-[#F3EDE7]">{bun.name || bun.title}</span>
                      </div>
                    </td>
                    <td className="p-3.5 font-bold text-[#786556]">
                      {bun.productIds?.length || 0} {tr("auto.206f7df4")}
                    </td>
                    <td className="p-3.5 font-bold text-[#5E8C6A]">
                      {formatPriceDisplay(bun.bundlePrice ?? bun.price ?? 0)} {tr("auto.5c54bb48")}
                    </td>
                    <td className="p-3.5">
                      <span
                        className={`px-2.5 py-1 rounded-full text-[10px] font-bold inline-block ${
                          bun.isActive !== false ? "bg-[#5E8C6A]/15 text-[#5E8C6A]" : "bg-[#A94438]/15 text-[#A94438]"
                        }`}
                      >
                        {bun.isActive !== false ? tr("auto.6cf44b8c") : tr("auto.7ac8f21e")}
                      </span>
                    </td>
                    <td className="p-3.5 text-center">
                      <div className="flex items-center justify-center gap-2">
                        {hasPermission("bundles.edit") && (
                          <button
                            onClick={() => handleOpenEditModal(bun)}
                            className="p-1.5 text-[#5B7A94] hover:bg-[#5B7A94]/10 rounded-lg transition-colors"
                            title={tr("auto.b4f76c3a")}
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                        )}
                        {hasPermission("bundles.delete") && (
                          <button
                            onClick={() => {
                              setBundleToDelete(bun);
                              setIsDeleteModalOpen(true);
                            }}
                            className="p-1.5 text-[#A94438] hover:bg-[#A94438]/10 rounded-lg transition-colors"
                            title={tr("auto.2d2bbdc2")}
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
        </div>
      )}

      {/* Add / Edit Bundle Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-[#FFFBF7] dark:bg-[#27201B] rounded-[28px] shadow-xl max-w-lg w-full p-6 border border-[#EFE5DC] dark:border-slate-800 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-[#EFE5DC] dark:border-slate-800 sticky top-0 bg-[#FFFBF7] dark:bg-[#27201B] z-10">
              <h3 className="font-heading font-bold text-base">
                {bundleToEdit ? tr("auto.b6b58746") : tr("auto.d48d9e0f")}
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1 rounded-lg text-[#786556] hover:text-[#5A3E2B]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitModal} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold mb-1">{tr("auto.c7aec850")}</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  aria-label={tr("auto.c7aec850")}
                  className="w-full px-3.5 py-2.5 bg-[#FFF8F2] dark:bg-[#241E19] border border-[#EFE5DC] dark:border-slate-800 rounded-xl text-xs focus:outline-none focus:border-[#C9A27E]"
                  required
                />
              </div>

              <div>
                <label className="block font-bold mb-1">{tr("auto.77cbc26b")}</label>
                <div className="relative">
                  <Banknote className="w-4 h-4 text-[#786556] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={bundlePrice}
                    onChange={(e) => setBundlePrice(e.target.value)}
                    placeholder="1000"
                    className="w-full pr-9 pl-3 py-2 bg-[#FFF8F2] dark:bg-[#241E19] border border-[#EFE5DC] dark:border-slate-800 rounded-xl text-xs font-bold focus:outline-none focus:border-[#C9A27E]"
                    required
                  />
                </div>
              </div>

              {/* Multi-Select Products Picker */}
              <div className="space-y-2">
                <label className="block font-bold">{tr("auto.0992718c")}</label>
                {isLoadingProducts ? (
                  <div className="p-4 text-center text-xs text-[#786556] flex items-center justify-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin text-[#C9A27E]" />
                    <span>{tr("auto.564cb7a2")}</span>
                  </div>
                ) : availableProducts.length === 0 ? (
                  <div className="p-3 bg-[#FFF8F2] dark:bg-[#241E19] border border-[#EFE5DC] dark:border-slate-800 rounded-xl text-xs text-[#786556]">
                    {tr("auto.fb611eee")}
                  </div>
                ) : (
                  <div className="max-h-48 overflow-y-auto border border-[#EFE5DC] dark:border-slate-800 rounded-xl p-2 space-y-1.5 bg-[#FFF8F2] dark:bg-[#241E19]">
                    {availableProducts.map((p) => {
                      const isSelected = selectedProductIds.includes(p.id);
                      return (
                        <div
                          key={p.id}
                          onClick={() => handleProductToggle(p.id)}
                          className={`flex items-center justify-between p-2 rounded-lg cursor-pointer transition-colors ${
                            isSelected
                              ? "bg-[#C9A27E]/15 border border-[#C9A27E]"
                              : "hover:bg-[#F5EBE1] dark:hover:bg-slate-800 border border-transparent"
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => {}}
                              className="w-4 h-4 accent-[#C9A27E] pointer-events-none"
                            />
                            <span className="font-semibold text-xs truncate">{p.name || p.title}</span>
                          </div>
                          <span className="text-[11px] text-[#5E8C6A] font-bold shrink-0">
                            {formatPriceDisplay(p.price)} {tr("auto.5c54bb48")}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
                <div className="flex items-center justify-between text-[11px] text-[#786556]">
                  <span>
                    {tr("auto.4c752768")} {selectedProductIds.length} {tr("auto.206f7df4")}
                  </span>
                </div>
              </div>

              <div className="flex items-center pt-2">
                <label className="flex items-center gap-2 cursor-pointer font-bold">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="w-4 h-4 rounded accent-[#C9A27E]"
                  />
                  <span>{tr("auto.aa24b8a7")}</span>
                </label>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#EFE5DC] dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  disabled={isSaving}
                  className="btn-secondary text-xs"
                >
                  {tr("auto.e776b020")}
                </button>
                <button type="submit" disabled={isSaving} className="btn-primary text-xs flex items-center gap-2">
                  {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                  <span>{tr("auto.15e3b1e5")}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      <ConfirmationModal
        isOpen={isDeleteModalOpen}
        title={tr("auto.0a5e3d66")}
        message={tr("auto.6a24b509", { v0: bundleToDelete?.name || bundleToDelete?.title })}
        confirmText={tr("auto.2c251670")}
        cancelText={tr("auto.98df46fb")}
        isLoading={isDeleting}
        onConfirm={handleConfirmDelete}
        onClose={() => {
          setIsDeleteModalOpen(false);
          setBundleToDelete(null);
        }}
      />
    </div>
  );
};

export default BundlesPage;
