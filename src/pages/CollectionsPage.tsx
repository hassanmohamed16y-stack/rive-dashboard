import React, { useState, useEffect, useCallback } from "react";
import {
  Layers,
  Plus,
  Search,
  RefreshCw,
  Edit2,
  Trash2,
  X,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Upload,
  Package,
} from "lucide-react";
import {
  getCollections,
  createCollection,
  updateCollection,
  deleteCollection,
  addProductToCollection,
  removeProductFromCollection,
  type Collection,
  type CollectionInput,
} from "../api/collectionsApi";
import { getAllProducts, type Product } from "../api/productsApi";
import { uploadImage, isAllowedImageFile, isGifFile } from "../api/uploadApi";
import ConfirmationModal from "../components/ConfirmationModal";
import { useToast } from "../components/Toast";
import { slugify } from "../utils/urlUtils";
import { tr } from "../i18n/tr";
import { useRole } from "../context/RoleContext";

export const CollectionsPage: React.FC = () => {
  const { hasPermission } = useRole();
  const { showSuccess, showError } = useToast();

  const [collections, setCollections] = useState<Collection[]>([]);
  const [allProducts, setAllProducts] = useState<Product[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [searchTerm, setSearchTerm] = useState<string>("");

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [collectionToEdit, setCollectionToEdit] = useState<Collection | null>(null);
  const [isSaving, setIsSaving] = useState<boolean>(false);

  // Form fields
  const [name, setName] = useState<string>("");
  const [slug, setSlug] = useState<string>("");
  const [description, setDescription] = useState<string>("");
  const [imageUrl, setImageUrl] = useState<string>("");
  const [isFeatured, setIsFeatured] = useState<boolean>(false);
  const [isUploading, setIsUploading] = useState<boolean>(false);

  // Manage Products Modal State
  const [isManageProductsOpen, setIsManageProductsOpen] = useState<boolean>(false);
  const [selectedCollection, setSelectedCollection] = useState<Collection | null>(null);
  const [selectedProductIdToAdd, setSelectedProductIdToAdd] = useState<string>("");
  const [isProductActionLoading, setIsProductActionLoading] = useState<boolean>(false);

  // Delete Confirmation State
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState<boolean>(false);
  const [collectionToDelete, setCollectionToDelete] = useState<Collection | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      // getAllProducts pages 100 at a time: one oversized page (200) was always
      // rejected by the backend (max 100) and the picker silently showed no products.
      const [cols, products] = await Promise.all([getCollections(), getAllProducts()]);
      setCollections(cols);
      setAllProducts(products);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : tr("auto.1b8ece36");
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleOpenAddModal = () => {
    setCollectionToEdit(null);
    setName("");
    setSlug("");
    setDescription("");
    setImageUrl("");
    setIsFeatured(false);
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (col: Collection) => {
    setCollectionToEdit(col);
    setName(col.name || "");
    setSlug(col.slug || "");
    setDescription(col.description || "");
    setImageUrl(col.imageUrl || "");
    setIsFeatured(Boolean(col.isFeatured));
    setIsModalOpen(true);
  };

  const handleNameChange = (val: string) => {
    setName(val);
    if (!collectionToEdit) {
      setSlug(slugify(val, "col"));
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (isGifFile(file)) {
      showError(tr("auto.907bc333"));
      e.target.value = "";
      return;
    }

    if (!isAllowedImageFile(file)) {
      showError(tr("auto.ca0800cc"));
      e.target.value = "";
      return;
    }

    setIsUploading(true);
    try {
      const url = await uploadImage(file);
      setImageUrl(url);
      showSuccess(tr("auto.868a83b6"));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : tr("auto.ff51299f");
      showError(msg);
    } finally {
      setIsUploading(false);
    }
  };

  const handleSubmitModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      showError(tr("auto.b1433aef"));
      return;
    }

    setIsSaving(true);
    const payload: CollectionInput = {
      name: name.trim(),
      slug: slugify(slug || name, "col"),
      description: description.trim() || undefined,
      imageUrl: imageUrl.trim() || undefined,
      isFeatured,
    };

    try {
      if (collectionToEdit) {
        await updateCollection(collectionToEdit.id, payload);
        showSuccess(tr("auto.465c91bf"));
      } else {
        await createCollection(payload);
        showSuccess(tr("auto.ef8d5799"));
      }
      setIsModalOpen(false);
      loadData();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : tr("auto.2790e4bd");
      showError(msg);
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!collectionToDelete) return;
    setIsDeleting(true);
    try {
      await deleteCollection(collectionToDelete.id);
      showSuccess(tr("auto.a707d546"));
      setIsDeleteModalOpen(false);
      setCollectionToDelete(null);
      loadData();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : tr("auto.3e78836b");
      showError(msg);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleAddProductToSelectedCollection = async () => {
    if (!selectedCollection || !selectedProductIdToAdd) return;

    setIsProductActionLoading(true);
    try {
      await addProductToCollection(selectedCollection.id, selectedProductIdToAdd);
      showSuccess(tr("auto.344532e8"));
      setSelectedProductIdToAdd("");
      await loadData();
      // Update local selectedCollection products
      const updatedCols = await getCollections();
      setCollections(updatedCols);
      const match = updatedCols.find((c) => c.id === selectedCollection.id);
      if (match) setSelectedCollection(match);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : tr("auto.e8bace9f");
      showError(msg);
    } finally {
      setIsProductActionLoading(false);
    }
  };

  const handleRemoveProductFromSelectedCollection = async (productId: string) => {
    if (!selectedCollection) return;

    setIsProductActionLoading(true);
    try {
      await removeProductFromCollection(selectedCollection.id, productId);
      showSuccess(tr("auto.c4e77a83"));
      const updatedCols = await getCollections();
      setCollections(updatedCols);
      const match = updatedCols.find((c) => c.id === selectedCollection.id);
      if (match) setSelectedCollection(match);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : tr("auto.236e1e89");
      showError(msg);
    } finally {
      setIsProductActionLoading(false);
    }
  };

  const filteredCollections = collections.filter((col) => {
    const term = searchTerm.toLowerCase();
    return (
      col.name?.toLowerCase().includes(term) ||
      col.slug?.toLowerCase().includes(term) ||
      col.description?.toLowerCase().includes(term)
    );
  });

  return (
    <div className="space-y-6 text-[#5A3E2B] dark:text-[#F3EDE7]">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-bold flex items-center gap-2">
            <Layers className="w-7 h-7 text-[#C9A27E]" />
            <span>{tr("auto.0576757c")}</span>
          </h1>
          <p className="text-xs text-[#786556] dark:text-[#B3A294] mt-1">{tr("auto.93e840d2")}</p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={loadData}
            className="p-2.5 bg-[#FFFBF7] dark:bg-[#27201B] border border-[#EFE5DC] dark:border-slate-800 hover:bg-[#F5EBE1] text-[#5A3E2B] dark:text-[#F3EDE7] rounded-full transition-all"
            title={tr("auto.bfa05035")}
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`} />
          </button>

          {hasPermission("collections.create") && (
            <button onClick={handleOpenAddModal} className="btn-primary text-xs flex items-center gap-2">
              <Plus className="w-4 h-4" />
              <span>{tr("auto.0b33d917")}</span>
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
            placeholder={tr("auto.8d256fcb")}
            className="w-full pr-10 pl-4 py-2 bg-[#FFF8F2] dark:bg-[#241E19] border border-[#EFE5DC] dark:border-slate-800 rounded-xl text-xs focus:outline-none focus:border-[#C9A27E]"
          />
        </div>
        <span className="text-xs font-semibold text-[#786556]">
          {tr("auto.bf3734fb")} {filteredCollections.length}
        </span>
      </div>

      {/* Content State */}
      {isLoading ? (
        <div className="py-16 text-center text-[#786556] space-y-3">
          <Loader2 className="w-8 h-8 animate-spin mx-auto text-[#C9A27E]" />
          <p className="text-xs font-semibold">{tr("auto.059335ad")}</p>
        </div>
      ) : error ? (
        <div className="p-6 bg-[#A94438]/10 border border-[#A94438]/30 rounded-[24px] text-[#A94438] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <AlertTriangle className="w-6 h-6 shrink-0" />
            <span className="text-xs font-semibold">{error}</span>
          </div>
          <button onClick={loadData} className="btn-primary text-xs">
            {tr("auto.2e47b5f2")}
          </button>
        </div>
      ) : filteredCollections.length === 0 ? (
        <div className="py-16 bg-[#FFFBF7] dark:bg-[#27201B] rounded-[24px] border border-[#EFE5DC]/60 dark:border-slate-800 text-center space-y-3">
          <Layers className="w-10 h-10 text-[#C9A27E] mx-auto opacity-50" />
          <p className="text-sm font-bold">{tr("auto.8164b2db")}</p>
          <p className="text-xs text-[#786556]">{tr("auto.35a8dfb0")}</p>
        </div>
      ) : (
        <div className="bg-[#FFFBF7] dark:bg-[#27201B] rounded-[24px] border border-[#EFE5DC]/60 dark:border-slate-800 shadow-[0_8px_30px_rgba(120,85,55,0.06)] overflow-hidden">
          <div className="overflow-x-auto" tabIndex={0}>
            <table className="w-full text-right text-xs">
              <thead className="bg-[#F5EBE1] dark:bg-[#342B23] text-[#786556] dark:text-[#B3A294] font-semibold border-b border-[#EFE5DC] dark:border-slate-800">
                <tr>
                  <th className="p-3.5">{tr("auto.8f0d3526")}</th>
                  <th className="p-3.5">{tr("auto.5b3b482c")}</th>
                  <th className="p-3.5">{tr("auto.a9965b94")}</th>
                  <th className="p-3.5">{tr("auto.518c221b")}</th>
                  <th className="p-3.5">{tr("auto.e98af35b")}</th>
                  <th className="p-3.5 text-center">{tr("auto.8edfb81a")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFE5DC]/60 dark:divide-slate-800">
                {filteredCollections.map((col) => {
                  const prodsCount = col.products?.length || 0;
                  return (
                    <tr key={col.id} className="hover:bg-[#F5EBE1]/40 dark:hover:bg-[#342B23]/40 transition-colors">
                      <td className="p-3.5">
                        <div className="flex items-center gap-3">
                          {col.imageUrl ? (
                            <img
                              src={col.imageUrl}
                              alt={col.name}
                              className="w-10 h-10 rounded-xl object-cover border border-[#EFE5DC]"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-xl bg-[#C9A27E]/15 text-[#C9A27E] flex items-center justify-center font-bold">
                              <Layers className="w-5 h-5" />
                            </div>
                          )}
                          <span className="font-bold text-[#5A3E2B] dark:text-[#F3EDE7]">{col.name}</span>
                        </div>
                      </td>
                      <td className="p-3.5 font-mono text-[11px] text-[#786556]">{col.slug}</td>
                      <td className="p-3.5 max-w-xs truncate text-[#786556]">{col.description || "-"}</td>
                      <td className="p-3.5">
                        <span
                          className={`px-2.5 py-1 rounded-full text-[10px] font-bold inline-block ${
                            col.isFeatured
                              ? "bg-[#5E8C6A]/15 text-[#5E8C6A]"
                              : "bg-slate-200 dark:bg-slate-800 text-[#786556]"
                          }`}
                        >
                          {col.isFeatured ? tr("auto.518c221b") : tr("auto.a78a0bf7")}
                        </span>
                      </td>
                      <td className="p-3.5 font-bold">
                        <button
                          onClick={() => {
                            setSelectedCollection(col);
                            setIsManageProductsOpen(true);
                          }}
                          className="px-2.5 py-1 bg-[#C9A27E]/15 hover:bg-[#C9A27E]/25 text-[#5A3E2B] dark:text-[#C9A27E] rounded-full text-[11px] font-bold transition-colors"
                        >
                          {prodsCount} {tr("auto.d61c6074")}
                        </button>
                      </td>
                      <td className="p-3.5 text-center">
                        <div className="flex items-center justify-center gap-2">
                          {hasPermission("collections.edit") && (
                            <button
                              onClick={() => handleOpenEditModal(col)}
                              className="p-1.5 text-[#5B7A94] hover:bg-[#5B7A94]/10 rounded-lg transition-colors"
                              title={tr("auto.b4f76c3a")}
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                          )}
                          {hasPermission("collections.delete") && (
                            <button
                              onClick={() => {
                                setCollectionToDelete(col);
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
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add / Edit Collection Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-[#FFFBF7] dark:bg-[#27201B] rounded-[28px] shadow-xl max-w-md w-full p-6 border border-[#EFE5DC] dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#EFE5DC] dark:border-slate-800">
              <h3 className="font-heading font-bold text-base">
                {collectionToEdit ? tr("auto.dfe632ab") : tr("auto.0b33d917")}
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
                <label className="block font-bold mb-1">{tr("auto.0602a7dd")}</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => handleNameChange(e.target.value)}
                  aria-label={tr("auto.0602a7dd")}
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
                  placeholder={tr("auto.8fca2346")}
                  className="w-full px-3.5 py-2 bg-[#FFF8F2] dark:bg-[#241E19] border border-[#EFE5DC] dark:border-slate-800 rounded-xl text-xs focus:outline-none focus:border-[#C9A27E]"
                />
              </div>

              <div>
                <label className="block font-bold mb-1">{tr("auto.759f9622")}</label>
                <div className="space-y-2">
                  <input
                    type="url"
                    value={imageUrl}
                    onChange={(e) => setImageUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full px-3.5 py-2.5 bg-[#FFF8F2] dark:bg-[#241E19] border border-[#EFE5DC] dark:border-slate-800 rounded-xl text-xs focus:outline-none focus:border-[#C9A27E] dir-ltr text-left"
                  />
                  <label className="cursor-pointer btn-secondary text-xs inline-flex items-center gap-2 py-1.5 px-3">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{isUploading ? tr("auto.1f75aaa9") : tr("auto.91ba4807")}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleFileUpload}
                      disabled={isUploading}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              <div className="flex items-center pt-2">
                <label className="flex items-center gap-2 cursor-pointer font-bold">
                  <input
                    type="checkbox"
                    checked={isFeatured}
                    onChange={(e) => setIsFeatured(e.target.checked)}
                    className="w-4 h-4 rounded accent-[#C9A27E]"
                  />
                  <span>{tr("auto.10bdff12")}</span>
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

      {/* Manage Products in Collection Modal */}
      {isManageProductsOpen && selectedCollection && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-[#FFFBF7] dark:bg-[#27201B] rounded-[28px] shadow-xl max-w-lg w-full p-6 border border-[#EFE5DC] dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#EFE5DC] dark:border-slate-800">
              <h3 className="font-heading font-bold text-base flex items-center gap-2">
                <Layers className="w-5 h-5 text-[#C9A27E]" />
                <span>
                  {tr("auto.fb073481")} {selectedCollection.name}
                </span>
              </h3>
              <button
                onClick={() => {
                  setIsManageProductsOpen(false);
                  setSelectedCollection(null);
                }}
                className="p-1 rounded-lg text-[#786556] hover:text-[#5A3E2B]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              {/* Add Product Dropdown */}
              <div className="p-3 bg-[#FFF8F2] dark:bg-[#241E19] rounded-2xl border border-[#EFE5DC] dark:border-slate-800 space-y-2">
                <label className="block font-bold">{tr("auto.ca06e760")}</label>
                <div className="flex gap-2">
                  <select
                    value={selectedProductIdToAdd}
                    onChange={(e) => setSelectedProductIdToAdd(e.target.value)}
                    className="flex-1 px-3 py-2 bg-[#FFFBF7] dark:bg-[#27201B] border border-[#EFE5DC] dark:border-slate-700 rounded-xl text-xs"
                  >
                    <option value="">{tr("auto.f87eb773")}</option>
                    {allProducts.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.price} {tr("auto.99e643b3")}
                      </option>
                    ))}
                  </select>
                  {hasPermission("collections.edit") && (
                    <button
                      type="button"
                      onClick={handleAddProductToSelectedCollection}
                      disabled={!selectedProductIdToAdd || isProductActionLoading}
                      className="btn-primary text-xs px-3 py-2 shrink-0 flex items-center gap-1"
                    >
                      {isProductActionLoading ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Plus className="w-3.5 h-3.5" />
                      )}
                      <span>{tr("auto.5e3a3fdf")}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Current Products List */}
              <div className="space-y-2">
                <span className="font-bold block">
                  {tr("auto.20b4cb8d")}
                  {selectedCollection.products?.length || 0})
                </span>

                {!selectedCollection.products || selectedCollection.products.length === 0 ? (
                  <p className="text-[#786556] italic py-4 text-center">{tr("auto.1bbf7ddc")}</p>
                ) : (
                  <div className="max-h-60 overflow-y-auto space-y-2 pr-1">
                    {selectedCollection.products.map((p) => (
                      <div
                        key={p.id}
                        className="p-2.5 bg-[#FFF8F2] dark:bg-[#241E19] rounded-xl border border-[#EFE5DC] dark:border-slate-800 flex items-center justify-between"
                      >
                        <div className="flex items-center gap-2">
                          <Package className="w-4 h-4 text-[#C9A27E]" />
                          <span className="font-bold">{p.name || tr("auto.70978aa7", { v0: p.id })}</span>
                        </div>
                        {hasPermission("collections.edit") && (
                          <button
                            type="button"
                            onClick={() => handleRemoveProductFromSelectedCollection(p.id)}
                            disabled={isProductActionLoading}
                            className="p-1 text-[#A94438] hover:bg-[#A94438]/10 rounded-lg transition-colors"
                            title={tr("auto.1fae9589")}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="flex justify-end pt-3 border-t border-[#EFE5DC] dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setIsManageProductsOpen(false);
                  setSelectedCollection(null);
                }}
                className="btn-secondary text-xs"
              >
                {tr("auto.5bf826c5")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      <ConfirmationModal
        isOpen={isDeleteModalOpen}
        title={tr("auto.00891e82")}
        message={tr("auto.57297240", { v0: collectionToDelete?.name })}
        confirmText={tr("auto.3d78f0fc")}
        cancelText={tr("auto.98df46fb")}
        isLoading={isDeleting}
        onConfirm={handleConfirmDelete}
        onClose={() => {
          setIsDeleteModalOpen(false);
          setCollectionToDelete(null);
        }}
      />
    </div>
  );
};

export default CollectionsPage;
