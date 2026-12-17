import React, { useState, useEffect, useCallback } from "react";
import {
  X,
  Upload,
  Loader2,
  Banknote,
  Package,
  Tag,
  FileText,
  Image as ImageIcon,
  Calendar,
  History,
  Plus,
  Trash2,
  Layers,
  CheckCircle2,
  AlertTriangle,
  Star,
  Edit2,
  Link as LinkIcon,
  AlertCircle,
} from "lucide-react";
import {
  getProductById,
  getProductPriceHistory,
  getProductCost,
  setProductCost,
  attachProductImage,
  updateProductImage,
  deleteProductImage,
  createProductVariant,
  updateProductVariant,
  deleteProductVariant,
  type Product,
  type ProductInput,
  type ProductVariant,
  type ProductImage,
  type PriceHistoryItem,
} from "../api/productsApi";
import { getCategories } from "../api/categoriesApi";
import { uploadImage, isAllowedImageFile, isGifFile } from "../api/uploadApi";
import { isValidImageUrl, slugify } from "../utils/urlUtils";
import { formatCategoryDisplay, formatTextDisplay, formatPriceDisplay, formatImageDisplay } from "../utils/userUtils";
import { useRole } from "../context/RoleContext";
import { useToast } from "./Toast";
import { getApiErrorMessage } from "../utils/apiUtils";
import { tr, locale } from "../i18n/tr";

import DateInput from "./DateInput";
import { logSafe } from "../utils/logSafe";
const DEFAULT_CATEGORIES = [
  {
    key: "uncategorized",
    get labelAr() {
      return tr("auto.17859487");
    },
  },
  {
    key: "clothes",
    get labelAr() {
      return tr("auto.fff2282e");
    },
  },
  {
    key: "lingerie",
    get labelAr() {
      return tr("auto.693e01aa");
    },
  },
  {
    key: "shoes",
    get labelAr() {
      return tr("auto.f4072021");
    },
  },
  {
    key: "accessories",
    get labelAr() {
      return tr("auto.339b3ca7");
    },
  },
  {
    key: "perfumes",
    get labelAr() {
      return tr("auto.01243c91");
    },
  },
  {
    key: "under200",
    get labelAr() {
      return tr("auto.7a385057");
    },
  },
];

const VALID_SIZES = ["XS", "S", "M", "L", "XL", "XXL", "FREE_SIZE"];
const HEX_COLOR_REGEX = /^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/;

let localIdSequence = 0;
const generateLocalId = (prefix: string): string => {
  localIdSequence += 1;
  return `local-${prefix}-${localIdSequence}`;
};

const formatForDateTimeLocal = (dateStr?: string): string => {
  if (!dateStr) return "";
  try {
    const date = new Date(dateStr);
    if (isNaN(date.getTime())) return dateStr;
    const pad = (num: number) => String(num).padStart(2, "0");
    const year = date.getFullYear();
    const month = pad(date.getMonth() + 1);
    const day = pad(date.getDate());
    const hours = pad(date.getHours());
    const minutes = pad(date.getMinutes());
    return `${year}-${month}-${day}T${hours}:${minutes}`;
  } catch {
    return "";
  }
};

interface ProductFormModalProps {
  isOpen: boolean;
  productToEdit?: Product | null;
  isLoading?: boolean;
  onSubmit: (data: ProductInput) => Promise<void>;
  onClose: () => void;
}

export const ProductFormModal: React.FC<ProductFormModalProps> = ({
  isOpen,
  productToEdit,
  isLoading = false,
  onSubmit,
  onClose,
}) => {
  const { hasPermission } = useRole();
  const { showSuccess, showError } = useToast();

  // The server's permissions decide (full_admin has every key); SEC-A2: no "any ADMIN" shortcut.
  const canEdit = hasPermission("products.edit");
  const canViewProducts = hasPermission("products.view");

  const [isLoadingProduct, setIsLoadingProduct] = useState<boolean>(false);
  const [_fetchedProduct, setFetchedProduct] = useState<Product | null>(productToEdit || null);

  const initialName = formatTextDisplay(productToEdit?.name);
  const initialSlug = formatTextDisplay(productToEdit?.slug) || (initialName ? slugify(initialName) : "");

  const [name, setName] = useState(() => initialName);
  const [slug, setSlug] = useState(() => initialSlug);
  const [isSlugUserEdited, setIsSlugUserEdited] = useState(false);

  const [price, setPrice] = useState(() => {
    if (productToEdit?.price !== undefined) {
      return String(formatPriceDisplay(productToEdit.price));
    }
    return "";
  });

  const [compareAtPrice, setCompareAtPrice] = useState(() => {
    if (productToEdit?.compareAtPrice !== undefined) {
      return String(formatPriceDisplay(productToEdit.compareAtPrice));
    }
    if (
      productToEdit?.salePrice !== undefined &&
      productToEdit.price &&
      formatPriceDisplay(productToEdit.price) > formatPriceDisplay(productToEdit.salePrice)
    ) {
      return String(formatPriceDisplay(productToEdit.price));
    }
    return "";
  });

  const [generalStock, setGeneralStock] = useState(() => {
    const stockVal = formatPriceDisplay(productToEdit?.stock ?? productToEdit?.quantity ?? 0);
    return String(stockVal);
  });

  // State for Images and Variants
  const [imagesList, setImagesList] = useState<ProductImage[]>(productToEdit?.images || []);
  const [variantsList, setVariantsList] = useState<ProductVariant[]>(productToEdit?.variants || []);

  // System Categories
  const [categoryOptions, setCategoryOptions] = useState<{ key: string; labelAr: string }[]>(DEFAULT_CATEGORIES);
  const [categorySlug, setCategorySlug] = useState(() => {
    if (productToEdit?.categorySlug) return formatTextDisplay(productToEdit.categorySlug);
    if (productToEdit?.category) return slugify(formatCategoryDisplay(productToEdit.category), "cat");
    return "uncategorized";
  });
  const [customCategoryName, setCustomCategoryName] = useState("");
  const [isCustomCategory, setIsCustomCategory] = useState(false);

  const [description, setDescription] = useState(() => formatTextDisplay(productToEdit?.description));
  const [shortDescription, setShortDescription] = useState(() => formatTextDisplay(productToEdit?.shortDescription));
  const [status, setStatus] = useState<"DRAFT" | "ACTIVE" | "ARCHIVED">(() => productToEdit?.status || "ACTIVE");

  const initialImageUrl = formatImageDisplay(
    productToEdit?.imageUrl || productToEdit?.image || productToEdit?.images?.[0]?.url,
  );
  const [imageUrl, setImageUrl] = useState(() => initialImageUrl);
  const [videoUrl] = useState(() => formatTextDisplay(productToEdit?.videoUrl));

  const [isFeatured, setIsFeatured] = useState(() => Boolean(productToEdit?.isFeatured));
  const [isNewArrival, setIsNewArrival] = useState(() => Boolean(productToEdit?.isNewArrival));
  const [isLingerie, setIsLingerie] = useState(() => Boolean(productToEdit?.isLingerie));
  const [isOffer, setIsOffer] = useState(() => {
    if (productToEdit?.isOffer) return true;
    const comp = formatPriceDisplay(productToEdit?.compareAtPrice);
    const pr = formatPriceDisplay(productToEdit?.price);
    return comp > pr && pr > 0;
  });
  const [under200, setUnder200] = useState(() => {
    if (productToEdit?.under200 !== undefined) return Boolean(productToEdit.under200);
    const pr = formatPriceDisplay(productToEdit?.price);
    return pr > 0 && pr < 200;
  });

  const [publishedAt, setPublishedAt] = useState(() => formatForDateTimeLocal(productToEdit?.publishedAt));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isUploadingImage, setIsUploadingImage] = useState<boolean>(false);

  // Sub-modal states for Image & Variant actions
  const [editingAltImage, setEditingAltImage] = useState<ProductImage | null>(null);
  const [newAltText, setNewAltText] = useState<string>("");
  const [isSavingAlt, setIsSavingAlt] = useState<boolean>(false);

  const [deletingImage, setDeletingImage] = useState<ProductImage | null>(null);
  const [isDeletingImg, setIsDeletingImg] = useState<boolean>(false);

  const [urlAttachInput, setUrlAttachInput] = useState<{
    url: string;
    altText: string;
    isPrimary: boolean;
  }>({
    url: "",
    altText: "",
    isPrimary: false,
  });
  const [isAttachingUrl, setIsAttachingUrl] = useState<boolean>(false);

  // Variant Modal State
  const [isVariantModalOpen, setIsVariantModalOpen] = useState<boolean>(false);
  const [editingVariant, setEditingVariant] = useState<ProductVariant | null>(null);
  const [variantFormData, setVariantFormData] = useState({
    sku: "",
    size: "M",
    price: "",
    colorHex: "",
    stock: "0",
    isAvailable: true,
  });
  const [variantErrors, setVariantErrors] = useState<Record<string, string>>({});
  const [isSavingVariant, setIsSavingVariant] = useState<boolean>(false);

  const [deletingVariant, setDeletingVariant] = useState<ProductVariant | null>(null);
  const [isDeletingVar, setIsDeletingVar] = useState<boolean>(false);
  const [deleteVarErrorMessage, setDeleteVarErrorMessage] = useState<string | null>(null);

  // Price History State
  const [priceHistory, setPriceHistory] = useState<PriceHistoryItem[]>([]);
  const [isLoadingPriceHistory, setIsLoadingPriceHistory] = useState<boolean>(false);
  const [priceHistoryError, setPriceHistoryError] = useState<string | null>(null);

  const loadPriceHistory = useCallback(async (productId: string) => {
    setIsLoadingPriceHistory(true);
    setPriceHistoryError(null);
    try {
      const history = await getProductPriceHistory(productId);
      setPriceHistory(history || []);
    } catch (err: unknown) {
      const msg = getApiErrorMessage(err, tr("auto.fb864647"));
      setPriceHistoryError(msg);
    } finally {
      setIsLoadingPriceHistory(false);
    }
  }, []);

  // Refresh product data from server
  const refreshProductDetail = useCallback(async () => {
    if (!productToEdit?.id) return;
    setIsLoadingProduct(true);
    try {
      const fresh = await getProductById(productToEdit.id);
      if (fresh) {
        setFetchedProduct(fresh);
        if (Array.isArray(fresh.images)) {
          setImagesList(fresh.images);
        }
        if (Array.isArray(fresh.variants)) {
          setVariantsList(fresh.variants);
        }
      }
    } catch (err) {
      console.warn("تعذر إعادة جلب بيانات المنتج من الخادم:", logSafe(err));
    } finally {
      setIsLoadingProduct(false);
    }
  }, [productToEdit?.id]);

  useEffect(() => {
    if (isOpen && productToEdit?.id) {
      refreshProductDetail();
      if (canViewProducts) {
        loadPriceHistory(productToEdit.id);
      }
    }
  }, [isOpen, productToEdit?.id, canViewProducts, refreshProductDetail, loadPriceHistory]);

  // Purchase cost (admin only, separate endpoint so it never travels with public product data)
  const [costInput, setCostInput] = useState("");
  const [costBusy, setCostBusy] = useState(false);
  const [costMsg, setCostMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!isOpen || !productToEdit?.id) return;
    let cancelled = false;
    setCostMsg(null);
    getProductCost(productToEdit.id)
      .then((c) => {
        if (!cancelled) setCostInput(c === null ? "" : String(c));
      })
      .catch(() => {
        if (!cancelled) setCostInput("");
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, productToEdit?.id]);

  const saveCost = async () => {
    if (!productToEdit?.id) return;
    const value = Number(costInput);
    if (costInput.trim() === "" || !Number.isFinite(value) || value < 0) return;
    setCostBusy(true);
    setCostMsg(null);
    try {
      await setProductCost(productToEdit.id, value);
      setCostMsg({ ok: true, text: tr("productCost.saved") });
    } catch (err) {
      setCostMsg({ ok: false, text: err instanceof Error ? err.message : tr("productCost.failed") });
    } finally {
      setCostBusy(false);
    }
  };

  // Load categories from API on mount
  useEffect(() => {
    getCategories()
      .then((cats) => {
        if (Array.isArray(cats) && cats.length > 0) {
          const list = cats
            .filter((c) => Boolean(c))
            .map((c) => ({
              key: c.slug || slugify(c.name, "cat"),
              labelAr: c.name,
            }));
          setCategoryOptions(list);
        }
      })
      .catch((err) => {
        console.warn("تعذر جلب الأقسام من API الأقسام:", logSafe(err));
      });
  }, []);

  if (!isOpen) return null;

  const handleNameChange = (val: string) => {
    setName(val);
    if (!isSlugUserEdited) {
      setSlug(slugify(val, "product"));
    }
  };

  const handleSlugChange = (val: string) => {
    setIsSlugUserEdited(true);
    setSlug(val);
  };

  // --- IMAGE MANAGEMENT HANDLERS ---
  const handleUploadAndAttachImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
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

    setIsUploadingImage(true);
    try {
      const url = await uploadImage(file);
      if (!url) {
        throw new Error(tr("auto.4842dfd9"));
      }

      if (productToEdit?.id) {
        const isFirst = imagesList.length === 0;
        await attachProductImage(productToEdit.id, {
          url,
          isPrimary: isFirst,
        });
        showSuccess(tr("auto.12458a69"));
        await refreshProductDetail();
      } else {
        // Inline flow for new product
        const newImg: ProductImage = {
          id: generateLocalId("img"),
          url,
          isPrimary: imagesList.length === 0,
        };
        setImagesList((prev) => [...prev, newImg]);
        if (!imageUrl) setImageUrl(url);
        showSuccess(tr("auto.b985f4d0"));
      }
    } catch (err) {
      const msg = getApiErrorMessage(err, tr("auto.16754020"));
      showError(msg);
    } finally {
      setIsUploadingImage(false);
      e.target.value = "";
    }
  };

  const handleAttachUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!urlAttachInput.url.trim()) return;

    if (!isValidImageUrl(urlAttachInput.url.trim())) {
      showError(tr("auto.99955f18"));
      return;
    }

    if (urlAttachInput.url.trim().length > 2048) {
      showError(tr("auto.02a20c49"));
      return;
    }

    if (urlAttachInput.altText && urlAttachInput.altText.length > 500) {
      showError(tr("auto.5e2c30a1"));
      return;
    }

    if (productToEdit?.id) {
      setIsAttachingUrl(true);
      try {
        await attachProductImage(productToEdit.id, {
          url: urlAttachInput.url.trim(),
          altText: urlAttachInput.altText.trim() || undefined,
          isPrimary: urlAttachInput.isPrimary || imagesList.length === 0,
        });
        showSuccess(tr("auto.49a20882"));
        setUrlAttachInput({ url: "", altText: "", isPrimary: false });
        await refreshProductDetail();
      } catch (err) {
        const msg = getApiErrorMessage(err, tr("auto.46d316bb"));
        showError(msg);
      } finally {
        setIsAttachingUrl(false);
      }
    } else {
      const newImg: ProductImage = {
        id: generateLocalId("img"),
        url: urlAttachInput.url.trim(),
        altText: urlAttachInput.altText.trim() || null,
        isPrimary: urlAttachInput.isPrimary || imagesList.length === 0,
      };
      setImagesList((prev) => [...prev, newImg]);
      setUrlAttachInput({ url: "", altText: "", isPrimary: false });
      showSuccess(tr("auto.1c53a9ca"));
    }
  };

  const handleSetPrimaryImage = async (image: ProductImage) => {
    if (!productToEdit?.id || !image.id) {
      setImagesList((prev) => prev.map((i) => ({ ...i, isPrimary: i.id === image.id })));
      return;
    }

    try {
      await updateProductImage(productToEdit.id, image.id, { isPrimary: true });
      showSuccess(tr("auto.6d9707e9"));
      await refreshProductDetail();
    } catch (err) {
      const msg = getApiErrorMessage(err, tr("auto.5760ace0"));
      showError(msg);
    }
  };

  const handleSaveAltText = async () => {
    if (!editingAltImage) return;

    if (newAltText.length > 500) {
      showError(tr("auto.7e2831b7"));
      return;
    }

    if (productToEdit?.id && editingAltImage.id) {
      setIsSavingAlt(true);
      try {
        await updateProductImage(productToEdit.id, editingAltImage.id, {
          altText: newAltText.trim() || undefined,
        });
        showSuccess(tr("auto.b873f707"));
        setEditingAltImage(null);
        await refreshProductDetail();
      } catch (err) {
        const msg = getApiErrorMessage(err, tr("auto.e3fdb162"));
        showError(msg);
      } finally {
        setIsSavingAlt(false);
      }
    } else {
      setImagesList((prev) =>
        prev.map((i) => (i.id === editingAltImage.id ? { ...i, altText: newAltText.trim() } : i)),
      );
      setEditingAltImage(null);
    }
  };

  const handleDeleteImageConfirm = async () => {
    if (!deletingImage) return;

    if (productToEdit?.id && deletingImage.id) {
      setIsDeletingImg(true);
      try {
        await deleteProductImage(productToEdit.id, deletingImage.id);
        showSuccess(tr("auto.60fa2fe9"));
        setDeletingImage(null);
        await refreshProductDetail();
      } catch (err) {
        const msg = getApiErrorMessage(err, tr("auto.6b897d96"));
        showError(msg);
      } finally {
        setIsDeletingImg(false);
      }
    } else {
      setImagesList((prev) => prev.filter((i) => i.id !== deletingImage.id));
      setDeletingImage(null);
    }
  };

  // --- VARIANT MANAGEMENT HANDLERS ---
  const handleAddVariantAction = () => {
    if (productToEdit?.id) {
      handleOpenAddVariantModal();
    } else {
      const defaultSize = "M";
      const baseSlug = slugify(slug || name, "prod");
      const newLocalVar: ProductVariant = {
        id: generateLocalId("var"),
        sku: `${baseSlug}-${defaultSize.toLowerCase()}-${variantsList.length + 1}`,
        size: defaultSize,
        price: Number(price || "0"),
        colorHex: "",
        // P2d-15: no invented inventory; the owner enters the real count.
        stock: 0,
        isAvailable: true,
      };
      setVariantsList((prev) => [...prev, newLocalVar]);
    }
  };

  const handleOpenAddVariantModal = () => {
    setEditingVariant(null);
    const baseSlug = slugify(slug || name, "prod");
    setVariantFormData({
      sku: `${baseSlug}-${variantsList.length + 1}`,
      size: "M",
      price: price || "0",
      colorHex: "",
      stock: "0",
      isAvailable: true,
    });
    setVariantErrors({});
    setIsVariantModalOpen(true);
  };

  const handleOpenEditVariantModal = (v: ProductVariant) => {
    setEditingVariant(v);
    setVariantFormData({
      sku: v.sku || "",
      size: VALID_SIZES.includes(v.size || "") ? (v.size as string) : "M",
      price: String(formatPriceDisplay(v.price ?? 0)),
      colorHex: v.colorHex || v.color || "",
      stock: String(formatPriceDisplay(v.stock ?? v.quantity ?? 0)),
      isAvailable: v.isAvailable ?? true,
    });
    setVariantErrors({});
    setIsVariantModalOpen(true);
  };

  const validateVariantForm = () => {
    const errs: Record<string, string> = {};

    if (!variantFormData.sku.trim()) {
      errs.sku = tr("auto.66a755f6");
    } else if (variantFormData.sku.trim().length > 128) {
      errs.sku = tr("auto.a6b57ff0");
    }

    const numPrice = Number(variantFormData.price);
    if (variantFormData.price === "" || isNaN(numPrice) || numPrice < 0) {
      errs.price = tr("auto.0e4de1da");
    } else {
      const priceStr = String(variantFormData.price);
      if (priceStr.includes(".") && priceStr.split(".")[1].length > 2) {
        errs.price = tr("auto.ec1175a9");
      }
    }

    if (variantFormData.colorHex.trim()) {
      if (!HEX_COLOR_REGEX.test(variantFormData.colorHex.trim())) {
        errs.colorHex = tr("auto.07db784f");
      }
    }

    const numStock = Number(variantFormData.stock);
    if (variantFormData.stock === "" || isNaN(numStock) || numStock < 0 || !Number.isInteger(numStock)) {
      errs.stock = tr("auto.25253135");
    }

    setVariantErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSaveVariant = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validateVariantForm()) {
      return;
    }

    if (productToEdit?.id) {
      setIsSavingVariant(true);
      try {
        if (editingVariant?.id) {
          // Update existing variant
          // P2d-15: without the version stamp the optimistic lock would always pass, so refuse instead of inventing one.
          const expectedUpdatedAt = editingVariant.updatedAt;
          if (!expectedUpdatedAt) {
            showError(tr("productVariant.noVersion"));
            return;
          }
          const changes: {
            expectedUpdatedAt: string;
            sku?: string;
            size?: string;
            price?: number;
            colorHex?: string;
            stock?: number;
            isAvailable?: boolean;
          } = {
            expectedUpdatedAt,
          };

          if (variantFormData.sku.trim() !== editingVariant.sku) {
            changes.sku = variantFormData.sku.trim();
          }
          if (VALID_SIZES.includes(editingVariant.size || "") && variantFormData.size !== editingVariant.size) {
            changes.size = variantFormData.size;
          }
          if (Number(variantFormData.price) !== Number(editingVariant.price)) {
            changes.price = Number(variantFormData.price);
          }
          if ((variantFormData.colorHex.trim() || undefined) !== (editingVariant.colorHex || undefined)) {
            changes.colorHex = variantFormData.colorHex.trim() || undefined;
          }
          if (Number(variantFormData.stock) !== Number(editingVariant.stock ?? 0)) {
            changes.stock = Number(variantFormData.stock);
          }
          if (Boolean(variantFormData.isAvailable) !== Boolean(editingVariant.isAvailable)) {
            changes.isAvailable = variantFormData.isAvailable;
          }

          await updateProductVariant(productToEdit.id, editingVariant.id, changes);
          showSuccess(tr("auto.6070793c"));
        } else {
          // Create new variant
          await createProductVariant(productToEdit.id, {
            sku: variantFormData.sku.trim(),
            size: variantFormData.size,
            price: Number(variantFormData.price),
            colorHex: variantFormData.colorHex.trim() || undefined,
            stock: Number(variantFormData.stock),
            isAvailable: variantFormData.isAvailable,
          });
          showSuccess(tr("auto.785e5b72"));
        }

        setIsVariantModalOpen(false);
        await refreshProductDetail();
      } catch (err: unknown) {
        const msg = getApiErrorMessage(err, tr("auto.a1eba10c"));
        const errObj = err as {
          response?: { status?: number; data?: { message?: string; error?: string } };
        };

        if (errObj?.response?.status === 409) {
          const resMsg = errObj?.response?.data?.message || errObj?.response?.data?.error || "";
          if (resMsg.toLowerCase().includes("modified") || resMsg.toLowerCase().includes("updated")) {
            showError(tr("auto.3c5a3f81"));
            await refreshProductDetail();
          } else {
            showError(tr("auto.cbe4bd9c", { v0: variantFormData.sku }));
          }
        } else {
          showError(msg);
        }
      } finally {
        setIsSavingVariant(false);
      }
    } else {
      // Local addition for new product
      if (editingVariant) {
        setVariantsList((prev) =>
          prev.map((v) =>
            v.id === editingVariant.id
              ? {
                  ...v,
                  sku: variantFormData.sku.trim(),
                  size: variantFormData.size,
                  price: Number(variantFormData.price),
                  colorHex: variantFormData.colorHex.trim() || undefined,
                  stock: Number(variantFormData.stock),
                  isAvailable: variantFormData.isAvailable,
                }
              : v,
          ),
        );
      } else {
        const newLocalVar: ProductVariant = {
          id: generateLocalId("var"),
          sku: variantFormData.sku.trim(),
          size: variantFormData.size,
          price: Number(variantFormData.price),
          colorHex: variantFormData.colorHex.trim() || undefined,
          stock: Number(variantFormData.stock),
          isAvailable: variantFormData.isAvailable,
        };
        setVariantsList((prev) => [...prev, newLocalVar]);
      }
      setIsVariantModalOpen(false);
    }
  };

  const handleDeleteVariantConfirm = async () => {
    if (!deletingVariant) return;

    setDeleteVarErrorMessage(null);

    if (productToEdit?.id && deletingVariant.id) {
      setIsDeletingVar(true);
      try {
        await deleteProductVariant(productToEdit.id, deletingVariant.id);
        showSuccess(tr("auto.b6b4d52b"));
        setDeletingVariant(null);
        await refreshProductDetail();
      } catch (err: unknown) {
        const errObj = err as {
          response?: { status?: number; data?: { message?: string; error?: string } };
        };
        if (errObj?.response?.status === 409) {
          setDeleteVarErrorMessage(tr("auto.a10edeff"));
        } else {
          const msg = getApiErrorMessage(err, tr("auto.78ed9d9d"));
          showError(msg);
          setDeletingVariant(null);
        }
      } finally {
        setIsDeletingVar(false);
      }
    } else {
      setVariantsList((prev) => prev.filter((v) => v.id !== deletingVariant.id));
      setDeletingVariant(null);
    }
  };

  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {};

    if (!name.trim()) {
      newErrors.name = tr("auto.c1a403b6");
    }

    const numPrice = Number(price);
    if (!price || isNaN(numPrice) || numPrice <= 0) {
      newErrors.price = tr("auto.a87cb9ef");
    }

    if (variantsList.length === 0) {
      const numStock = Number(generalStock);
      if (generalStock === "" || isNaN(numStock) || numStock < 0) {
        newErrors.stock = tr("auto.1f63c050");
      }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validateForm()) {
      return;
    }

    const finalSlug = slugify(slug || name, "prod");

    let finalCategorySlug = categorySlug;
    let finalCategoryName = categoryOptions.find((c) => c.key === categorySlug)?.labelAr || categorySlug;

    if (isCustomCategory && customCategoryName.trim()) {
      finalCategorySlug = slugify(customCategoryName, "cat");
      finalCategoryName = customCategoryName.trim();
    }

    const numCompareAtPrice = compareAtPrice ? Number(compareAtPrice) : undefined;
    const numPrice = Number(price);

    const payload: ProductInput = {
      name: name.trim(),
      slug: finalSlug,
      price: numPrice,
      compareAtPrice: numCompareAtPrice,
      categorySlug: finalCategorySlug,
      category: finalCategoryName,
      description: description.trim(),
      shortDescription: shortDescription.trim(),
      imageUrl: imageUrl.trim(),
      image: imageUrl.trim(),
      videoUrl: videoUrl.trim() || undefined,
      isFeatured,
      isNewArrival,
      isLingerie: isLingerie || finalCategorySlug === "lingerie",
      isOffer: isOffer || Boolean(numCompareAtPrice && numCompareAtPrice > numPrice),
      under200: under200 || numPrice < 200,
      status,
      publishedAt: publishedAt ? new Date(publishedAt).toISOString() : "",
      variants: productToEdit?.id ? undefined : variantsList,
      images: productToEdit?.id ? undefined : imagesList,
      stock: variantsList.length === 0 ? Number(generalStock) : undefined,
    };

    await onSubmit(payload);
  };

  const totalVariantStock = variantsList.reduce((acc, v) => acc + (Number(v.stock) || 0), 0);
  const hasPrimaryImage = imagesList.some((img) => img.isPrimary);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div className="bg-surface dark:bg-slate-900 rounded-2xl shadow-xl max-w-4xl w-full max-h-[90vh] overflow-y-auto border border-slate-200 dark:border-slate-800 text-charcoal dark:text-slate-100">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-slate-100 dark:border-slate-800 sticky top-0 bg-surface dark:bg-slate-900 z-10">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-ivory text-charcoal flex items-center justify-center border border-slate-200">
              <Package className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-heading font-bold text-base text-charcoal dark:text-white">
                {productToEdit ? tr("auto.bc51a3a5") : tr("auto.5c3496a0")}
              </h3>
              <p className="text-xs text-warm-gray">{productToEdit ? tr("auto.6643fb06") : tr("auto.0591f2ae")}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={isLoading || isLoadingProduct}
            className="p-1 rounded-lg text-warm-gray hover:text-charcoal transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {isLoadingProduct ? (
          <div className="p-12 flex flex-col items-center justify-center gap-3">
            <Loader2 className="w-8 h-8 text-gold animate-spin" />
            <p className="text-xs text-warm-gray">{tr("auto.7beb3c9a")}</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 space-y-6 text-xs">
            {/* Basic Info */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-medium text-warm-gray mb-1">{tr("auto.545d3317")}</label>
                <div className="relative">
                  <Package className="w-4 h-4 text-warm-gray absolute right-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => handleNameChange(e.target.value)}
                    aria-label={tr("auto.545d3317")}
                    className={`w-full pr-10 pl-4 py-2.5 bg-ivory border ${
                      errors.name ? "border-burgundy" : "border-slate-200"
                    } rounded-xl text-xs focus:outline-none focus:border-gold text-charcoal`}
                  />
                </div>
                {errors.name && <p className="text-[11px] font-bold text-burgundy mt-1">{errors.name}</p>}
              </div>

              <div>
                <label className="block font-medium text-warm-gray mb-1">{tr("auto.06ada6e2")}</label>
                <input
                  type="text"
                  value={slug}
                  onChange={(e) => handleSlugChange(e.target.value)}
                  onBlur={() => setSlug(slugify(slug || name, "prod"))}
                  aria-label={tr("auto.06ada6e2")}
                  className="w-full px-3.5 py-2.5 bg-ivory border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-gold text-charcoal dir-ltr text-left font-mono"
                />
                <span className="text-[10px] text-warm-gray mt-0.5 block">{tr("auto.b9b4e22c")}</span>
              </div>
            </div>

            {/* Pricing & Category */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block font-medium text-warm-gray mb-1">{tr("auto.2328d125")}</label>
                <div className="relative">
                  <Banknote className="w-4 h-4 text-warm-gray absolute right-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={price}
                    onChange={(e) => {
                      const p = e.target.value;
                      setPrice(p);
                      const eff = p ? Number(p) : 0;
                      if (eff > 0 && eff < 200) setUnder200(true);
                    }}
                    placeholder="0.00"
                    className={`w-full pr-10 pl-4 py-2.5 bg-ivory border ${
                      errors.price ? "border-burgundy" : "border-slate-200"
                    } rounded-xl text-xs focus:outline-none focus:border-gold text-charcoal`}
                  />
                </div>
                {errors.price && <p className="text-[11px] font-bold text-burgundy mt-1">{errors.price}</p>}
              </div>

              <div>
                <label className="block font-medium text-warm-gray mb-1">{tr("auto.bcc69f3e")}</label>
                <div className="relative">
                  <Banknote className="w-4 h-4 text-warm-gray absolute right-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={compareAtPrice}
                    onChange={(e) => {
                      const cap = e.target.value;
                      setCompareAtPrice(cap);
                      if (cap && Number(cap) > Number(price)) {
                        setIsOffer(true);
                      }
                    }}
                    aria-label={tr("auto.bcc69f3e")}
                    className="w-full pr-10 pl-4 py-2.5 bg-ivory border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-gold text-charcoal"
                  />
                </div>
              </div>

              {productToEdit?.id && (
                <div>
                  <label className="block font-medium text-warm-gray mb-1">{tr("productCost.label")}</label>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={costInput}
                      onChange={(e) => setCostInput(e.target.value)}
                      aria-label={tr("productCost.label")}
                      className="w-full px-4 py-2.5 bg-ivory border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-gold text-charcoal"
                    />
                    <button
                      type="button"
                      onClick={saveCost}
                      disabled={costBusy || costInput.trim() === ""}
                      className="px-4 py-2.5 rounded-xl bg-charcoal text-white text-xs font-medium disabled:opacity-50"
                    >
                      {tr("productCost.save")}
                    </button>
                  </div>
                  <p className="mt-1 text-[11px] text-warm-gray">{tr("productCost.hint")}</p>
                  {costMsg && (
                    <p className={`mt-1 text-[11px] ${costMsg.ok ? "text-green-600" : "text-red-600"}`}>
                      {costMsg.text}
                    </p>
                  )}
                </div>
              )}

              <div>
                <label className="block font-medium text-warm-gray mb-1">{tr("auto.09ce39c2")}</label>
                <div className="relative">
                  <Tag className="w-4 h-4 text-warm-gray absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  {!isCustomCategory ? (
                    <select
                      value={categorySlug}
                      onChange={(e) => {
                        if (e.target.value === "__custom__") {
                          setIsCustomCategory(true);
                        } else {
                          setCategorySlug(e.target.value);
                        }
                      }}
                      className="w-full pr-10 pl-4 py-2.5 bg-ivory border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-gold text-charcoal appearance-none"
                    >
                      {categoryOptions.map((cat) => (
                        <option key={cat.key} value={cat.key}>
                          {cat.labelAr} ({cat.key})
                        </option>
                      ))}
                      <option value="__custom__">{tr("auto.d3c68bd9")}</option>
                    </select>
                  ) : (
                    <div className="flex gap-1">
                      <input
                        type="text"
                        value={customCategoryName}
                        onChange={(e) => setCustomCategoryName(e.target.value)}
                        placeholder={tr("auto.6cbdaadb")}
                        className="w-full pr-10 pl-4 py-2.5 bg-ivory border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-gold text-charcoal"
                      />
                      <button
                        type="button"
                        onClick={() => setIsCustomCategory(false)}
                        className="btn-secondary text-[10px] px-2"
                      >
                        {tr("auto.e776b020")}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* --- IMAGES MANAGEMENT SECTION --- */}
            <div className="p-4 bg-ivory/80 dark:bg-slate-800/60 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-700 pb-3">
                <div className="flex items-center gap-2">
                  <ImageIcon className="w-4 h-4 text-gold" />
                  <div>
                    <h4 className="font-bold text-xs text-charcoal dark:text-white">
                      {tr("auto.034af055")}
                      {imagesList.length})
                    </h4>
                    <p className="text-[11px] text-warm-gray">{tr("auto.611cbdcd")}</p>
                  </div>
                </div>

                {canEdit && (
                  <div className="flex items-center gap-2">
                    <label className="cursor-pointer btn-secondary text-xs flex items-center gap-1.5 py-1.5 px-3 bg-white dark:bg-slate-900">
                      {isUploadingImage ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-gold" />
                      ) : (
                        <Upload className="w-3.5 h-3.5" />
                      )}
                      <span>{isUploadingImage ? tr("auto.1f75aaa9") : tr("auto.f348cadc")}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleUploadAndAttachImage}
                        disabled={isUploadingImage}
                        className="hidden"
                      />
                    </label>
                  </div>
                )}
              </div>

              {/* Primary Image Hint Notice */}
              {imagesList.length > 0 && !hasPrimaryImage && (
                <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl text-xs text-amber-800 dark:text-amber-300 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-amber-600" />
                  <span>{tr("auto.28331fef")}</span>
                </div>
              )}

              {/* Images Grid */}
              {imagesList.length > 0 ? (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {imagesList.map((img) => (
                    <div
                      key={img.id || img.url}
                      className={`relative group rounded-xl border overflow-hidden bg-white dark:bg-slate-900 flex flex-col justify-between transition-all ${
                        img.isPrimary ? "border-gold ring-2 ring-gold/30" : "border-slate-200 dark:border-slate-700"
                      }`}
                    >
                      <div className="relative aspect-square w-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <img
                          src={img.url}
                          alt={img.altText || tr("auto.b6b75837")}
                          className="w-full h-full object-cover"
                        />
                        {img.isPrimary && (
                          <span className="absolute top-2 right-2 px-2 py-0.5 bg-gold text-charcoal font-bold text-[10px] rounded-full shadow flex items-center gap-1">
                            <Star className="w-3 h-3 fill-charcoal" />
                            <span>{tr("auto.6e963ed0")}</span>
                          </span>
                        )}
                      </div>

                      <div className="p-2 space-y-1 text-[11px]">
                        <p className="text-warm-gray truncate" title={img.altText || tr("auto.687410d5")}>
                          {img.altText ? tr("auto.7a144dbe", { v0: img.altText }) : tr("auto.687410d5")}
                        </p>

                        {canEdit && (
                          <div className="flex items-center justify-between gap-1 pt-1 border-t border-slate-100 dark:border-slate-800">
                            {!img.isPrimary && (
                              <button
                                type="button"
                                onClick={() => handleSetPrimaryImage(img)}
                                className="text-[10px] font-bold text-gold hover:underline flex items-center gap-0.5"
                                title={tr("auto.54e70c89")}
                              >
                                <Star className="w-3 h-3" />
                                <span>{tr("auto.6e963ed0")}</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => {
                                setEditingAltImage(img);
                                setNewAltText(img.altText || "");
                              }}
                              className="p-1 text-warm-gray hover:text-charcoal rounded hover:bg-slate-100 dark:hover:bg-slate-800"
                              title={tr("auto.8fa547a2")}
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>

                            <button
                              type="button"
                              onClick={() => setDeletingImage(img)}
                              className="p-1 text-burgundy hover:bg-burgundy/10 rounded"
                              title={tr("auto.42186a14")}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-6 bg-surface dark:bg-slate-900 rounded-xl text-center space-y-2 border border-dashed border-slate-300 dark:border-slate-700">
                  <ImageIcon className="w-8 h-8 text-warm-gray mx-auto opacity-50" />
                  <p className="text-xs text-warm-gray">{tr("auto.09dce685")}</p>
                </div>
              )}

              {/* Attach by URL Input (if canEdit) */}
              {canEdit && (
                <div className="pt-2 border-t border-slate-200 dark:border-slate-700">
                  <form onSubmit={handleAttachUrl} className="flex flex-col sm:flex-row items-center gap-2">
                    <div className="relative flex-1 w-full">
                      <LinkIcon className="w-3.5 h-3.5 text-warm-gray absolute right-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="url"
                        value={urlAttachInput.url}
                        onChange={(e) => setUrlAttachInput({ ...urlAttachInput, url: e.target.value })}
                        placeholder={tr("auto.8312225c")}
                        className="w-full pr-9 pl-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs focus:outline-none focus:border-gold text-charcoal dark:text-slate-100"
                      />
                    </div>
                    <input
                      type="text"
                      value={urlAttachInput.altText}
                      onChange={(e) => setUrlAttachInput({ ...urlAttachInput, altText: e.target.value })}
                      placeholder={tr("auto.21805605")}
                      className="w-full sm:w-40 px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs focus:outline-none focus:border-gold text-charcoal dark:text-slate-100"
                    />
                    <button
                      type="submit"
                      disabled={isAttachingUrl || !urlAttachInput.url.trim()}
                      className="btn-secondary text-xs py-1.5 px-3 shrink-0 disabled:opacity-40"
                    >
                      {isAttachingUrl ? tr("auto.bda264d5") : tr("auto.777f878c")}
                    </button>
                  </form>
                </div>
              )}
            </div>

            {/* --- VARIANTS & STOCK MANAGEMENT SECTION --- */}
            <div className="p-4 bg-ivory/80 dark:bg-slate-800/60 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-700 pb-3">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-gold" />
                  <div>
                    <h4 className="font-bold text-xs text-charcoal dark:text-white">{tr("auto.b7ab1e67")}</h4>
                    <p className="text-[11px] text-warm-gray">{tr("auto.32ee432f")}</p>
                  </div>
                </div>

                {canEdit && (
                  <button
                    type="button"
                    onClick={handleAddVariantAction}
                    className="btn-secondary text-xs flex items-center justify-center gap-1.5 py-1.5 px-3 bg-white dark:bg-slate-900"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{tr("auto.2085efa8")}</span>
                  </button>
                )}
              </div>

              {variantsList.length === 0 ? (
                <div className="p-3 bg-surface dark:bg-slate-900/80 rounded-xl border border-amber-gold/30 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="block font-bold text-charcoal dark:text-slate-200 text-xs">
                      {tr("auto.65236115")}
                    </label>
                    <span className="text-[10px] px-2 py-0.5 bg-amber-gold/15 text-amber-gold font-bold rounded-full">
                      {tr("auto.715887ed")}
                    </span>
                  </div>

                  <div className="relative">
                    <Package className="w-4 h-4 text-warm-gray absolute right-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="number"
                      min="0"
                      value={generalStock}
                      onChange={(e) => setGeneralStock(e.target.value)}
                      placeholder="0"
                      className={`w-full pr-10 pl-4 py-2 bg-ivory border ${
                        errors.stock ? "border-burgundy" : "border-slate-200"
                      } rounded-xl text-xs focus:outline-none focus:border-gold text-charcoal font-bold`}
                    />
                  </div>
                  {errors.stock && <p className="text-[11px] font-bold text-burgundy">{errors.stock}</p>}

                  <p className="text-[11px] text-warm-gray leading-relaxed flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5 text-amber-gold shrink-0" />
                    <span>{tr("auto.deee1949")}</span>
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-bold text-warm-gray px-1">
                    <span>
                      {tr("auto.eb0665ab")}
                      {variantsList.length})
                    </span>
                    <span className="text-sage">
                      {tr("auto.e44d4f41")} {totalVariantStock} {tr("auto.97e23208")}
                    </span>
                  </div>

                  <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-surface dark:bg-slate-900">
                    <table className="w-full text-right text-[11px]">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-700 bg-ivory/50 dark:bg-slate-800/50 text-warm-gray font-semibold">
                          <th className="p-2.5">{tr("auto.73f0c628")}</th>
                          <th className="p-2.5">{tr("auto.feccff18")}</th>
                          <th className="p-2.5">{tr("auto.bd59217a")}</th>
                          <th className="p-2.5">{tr("auto.452b7c62")}</th>
                          <th className="p-2.5">{tr("auto.d697a2b1")}</th>
                          <th className="p-2.5">{tr("auto.7efeed69")}</th>
                          {canEdit && <th className="p-2.5 text-center">{tr("auto.732b0b6a")}</th>}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {variantsList.map((v) => {
                          const numStock = Number(v.stock ?? v.quantity ?? 0);
                          const isLowOrZero = numStock === 0;

                          return (
                            <tr key={v.id || v.sku} className="hover:bg-ivory/40 dark:hover:bg-slate-800/40">
                              <td className="p-2.5 font-mono text-charcoal dark:text-slate-200 font-medium">{v.sku}</td>
                              <td className="p-2.5 font-bold">
                                {VALID_SIZES.includes(v.size || "") ? (
                                  <span className="px-2 py-0.5 bg-ivory text-charcoal border border-slate-200 rounded font-mono">
                                    {v.size}
                                  </span>
                                ) : (
                                  <span className="text-warm-gray font-sans">{v.size || "FREE_SIZE"}</span>
                                )}
                              </td>
                              <td className="p-2.5">
                                {v.colorHex ? (
                                  <div className="flex items-center gap-1.5">
                                    <span
                                      className="w-3.5 h-3.5 rounded-full border border-slate-300 shrink-0 inline-block"
                                      style={{ backgroundColor: v.colorHex }}
                                    />
                                    <span className="font-mono text-[10px] text-warm-gray">{v.colorHex}</span>
                                  </div>
                                ) : (
                                  <span className="text-warm-gray">-</span>
                                )}
                              </td>
                              <td className="p-2.5 font-bold text-charcoal dark:text-slate-100">
                                {formatPriceDisplay(v.price)} {tr("auto.5c54bb48")}
                              </td>
                              <td className="p-2.5">
                                {isLowOrZero ? (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-burgundy/10 text-burgundy border border-burgundy/20 flex items-center gap-1 w-fit">
                                    <AlertTriangle className="w-3 h-3" />
                                    <span>{tr("auto.c283d6c0")}</span>
                                  </span>
                                ) : (
                                  <span className="font-bold text-sage">
                                    {numStock} {tr("auto.97e23208")}
                                  </span>
                                )}
                              </td>
                              <td className="p-2.5">
                                {v.isAvailable !== false ? (
                                  <span className="px-2 py-0.5 bg-sage/10 text-sage border border-sage/20 rounded text-[10px] font-bold">
                                    {tr("auto.39338ec0")}
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 bg-slate-200 dark:bg-slate-800 text-warm-gray rounded text-[10px]">
                                    {tr("auto.e0578dbd")}
                                  </span>
                                )}
                              </td>
                              {canEdit && (
                                <td className="p-2.5 text-center">
                                  <div className="flex items-center justify-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => handleOpenEditVariantModal(v)}
                                      className="p-1 text-warm-gray hover:text-charcoal rounded hover:bg-slate-100 dark:hover:bg-slate-800"
                                      title={tr("auto.df666487")}
                                    >
                                      <Edit2 className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setDeleteVarErrorMessage(null);
                                        setDeletingVariant(v);
                                      }}
                                      className="p-1 text-burgundy hover:bg-burgundy/10 rounded"
                                      title={tr("auto.76e7b900")}
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </td>
                              )}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            {/* Placement Controls */}
            <div className="p-3.5 bg-ivory dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2">
              <p className="font-bold text-charcoal dark:text-white text-xs">{tr("auto.f94863eb")}</p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-[11px]">
                <label className="flex items-center gap-2 cursor-pointer font-medium text-charcoal dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={isFeatured}
                    onChange={(e) => setIsFeatured(e.target.checked)}
                    className="w-4 h-4 text-charcoal rounded border-slate-300 accent-charcoal"
                  />
                  <span>{tr("auto.483fc377")}</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer font-medium text-charcoal dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={isNewArrival}
                    onChange={(e) => setIsNewArrival(e.target.checked)}
                    className="w-4 h-4 text-charcoal rounded border-slate-300 accent-charcoal"
                  />
                  <span>{tr("auto.f8af4674")}</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer font-medium text-charcoal dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={isLingerie}
                    onChange={(e) => setIsLingerie(e.target.checked)}
                    className="w-4 h-4 text-charcoal rounded border-slate-300 accent-charcoal"
                  />
                  <span>{tr("auto.6ef978aa")}</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer font-medium text-charcoal dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={isOffer}
                    onChange={(e) => setIsOffer(e.target.checked)}
                    className="w-4 h-4 text-charcoal rounded border-slate-300 accent-charcoal"
                  />
                  <span>{tr("auto.e31d6336")}</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer font-medium text-charcoal dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={under200}
                    onChange={(e) => setUnder200(e.target.checked)}
                    className="w-4 h-4 text-charcoal rounded border-slate-300 accent-charcoal"
                  />
                  <span>{tr("auto.7a385057")}</span>
                </label>
              </div>
            </div>

            {/* Status & Date */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-medium text-warm-gray mb-1">{tr("auto.47bc1a86")}</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as "DRAFT" | "ACTIVE" | "ARCHIVED")}
                  className="w-full px-3.5 py-2.5 bg-ivory border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-gold text-charcoal"
                >
                  <option value="ACTIVE">{tr("auto.1269e2c3")}</option>
                  <option value="DRAFT">{tr("auto.560df0f4")}</option>
                  <option value="ARCHIVED">{tr("auto.42fc8c05")}</option>
                </select>
              </div>

              <div>
                <label className="block font-medium text-warm-gray mb-1">{tr("auto.ccd4ad56")}</label>
                <div className="relative">
                  <Calendar className="w-4 h-4 text-warm-gray absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <DateInput
                    type="datetime-local"
                    value={publishedAt}
                    onChange={(e) => setPublishedAt(e.target.value)}
                    className="w-full pr-10 pl-4 py-2.5 bg-ivory border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-gold text-charcoal"
                  />
                </div>
              </div>
            </div>

            {/* Description */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-medium text-warm-gray mb-1">{tr("auto.2a4dd9c1")}</label>
                <textarea
                  rows={2}
                  value={shortDescription}
                  onChange={(e) => setShortDescription(e.target.value)}
                  placeholder={tr("auto.398432a8")}
                  className="w-full px-3.5 py-2 bg-ivory border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-gold text-charcoal"
                />
              </div>

              <div>
                <label className="block font-medium text-warm-gray mb-1">{tr("auto.8633a4fe")}</label>
                <div className="relative">
                  <FileText className="w-4 h-4 text-warm-gray absolute right-3.5 top-3" />
                  <textarea
                    rows={2}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder={tr("auto.096f29fd")}
                    className="w-full pr-10 pl-4 py-2 bg-ivory border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-gold text-charcoal"
                  />
                </div>
              </div>
            </div>

            {/* PRICE HISTORY LOG SECTION */}
            {productToEdit && canViewProducts && (
              <div className="p-4 bg-ivory/80 dark:bg-slate-800/60 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-charcoal dark:text-white">
                    <History className="w-4 h-4 text-gold" />
                    <span className="font-bold text-xs">{tr("auto.6ed2fc78")}</span>
                  </div>
                </div>

                {isLoadingPriceHistory ? (
                  <div className="py-4 flex items-center justify-center gap-2 text-warm-gray">
                    <Loader2 className="w-4 h-4 animate-spin text-gold" />
                    <span className="text-xs">{tr("auto.034f1f6d")}</span>
                  </div>
                ) : priceHistoryError ? (
                  <div className="p-3 bg-burgundy/10 border border-burgundy/20 rounded-xl flex items-center justify-between gap-2 text-xs text-burgundy">
                    <span>{priceHistoryError}</span>
                    <button
                      type="button"
                      onClick={() => productToEdit?.id && loadPriceHistory(productToEdit.id)}
                      className="btn-secondary text-[11px] py-1 px-2.5"
                    >
                      {tr("auto.2e47b5f2")}
                    </button>
                  </div>
                ) : priceHistory.length === 0 ? (
                  <p className="text-xs text-warm-gray text-center py-3 italic">{tr("auto.9c6302e5")}</p>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-surface dark:bg-slate-900">
                    <table className="w-full text-right text-[11px]">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-700 bg-ivory/50 dark:bg-slate-800/50 text-warm-gray font-semibold">
                          <th className="p-2.5">{tr("auto.d94d702d")}</th>
                          <th className="p-2.5">{tr("auto.2da81631")}</th>
                          <th className="p-2.5">{tr("auto.55a21b90")}</th>
                          <th className="p-2.5">{tr("auto.972d0510")}</th>
                          <th className="p-2.5">{tr("auto.a2e93da9")}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-charcoal dark:text-slate-200">
                        {priceHistory.map((item) => {
                          const matchedVariant = item.productVariantId
                            ? variantsList.find((v) => v.id === item.productVariantId)
                            : null;
                          const variantLabel = matchedVariant
                            ? `${matchedVariant.sku}${matchedVariant.size ? ` (${matchedVariant.size})` : ""}`
                            : "-";

                          return (
                            <tr key={item.id} className="hover:bg-ivory/40 dark:hover:bg-slate-800/40">
                              <td className="p-2.5 font-mono text-warm-gray">
                                {item.createdAt ? new Date(item.createdAt).toLocaleString(locale()) : "-"}
                              </td>
                              <td className="p-2.5 font-medium">{variantLabel}</td>
                              <td className="p-2.5 font-bold text-burgundy">
                                {Number(item.oldPrice)} {tr("auto.5c54bb48")}
                              </td>
                              <td className="p-2.5 font-bold text-sage">
                                {Number(item.newPrice)} {tr("auto.5c54bb48")}
                              </td>
                              <td className="p-2.5 text-warm-gray">{item.reason || "-"}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
              <button type="button" onClick={onClose} disabled={isLoading} className="btn-secondary text-xs">
                {tr("auto.e776b020")}
              </button>
              {canEdit && (
                <button type="submit" disabled={isLoading} className="btn-primary text-xs flex items-center gap-2">
                  {isLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>{tr("auto.898769fc")}</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{productToEdit ? tr("auto.98b043dd") : tr("auto.e5795c77")}</span>
                    </>
                  )}
                </button>
              )}
            </div>
          </form>
        )}
      </div>

      {/* SUB-MODAL: Edit Image Alt Text */}
      {editingAltImage && (
        <div className="fixed inset-0 z-60 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-surface dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 max-w-md w-full space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-sm text-charcoal dark:text-white">{tr("auto.de3070c7")}</h4>
              <button onClick={() => setEditingAltImage(null)} className="text-warm-gray hover:text-charcoal">
                <X className="w-4 h-4" />
              </button>
            </div>

            <input
              type="text"
              value={newAltText}
              onChange={(e) => setNewAltText(e.target.value)}
              placeholder={tr("auto.85f6a482")}
              className="w-full p-2.5 bg-ivory border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-gold text-charcoal"
            />

            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditingAltImage(null)} className="btn-secondary text-xs">
                {tr("auto.e776b020")}
              </button>
              <button
                type="button"
                onClick={handleSaveAltText}
                disabled={isSavingAlt}
                className="btn-primary text-xs flex items-center gap-1.5"
              >
                {isSavingAlt && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{tr("auto.1843c89c")}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SUB-MODAL: Delete Image Confirmation */}
      {deletingImage && (
        <div className="fixed inset-0 z-60 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-surface dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 max-w-sm w-full space-y-4">
            <h4 className="font-bold text-sm text-burgundy flex items-center gap-2">
              <Trash2 className="w-4 h-4" />
              {tr("auto.be78e51c")}
            </h4>
            <p className="text-xs text-warm-gray">{tr("auto.c5703fd9")}</p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDeletingImage(null)} className="btn-secondary text-xs">
                {tr("auto.e776b020")}
              </button>
              <button
                type="button"
                onClick={handleDeleteImageConfirm}
                disabled={isDeletingImg}
                className="px-3 py-1.5 bg-burgundy text-white font-bold rounded-xl text-xs hover:bg-burgundy/90 flex items-center gap-1.5"
              >
                {isDeletingImg && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{tr("auto.42186a14")}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SUB-MODAL: Add/Edit Variant Form */}
      {isVariantModalOpen && (
        <div className="fixed inset-0 z-60 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-surface dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 max-w-md w-full space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h4 className="font-bold text-sm text-charcoal dark:text-white flex items-center gap-2">
                <Layers className="w-4 h-4 text-gold" />
                <span>{editingVariant ? tr("auto.a783ec4f") : tr("auto.9dbb8233")}</span>
              </h4>
              <button onClick={() => setIsVariantModalOpen(false)} className="text-warm-gray hover:text-charcoal">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveVariant} className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-warm-gray mb-1">{tr("auto.a92e42b3")}</label>
                <input
                  type="text"
                  required
                  value={variantFormData.sku}
                  onChange={(e) => setVariantFormData({ ...variantFormData, sku: e.target.value })}
                  aria-label={tr("auto.a92e42b3")}
                  className="w-full px-3 py-2 bg-ivory border border-slate-200 rounded-xl text-xs font-mono text-charcoal focus:outline-none focus:border-gold"
                />
                {variantErrors.sku && <p className="text-[10px] font-bold text-burgundy mt-1">{variantErrors.sku}</p>}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-warm-gray mb-1">{tr("auto.1a09d3dc")}</label>
                  <select
                    value={variantFormData.size}
                    onChange={(e) => setVariantFormData({ ...variantFormData, size: e.target.value })}
                    className="w-full px-3 py-2 bg-ivory border border-slate-200 rounded-xl text-xs font-bold text-charcoal focus:outline-none focus:border-gold"
                  >
                    {VALID_SIZES.map((sz) => (
                      <option key={sz} value={sz}>
                        {sz}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-medium text-warm-gray mb-1">{tr("auto.1f318897")}</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={variantFormData.price}
                    onChange={(e) => setVariantFormData({ ...variantFormData, price: e.target.value })}
                    placeholder="280.00"
                    className="w-full px-3 py-2 bg-ivory border border-slate-200 rounded-xl text-xs font-bold text-charcoal focus:outline-none focus:border-gold"
                  />
                  {variantErrors.price && (
                    <p className="text-[10px] font-bold text-burgundy mt-1">{variantErrors.price}</p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-warm-gray mb-1">{tr("auto.5cbe7bd0")}</label>
                  <div className="flex gap-2 items-center">
                    <input
                      type="text"
                      value={variantFormData.colorHex}
                      onChange={(e) => setVariantFormData({ ...variantFormData, colorHex: e.target.value })}
                      placeholder="#FF0000"
                      className="w-full px-3 py-2 bg-ivory border border-slate-200 rounded-xl text-xs font-mono text-charcoal focus:outline-none focus:border-gold"
                    />
                    {HEX_COLOR_REGEX.test(variantFormData.colorHex.trim()) && (
                      <span
                        className="w-6 h-6 rounded-full border border-slate-300 shrink-0 inline-block"
                        style={{ backgroundColor: variantFormData.colorHex.trim() }}
                      />
                    )}
                  </div>
                  {variantErrors.colorHex && (
                    <p className="text-[10px] font-bold text-burgundy mt-1">{variantErrors.colorHex}</p>
                  )}
                </div>

                <div>
                  <label className="block font-medium text-warm-gray mb-1">{tr("auto.ef618842")}</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={variantFormData.stock}
                    onChange={(e) => setVariantFormData({ ...variantFormData, stock: e.target.value })}
                    placeholder="0"
                    className="w-full px-3 py-2 bg-ivory border border-slate-200 rounded-xl text-xs font-bold text-charcoal focus:outline-none focus:border-gold"
                  />
                  {variantErrors.stock && (
                    <p className="text-[10px] font-bold text-burgundy mt-1">{variantErrors.stock}</p>
                  )}
                </div>
              </div>

              <label className="flex items-center gap-2 cursor-pointer font-medium text-charcoal dark:text-slate-200 pt-1">
                <input
                  type="checkbox"
                  checked={variantFormData.isAvailable}
                  onChange={(e) => setVariantFormData({ ...variantFormData, isAvailable: e.target.checked })}
                  className="w-4 h-4 text-charcoal rounded accent-charcoal"
                />
                <span>{tr("auto.046091b0")}</span>
              </label>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button type="button" onClick={() => setIsVariantModalOpen(false)} className="btn-secondary text-xs">
                  {tr("auto.e776b020")}
                </button>
                <button
                  type="submit"
                  disabled={isSavingVariant}
                  className="btn-primary text-xs flex items-center gap-1.5"
                >
                  {isSavingVariant && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{editingVariant ? tr("auto.41097c7f") : tr("auto.a4809251")}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SUB-MODAL: Delete Variant Confirmation */}
      {deletingVariant && (
        <div className="fixed inset-0 z-60 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-surface dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 max-w-sm w-full space-y-4">
            <h4 className="font-bold text-sm text-burgundy flex items-center gap-2">
              <Trash2 className="w-4 h-4" />
              {tr("auto.4fc0f18b")}
              {deletingVariant.sku})
            </h4>

            {deleteVarErrorMessage ? (
              <div className="p-3 bg-burgundy/10 border border-burgundy/20 rounded-xl space-y-2">
                <p className="text-xs text-burgundy font-bold">{deleteVarErrorMessage}</p>
              </div>
            ) : (
              <p className="text-xs text-warm-gray">{tr("auto.5d1c0fbb")}</p>
            )}

            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDeletingVariant(null)} className="btn-secondary text-xs">
                {tr("auto.e776b020")}
              </button>
              {!deleteVarErrorMessage && (
                <button
                  type="button"
                  onClick={handleDeleteVariantConfirm}
                  disabled={isDeletingVar}
                  className="px-3 py-1.5 bg-burgundy text-white font-bold rounded-xl text-xs hover:bg-burgundy/90 flex items-center gap-1.5"
                >
                  {isDeletingVar && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{tr("auto.107bd070")}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ProductFormModal;
