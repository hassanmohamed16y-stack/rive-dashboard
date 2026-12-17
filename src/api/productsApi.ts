import apiClient from "./apiClient";
import { slugify } from "../utils/urlUtils";
import { tr } from "../i18n/tr";
import { logSafe } from "../utils/logSafe";

export type ProductStatus = "DRAFT" | "ACTIVE" | "ARCHIVED";
export type ProductSize = "XS" | "S" | "M" | "L" | "XL" | "XXL" | "FREE_SIZE";

const ADMIN_PRODUCTS_ENDPOINT = "/api/v1/admin/products";
const PRODUCTS_ENDPOINT = "/api/v1/products";
const PRODUCTS_EXCEL_IMPORT_ENDPOINT = "/api/v1/admin/excel/import/products";
const PRODUCTS_EXCEL_EXPORT_ENDPOINT = "/api/v1/admin/excel/export/products";
const VALID_STATUSES: ProductStatus[] = ["DRAFT", "ACTIVE", "ARCHIVED"];
const VALID_SIZES: ProductSize[] = ["XS", "S", "M", "L", "XL", "XXL", "FREE_SIZE"];

export interface ProductVariant {
  id?: string;
  productId?: string;
  sku?: string;
  name?: string;
  colorName?: string;
  colorHex?: string;
  color?: string;
  size?: ProductSize | string;
  price: number | string;
  stock?: number;
  quantity?: number;
  isAvailable?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface ProductImage {
  id?: string;
  productId?: string;
  url: string;
  altText?: string | null;
  isPrimary?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface Product {
  id: string;
  title?: string;
  name: string;
  slug?: string;
  description?: string;
  details?: string;
  price: number;
  compareAtPrice?: number;
  costPrice?: number;
  salePrice?: number;
  sku?: string;
  isFeatured?: boolean;
  status?: ProductStatus;
  sortOrder?: number;
  displayOrder?: number;
  seoTitle?: string;
  seoDescription?: string;
  categoryId?: string;
  category?: string;
  collectionIds?: string[];
  collections?: string[];
  categorySlug?: string;
  variants?: ProductVariant[];
  images?: ProductImage[];
  image?: string;
  imageUrl?: string;
  shortDescription?: string;
  videoUrl?: string;
  isNewArrival?: boolean;
  isLingerie?: boolean;
  isOffer?: boolean;
  under200?: boolean;
  publishedAt?: string;
  stock?: number;
  quantity?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface PriceHistoryItem {
  id: string;
  productId: string;
  productVariantId?: string | null;
  oldPrice: number;
  newPrice: number;
  reason?: string | null;
  createdAt?: string;
}

export interface ProductInput {
  title?: string;
  name?: string;
  slug?: string;
  description?: string;
  shortDescription?: string;
  details?: string;
  seoTitle?: string;
  seoDescription?: string;
  price: number;
  compareAtPrice?: number;
  costPrice?: number;
  sku?: string;
  isFeatured?: boolean;
  status?: ProductStatus;
  sortOrder?: number;
  displayOrder?: number;
  categoryId?: string;
  collectionIds?: string[];
  collections?: string[];
  variants?: ProductVariant[];
  images?: ProductImage[];
  stock?: number;
  quantity?: number;
  imageUrl?: string;
  image?: string;
  videoUrl?: string;
  category?: string;
  categorySlug?: string;
  isNewArrival?: boolean;
  isLingerie?: boolean;
  isOffer?: boolean;
  under200?: boolean;
  publishedAt?: string;
}

export interface ProductsMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  [key: string]: unknown;
}

export interface ProductsResponse {
  products: Product[];
  items: Product[];
  meta: ProductsMeta;
  total: number;
  page: number;
  totalPages: number;
}

export interface ProductListFilters {
  search?: string;
  categoryId?: string;
  status?: ProductStatus;
}

const cleanUndefined = <T extends Record<string, unknown>>(payload: T): Partial<T> =>
  Object.fromEntries(Object.entries(payload).filter(([, value]) => value !== undefined)) as Partial<T>;

const getErrorMessage = (err: unknown, fallback: string): string => {
  const errObj = err as { response?: { data?: { message?: string; error?: string } } };
  return errObj?.response?.data?.message || errObj?.response?.data?.error || fallback;
};

const normalizeStatus = (status?: ProductStatus): ProductStatus => {
  return status && VALID_STATUSES.includes(status as ProductStatus) ? (status as ProductStatus) : "ACTIVE";
};

const normalizeSize = (size?: string): ProductSize => {
  return size && VALID_SIZES.includes(size as ProductSize) ? (size as ProductSize) : "FREE_SIZE";
};

const normalizeProduct = (product: Product): Product => {
  const title = product.title ?? product.name ?? "";
  return {
    ...product,
    title,
    name: product.name ?? title,
    stock:
      product.stock ??
      product.variants?.reduce((sum, variant) => sum + Number(variant.stock ?? variant.quantity ?? 0), 0),
  };
};

const unwrapProduct = (data: unknown): Product => {
  const responseData = data as { product?: Product; data?: Product } | Product;
  return normalizeProduct(
    ("product" in responseData && responseData.product) ||
      ("data" in responseData && responseData.data) ||
      (responseData as Product),
  );
};

export const getProductsEndpoint = (): string => ADMIN_PRODUCTS_ENDPOINT;
export const getAdminProductsEndpoint = (): string => ADMIN_PRODUCTS_ENDPOINT;

export const buildCreateProductPayload = (productData: ProductInput) => {
  const rawName = productData.name ?? productData.title ?? "";
  const name = rawName.trim();
  const productSlug = slugify(productData.slug || name, "product");
  const sourceImages = productData.images?.length
    ? productData.images
    : productData.imageUrl || productData.image
      ? [{ url: String(productData.imageUrl || productData.image), isPrimary: true }]
      : [];
  const sourceVariants = productData.variants?.length
    ? productData.variants
    : [
        {
          sku: `${productSlug}-free`,
          size: "FREE_SIZE",
          price: Number(productData.price),
          stock: Number(productData.stock ?? productData.quantity ?? 0),
          isAvailable: true,
        },
      ];

  return cleanUndefined({
    name,
    slug: productSlug,
    price: Number(productData.price),
    description: productData.description?.trim() || undefined,
    shortDescription: (productData.shortDescription || productData.details)?.trim() || undefined,
    seoTitle: productData.seoTitle?.trim() || undefined,
    seoDescription: productData.seoDescription?.trim() || undefined,
    displayOrder:
      productData.displayOrder !== undefined
        ? Number(productData.displayOrder)
        : productData.sortOrder !== undefined
          ? Number(productData.sortOrder)
          : 0,
    compareAtPrice:
      productData.compareAtPrice !== undefined &&
      productData.compareAtPrice !== null &&
      !isNaN(Number(productData.compareAtPrice))
        ? Number(productData.compareAtPrice)
        : undefined,
    isFeatured: Boolean(productData.isFeatured),
    status: normalizeStatus(productData.status),
    categorySlug: productData.categorySlug?.trim() || "uncategorized",
    images: sourceImages.map((image) =>
      cleanUndefined({
        url: image.url.trim(),
        altText: image.altText?.trim() || undefined,
        isPrimary: Boolean(image.isPrimary),
      }),
    ),
    variants: sourceVariants.map((variant) =>
      cleanUndefined({
        sku: (
          variant.sku || `${productSlug}-${normalizeSize(variant.size as string | undefined).toLowerCase()}`
        ).trim(),
        size: normalizeSize(variant.size as string | undefined),
        price: Number(variant.price ?? productData.price),
        colorHex: variant.colorHex?.trim() || undefined,
        stock: Math.max(0, Math.floor(Number(variant.stock ?? variant.quantity ?? 0))),
        isAvailable: variant.isAvailable ?? true,
      }),
    ),
  });
};

export const buildUpdateProductPayload = (productData: ProductInput) => {
  const rawName = productData.name ?? productData.title;
  return cleanUndefined({
    name: rawName?.trim() || undefined,
    slug: productData.slug ? slugify(productData.slug, "product") : undefined,
    description: productData.description !== undefined ? productData.description.trim() || undefined : undefined,
    shortDescription:
      productData.shortDescription !== undefined
        ? productData.shortDescription.trim() || undefined
        : productData.details !== undefined
          ? productData.details.trim() || undefined
          : undefined,
    seoTitle: productData.seoTitle !== undefined ? productData.seoTitle.trim() || undefined : undefined,
    seoDescription:
      productData.seoDescription !== undefined ? productData.seoDescription.trim() || undefined : undefined,
    displayOrder:
      productData.displayOrder !== undefined
        ? Number(productData.displayOrder)
        : productData.sortOrder !== undefined
          ? Number(productData.sortOrder)
          : undefined,
    price: productData.price !== undefined ? Number(productData.price) : undefined,
    compareAtPrice:
      productData.compareAtPrice !== undefined &&
      productData.compareAtPrice !== null &&
      !isNaN(Number(productData.compareAtPrice))
        ? Number(productData.compareAtPrice)
        : undefined,
    isFeatured: productData.isFeatured !== undefined ? Boolean(productData.isFeatured) : undefined,
    status: productData.status ? normalizeStatus(productData.status) : undefined,
  });
};

export const buildBackendProductPayload = buildCreateProductPayload;

/** Largest page the backend accepts (PaginationDto: @Max(100)); a bigger limit is a 400. */
export const MAX_PAGE_SIZE = 100;

/** Pages getAllProducts reads before it stops: 50 x 100 = 5000 products. */
export const MAX_PRODUCT_PAGES = 50;

/** More products than getAllProducts will load: the picker must say so rather than show a partial list. */
export class ProductListTooLargeError extends Error {
  readonly maxProducts: number;
  constructor(maxProducts: number) {
    super(tr("products.listTooLarge", { v0: maxProducts }));
    this.name = "ProductListTooLargeError";
    this.maxProducts = maxProducts;
  }
}

/**
 * Every product, for pickers (collections, bundles). Pages through the list 100 at a time
 * instead of asking for one big page the backend rejects. It stops when the last page is read.
 * If `maxPages` pages were read and the server still reports more, it throws
 * ProductListTooLargeError: a silent cut-off would hide products in the picker.
 * A failing page rejects the whole call (no partial list).
 */
export const getAllProducts = async (
  filters?: ProductStatus | ProductListFilters,
  maxPages = MAX_PRODUCT_PAGES,
): Promise<Product[]> => {
  const all: Product[] = [];
  for (let page = 1; page <= maxPages; page += 1) {
    const res = await getProducts(page, MAX_PAGE_SIZE, filters);
    const items = res.products || res.items || [];
    all.push(...items);
    const lastPage = page >= (res.totalPages || 1) || items.length < MAX_PAGE_SIZE;
    if (lastPage) return all;
  }
  throw new ProductListTooLargeError(maxPages * MAX_PAGE_SIZE);
};

export const getProducts = async (
  page = 1,
  limit = 10,
  filters?: ProductStatus | ProductListFilters,
): Promise<ProductsResponse> => {
  const filterParams: ProductListFilters = typeof filters === "string" ? { status: filters } : (filters ?? {});

  try {
    const response = await apiClient.get(ADMIN_PRODUCTS_ENDPOINT, {
      params: cleanUndefined({
        page,
        limit,
        search: filterParams.search,
        categoryId: filterParams.categoryId,
        status: filterParams.status,
      }),
    });

    const data = response.data;
    if (typeof data === "string") {
      throw new Error("Received HTML string response instead of JSON");
    }

    const dataObj = (data && typeof data === "object" ? data : {}) as {
      items?: Product[];
      products?: Product[];
      data?: Product[];
      meta?: Partial<ProductsMeta>;
      total?: number;
      count?: number;
      page?: number;
      totalPages?: number;
    };
    const items = (
      Array.isArray(dataObj.items)
        ? dataObj.items
        : Array.isArray(dataObj.products)
          ? dataObj.products
          : Array.isArray(dataObj.data)
            ? dataObj.data
            : Array.isArray(data)
              ? (data as Product[])
              : []
    ).map(normalizeProduct);

    const total = Number(dataObj.meta?.total ?? dataObj.total ?? dataObj.count ?? items.length);
    const totalPages = Number(dataObj.meta?.totalPages ?? dataObj.totalPages ?? (Math.ceil(total / limit) || 1));
    const meta: ProductsMeta = {
      page: Number(dataObj.meta?.page ?? dataObj.page ?? page),
      limit: Number(dataObj.meta?.limit ?? limit),
      total,
      totalPages,
      ...dataObj.meta,
    };

    return {
      products: items,
      items,
      meta,
      total: meta.total,
      page: meta.page,
      totalPages: meta.totalPages,
    };
  } catch (err: unknown) {
    console.error("تعذر جلب المنتجات من السيرفر:", logSafe(err));
    throw new Error(getErrorMessage(err, tr("auto.4183ac83")), { cause: err });
  }
};

export const getProductById = async (id: string): Promise<Product> => {
  try {
    const response = await apiClient.get(`${ADMIN_PRODUCTS_ENDPOINT}/${encodeURIComponent(id)}`);
    return unwrapProduct(response.data);
  } catch (err: unknown) {
    throw new Error(getErrorMessage(err, tr("auto.ad8bf13a")), { cause: err });
  }
};

export const getProductPriceHistory = async (productId: string): Promise<PriceHistoryItem[]> => {
  try {
    const response = await apiClient.get(`${ADMIN_PRODUCTS_ENDPOINT}/${encodeURIComponent(productId)}/price-history`);
    const data = response.data;
    if (Array.isArray(data)) return data;
    if (data && typeof data === "object") {
      const obj = data as {
        priceHistory?: PriceHistoryItem[];
        history?: PriceHistoryItem[];
        data?: PriceHistoryItem[];
        items?: PriceHistoryItem[];
      };
      return obj.priceHistory || obj.history || obj.data || obj.items || [];
    }
    return [];
  } catch (err: unknown) {
    console.error(`تعذر جلب سجل الأسعار للمنتج ${productId}:`, logSafe(err));
    throw new Error(getErrorMessage(err, tr("auto.a3d719c0")), { cause: err });
  }
};

export const getProductCost = async (productId: string): Promise<number | null> => {
  const response = await apiClient.get(`${ADMIN_PRODUCTS_ENDPOINT}/${encodeURIComponent(productId)}/cost`);
  const cost = (response.data as { costPrice?: number | null })?.costPrice;
  return typeof cost === "number" ? cost : null;
};

export const setProductCost = async (productId: string, costPrice: number): Promise<number> => {
  try {
    const response = await apiClient.put(`${ADMIN_PRODUCTS_ENDPOINT}/${encodeURIComponent(productId)}/cost`, {
      costPrice,
    });
    return Number((response.data as { costPrice?: number })?.costPrice ?? costPrice);
  } catch (err: unknown) {
    throw new Error(getErrorMessage(err, tr("productCost.failed")), { cause: err });
  }
};

export const createProduct = async (productData: ProductInput): Promise<Product> => {
  try {
    const response = await apiClient.post(PRODUCTS_ENDPOINT, buildCreateProductPayload(productData));
    return unwrapProduct(response.data);
  } catch (err: unknown) {
    console.error("تعذر إضافة المنتج عبر السيرفر:", logSafe(err));
    throw new Error(getErrorMessage(err, tr("auto.07acb860")), { cause: err });
  }
};

export const updateProduct = async (id: string, productData: ProductInput): Promise<Product> => {
  try {
    const response = await apiClient.patch(
      `${PRODUCTS_ENDPOINT}/${encodeURIComponent(id)}`,
      buildUpdateProductPayload(productData),
    );
    return unwrapProduct(response.data);
  } catch (err: unknown) {
    console.error(`تعذر تحديث المنتج ${id} عبر السيرفر:`, logSafe(err));
    throw new Error(getErrorMessage(err, tr("auto.6d8d37b1")), { cause: err });
  }
};

export const attachProductImage = async (
  productId: string,
  image: { url: string; altText?: string; isPrimary?: boolean },
): Promise<ProductImage> => {
  const response = await apiClient.post(
    `${ADMIN_PRODUCTS_ENDPOINT}/${encodeURIComponent(productId)}/images`,
    cleanUndefined({
      url: image.url.trim(),
      altText: image.altText?.trim() || undefined,
      isPrimary: image.isPrimary ?? false,
    }),
  );
  return response.data?.image || response.data?.data || response.data;
};

export const updateProductImage = async (
  productId: string,
  imageId: string,
  image: { altText?: string; isPrimary?: boolean },
): Promise<ProductImage> => {
  const response = await apiClient.patch(
    `${ADMIN_PRODUCTS_ENDPOINT}/${encodeURIComponent(productId)}/images/${encodeURIComponent(imageId)}`,
    cleanUndefined({
      altText: image.altText?.trim() || undefined,
      isPrimary: image.isPrimary,
    }),
  );
  return response.data?.image || response.data?.data || response.data;
};

export const deleteProductImage = async (productId: string, imageId: string): Promise<{ success: boolean }> => {
  const response = await apiClient.delete(
    `${ADMIN_PRODUCTS_ENDPOINT}/${encodeURIComponent(productId)}/images/${encodeURIComponent(imageId)}`,
  );
  return response.data || { success: true };
};

export const createProductVariant = async (
  productId: string,
  variant: {
    sku?: string;
    name?: string;
    colorName?: string;
    colorHex?: string;
    size: ProductSize | string;
    price: number;
    stock?: number;
    isAvailable?: boolean;
  },
): Promise<ProductVariant> => {
  const response = await apiClient.post(
    `${ADMIN_PRODUCTS_ENDPOINT}/${encodeURIComponent(productId)}/variants`,
    cleanUndefined({
      sku: variant.sku?.trim() || undefined,
      size: normalizeSize(variant.size),
      price: Number(variant.price),
      colorHex: variant.colorHex?.trim() || undefined,
      stock: Math.max(0, Math.floor(Number(variant.stock ?? 0))),
      isAvailable: variant.isAvailable ?? true,
    }),
  );
  return response.data?.variant || response.data?.data || response.data;
};

export const updateProductVariant = async (
  productId: string,
  variantId: string,
  variant: {
    expectedUpdatedAt: string;
    sku?: string;
    name?: string;
    colorName?: string;
    colorHex?: string;
    size?: ProductSize | string;
    price?: number;
    stock?: number;
    isAvailable?: boolean;
  },
): Promise<ProductVariant> => {
  const response = await apiClient.patch(
    `${ADMIN_PRODUCTS_ENDPOINT}/${encodeURIComponent(productId)}/variants/${encodeURIComponent(variantId)}`,
    cleanUndefined({
      expectedUpdatedAt: variant.expectedUpdatedAt,
      sku: variant.sku?.trim() || undefined,
      size: variant.size ? normalizeSize(variant.size) : undefined,
      price: variant.price !== undefined ? Number(variant.price) : undefined,
      colorHex: variant.colorHex?.trim() || undefined,
      stock: variant.stock !== undefined ? Math.max(0, Math.floor(Number(variant.stock))) : undefined,
      isAvailable: variant.isAvailable,
    }),
  );
  return response.data?.variant || response.data?.data || response.data;
};

export const deleteProductVariant = async (productId: string, variantId: string): Promise<{ success: boolean }> => {
  const response = await apiClient.delete(
    `${ADMIN_PRODUCTS_ENDPOINT}/${encodeURIComponent(productId)}/variants/${encodeURIComponent(variantId)}`,
  );
  return response.data || { success: true };
};

export const deleteProduct = async (id: string): Promise<void> => {
  try {
    await apiClient.delete(`${PRODUCTS_ENDPOINT}/${encodeURIComponent(id)}`);
  } catch (err: unknown) {
    console.error(`تعذر حذف المنتج ${id} عبر السيرفر:`, logSafe(err));
    throw new Error(getErrorMessage(err, tr("auto.6b6172bf")), { cause: err });
  }
};

export const importProductsExcel = async (
  file: File,
): Promise<{ count?: number; importedCount?: number; rowsImported?: number; message?: string }> => {
  const formData = new FormData();
  formData.append("file", file);
  const response = await apiClient.post(PRODUCTS_EXCEL_IMPORT_ENDPOINT, formData, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return response.data;
};

export const exportProductsExcel = async (): Promise<Blob> => {
  const response = await apiClient.get(PRODUCTS_EXCEL_EXPORT_ENDPOINT, { responseType: "blob" });
  return response.data;
};

export const reorderProducts = async (productIds: string[]): Promise<{ success?: boolean; message?: string }> => {
  const response = await apiClient.patch(`${ADMIN_PRODUCTS_ENDPOINT}/reorder`, { productIds });
  return response.data;
};

export default {
  getProducts,
  getProductById,
  getProductPriceHistory,
  createProduct,
  updateProduct,
  attachProductImage,
  updateProductImage,
  deleteProductImage,
  createProductVariant,
  updateProductVariant,
  deleteProductVariant,
  deleteProduct,
  getProductsEndpoint,
  getAdminProductsEndpoint,
  buildCreateProductPayload,
  buildUpdateProductPayload,
  buildBackendProductPayload,
  importProductsExcel,
  exportProductsExcel,
  reorderProducts,
};

export type VariantStockRow = {
  variantId: string;
  productId: string;
  productName: string;
  productStatus: string | null;
  sku: string;
  size: string | null;
  colorHex: string | null;
  stock: number;
  price: string | number;
  isAvailable: boolean;
  updatedAt: string;
};

/** Sizes/colors by SKU (barcode) or product name, with their stock. */
export const lookupVariants = async (q: string): Promise<VariantStockRow[]> => {
  const response = await apiClient.get(`${ADMIN_PRODUCTS_ENDPOINT}/variants/lookup`, { params: { q } });
  const data = response.data?.data ?? response.data;
  return Array.isArray(data) ? data : [];
};
