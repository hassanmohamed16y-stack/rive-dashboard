/**
 * التحقق من صحة وأمان رابط الصورة (URL) لمنع ثغرات DOM-based XSS
 */
export function isValidImageUrl(url?: string | null): boolean {
  if (!url || !url.trim()) {
    return false;
  }

  const cleanUrl = url.trim();

  // Reject dangerous protocols
  if (/^(javascript|vbscript|file|about):/i.test(cleanUrl)) {
    return false;
  }

  // Check HTTP / HTTPS URLs
  if (/^https?:\/\//i.test(cleanUrl)) {
    return true;
  }

  // Check Data URI for valid image mime types only
  if (
    /^data:image\/(png|jpg|jpeg|gif|webp|svg\+xml|avif)(;[a-zA-Z0-9=-])*;base64,/i.test(cleanUrl) ||
    /^data:image\/(png|jpg|jpeg|gif|webp|svg\+xml|avif);/i.test(cleanUrl)
  ) {
    return true;
  }

  return false;
}

/**
 * P2b-S4-13: an address that came from the API or a customer may be placed in href/src only when it is a real
 * http(s) URL. Anything else (javascript:, data:, protocol-relative, relative) gives null and nothing is rendered.
 */
export function safeHttpUrl(url?: string | null): string | null {
  if (!url) return null;
  const clean = url.trim();
  if (!/^https?:\/\//i.test(clean)) return null;
  try {
    const parsed = new URL(clean);
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? clean : null;
  } catch {
    return null;
  }
}

/**
 * P2d-11: a link typed by an admin (banner link) may be an https/http address or an in-site path ("/shop").
 * javascript:, data:, protocol-relative ("//host") and bare words are refused.
 */
export function isSafeLinkUrl(url?: string | null): boolean {
  if (!url) return false;
  const clean = url.trim();
  if (isInternalPath(clean)) return true;
  return safeHttpUrl(clean) !== null;
}

/**
 * تحويل النصوص (العربية والإنجليزي) إلى Slug إنجليزي يطابق النمط /^[a-z0-9]+(?:-[a-z0-9]+)*$/
 */
export function slugify(text?: string | null, fallbackPrefix = "item"): string {
  if (!text || !text.trim()) {
    return `${fallbackPrefix}-${Math.random().toString(36).substring(2, 8)}`;
  }

  const arabicCharMap: Record<string, string> = {
    أ: "a",
    إ: "a",
    آ: "a",
    ء: "",
    ؤ: "o",
    ئ: "e",
    ا: "a",
    ب: "b",
    ت: "t",
    ث: "th",
    ج: "j",
    ح: "h",
    خ: "kh",
    د: "d",
    ذ: "dh",
    ر: "r",
    ز: "z",
    س: "s",
    ش: "sh",
    ص: "s",
    ض: "d",
    ط: "t",
    ظ: "z",
    ع: "a",
    غ: "gh",
    ف: "f",
    ق: "q",
    ك: "k",
    ل: "l",
    م: "m",
    ن: "n",
    ه: "h",
    و: "w",
    ي: "y",
    ى: "a",
    ة: "h",
    گ: "g",
    پ: "p",
    چ: "ch",
    ژ: "zh",
  };

  let str = text.trim().toLowerCase();

  // Map Arabic characters to English transliterated characters
  str = str
    .split("")
    .map((char) => arabicCharMap[char] ?? char)
    .join("");

  // Remove non-alphanumeric except whitespace and hyphens
  str = str.replace(/[^a-z0-9\s-]/g, "");

  // Replace whitespace and multiple hyphens with a single hyphen
  str = str.replace(/[\s_]+/g, "-").replace(/-+/g, "-");

  // Trim leading and trailing hyphens
  str = str.replace(/^-+|-+$/g, "");

  const slugRegex = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
  if (!str || !slugRegex.test(str)) {
    return `${fallbackPrefix}-${Math.random().toString(36).substring(2, 8)}`;
  }

  return str;
}

/** P3-6 / P2d-21: an in-app path. "//host" and "/\host" are protocol-relative and leave the app. */
export function isInternalPath(url: unknown): url is string {
  return typeof url === "string" && url.startsWith("/") && !url.startsWith("//") && !url.startsWith("/\\");
}
