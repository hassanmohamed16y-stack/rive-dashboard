import apiClient from "./apiClient";
import { tr } from "../i18n/tr";

const BUNDLES_ENDPOINT = "/api/v1/admin/bundles";

const getErrorMessage = (err: unknown, fallback: string): string => {
  const errObj = err as {
    response?: { data?: { message?: string | string[]; error?: string | string[] } };
  };
  const raw = errObj?.response?.data?.message ?? errObj?.response?.data?.error;
  if (Array.isArray(raw)) return raw.join(", ");
  if (typeof raw === "string" && raw.trim()) return raw.trim();
  return fallback;
};

export interface Bundle {
  id: string;
  name: string;
  title?: string;
  productIds: string[];
  bundlePrice: number;
  price?: number;
  isActive?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface BundleInput {
  name: string;
  productIds: string[];
  bundlePrice: number;
  isActive?: boolean;
}

const unwrapList = (data: unknown): Bundle[] => {
  let list: Record<string, unknown>[] = [];
  if (Array.isArray(data)) list = data as Record<string, unknown>[];
  else if (data && typeof data === "object") {
    const obj = data as Record<string, unknown>;
    if (Array.isArray(obj.items)) list = obj.items as Record<string, unknown>[];
    else if (Array.isArray(obj.data)) list = obj.data as Record<string, unknown>[];
    else if (Array.isArray(obj.bundles)) list = obj.bundles as Record<string, unknown>[];
  }

  return list.map((item) => {
    const bPrice = Number(item.bundlePrice ?? item.price ?? 0);
    const bName = String(item.name || item.title || "");
    const pIds = Array.isArray(item.productIds)
      ? (item.productIds as string[])
      : Array.isArray(item.items)
        ? (item.items as { productId?: string }[]).map((i) => i.productId).filter((id): id is string => Boolean(id))
        : [];

    return {
      id: String(item.id || ""),
      name: bName,
      title: bName,
      productIds: pIds,
      bundlePrice: bPrice,
      price: bPrice,
      isActive: item.isActive !== undefined ? Boolean(item.isActive) : true,
      createdAt: item.createdAt ? String(item.createdAt) : undefined,
      updatedAt: item.updatedAt ? String(item.updatedAt) : undefined,
    };
  });
};

const buildCreatePayload = (bundleData: BundleInput) => ({
  name: bundleData.name.trim(),
  productIds: Array.isArray(bundleData.productIds) ? bundleData.productIds : [],
  bundlePrice: Number(bundleData.bundlePrice),
  isActive: bundleData.isActive !== undefined ? Boolean(bundleData.isActive) : true,
});

const buildUpdatePayload = (bundleData: Partial<BundleInput>) => {
  const payload: Record<string, unknown> = {};
  if (bundleData.name !== undefined) payload.name = bundleData.name.trim();
  if (bundleData.productIds !== undefined)
    payload.productIds = Array.isArray(bundleData.productIds) ? bundleData.productIds : [];
  if (bundleData.bundlePrice !== undefined) payload.bundlePrice = Number(bundleData.bundlePrice);
  if (bundleData.isActive !== undefined) payload.isActive = Boolean(bundleData.isActive);
  return payload;
};

export const getBundles = async (page = 1, limit = 10): Promise<Bundle[]> => {
  try {
    const response = await apiClient.get(BUNDLES_ENDPOINT, {
      params: { page, limit: Math.min(limit, 100) },
    });
    return unwrapList(response.data);
  } catch (err: unknown) {
    throw new Error(getErrorMessage(err, tr("auto.a1bacbab")), { cause: err });
  }
};

export const createBundle = async (bundleData: BundleInput): Promise<Bundle> => {
  try {
    const response = await apiClient.post(BUNDLES_ENDPOINT, buildCreatePayload(bundleData));
    const raw = response.data?.bundle || response.data?.data || response.data;
    return unwrapList([raw])[0] || raw;
  } catch (err: unknown) {
    throw new Error(getErrorMessage(err, tr("auto.5a20125f")), { cause: err });
  }
};

export const updateBundle = async (id: string, bundleData: Partial<BundleInput>): Promise<Bundle> => {
  try {
    const response = await apiClient.patch(
      `${BUNDLES_ENDPOINT}/${encodeURIComponent(id)}`,
      buildUpdatePayload(bundleData),
    );
    const raw = response.data?.bundle || response.data?.data || response.data;
    return unwrapList([raw])[0] || raw;
  } catch (err: unknown) {
    throw new Error(getErrorMessage(err, tr("auto.f64eb83d")), { cause: err });
  }
};

export const deleteBundle = async (id: string): Promise<void> => {
  try {
    await apiClient.delete(`${BUNDLES_ENDPOINT}/${encodeURIComponent(id)}`);
  } catch (err: unknown) {
    throw new Error(getErrorMessage(err, tr("auto.bc5c898c")), { cause: err });
  }
};

export default {
  getBundles,
  createBundle,
  updateBundle,
  deleteBundle,
};
