import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import {
  Package,
  Plus,
  Trash2,
  Edit,
  AlertTriangle,
  Image as ImageIcon,
  X,
  SlidersHorizontal,
  Check,
  Send,
  Layers,
  Banknote,
  TrendingDown,
  Upload,
  ArrowUp,
  ArrowDown,
  FileSpreadsheet,
} from "lucide-react";
import Table, { type Column } from "../components/Table";
import ConfirmationModal from "../components/ConfirmationModal";
import ProductFormModal from "../components/ProductFormModal";
import ProductComparisonModal from "../components/ProductComparisonModal";
import DryRunModal, { type DryRunItemPreview } from "../components/DryRunModal";
import {
  adjustedPrice,
  isValidPricePercent,
  PRICE_PERCENT_MAX,
  PRICE_PERCENT_MIN,
  resolveBulkTargets,
} from "./productsBulk";
import { useToast } from "../components/Toast";
import {
  getProducts,
  createProduct,
  updateProduct,
  deleteProduct,
  importProductsExcel,
  exportProductsExcel,
  reorderProducts,
  type Product,
  type ProductInput,
} from "../api/productsApi";
import { getOrders, type Order } from "../api/ordersApi";
import { formatCategoryDisplay, formatTextDisplay, formatPriceDisplay, formatImageDisplay } from "../utils/userUtils";
import { getApiErrorMessage } from "../utils/apiUtils";
import { tr } from "../i18n/tr";
import { useRole } from "../context/RoleContext";
import { logSafe } from "../utils/logSafe";

const LOW_STOCK_THRESHOLD = 5;

export const ProductsPage: React.FC = () => {
  const { hasPermission } = useRole();
  const canViewOrders = hasPermission("orders.view");
  const { showSuccess, showError } = useToast();

  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [isLoading, setIsLoading] = useState<boolean>(false);

  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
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
    actionType: "custom",
    affectedCount: 0,
    itemsPreview: [],
    onConfirm: async () => {},
  });

  const [isComparisonOpen, setIsComparisonOpen] = useState<boolean>(false);
  const [priceAdjustmentPercent, setPriceAdjustmentPercent] = useState<number>(10);
  // P2d-1: the selection spans pages, so every product loaded so far is remembered by id.
  const knownProductsRef = useRef<Map<string, Product>>(new Map());

  const [isFormOpen, setIsFormOpen] = useState<boolean>(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState<boolean>(false);
  const [deletingProduct, setDeletingProduct] = useState<Product | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  const [isColumnsDropdownOpen, setIsColumnsDropdownOpen] = useState<boolean>(false);

  const [selectedPlacementFilter, setSelectedPlacementFilter] = useState<string>("all");

  const [isReordering, setIsReordering] = useState<boolean>(false);
  const [excelImportFile, setExcelImportFile] = useState<File | null>(null);
  const [isExcelImportModalOpen, setIsExcelImportModalOpen] = useState<boolean>(false);
  const [isExcelImportConfirmed, setIsExcelImportConfirmed] = useState<boolean>(false);
  const [isImportingExcel, setIsImportingExcel] = useState<boolean>(false);

  const handleMoveProduct = async (index: number, direction: "up" | "down") => {
    const targetIndex = direction === "up" ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= products.length) return;

    const newProducts = [...products];
    const [movedItem] = newProducts.splice(index, 1);
    newProducts.splice(targetIndex, 0, movedItem);

    setProducts(newProducts);
    setIsReordering(true);

    try {
      const productIds = newProducts.map((p) => formatTextDisplay(p.id));
      await reorderProducts(productIds);
      showSuccess(tr("auto.a75e8547"));
    } catch (err: unknown) {
      console.error("فشل إعادة ترتيب المنتجات:", logSafe(err));
      showError(tr("auto.a88ca2d4"));
      loadData(currentPage);
    } finally {
      setIsReordering(false);
    }
  };

  const ALL_PRODUCT_COLUMNS = [
    { key: "image", label: tr("auto.80e8bb66") },
    { key: "name", label: tr("auto.864c0780") },
    { key: "sku", label: "SKU" },
    { key: "category", label: tr("auto.6cb992d5") },
    { key: "price", label: tr("auto.b6aa0c7d") },
    { key: "placement", label: tr("auto.e5c24a23") },
    { key: "stock", label: tr("auto.3a864e80") },
    { key: "reorder_prediction", label: tr("auto.9600097a") },
    { key: "status", label: tr("auto.3ead1c96") },
    { key: "actions", label: tr("auto.732b0b6a") },
  ];

  const [visibleColumnKeys, setVisibleColumnKeys] = useState<string[]>(ALL_PRODUCT_COLUMNS.map((col) => col.key));

  const toggleColumnVisibility = (key: string) => {
    setVisibleColumnKeys((prev) => {
      if (prev.includes(key) && prev.length === 1) return prev;
      return prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key];
    });
  };

  const loadData = useCallback(
    async (page: number) => {
      setIsLoading(true);
      try {
        const res = await getProducts(page, 10);
        setProducts(Array.isArray(res?.products) ? res.products : []);
        if (Array.isArray(res?.products)) {
          for (const p of res.products) knownProductsRef.current.set(formatTextDisplay(p.id), p);
        }
        setTotalPages(res?.totalPages || 1);
        setCurrentPage(res?.page || page);
      } catch (err: unknown) {
        console.error("خطأ أثناء جلب المنتجات:", logSafe(err));
        showError(tr("auto.84716eca"));
      } finally {
        setIsLoading(false);
      }
    },
    [showError],
  );

  // The forecast needs the orders list: only for a role with orders.view (it answered 403 otherwise) (P4-NEW-7).
  // Its own effect, so a profile that arrives after the first render adds the orders without reloading the products.
  const loadForecastOrders = useCallback(async () => {
    if (!canViewOrders) return;
    try {
      const allOrders: Order[] = [];
      let pageNum = 1;
      let maxPages = 3;
      while (pageNum <= maxPages) {
        try {
          const ordersRes = await getOrders({ page: pageNum, limit: 100 });
          const pageOrders = Array.isArray(ordersRes?.orders) ? ordersRes.orders : [];
          allOrders.push(...pageOrders);
          const serverTotalPages = ordersRes?.totalPages || 1;
          maxPages = Math.min(serverTotalPages, 3);
          pageNum++;
        } catch (orderErr: unknown) {
          console.warn(`فشل جلب صفحة الطلبات ${pageNum} لتوقعات المخزون:`, logSafe(orderErr));
          break;
        }
      }
      setOrders(allOrders);
    } catch (err: unknown) {
      console.warn("تعذر جلب الطلبات لتوقعات المخزون:", logSafe(err));
    }
  }, [canViewOrders]);

  useEffect(() => {
    loadData(currentPage);
  }, [currentPage, loadData]);

  useEffect(() => {
    void loadForecastOrders();
  }, [currentPage, loadForecastOrders]);

  const reorderPredictions = useMemo(() => {
    const predictions: Record<string, { daysLeft: number | null; dailyRate: number }> = {};

    if (!Array.isArray(products) || !Array.isArray(orders)) {
      return predictions;
    }

    products.forEach((product) => {
      if (!product || !product.id) return;
      const productId = formatTextDisplay(product.id);
      const productName = formatTextDisplay(product.title ?? product.name);
      let totalSoldIn30Days = 0;

      orders.forEach((o) => {
        if (!o || o.status === "cancelled" || !Array.isArray(o.items)) return;
        o.items.forEach((i) => {
          if (i) {
            const itemId = formatTextDisplay(i.id);
            const itemName = formatTextDisplay(i.name);
            if ((itemId && itemId === productId) || (itemName && itemName === productName)) {
              totalSoldIn30Days += Number(i.quantity) || 1;
            }
          }
        });
      });

      const dailyRate = totalSoldIn30Days / 30;
      const stock = formatPriceDisplay(product.stock ?? product.quantity ?? 0);

      if (dailyRate <= 0) {
        predictions[productId] = { daysLeft: null, dailyRate: 0 };
      } else {
        const daysLeft = Math.ceil(stock / dailyRate);
        predictions[productId] = { daysLeft, dailyRate };
      }
    });

    return predictions;
  }, [products, orders]);

  const handleSelectRow = (id: string) => {
    setSelectedProductIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const handleSelectAll = () => {
    const currentPageIds = products.map((p) => formatTextDisplay(p.id));
    const allCurrentSelected = currentPageIds.every((id) => selectedProductIds.includes(id));

    if (allCurrentSelected) {
      setSelectedProductIds((prev) => prev.filter((id) => !currentPageIds.includes(id)));
    } else {
      setSelectedProductIds((prev) => Array.from(new Set([...prev, ...currentPageIds])));
    }
  };

  const handleOpenBulkDeleteDryRun = () => {
    // P2d-1: one list for the dialog, the count and the loop.
    const idsToDelete = Array.from(new Set(selectedProductIds));
    const { found, missingIds } = resolveBulkTargets(idsToDelete, knownProductsRef.current);
    const itemsPreview: DryRunItemPreview[] = [
      ...found.map((p) => ({
        id: formatTextDisplay(p.id),
        name: formatTextDisplay(p.title ?? p.name),
        oldValue: tr("auto.ff210b10", {
          v0: formatPriceDisplay(p.price),
          v1: formatPriceDisplay(p.stock ?? p.quantity ?? 0),
        }),
        newValue: tr("auto.c04b0e25"),
      })),
      ...missingIds.map((id) => ({ id, name: id, oldValue: "", newValue: tr("auto.c04b0e25") })),
    ];

    setDryRunConfig({
      isOpen: true,
      title: tr("auto.4e1c0bb3"),
      description: tr("auto.775dd9f3"),
      actionType: "delete",
      affectedCount: idsToDelete.length,
      itemsPreview,
      onConfirm: async () => {
        setIsBulkProcessing(true);
        let successCount = 0;
        let failCount = 0;

        for (const id of idsToDelete) {
          try {
            await deleteProduct(id);
            successCount++;
          } catch (err) {
            console.error(`فشل حذف المنتج ${id}:`, logSafe(err));
            failCount++;
          }
        }

        setIsBulkProcessing(false);
        setDryRunConfig((prev) => ({ ...prev, isOpen: false }));
        setSelectedProductIds([]);
        await loadData(currentPage);

        if (failCount === 0) {
          showSuccess(tr("auto.2be1e37d", { v0: successCount }));
        } else {
          showError(tr("auto.3628098c", { v0: successCount, v1: failCount }));
        }
      },
    });
  };

  const handleOpenBulkPriceChangeDryRun = () => {
    // P2d-3: a sane percentage only; P2d-1: every selected product, from every page.
    if (!isValidPricePercent(priceAdjustmentPercent)) {
      showError(tr("productsBulk.percentInvalid", { v0: PRICE_PERCENT_MIN, v1: PRICE_PERCENT_MAX }));
      return;
    }
    const { found: selectedProducts } = resolveBulkTargets(selectedProductIds, knownProductsRef.current);
    const priced = selectedProducts.map((p) => ({
      p,
      origPrice: formatPriceDisplay(p.price),
      newPrice: adjustedPrice(formatPriceDisplay(p.price), priceAdjustmentPercent),
    }));
    if (priced.some((x) => x.newPrice === null)) {
      showError(tr("productsBulk.priceInvalid"));
      return;
    }
    const itemsPreview: DryRunItemPreview[] = priced.map(({ p, origPrice, newPrice }) => ({
      id: formatTextDisplay(p.id),
      name: formatTextDisplay(p.title ?? p.name),
      oldValue: tr("auto.be84eff7", { v0: origPrice }),
      newValue: tr("auto.dc277934", { v0: newPrice, v1: priceAdjustmentPercent }),
    }));

    setDryRunConfig({
      isOpen: true,
      title: tr("auto.6dc6ca6b"),
      description: tr("auto.eadf9946", {
        v0: priced.length,
        v1: priceAdjustmentPercent,
      }),
      actionType: "update_price",
      affectedCount: priced.length,
      itemsPreview,
      onConfirm: async () => {
        setIsBulkProcessing(true);
        let successCount = 0;
        const failedIds: string[] = [];

        for (const { p, newPrice } of priced) {
          const pId = formatTextDisplay(p.id);
          try {
            await updateProduct(pId, {
              title: formatTextDisplay(p.title ?? p.name),
              price: newPrice as number,
              stock: formatPriceDisplay(p.stock ?? p.quantity ?? 0),
              description: formatTextDisplay(p.description),
            });
            successCount++;
          } catch (err) {
            console.error(`فشل تعديل سعر المنتج ${pId}:`, logSafe(err));
            failedIds.push(pId);
          }
        }

        setIsBulkProcessing(false);
        setDryRunConfig((prev) => ({ ...prev, isOpen: false }));
        setSelectedProductIds([]);
        await loadData(currentPage);

        if (failedIds.length === 0) {
          showSuccess(tr("auto.c6289d80", { v0: successCount }));
        } else {
          showError(
            tr("productsBulk.someFailed", { v0: successCount, v1: failedIds.length, v2: failedIds.join(", ") }),
          );
        }
      },
    });
  };

  const handleImportProductsExcelSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.name.toLowerCase().endsWith(".xlsx")) {
      showError(tr("auto.8af7f1d2"));
      e.target.value = "";
      return;
    }

    const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;
    if (file.size > MAX_FILE_SIZE_BYTES) {
      showError(tr("auto.7ae323e6"));
      e.target.value = "";
      return;
    }

    setExcelImportFile(file);
    setIsExcelImportConfirmed(false);
    setIsExcelImportModalOpen(true);
    e.target.value = "";
  };

  const handleConfirmProductsExcelImport = async () => {
    if (!excelImportFile) return;

    setIsImportingExcel(true);
    try {
      const res = await importProductsExcel(excelImportFile);
      const count = res?.rowsImported ?? res?.count ?? res?.importedCount;
      if (count !== undefined) {
        showSuccess(tr("auto.c6079897", { v0: count }));
      } else if (res?.message) {
        showSuccess(res.message);
      } else {
        showSuccess(tr("auto.57d57fd9"));
      }
      setIsExcelImportModalOpen(false);
      setExcelImportFile(null);
      loadData(currentPage);
    } catch (err: unknown) {
      console.error("تعذر استيراد ملف المنتجات عبر الخادم:", logSafe(err));
      showError(getApiErrorMessage(err, tr("auto.08952299")));
    } finally {
      setIsImportingExcel(false);
    }
  };

  const handleExportProducts = async () => {
    try {
      const blob = await exportProductsExcel();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `products_export_${new Date().toISOString().split("T")[0]}.xlsx`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
      showSuccess(tr("auto.823b567f"));
    } catch (err: unknown) {
      console.error("تعذر تصدير ملف المنتجات عبر الخادم:", logSafe(err));
      showError(getApiErrorMessage(err, tr("auto.3bbafea7")));
    }
  };

  const handleOpenAddModal = () => {
    setEditingProduct(null);
    setIsFormOpen(true);
  };

  const handleOpenEditModal = (product: Product) => {
    setEditingProduct(product);
    setIsFormOpen(true);
  };

  const handleFormSubmit = async (data: ProductInput) => {
    setIsSubmitting(true);
    try {
      if (editingProduct) {
        await updateProduct(formatTextDisplay(editingProduct.id), data);
        showSuccess(tr("auto.5707ea64", { v0: data.title ?? data.name }));
      } else {
        await createProduct(data);
        showSuccess(tr("auto.44ec9054", { v0: data.title ?? data.name }));
      }
      setIsFormOpen(false);
      setEditingProduct(null);
      loadData(currentPage);
    } catch (err: unknown) {
      console.error("خطأ أثناء حفظ المنتج:", logSafe(err));
      showError(getApiErrorMessage(err, tr("auto.e3504eb7")));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOpenDeleteModal = (product: Product) => {
    setDeletingProduct(product);
    setIsDeleteModalOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!deletingProduct) return;
    setIsDeleting(true);
    try {
      await deleteProduct(formatTextDisplay(deletingProduct.id));
      showSuccess(tr("auto.a4ea2ccd", { v0: formatTextDisplay(deletingProduct.name) }));
      setIsDeleteModalOpen(false);
      setDeletingProduct(null);
      loadData(currentPage);
    } catch (err: unknown) {
      console.error("خطأ أثناء حذف المنتج:", logSafe(err));
      showError(getApiErrorMessage(err, tr("auto.bf8507a9")));
    } finally {
      setIsDeleting(false);
    }
  };

  const selectedProductsForComparison = useMemo(() => {
    return products.filter((p) => selectedProductIds.includes(formatTextDisplay(p.id)));
  }, [products, selectedProductIds]);

  const allColumns: Column<Product>[] = [
    {
      key: "image",
      header: tr("auto.80e8bb66"),
      render: (product) => {
        const url = formatImageDisplay(product.imageUrl || product.image || product.images?.[0]);
        const prodName = formatTextDisplay(product.title ?? product.name);
        return url ? (
          <img src={url} alt={prodName} className="w-10 h-10 object-cover rounded-xl border border-slate-200" />
        ) : (
          <div className="w-10 h-10 rounded-xl bg-ivory flex items-center justify-center text-warm-gray">
            <ImageIcon className="w-5 h-5" />
          </div>
        );
      },
    },
    {
      key: "name",
      header: tr("auto.864c0780"),
      render: (product) => {
        const nameText = formatTextDisplay(product.title ?? product.name, tr("auto.61815e08"));
        const descText = formatTextDisplay(product.description);
        return (
          <div>
            <span className="font-bold text-charcoal dark:text-white block">{nameText}</span>
            {descText && <span className="text-[11px] text-warm-gray line-clamp-1 max-w-xs block">{descText}</span>}
          </div>
        );
      },
    },
    {
      key: "sku",
      header: "SKU",
      render: (product) => (
        <span className="text-xs font-mono text-warm-gray">{formatTextDisplay(product.sku, "-")}</span>
      ),
    },
    {
      key: "category",
      header: tr("auto.6cb992d5"),
      render: (product) => {
        const catText = formatCategoryDisplay(product.category || product.categoryId);
        return (
          <span className="px-2.5 py-1 bg-ivory text-charcoal border border-slate-200 text-xs font-semibold rounded-lg">
            {catText}
          </span>
        );
      },
    },
    {
      key: "price",
      header: tr("auto.b6aa0c7d"),
      render: (product) => {
        const priceNum = formatPriceDisplay(product.price);
        const salePriceNum = product.salePrice !== undefined ? formatPriceDisplay(product.salePrice) : null;
        const hasSale = Boolean(salePriceNum !== null && salePriceNum < priceNum);

        return (
          <div>
            {hasSale ? (
              <div className="flex flex-col">
                <span className="font-bold text-burgundy">
                  {salePriceNum} <span className="text-[10px] font-normal">{tr("auto.5c54bb48")}</span>
                </span>
                <span className="text-[10px] text-warm-gray line-through">
                  {priceNum} {tr("auto.5c54bb48")}
                </span>
              </div>
            ) : (
              <span className="font-bold text-charcoal dark:text-white">
                {priceNum} <span className="text-xs font-normal text-warm-gray">{tr("auto.5c54bb48")}</span>
              </span>
            )}
          </div>
        );
      },
    },
    {
      key: "placement",
      header: tr("auto.e5c24a23"),
      render: (product) => {
        const tags = [];
        if (product.isFeatured) tags.push(tr("auto.518c221b"));

        if (tags.length === 0) return <span className="text-[11px] text-warm-gray">-</span>;

        return (
          <div className="flex flex-wrap gap-1 max-w-xs">
            {tags.map((t) => (
              <span
                key={t}
                className="px-1.5 py-0.5 bg-gold/15 text-gold border border-gold/30 text-[10px] font-bold rounded"
              >
                {t}
              </span>
            ))}
          </div>
        );
      },
    },
    {
      key: "stock",
      header: tr("auto.3a864e80"),
      render: (product) => {
        const stockQty = formatPriceDisplay(product.stock ?? product.quantity ?? 0);
        const isLowStock = stockQty < LOW_STOCK_THRESHOLD;

        return (
          <div className="flex items-center gap-2">
            <span
              className={`px-3 py-1 rounded-full text-xs font-bold flex items-center gap-1.5 ${
                isLowStock
                  ? "bg-burgundy/10 text-burgundy border border-burgundy/20"
                  : "bg-sage/10 text-sage border border-sage/20"
              }`}
            >
              {isLowStock && <AlertTriangle className="w-3.5 h-3.5 shrink-0" />}
              <span>
                {stockQty} {tr("auto.6b0a0ffe")}
              </span>
            </span>
          </div>
        );
      },
    },
    {
      key: "reorder_prediction",
      header: tr("auto.9600097a"),
      render: (product) => {
        const productId = formatTextDisplay(product.id);
        const pred = reorderPredictions[productId];
        const stock = formatPriceDisplay(product.stock ?? product.quantity ?? 0);

        if (stock === 0) {
          return (
            <span className="px-2.5 py-1 bg-burgundy/10 text-burgundy text-[11px] font-bold rounded-lg">
              {tr("auto.d2d45589")}
            </span>
          );
        }

        if (!pred || pred.daysLeft === null) {
          return <span className="text-[11px] text-warm-gray font-medium">{tr("auto.3ea1d9ee")}</span>;
        }

        return (
          <div className="flex items-center gap-1.5 text-xs font-bold text-charcoal dark:text-slate-200">
            <TrendingDown className="w-3.5 h-3.5 text-amber-gold" />
            <span>
              {tr("auto.2dc1171a")}
              {pred.daysLeft} {tr("auto.8faf56ac")}
            </span>
          </div>
        );
      },
    },
    {
      key: "status",
      header: tr("auto.3ead1c96"),
      render: () => {
        return (
          <span className="px-2.5 py-1 bg-sage/10 text-sage border border-sage/20 text-xs font-bold rounded-lg flex items-center gap-1.5 w-fit">
            <Send className="w-3.5 h-3.5 shrink-0" />
            <span>{tr("auto.9232f42c")}</span>
          </span>
        );
      },
    },
    {
      key: "actions",
      header: tr("auto.732b0b6a"),
      render: (product, index) => (
        <div className="flex items-center gap-1.5">
          <div className="flex items-center border border-slate-200 rounded-lg overflow-hidden bg-ivory">
            <button
              onClick={() => handleMoveProduct(index, "up")}
              disabled={index === 0 || isReordering}
              className="p-1 text-warm-gray hover:text-charcoal hover:bg-slate-200/60 disabled:opacity-30 transition-colors"
              title={tr("auto.e7b4098a")}
            >
              <ArrowUp className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => handleMoveProduct(index, "down")}
              disabled={index === products.length - 1 || isReordering}
              className="p-1 text-warm-gray hover:text-charcoal hover:bg-slate-200/60 disabled:opacity-30 transition-colors"
              title={tr("auto.af19b719")}
            >
              <ArrowDown className="w-3.5 h-3.5" />
            </button>
          </div>
          {hasPermission("products.edit") && (
            <button
              onClick={() => handleOpenEditModal(product)}
              className="p-1.5 text-warm-gray hover:text-charcoal rounded-lg transition-colors"
              title={tr("auto.a0b697cb")}
            >
              <Edit className="w-4 h-4" />
            </button>
          )}
          {hasPermission("products.delete") && (
            <button
              onClick={() => handleOpenDeleteModal(product)}
              className="p-1.5 text-burgundy hover:bg-burgundy/10 rounded-lg transition-colors"
              title={tr("auto.962974c5")}
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      ),
    },
  ];

  const filteredProducts = useMemo(() => {
    if (!Array.isArray(products)) return [];
    if (selectedPlacementFilter === "all") return products;
    return products.filter((p) => {
      if (!p) return false;
      if (selectedPlacementFilter === "featured") return Boolean(p.isFeatured);
      return true;
    });
  }, [products, selectedPlacementFilter]);

  const columns = allColumns.filter((col) => visibleColumnKeys.includes(col.key));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-bold text-charcoal dark:text-white flex items-center gap-2">
            <Package className="w-7 h-7 text-charcoal dark:text-gold" />
            {tr("auto.f85c52be")}
          </h1>
          <p className="text-xs text-warm-gray dark:text-slate-400 mt-1">{tr("auto.ad4cbf39")}</p>
        </div>
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
          <div className="relative">
            <button
              onClick={() => setIsColumnsDropdownOpen((prev) => !prev)}
              className="btn-secondary text-xs flex items-center gap-2"
              title={tr("auto.a7347e35")}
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
                  {ALL_PRODUCT_COLUMNS.map((col) => {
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

          {/* P2d-8: same keys the backend enforces (products.import / products.export / products.create) */}
          {hasPermission("products.import") && (
            <label className="cursor-pointer btn-secondary text-xs flex items-center gap-2">
              <Upload className="w-4 h-4" />
              <span>{tr("auto.73c54c2a")}</span>
              <input type="file" accept=".xlsx" onChange={handleImportProductsExcelSelected} className="hidden" />
            </label>
          )}

          {hasPermission("products.export") && (
            <button onClick={handleExportProducts} className="btn-secondary text-xs flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4" />
              Excel
            </button>
          )}

          {hasPermission("products.create") && (
            <button onClick={handleOpenAddModal} className="btn-primary text-xs flex items-center gap-2">
              <Plus className="w-4 h-4" />
              {tr("auto.5c3496a0")}
            </button>
          )}
        </div>
      </div>

      {/* Placement Filter Bar */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs">
        <span className="font-bold text-warm-gray text-xs whitespace-nowrap">{tr("auto.c90000dd")}</span>
        {[
          { key: "all", label: tr("auto.11fdef2d") },
          { key: "featured", label: tr("auto.e9795886") },
        ].map((f) => (
          <button
            key={f.key}
            onClick={() => setSelectedPlacementFilter(f.key)}
            className={`px-3 py-1.5 rounded-xl font-bold whitespace-nowrap border transition-colors ${
              selectedPlacementFilter === f.key
                ? "bg-charcoal text-gold border-charcoal"
                : "bg-surface dark:bg-slate-900 text-charcoal dark:text-slate-200 border-slate-200 dark:border-slate-800 hover:bg-ivory"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Bulk Actions Bar */}
      {selectedProductIds.length > 0 && (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-4 bg-charcoal text-white rounded-2xl shadow-md border border-gold/40">
          <div className="flex items-center gap-3">
            <span className="px-3 py-1 bg-gold/20 text-gold rounded-xl text-xs font-bold">
              {tr("auto.59a6a9aa")} {selectedProductIds.length} {tr("auto.206f7df4")}
            </span>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto flex-wrap sm:flex-nowrap justify-end">
            {selectedProductIds.length >= 2 && (
              <button
                onClick={() => setIsComparisonOpen(true)}
                className="btn-secondary text-xs flex items-center gap-1.5 py-1.5 px-3"
              >
                <Layers className="w-4 h-4" />
                <span>
                  {tr("auto.1a799abb")}
                  {selectedProductIds.length})
                </span>
              </button>
            )}

            <div className="flex items-center gap-1 bg-white/10 p-1 rounded-xl">
              <input
                type="number"
                value={priceAdjustmentPercent}
                onChange={(e) => setPriceAdjustmentPercent(Number(e.target.value))}
                className="w-12 px-1.5 py-1 text-xs bg-charcoal text-white border border-white/20 rounded-lg text-center font-bold"
              />
              <span className="text-[11px] font-bold text-gold">%</span>
              <button
                onClick={handleOpenBulkPriceChangeDryRun}
                disabled={isBulkProcessing}
                className="px-2.5 py-1 bg-gold text-charcoal text-xs font-bold rounded-lg hover:bg-gold/90 transition-all"
              >
                <Banknote className="w-3.5 h-3.5 inline" /> {tr("auto.df3e6966")}
              </button>
            </div>

            {hasPermission("products.delete") && (
              <button
                onClick={handleOpenBulkDeleteDryRun}
                disabled={isBulkProcessing}
                className="flex items-center justify-center gap-1.5 px-3 py-2 bg-burgundy text-white text-xs font-bold rounded-xl hover:bg-burgundy/90 transition-all disabled:opacity-50"
              >
                <Trash2 className="w-4 h-4" />
                <span>{tr("auto.a3851d93")}</span>
              </button>
            )}

            <button
              onClick={() => setSelectedProductIds([])}
              className="p-2 text-slate-400 hover:text-white rounded-xl"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Table */}
      <Table
        columns={columns}
        data={filteredProducts}
        currentPage={currentPage}
        totalPages={totalPages}
        onPageChange={(page) => setCurrentPage(page)}
        isLoading={isLoading}
        selectable={true}
        selectedIds={selectedProductIds}
        getItemId={(item) => formatTextDisplay(item.id)}
        onSelectAll={handleSelectAll}
        onSelectRow={handleSelectRow}
        emptyMessage={tr("auto.02d121f4")}
      />

      {isExcelImportModalOpen && excelImportFile && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-[#FFFBF7] dark:bg-[#27201B] rounded-[28px] border border-[#EFE5DC] dark:border-slate-800 shadow-2xl max-w-lg w-full p-6 space-y-4 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between border-b border-[#EFE5DC] dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <FileSpreadsheet className="w-6 h-6 text-emerald-600" />
                <h3 className="font-heading font-bold text-lg text-[#5A3E2B] dark:text-[#F3EDE7]">
                  {tr("auto.1e482b3d")}
                </h3>
              </div>
              <button
                onClick={() => {
                  if (!isImportingExcel) {
                    setIsExcelImportModalOpen(false);
                    setExcelImportFile(null);
                  }
                }}
                disabled={isImportingExcel}
                className="p-1 rounded-full hover:bg-[#F5EBE1] text-[#786556]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs text-[#5A3E2B] dark:text-[#F3EDE7]">
              <p className="font-bold">
                {tr("auto.9cc9428d")}{" "}
                <span className="font-mono text-emerald-700 dark:text-emerald-400 dir-ltr inline-block">
                  {excelImportFile.name}
                </span>
              </p>

              <div className="p-3.5 bg-[#F5EBE1]/60 dark:bg-slate-800/60 rounded-2xl border border-[#EFE5DC] dark:border-slate-700 space-y-2 leading-relaxed">
                <p className="font-bold text-amber-800 dark:text-amber-400">{tr("auto.04a47175")}</p>
                <ul className="list-disc list-inside space-y-1.5 text-[11px] text-[#786556] dark:text-[#B3A294]">
                  <li>
                    {tr("auto.0dfbb9ee")}{" "}
                    <code className="font-mono bg-[#FFFBF7] dark:bg-slate-900 px-1 py-0.5 rounded text-emerald-600">
                      .xlsx
                    </code>{" "}
                    {tr("auto.8ba46ffe")}
                  </li>
                  <li>{tr("auto.d3b5b3e4")}</li>
                  <li>{tr("auto.d88eb0c6")}</li>
                </ul>
              </div>

              <div className="flex items-start gap-2.5 pt-2">
                <input
                  type="checkbox"
                  id="confirmProductsExcelImport"
                  checked={isExcelImportConfirmed}
                  onChange={(e) => setIsExcelImportConfirmed(e.target.checked)}
                  disabled={isImportingExcel}
                  className="w-4 h-4 mt-0.5 text-[#5A3E2B] rounded accent-[#C9A27E] cursor-pointer"
                />
                <label
                  htmlFor="confirmProductsExcelImport"
                  className="font-bold text-[11px] text-[#5A3E2B] dark:text-[#F3EDE7] cursor-pointer leading-snug"
                >
                  {tr("auto.4f8e0cde")}
                </label>
              </div>
            </div>

            <div className="pt-4 border-t border-[#EFE5DC] dark:border-slate-800 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => {
                  setIsExcelImportModalOpen(false);
                  setExcelImportFile(null);
                }}
                disabled={isImportingExcel}
                className="btn-secondary text-xs"
              >
                {tr("auto.e776b020")}
              </button>
              <button
                type="button"
                disabled={!isExcelImportConfirmed || isImportingExcel}
                onClick={handleConfirmProductsExcelImport}
                className="btn-primary text-xs flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isImportingExcel ? (
                  <span>{tr("auto.7b55f917")}</span>
                ) : (
                  <>
                    <FileSpreadsheet className="w-4 h-4" />
                    <span>{tr("auto.bfe52adf")}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      <ProductFormModal
        key={editingProduct ? formatTextDisplay(editingProduct.id) : "new-product"}
        isOpen={isFormOpen}
        productToEdit={editingProduct}
        isLoading={isSubmitting}
        onSubmit={handleFormSubmit}
        onClose={() => {
          setIsFormOpen(false);
          setEditingProduct(null);
        }}
      />

      <ConfirmationModal
        isOpen={isDeleteModalOpen}
        title={tr("auto.a567ae34")}
        message={tr("auto.d16500fc", {
          v0: formatTextDisplay(deletingProduct?.title ?? deletingProduct?.name),
        })}
        confirmText={tr("auto.962974c5")}
        isLoading={isDeleting}
        onConfirm={handleConfirmDelete}
        onClose={() => {
          setIsDeleteModalOpen(false);
          setDeletingProduct(null);
        }}
      />

      <ProductComparisonModal
        isOpen={isComparisonOpen}
        onClose={() => setIsComparisonOpen(false)}
        products={selectedProductsForComparison}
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

export default ProductsPage;
