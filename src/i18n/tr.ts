import i18n from "./i18n";

/**
 * ترجمة نص بمفتاحه (يعمل داخل وخارج مكونات React)
 */
export const tr = (key: string, options?: Record<string, unknown>): string =>
  (options === undefined ? i18n.t(key) : i18n.t(key, options)) as string;

/** لغة الأرقام والتواريخ حسب لغة الواجهة */
export const locale = (): string => (i18n.language?.startsWith("ar") ? "ar-EG" : "en-US");
