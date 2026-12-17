import React, { useState, useEffect, useCallback } from "react";
import {
  Tag,
  Plus,
  Search,
  RefreshCw,
  Edit2,
  Trash2,
  X,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  FolderTree,
} from "lucide-react";
import {
  getCategories,
  createCategory,
  updateCategory,
  deleteCategory,
  type Category,
  type CategoryInput,
} from "../api/categoriesApi";
import ConfirmationModal from "../components/ConfirmationModal";
import { useToast } from "../components/Toast";
import { slugify } from "../utils/urlUtils";
import { tr } from "../i18n/tr";
import { useRole } from "../context/RoleContext";

export const CategoriesPage: React.FC = () => {
  const { hasPermission } = useRole();
  const { showSuccess, showError } = useToast();

  const [categories, setCategories] = useState<Category[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [searchTerm, setSearchTerm] = useState<string>("");

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [categoryToEdit, setCategoryToEdit] = useState<Category | null>(null);
  const [isSaving, setIsSaving] = useState<boolean>(false);

  // Form fields
  const [name, setName] = useState<string>("");
  const [slug, setSlug] = useState<string>("");
  const [description, setDescription] = useState<string>("");
  const [isFeatured, setIsFeatured] = useState<boolean>(false);

  // Delete Confirmation State
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState<boolean>(false);
  const [categoryToDelete, setCategoryToDelete] = useState<Category | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);
  const [isMoveModalOpen, setIsMoveModalOpen] = useState<boolean>(false);
  const [moveToId, setMoveToId] = useState<string>("");
  const [forceAcknowledged, setForceAcknowledged] = useState<boolean>(false);

  const loadCategories = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const list = await getCategories();
      setCategories(list);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : tr("auto.2e7e987e");
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCategories();
  }, [loadCategories]);

  const handleOpenAddModal = () => {
    setCategoryToEdit(null);
    setName("");
    setSlug("");
    setDescription("");
    setIsFeatured(false);
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (cat: Category) => {
    setCategoryToEdit(cat);
    setName(cat.name || "");
    setSlug(cat.slug || "");
    setDescription(cat.description || "");
    setIsFeatured(Boolean(cat.isFeatured));
    setIsModalOpen(true);
  };

  const handleNameChange = (val: string) => {
    setName(val);
    if (!categoryToEdit) {
      setSlug(slugify(val, "cat"));
    }
  };

  const handleSubmitModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      showError(tr("auto.23ed4e1f"));
      return;
    }

    setIsSaving(true);
    const payload: CategoryInput = {
      name: name.trim(),
      slug: slugify(slug || name, "cat"),
      description: description.trim() || undefined,
      isFeatured,
    };

    try {
      if (categoryToEdit) {
        await updateCategory(categoryToEdit.id, payload);
        showSuccess(tr("auto.c70bd6c3"));
      } else {
        await createCategory(payload);
        showSuccess(tr("auto.735258ab"));
      }
      setIsModalOpen(false);
      loadCategories();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : tr("auto.27071977");
      showError(msg);
    } finally {
      setIsSaving(false);
    }
  };

  const closeDeleteFlow = () => {
    setIsDeleteModalOpen(false);
    setIsMoveModalOpen(false);
    setCategoryToDelete(null);
    setMoveToId("");
    setForceAcknowledged(false);
  };

  const otherCategories = categories.filter((cat) => cat.id !== categoryToDelete?.id);

  const handleConfirmDelete = async (targetId?: string, force = false) => {
    if (!categoryToDelete) return;
    setIsDeleting(true);
    try {
      await deleteCategory(categoryToDelete.id, targetId, force);
      showSuccess(tr("auto.e3a6d1b3"));
      closeDeleteFlow();
      loadCategories();
    } catch (err: unknown) {
      const raw = err instanceof Error ? err.message : "";
      if (/products have orders/i.test(raw)) {
        showError(tr("products.categoryForceBlockedByOrders"));
      } else if (/has products/i.test(raw)) {
        setIsDeleteModalOpen(false);
        setMoveToId("");
        setForceAcknowledged(false);
        setIsMoveModalOpen(true);
      } else {
        showError(raw || tr("auto.56dd975b"));
      }
    } finally {
      setIsDeleting(false);
    }
  };

  const filteredCategories = categories.filter((cat) => {
    const term = searchTerm.toLowerCase();
    return (
      cat.name?.toLowerCase().includes(term) ||
      cat.slug?.toLowerCase().includes(term) ||
      cat.description?.toLowerCase().includes(term)
    );
  });

  return (
    <div className="space-y-6 text-[#5A3E2B] dark:text-[#F3EDE7]">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-bold flex items-center gap-2">
            <FolderTree className="w-7 h-7 text-[#C9A27E]" />
            <span>{tr("auto.9a7e8188")}</span>
          </h1>
          <p className="text-xs text-[#786556] dark:text-[#B3A294] mt-1">{tr("auto.feb50470")}</p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={loadCategories}
            className="p-2.5 bg-[#FFFBF7] dark:bg-[#27201B] border border-[#EFE5DC] dark:border-slate-800 hover:bg-[#F5EBE1] text-[#5A3E2B] dark:text-[#F3EDE7] rounded-full transition-all"
            title={tr("auto.bfa05035")}
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`} />
          </button>

          {hasPermission("categories.create") && (
            <button onClick={handleOpenAddModal} className="btn-primary text-xs flex items-center gap-2">
              <Plus className="w-4 h-4" />
              <span>{tr("auto.486dc976")}</span>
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
            placeholder={tr("auto.ff446b7e")}
            className="w-full pr-10 pl-4 py-2 bg-[#FFF8F2] dark:bg-[#241E19] border border-[#EFE5DC] dark:border-slate-800 rounded-xl text-xs focus:outline-none focus:border-[#C9A27E]"
          />
        </div>
        <span className="text-xs font-semibold text-[#786556]">
          {tr("auto.af80e7cd")} {filteredCategories.length}
        </span>
      </div>

      {/* Content State */}
      {isLoading ? (
        <div className="py-16 text-center text-[#786556] space-y-3">
          <Loader2 className="w-8 h-8 animate-spin mx-auto text-[#C9A27E]" />
          <p className="text-xs font-semibold">{tr("auto.e9d60767")}</p>
        </div>
      ) : error ? (
        <div className="p-6 bg-[#A94438]/10 border border-[#A94438]/30 rounded-[24px] text-[#A94438] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <AlertTriangle className="w-6 h-6 shrink-0" />
            <span className="text-xs font-semibold">{error}</span>
          </div>
          <button onClick={loadCategories} className="btn-primary text-xs">
            {tr("auto.2e47b5f2")}
          </button>
        </div>
      ) : filteredCategories.length === 0 ? (
        <div className="py-16 bg-[#FFFBF7] dark:bg-[#27201B] rounded-[24px] border border-[#EFE5DC]/60 dark:border-slate-800 text-center space-y-3">
          <Tag className="w-10 h-10 text-[#C9A27E] mx-auto opacity-50" />
          <p className="text-sm font-bold">{tr("auto.cc4fc3f2")}</p>
          <p className="text-xs text-[#786556]">{tr("auto.be2e8774")}</p>
        </div>
      ) : (
        <div className="bg-[#FFFBF7] dark:bg-[#27201B] rounded-[24px] border border-[#EFE5DC]/60 dark:border-slate-800 shadow-[0_8px_30px_rgba(120,85,55,0.06)] overflow-hidden">
          <div className="overflow-x-auto" tabIndex={0}>
            <table className="w-full text-right text-xs">
              <thead className="bg-[#F5EBE1] dark:bg-[#342B23] text-[#786556] dark:text-[#B3A294] font-semibold border-b border-[#EFE5DC] dark:border-slate-800">
                <tr>
                  <th className="p-3.5">{tr("auto.6cb992d5")}</th>
                  <th className="p-3.5">{tr("auto.5b3b482c")}</th>
                  <th className="p-3.5">{tr("auto.a9965b94")}</th>
                  <th className="p-3.5">{tr("auto.518c221b")}</th>
                  <th className="p-3.5 text-center">{tr("auto.8edfb81a")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFE5DC]/60 dark:divide-slate-800">
                {filteredCategories.map((cat) => (
                  <tr key={cat.id} className="hover:bg-[#F5EBE1]/40 dark:hover:bg-[#342B23]/40 transition-colors">
                    <td className="p-3.5">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-xl bg-[#C9A27E]/15 text-[#C9A27E] flex items-center justify-center font-bold">
                          <Tag className="w-4 h-4" />
                        </div>
                        <span className="font-bold text-[#5A3E2B] dark:text-[#F3EDE7]">{cat.name}</span>
                      </div>
                    </td>
                    <td className="p-3.5 font-mono text-[11px] text-[#786556]">{cat.slug}</td>
                    <td className="p-3.5 max-w-xs truncate text-[#786556]">{cat.description || "-"}</td>
                    <td className="p-3.5">
                      <span
                        className={`px-2.5 py-1 rounded-full text-[10px] font-bold inline-block ${
                          cat.isFeatured
                            ? "bg-[#5E8C6A]/15 text-[#5E8C6A]"
                            : "bg-slate-200 dark:bg-slate-800 text-[#786556]"
                        }`}
                      >
                        {cat.isFeatured ? tr("auto.518c221b") : tr("auto.a78a0bf7")}
                      </span>
                    </td>
                    <td className="p-3.5 text-center">
                      <div className="flex items-center justify-center gap-2">
                        {hasPermission("categories.edit") && (
                          <button
                            onClick={() => handleOpenEditModal(cat)}
                            className="p-1.5 text-[#5B7A94] hover:bg-[#5B7A94]/10 rounded-lg transition-colors"
                            title={tr("auto.b4f76c3a")}
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                        )}
                        {hasPermission("categories.delete") && (
                          <button
                            onClick={() => {
                              setCategoryToDelete(cat);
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

      {/* Add / Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-[#FFFBF7] dark:bg-[#27201B] rounded-[28px] shadow-xl max-w-md w-full p-6 border border-[#EFE5DC] dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#EFE5DC] dark:border-slate-800">
              <h3 className="font-heading font-bold text-base">
                {categoryToEdit ? tr("auto.4983977f") : tr("auto.486dc976")}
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
                <label className="block font-bold mb-1">{tr("auto.bb843856")}</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => handleNameChange(e.target.value)}
                  aria-label={tr("auto.bb843856")}
                  className="w-full px-3.5 py-2.5 bg-[#FFF8F2] dark:bg-[#241E19] border border-[#EFE5DC] dark:border-slate-800 rounded-xl text-xs focus:outline-none focus:border-[#C9A27E]"
                  required
                />
              </div>

              <div>
                <label className="block font-bold mb-1">{tr("auto.071585e2")}</label>
                <input
                  type="text"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  aria-label={tr("auto.071585e2")}
                  className="w-full px-3.5 py-2.5 bg-[#FFF8F2] dark:bg-[#241E19] border border-[#EFE5DC] dark:border-slate-800 rounded-xl text-xs focus:outline-none focus:border-[#C9A27E] font-mono dir-ltr text-left"
                  required
                />
              </div>

              <div>
                <label className="block font-bold mb-1">{tr("auto.a9965b94")}</label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={tr("auto.e2d2e82f")}
                  className="w-full px-3.5 py-2 bg-[#FFF8F2] dark:bg-[#241E19] border border-[#EFE5DC] dark:border-slate-800 rounded-xl text-xs focus:outline-none focus:border-[#C9A27E]"
                />
              </div>

              <div className="flex items-center pt-2">
                <label className="flex items-center gap-2 cursor-pointer font-bold">
                  <input
                    type="checkbox"
                    checked={isFeatured}
                    onChange={(e) => setIsFeatured(e.target.checked)}
                    className="w-4 h-4 rounded accent-[#C9A27E]"
                  />
                  <span>{tr("auto.d4e858a6")}</span>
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
        title={tr("auto.e96c0b72")}
        message={tr("auto.e99870b9", { v0: categoryToDelete?.name })}
        confirmText={tr("auto.c66ce5f7")}
        cancelText={tr("auto.98df46fb")}
        isLoading={isDeleting}
        onConfirm={() => handleConfirmDelete()}
        onClose={closeDeleteFlow}
      />

      {/* Move products then delete */}
      {isMoveModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div
            role="dialog"
            aria-label={tr("products.categoryMoveTitle")}
            className="bg-surface dark:bg-slate-900 rounded-2xl shadow-xl max-w-md w-full overflow-hidden border border-slate-200 dark:border-slate-800 text-charcoal dark:text-slate-100"
          >
            <div className="p-5 border-b border-slate-100 dark:border-slate-800">
              <h3 className="font-heading font-bold text-base">{tr("products.categoryMoveTitle")}</h3>
            </div>
            <div className="p-5 space-y-3">
              <p className="text-xs text-warm-gray dark:text-slate-300 leading-relaxed">
                {tr("products.categoryMoveMessage", { name: categoryToDelete?.name ?? "" })}
              </p>
              {otherCategories.length > 0 && (
                <div className="space-y-2">
                  <label className="block text-xs font-bold" htmlFor="move-to-category">
                    {tr("products.categoryMoveLabel")}
                  </label>
                  <select
                    id="move-to-category"
                    value={moveToId}
                    onChange={(e) => setMoveToId(e.target.value)}
                    className="w-full px-3 py-2 bg-[#FFF8F2] dark:bg-[#241E19] border border-[#EFE5DC] dark:border-slate-800 rounded-xl text-xs focus:outline-none focus:border-[#C9A27E]"
                  >
                    <option value="">{tr("products.categoryMoveSelect")}</option>
                    {otherCategories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => handleConfirmDelete(moveToId)}
                    disabled={isDeleting || !moveToId}
                    className="btn-primary w-full text-xs disabled:opacity-50"
                  >
                    {isDeleting ? tr("auto.06c685d2") : tr("products.categoryMoveConfirm")}
                  </button>
                </div>
              )}
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <p className="text-xs font-bold text-[#A94438]">{tr("products.categoryForceTitle")}</p>
                <label className="flex items-start gap-2 text-xs text-warm-gray dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={forceAcknowledged}
                    onChange={(e) => setForceAcknowledged(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>{tr("products.categoryForceAcknowledge")}</span>
                </label>
                <button
                  type="button"
                  onClick={() => handleConfirmDelete(undefined, true)}
                  disabled={isDeleting || !forceAcknowledged}
                  className="btn-primary w-full text-xs bg-burgundy hover:bg-red-800 disabled:opacity-50"
                >
                  {isDeleting ? tr("auto.06c685d2") : tr("products.categoryForceConfirm")}
                </button>
              </div>
            </div>
            <div className="flex items-center justify-end gap-3 p-5 bg-ivory/50 dark:bg-slate-800/40 border-t border-slate-100 dark:border-slate-800">
              <button type="button" onClick={closeDeleteFlow} disabled={isDeleting} className="btn-secondary text-xs">
                {tr("auto.98df46fb")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CategoriesPage;
