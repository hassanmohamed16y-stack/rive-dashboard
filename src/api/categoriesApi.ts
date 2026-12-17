import apiClient from "./apiClient";
import { tr } from "../i18n/tr";
import { logSafe } from "../utils/logSafe";

export interface Category {
  id: string;
  name: string;
  slug: string;
  description?: string;
  isFeatured?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface CategoryInput {
  name: string;
  slug?: string;
  description?: string;
  isFeatured?: boolean;
}

/**
 * جلب قائمة الأقسام (GET /api/v1/categories)
 */
export const getCategories = async (): Promise<Category[]> => {
  try {
    const response = await apiClient.get("/api/v1/categories", {
      params: { limit: 100 },
    });
    const data = response.data;
    if (Array.isArray(data)) {
      return data;
    }
    if (data && typeof data === "object") {
      if (Array.isArray(data.categories)) return data.categories;
      if (Array.isArray(data.data)) return data.data;
      if (Array.isArray(data.items)) return data.items;
    }
    return [];
  } catch (err: unknown) {
    const errObj = err as { response?: { data?: { message?: string; error?: string } } };
    const errorMsg = errObj?.response?.data?.message || errObj?.response?.data?.error || tr("auto.a3a4fb92");
    console.error("تعذر جلب الأقسام:", logSafe(err));
    throw new Error(errorMsg, { cause: err });
  }
};

/**
 * إنشاء قسم جديد (POST /api/v1/categories)
 */
export const createCategory = async (categoryData: CategoryInput): Promise<Category> => {
  try {
    const payload: Record<string, unknown> = {
      name: categoryData.name.trim(),
    };
    if (categoryData.slug !== undefined && categoryData.slug.trim()) {
      payload.slug = categoryData.slug.trim();
    }
    if (categoryData.description !== undefined && categoryData.description.trim()) {
      payload.description = categoryData.description.trim();
    }
    if (categoryData.isFeatured !== undefined) {
      payload.isFeatured = Boolean(categoryData.isFeatured);
    }
    const response = await apiClient.post("/api/v1/categories", payload);
    return response.data?.category || response.data?.data || response.data;
  } catch (err: unknown) {
    const errObj = err as { response?: { data?: { message?: string; error?: string } } };
    const errorMsg = errObj?.response?.data?.message || errObj?.response?.data?.error || tr("auto.e4018b92");
    console.error("تعذر إنشاء القسم:", logSafe(err));
    throw new Error(errorMsg, { cause: err });
  }
};

/**
 * تحديث قسم (PATCH /api/v1/categories/:id)
 */
export const updateCategory = async (id: string, categoryData: Partial<CategoryInput>): Promise<Category> => {
  try {
    const payload: Record<string, unknown> = {};
    if (categoryData.name !== undefined && categoryData.name.trim()) payload.name = categoryData.name.trim();
    if (categoryData.slug !== undefined && categoryData.slug.trim()) payload.slug = categoryData.slug.trim();
    if (categoryData.description !== undefined) {
      payload.description = categoryData.description.trim() || undefined;
    }
    if (categoryData.isFeatured !== undefined) payload.isFeatured = Boolean(categoryData.isFeatured);

    const response = await apiClient.patch(`/api/v1/categories/${encodeURIComponent(id)}`, payload);
    return response.data?.category || response.data?.data || response.data;
  } catch (err: unknown) {
    const errObj = err as { response?: { data?: { message?: string; error?: string } } };
    const errorMsg = errObj?.response?.data?.message || errObj?.response?.data?.error || tr("auto.7e7d11c5");
    console.error(`تعذر تحديث القسم ${id}:`, logSafe(err));
    throw new Error(errorMsg, { cause: err });
  }
};

/**
 * حذف قسم (DELETE /api/v1/categories/:id)
 * لو moveToId موجود تُنقل منتجات القسم إليه قبل الحذف
 * لو force = true يتحذف القسم بكل منتجاته (إلا لو منتج عليه طلبات)
 */
export const deleteCategory = async (id: string, moveToId?: string, force = false): Promise<void> => {
  const params: Record<string, string> = {};
  if (moveToId) params.moveTo = moveToId;
  if (force) params.force = "true";
  try {
    await apiClient.delete(
      `/api/v1/categories/${encodeURIComponent(id)}`,
      Object.keys(params).length > 0 ? { params } : undefined,
    );
  } catch (err: unknown) {
    const errObj = err as { response?: { data?: { message?: string; error?: string } } };
    const errorMsg = errObj?.response?.data?.message || errObj?.response?.data?.error || tr("auto.897fc329");
    console.error(`تعذر حذف القسم ${id}:`, logSafe(err));
    throw new Error(errorMsg, { cause: err });
  }
};

export default {
  getCategories,
  createCategory,
  updateCategory,
  deleteCategory,
};
