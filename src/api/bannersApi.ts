import apiClient from "./apiClient";
import { tr } from "../i18n/tr";
import { isSafeLinkUrl } from "../utils/urlUtils";

const getErrorMessage = (err: unknown, fallback: string): string => {
  const errObj = err as {
    response?: { data?: { message?: string | string[]; error?: string | string[] } };
  };
  const raw = errObj?.response?.data?.message ?? errObj?.response?.data?.error;
  if (Array.isArray(raw)) return raw.join(", ");
  if (typeof raw === "string" && raw.trim()) return raw.trim();
  return fallback;
};

export interface HomepageBanner {
  id: string;
  titleAr?: string;
  subtitleAr?: string;
  imageUrl: string;
  videoUrl?: string | null;
  mobileVideoUrl?: string | null;
  linkUrl?: string;
  startsAt?: string;
  endsAt?: string;
  publishAt?: string;
  unpublishAt?: string;
  sortOrder?: number;
  isActive?: boolean;
  createdAt?: string;
  updatedAt?: string;
  title?: string;
}

export interface BannerInput {
  titleAr: string;
  startsAt: string;
  endsAt: string;
  subtitleAr?: string;
  imageUrl: string;
  /** "" يشيل الفيديو */
  videoUrl?: string;
  /** "" يشيل الفيديو */
  mobileVideoUrl?: string;
  linkUrl?: string;
  publishAt?: string;
  unpublishAt?: string;
  sortOrder?: number;
  isActive?: boolean;
}

export interface GetBannersResponse {
  banners: HomepageBanner[];
  isFallback?: boolean;
}

const normalizeBanner = (item: Record<string, unknown>): HomepageBanner => {
  const titleAr = (item.titleAr as string) || (item.title as string) || "";
  return {
    ...(item as unknown as HomepageBanner),
    titleAr,
    title: titleAr,
  };
};

const unwrapList = (data: unknown): HomepageBanner[] => {
  let rawItems: unknown[] = [];
  if (Array.isArray(data)) rawItems = data;
  else if (data && typeof data === "object") {
    const obj = data as Record<string, unknown>;
    if (Array.isArray(obj.items)) rawItems = obj.items;
    else if (Array.isArray(obj.banners)) rawItems = obj.banners;
    else if (Array.isArray(obj.data)) rawItems = obj.data;
  }
  return rawItems.map((item) => normalizeBanner(item as Record<string, unknown>));
};

const buildPayload = (input: Partial<BannerInput>): Record<string, unknown> => {
  const payload: Record<string, unknown> = {};
  if (input.titleAr !== undefined && input.titleAr.trim()) payload.titleAr = input.titleAr.trim();
  if (input.subtitleAr !== undefined) payload.subtitleAr = input.subtitleAr.trim() || undefined;
  if (input.imageUrl !== undefined && input.imageUrl.trim()) payload.imageUrl = input.imageUrl.trim();
  if (input.videoUrl !== undefined) payload.videoUrl = input.videoUrl.trim();
  if (input.mobileVideoUrl !== undefined) payload.mobileVideoUrl = input.mobileVideoUrl.trim();
  if (input.linkUrl !== undefined) payload.linkUrl = input.linkUrl.trim() || undefined;
  if (input.startsAt !== undefined && input.startsAt.trim()) payload.startsAt = input.startsAt.trim();
  if (input.endsAt !== undefined && input.endsAt.trim()) payload.endsAt = input.endsAt.trim();
  if (input.publishAt !== undefined) payload.publishAt = input.publishAt.trim() || undefined;
  if (input.unpublishAt !== undefined) payload.unpublishAt = input.unpublishAt.trim() || undefined;
  if (input.sortOrder !== undefined && input.sortOrder !== null && !isNaN(Number(input.sortOrder))) {
    payload.sortOrder = Math.max(0, Math.floor(Number(input.sortOrder)));
  }
  if (input.isActive !== undefined) payload.isActive = Boolean(input.isActive);
  return payload;
};

export const getAdminBanners = async (): Promise<GetBannersResponse> => {
  try {
    const response = await apiClient.get("/api/v1/banners/admin");
    return { banners: unwrapList(response.data), isFallback: false };
  } catch (err: unknown) {
    throw new Error(getErrorMessage(err, tr("auto.ae0205a1")), { cause: err });
  }
};

/** P2d-11: link/video addresses typed by an admin must be https/http or an in-site path (nothing else is stored). */
const assertSafeBannerUrls = (input: Partial<BannerInput>): void => {
  for (const v of [input.linkUrl, input.videoUrl, input.mobileVideoUrl]) {
    if (v !== undefined && v !== null && v.trim() !== "" && !isSafeLinkUrl(v)) throw new Error(tr("p39.invalidLink"));
  }
};

export const createBanner = async (input: BannerInput): Promise<HomepageBanner> => {
  assertSafeBannerUrls(input);
  try {
    const response = await apiClient.post("/api/v1/banners", buildPayload(input));
    const created = response.data?.banner || response.data?.data || response.data;
    return normalizeBanner(created);
  } catch (err: unknown) {
    throw new Error(getErrorMessage(err, tr("auto.d428e125")), { cause: err });
  }
};

export const updateBanner = async (id: string, input: Partial<BannerInput>): Promise<HomepageBanner> => {
  assertSafeBannerUrls(input);
  try {
    const response = await apiClient.patch(`/api/v1/banners/${encodeURIComponent(id)}`, buildPayload(input));
    const updated = response.data?.banner || response.data?.data || response.data;
    return normalizeBanner(updated);
  } catch (err: unknown) {
    throw new Error(getErrorMessage(err, tr("auto.08e5abef")), { cause: err });
  }
};

export const deleteBanner = async (id: string): Promise<void> => {
  try {
    await apiClient.delete(`/api/v1/banners/${encodeURIComponent(id)}`);
  } catch (err: unknown) {
    throw new Error(getErrorMessage(err, tr("auto.55f98645")), { cause: err });
  }
};

export default {
  getAdminBanners,
  createBanner,
  updateBanner,
  deleteBanner,
};
