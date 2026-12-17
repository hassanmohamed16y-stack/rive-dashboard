import { isRouteNotFound } from "./aliasFallback";
import apiClient from "./apiClient";
import { getApiErrorMessage } from "../utils/apiUtils";
import { tr } from "../i18n/tr";

export interface SystemListType {
  key: string;
  nameAr?: string;
  nameEn?: string;
  descriptionAr?: string;
  descriptionEn?: string;
  name?: string;
  description?: string;
  [key: string]: unknown;
}

export interface SystemListItem {
  id: string | number;
  listTypeKey?: string;
  key?: string;
  labelAr?: string;
  labelEn?: string;
  sortOrder?: number;
  isActive?: boolean;
  createdAt?: string;
  updatedAt?: string;
  [key: string]: unknown;
}

export interface CreateSystemListItemInput {
  key: string;
  labelAr: string;
  labelEn?: string;
  sortOrder?: number | string;
}

export interface UpdateSystemListItemInput {
  key?: string;
  labelAr?: string;
  labelEn?: string;
  sortOrder?: number | string;
  isActive?: boolean;
}

/**
 * جلب جميع أنواع القوائم المتاحة في النظام
 * GET /api/v1/system-lists/types
 */
export async function getSystemListTypes(): Promise<SystemListType[]> {
  try {
    const response = await apiClient.get("/api/v1/system-lists/types");
    return response.data?.data || response.data || [];
  } catch {
    try {
      const responseFallback = await apiClient.get("/system-lists/types");
      return responseFallback.data?.data || responseFallback.data || [];
    } catch (error) {
      throw new Error(getApiErrorMessage(error, tr("auto.d4b957ce")), { cause: error });
    }
  }
}

/**
 * جلب عناصر قائمة معينة حسب مفتاح النوع
 * GET /api/v1/system-lists/:listKey/items?includeInactive=true
 */
export async function getSystemListItems(listKey: string, includeInactive = true): Promise<SystemListItem[]> {
  try {
    const params = { includeInactive };
    const response = await apiClient.get(`/api/v1/system-lists/${encodeURIComponent(listKey)}/items`, { params });
    return response.data?.data || response.data || [];
  } catch {
    try {
      const params = { includeInactive };
      const responseFallback = await apiClient.get(`/system-lists/${encodeURIComponent(listKey)}/items`, { params });
      return responseFallback.data?.data || responseFallback.data || [];
    } catch (error) {
      throw new Error(getApiErrorMessage(error, tr("auto.ffd8515b")), { cause: error });
    }
  }
}

/**
 * إضافة عنصر جديد إلى قائمة معينة
 * POST /api/v1/system-lists/:listKey/items
 * body: { key, labelAr, labelEn?, sortOrder? }
 */
export async function createSystemListItem(listKey: string, input: CreateSystemListItemInput): Promise<SystemListItem> {
  const payload: Record<string, unknown> = {
    key: input.key ? input.key.trim() : "",
    labelAr: input.labelAr ? input.labelAr.trim() : "",
  };

  if (input.labelEn !== undefined && input.labelEn !== null && input.labelEn.trim() !== "") {
    payload.labelEn = input.labelEn.trim();
  }

  if (input.sortOrder !== undefined && input.sortOrder !== null && input.sortOrder !== "") {
    const parsedSortOrder = Number(input.sortOrder);
    if (!isNaN(parsedSortOrder) && parsedSortOrder >= 0) {
      payload.sortOrder = parsedSortOrder;
    }
  }

  try {
    const response = await apiClient.post(`/api/v1/system-lists/${encodeURIComponent(listKey)}/items`, payload);
    return response.data?.data || response.data;
  } catch (firstError) {
    if (!isRouteNotFound(firstError))
      throw new Error(getApiErrorMessage(firstError, tr("auto.619a3c3a")), { cause: firstError });
    try {
      const responseFallback = await apiClient.post(`/system-lists/${encodeURIComponent(listKey)}/items`, payload);
      return responseFallback.data?.data || responseFallback.data;
    } catch (error) {
      throw new Error(getApiErrorMessage(error, tr("auto.619a3c3a")), { cause: error });
    }
  }
}

/**
 * تعديل عنصر قائمة حسب معرّفه
 * PATCH /api/v1/system-lists/items/:id
 * body: { key?, labelAr?, labelEn?, sortOrder?, isActive? }
 */
export async function updateSystemListItem(
  id: string | number,
  input: UpdateSystemListItemInput,
): Promise<SystemListItem> {
  const payload: Record<string, unknown> = {};

  if (input.key !== undefined && input.key !== null && input.key.trim() !== "") {
    payload.key = input.key.trim();
  }

  if (input.labelAr !== undefined && input.labelAr !== null && input.labelAr.trim() !== "") {
    payload.labelAr = input.labelAr.trim();
  }

  if (input.labelEn !== undefined && input.labelEn !== null) {
    const trimmed = input.labelEn.trim();
    if (trimmed !== "") {
      payload.labelEn = trimmed;
    }
  }

  if (input.sortOrder !== undefined && input.sortOrder !== null && input.sortOrder !== "") {
    const parsedSortOrder = Number(input.sortOrder);
    if (!isNaN(parsedSortOrder) && parsedSortOrder >= 0) {
      payload.sortOrder = parsedSortOrder;
    }
  }

  if (input.isActive !== undefined && input.isActive !== null) {
    payload.isActive = Boolean(input.isActive);
  }

  try {
    const response = await apiClient.patch(`/api/v1/system-lists/items/${encodeURIComponent(id)}`, payload);
    return response.data?.data || response.data;
  } catch (firstError) {
    if (!isRouteNotFound(firstError))
      throw new Error(getApiErrorMessage(firstError, tr("auto.04631c84")), { cause: firstError });
    try {
      const responseFallback = await apiClient.patch(`/system-lists/items/${encodeURIComponent(id)}`, payload);
      return responseFallback.data?.data || responseFallback.data;
    } catch (error) {
      throw new Error(getApiErrorMessage(error, tr("auto.04631c84")), { cause: error });
    }
  }
}

/**
 * تعطيل عنصر قائمة حسب معرّفه
 * PATCH /api/v1/system-lists/items/:id/deactivate
 */
export async function deactivateSystemListItem(id: string | number): Promise<SystemListItem | void> {
  try {
    const response = await apiClient.patch(`/api/v1/system-lists/items/${encodeURIComponent(id)}/deactivate`);
    return response.data?.data || response.data;
  } catch (firstError) {
    if (!isRouteNotFound(firstError))
      throw new Error(getApiErrorMessage(firstError, tr("auto.2916ed13")), { cause: firstError });
    try {
      const responseFallback = await apiClient.patch(`/system-lists/items/${encodeURIComponent(id)}/deactivate`);
      return responseFallback.data?.data || responseFallback.data;
    } catch (error) {
      throw new Error(getApiErrorMessage(error, tr("auto.2916ed13")), { cause: error });
    }
  }
}

/**
 * إعادة تفعيل عنصر قائمة حسب معرّفه
 * PATCH /api/v1/system-lists/items/:id { isActive: true }
 */
export async function activateSystemListItem(id: string | number): Promise<SystemListItem> {
  return updateSystemListItem(id, { isActive: true });
}

/**
 * حذف نهائي لعنصر قائمة حسب معرّفه
 * DELETE /api/v1/system-lists/items/:id
 */
export async function deleteSystemListItem(id: string | number): Promise<void> {
  try {
    await apiClient.delete(`/api/v1/system-lists/items/${encodeURIComponent(id)}`);
  } catch (error) {
    throw new Error(getApiErrorMessage(error, tr("auto.2916ed13")), { cause: error });
  }
}

export default {
  getSystemListTypes,
  getSystemListItems,
  createSystemListItem,
  updateSystemListItem,
  deactivateSystemListItem,
  activateSystemListItem,
  deleteSystemListItem,
};
