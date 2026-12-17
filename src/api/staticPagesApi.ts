import apiClient from "./apiClient";

export interface StaticPage {
  id: string;
  titleAr?: string;
  titleEn?: string;
  contentAr?: string;
  contentEn?: string;
  seoTitle?: string;
  seoDescription?: string;
  isPublished?: boolean;
  title?: string;
  slug?: string;
  content?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface UpdateStaticPageInput {
  titleAr?: string;
  titleEn?: string;
  contentAr?: string;
  contentEn?: string;
  seoTitle?: string;
  seoDescription?: string;
  isPublished?: boolean;
}

export interface GetStaticPagesResponse {
  pages: StaticPage[];
  isFallback?: boolean;
}

/**
 * جلب قائمة الصفحات الثابتة (GET /api/v1/static-pages)
 */
export const getStaticPages = async (): Promise<GetStaticPagesResponse> => {
  const response = await apiClient.get("/api/v1/static-pages");

  const data = response.data;
  let list: StaticPage[] = [];
  if (Array.isArray(data)) {
    list = data;
  } else if (data && typeof data === "object") {
    if (Array.isArray(data.pages)) list = data.pages;
    else if (Array.isArray(data.staticPages)) list = data.staticPages;
    else if (Array.isArray(data.data)) list = data.data;
    else if (Array.isArray(data.items)) list = data.items;
  }

  return {
    pages: list,
    isFallback: false,
  };
};

/**
 * تحديث بيانات صفحة ثابتة حسب المعرّف (PATCH /api/v1/static-pages/:id)
 * ONLY titleAr, titleEn, contentAr, contentEn, seoTitle, seoDescription, isPublished
 */
export const updateStaticPage = async (slugOrId: string, input: UpdateStaticPageInput): Promise<StaticPage> => {
  const payload: Record<string, unknown> = {};
  if (input.titleAr !== undefined) payload.titleAr = input.titleAr;
  if (input.titleEn !== undefined) payload.titleEn = input.titleEn;
  if (input.contentAr !== undefined) payload.contentAr = input.contentAr;
  if (input.contentEn !== undefined) payload.contentEn = input.contentEn;
  if (input.seoTitle !== undefined) payload.seoTitle = input.seoTitle;
  if (input.seoDescription !== undefined) payload.seoDescription = input.seoDescription;
  if (input.isPublished !== undefined) payload.isPublished = Boolean(input.isPublished);

  const response = await apiClient.patch(`/api/v1/static-pages/${encodeURIComponent(slugOrId)}`, payload);
  const result = response.data?.page || response.data?.staticPage || response.data;
  return result;
};

export default {
  getStaticPages,
  updateStaticPage,
};
