import apiClient from "./apiClient";
import { getApiErrorMessage } from "../utils/apiUtils";
import { tr } from "../i18n/tr";
import { logSafe } from "../utils/logSafe";

export interface Supplier {
  id: string;
  name: string;
  contactName?: string | null;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  notes?: string | null;
  deletedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface GetSuppliersParams {
  page?: number;
  limit?: number;
  search?: string;
}

export interface SupplierMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface GetSuppliersResponse {
  data: Supplier[];
  meta: SupplierMeta;
}

export interface CreateSupplierInput {
  name: string;
  contactName?: string;
  email?: string;
  phone?: string;
  address?: string;
  notes?: string;
}

export interface UpdateSupplierInput {
  name?: string;
  contactName?: string;
  email?: string;
  phone?: string;
  address?: string;
  notes?: string;
}

export const getSuppliersEndpoint = (): string => {
  return "/api/v1/admin/suppliers";
};

/**
 * Clean string fields: if empty after trim, return undefined to omit empty strings from body/params.
 */
const cleanOptionalString = (val?: string): string | undefined => {
  if (!val) return undefined;
  const trimmed = val.trim();
  return trimmed.length > 0 ? trimmed : undefined;
};

/**
 * جلب قائمة الموردين
 * GET /api/v1/admin/suppliers
 */
export const getSuppliers = async (params: GetSuppliersParams = {}): Promise<GetSuppliersResponse> => {
  const endpoint = getSuppliersEndpoint();
  try {
    const response = await apiClient.get(endpoint, {
      params: {
        page: params.page ?? 1,
        limit: params.limit ?? 20,
        search: cleanOptionalString(params.search),
      },
    });

    const resData = response.data;
    const list: Supplier[] = Array.isArray(resData?.data) ? resData.data : Array.isArray(resData) ? resData : [];

    const meta: SupplierMeta = {
      page: resData?.meta?.page ?? params.page ?? 1,
      limit: resData?.meta?.limit ?? params.limit ?? 20,
      total: resData?.meta?.total ?? list.length,
      totalPages: resData?.meta?.totalPages ?? (list.length > 0 ? 1 : 0),
    };

    return {
      data: list,
      meta,
    };
  } catch (err: unknown) {
    const errorMsg = getApiErrorMessage(err, tr("auto.928de60f"));
    console.error("فشل جلب الموردين:", logSafe(err));
    throw new Error(errorMsg, { cause: err });
  }
};

/**
 * إضافة مورد جديد
 * POST /api/v1/admin/suppliers
 */
export const createSupplier = async (input: CreateSupplierInput): Promise<Supplier> => {
  const endpoint = getSuppliersEndpoint();

  const name = input.name ? input.name.trim() : "";
  if (!name) {
    throw new Error(tr("auto.7d31bdfa"));
  }

  const payload: Record<string, string> = { name };

  const contactName = cleanOptionalString(input.contactName);
  if (contactName !== undefined) payload.contactName = contactName;

  const email = cleanOptionalString(input.email);
  if (email !== undefined) payload.email = email;

  const phone = cleanOptionalString(input.phone);
  if (phone !== undefined) payload.phone = phone;

  const address = cleanOptionalString(input.address);
  if (address !== undefined) payload.address = address;

  const notes = cleanOptionalString(input.notes);
  if (notes !== undefined) payload.notes = notes;

  try {
    const response = await apiClient.post(endpoint, payload);
    const created = response.data?.data || response.data;
    if (created && (created.id || created.name)) {
      return created;
    }
    throw new Error(tr("auto.9e00d4f5"));
  } catch (err: unknown) {
    const errorMsg = getApiErrorMessage(err, tr("auto.1fb7d515"));
    console.error("فشل إضافة المورد:", logSafe(err));
    throw new Error(errorMsg, { cause: err });
  }
};

/**
 * جلب تفاصيل مورد واحد
 * GET /api/v1/admin/suppliers/:id
 */
export const getSupplierById = async (id: string): Promise<Supplier> => {
  const endpoint = `${getSuppliersEndpoint()}/${encodeURIComponent(id)}`;
  try {
    const response = await apiClient.get(endpoint);
    const item = response.data?.data || response.data;
    if (item && (item.id || item.name)) {
      return item;
    }
    throw new Error(tr("auto.795c1959"));
  } catch (err: unknown) {
    const errorMsg = getApiErrorMessage(err, tr("auto.c00ef57c"));
    console.error(`فشل جلب تفاصيل المورد ${id}:`, logSafe(err));
    throw new Error(errorMsg, { cause: err });
  }
};

/**
 * تحديث مورد حالي
 * PATCH /api/v1/admin/suppliers/:id
 */
export const updateSupplier = async (id: string, input: UpdateSupplierInput): Promise<Supplier> => {
  const endpoint = `${getSuppliersEndpoint()}/${encodeURIComponent(id)}`;
  const payload: Record<string, string | null> = {};

  if (input.name !== undefined) {
    const trimmedName = input.name.trim();
    if (!trimmedName) {
      throw new Error(tr("auto.ac40dd54"));
    }
    payload.name = trimmedName;
  }

  if (input.contactName !== undefined) {
    // P2d-19: an emptied field is sent as null so the server really clears it (undefined would be omitted)
    payload.contactName = cleanOptionalString(input.contactName) ?? null;
  }

  if (input.email !== undefined) {
    // P2d-19: an emptied field is sent as null so the server really clears it (undefined would be omitted)
    payload.email = cleanOptionalString(input.email) ?? null;
  }

  if (input.phone !== undefined) {
    // P2d-19: an emptied field is sent as null so the server really clears it (undefined would be omitted)
    payload.phone = cleanOptionalString(input.phone) ?? null;
  }

  if (input.address !== undefined) {
    // P2d-19: an emptied field is sent as null so the server really clears it (undefined would be omitted)
    payload.address = cleanOptionalString(input.address) ?? null;
  }

  if (input.notes !== undefined) {
    // P2d-19: an emptied field is sent as null so the server really clears it (undefined would be omitted)
    payload.notes = cleanOptionalString(input.notes) ?? null;
  }

  try {
    const response = await apiClient.patch(endpoint, payload);
    const updated = response.data?.data || response.data;
    if (updated) {
      return updated;
    }
    throw new Error(tr("auto.2a04082a"));
  } catch (err: unknown) {
    const errorMsg = getApiErrorMessage(err, tr("auto.e2771aeb"));
    console.error(`فشل تعديل المورد ${id}:`, logSafe(err));
    throw new Error(errorMsg, { cause: err });
  }
};

/**
 * حذف مورد (Soft Delete)
 * DELETE /api/v1/admin/suppliers/:id
 */
export const deleteSupplier = async (id: string): Promise<Supplier> => {
  const endpoint = `${getSuppliersEndpoint()}/${encodeURIComponent(id)}`;
  try {
    const response = await apiClient.delete(endpoint);
    return response.data?.data || response.data;
  } catch (err: unknown) {
    const errorMsg = getApiErrorMessage(err, tr("auto.48d4ebeb"));
    console.error(`فشل حذف المورد ${id}:`, logSafe(err));
    throw new Error(errorMsg, { cause: err });
  }
};

export default {
  getSuppliers,
  createSupplier,
  getSupplierById,
  updateSupplier,
  deleteSupplier,
  getSuppliersEndpoint,
};
