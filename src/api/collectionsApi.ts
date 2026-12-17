import apiClient from "./apiClient";
import { tr } from "../i18n/tr";

const COLLECTIONS_ENDPOINT = "/api/v1/admin/collections";

const getErrorMessage = (err: unknown, fallback: string): string => {
  const errObj = err as {
    response?: { data?: { message?: string | string[]; error?: string | string[] } };
  };
  const raw = errObj?.response?.data?.message ?? errObj?.response?.data?.error;
  if (Array.isArray(raw)) return raw.join(", ");
  if (typeof raw === "string" && raw.trim()) return raw.trim();
  return fallback;
};

export interface CollectionProduct {
  id: string;
  name?: string;
  price?: number;
  imageUrl?: string;
}

export interface Collection {
  id: string;
  name: string;
  slug: string;
  description?: string;
  imageUrl?: string;
  isFeatured?: boolean;
  products?: CollectionProduct[];
  createdAt?: string;
  updatedAt?: string;
}

export interface CollectionInput {
  name: string;
  slug: string;
  description?: string;
  imageUrl?: string;
  isFeatured?: boolean;
}

const unwrapList = (data: unknown): Collection[] => {
  if (Array.isArray(data)) return data;
  if (data && typeof data === "object") {
    const obj = data as Record<string, unknown>;
    if (Array.isArray(obj.items)) return obj.items as Collection[];
    if (Array.isArray(obj.data)) return obj.data as Collection[];
    if (Array.isArray(obj.collections)) return obj.collections as Collection[];
  }
  return [];
};

const buildPayload = (collectionData: Partial<CollectionInput>): Record<string, unknown> => {
  const payload: Record<string, unknown> = {};
  if (collectionData.name !== undefined && collectionData.name.trim()) payload.name = collectionData.name.trim();
  if (collectionData.slug !== undefined && collectionData.slug.trim()) payload.slug = collectionData.slug.trim();
  if (collectionData.description !== undefined) payload.description = collectionData.description.trim() || undefined;
  if (collectionData.imageUrl !== undefined) payload.imageUrl = collectionData.imageUrl.trim() || undefined;
  if (collectionData.isFeatured !== undefined) payload.isFeatured = Boolean(collectionData.isFeatured);
  return payload;
};

export const getCollections = async (): Promise<Collection[]> => {
  try {
    const response = await apiClient.get(COLLECTIONS_ENDPOINT);
    return unwrapList(response.data);
  } catch (err: unknown) {
    throw new Error(getErrorMessage(err, tr("auto.e74d71de")), { cause: err });
  }
};

export const createCollection = async (collectionData: CollectionInput): Promise<Collection> => {
  try {
    const response = await apiClient.post(COLLECTIONS_ENDPOINT, buildPayload(collectionData));
    return response.data?.collection || response.data?.data || response.data;
  } catch (err: unknown) {
    throw new Error(getErrorMessage(err, tr("auto.95915d49")), { cause: err });
  }
};

export const updateCollection = async (id: string, collectionData: Partial<CollectionInput>): Promise<Collection> => {
  try {
    const response = await apiClient.patch(
      `${COLLECTIONS_ENDPOINT}/${encodeURIComponent(id)}`,
      buildPayload(collectionData),
    );
    return response.data?.collection || response.data?.data || response.data;
  } catch (err: unknown) {
    throw new Error(getErrorMessage(err, tr("auto.be86d9ae")), { cause: err });
  }
};

export const deleteCollection = async (id: string): Promise<void> => {
  try {
    await apiClient.delete(`${COLLECTIONS_ENDPOINT}/${encodeURIComponent(id)}`);
  } catch (err: unknown) {
    throw new Error(getErrorMessage(err, tr("auto.89f40c84")), { cause: err });
  }
};

export const addProductToCollection = async (collectionId: string, productId: string): Promise<void> => {
  try {
    await apiClient.post(
      `${COLLECTIONS_ENDPOINT}/${encodeURIComponent(collectionId)}/products/${encodeURIComponent(productId)}`,
    );
  } catch (err: unknown) {
    throw new Error(getErrorMessage(err, tr("auto.7d8e2f88")), { cause: err });
  }
};

export const removeProductFromCollection = async (collectionId: string, productId: string): Promise<void> => {
  try {
    await apiClient.delete(
      `${COLLECTIONS_ENDPOINT}/${encodeURIComponent(collectionId)}/products/${encodeURIComponent(productId)}`,
    );
  } catch (err: unknown) {
    throw new Error(getErrorMessage(err, tr("auto.dea5f223")), { cause: err });
  }
};

export default {
  getCollections,
  createCollection,
  updateCollection,
  deleteCollection,
  addProductToCollection,
  removeProductFromCollection,
};
