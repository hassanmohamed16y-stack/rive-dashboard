import { tr, locale } from "../i18n/tr";
/**
 * Utility functions for safely formatting user objects/strings, category objects,
 * product attributes, and dates for display in React JSX.
 * Prevents "Minified React error #31" when backend APIs return objects for relation fields
 * (e.g. category, changedBy, updatedBy, createdBy, updatedById, image, price)
 * or dates instead of simple primitive strings/numbers.
 */

/**
 * Extracts a human-readable display string from a user reference that might be a string, number, or object.
 */
export const formatUserDisplay = (userVal: unknown, defaultText = tr("auto.302eab45")): string => {
  if (userVal === null || userVal === undefined) {
    return defaultText;
  }

  if (typeof userVal === "string") {
    const trimmed = userVal.trim();
    return trimmed.length > 0 ? trimmed : defaultText;
  }

  if (typeof userVal === "number") {
    return String(userVal);
  }

  if (typeof userVal === "object") {
    const obj = userVal as Record<string, unknown>;

    // Check direct properties
    if (typeof obj.name === "string" && obj.name.trim()) return obj.name.trim();
    if (typeof obj.fullName === "string" && obj.fullName.trim()) return obj.fullName.trim();
    if (typeof obj.adminName === "string" && obj.adminName.trim()) return obj.adminName.trim();
    if (typeof obj.displayName === "string" && obj.displayName.trim()) return obj.displayName.trim();
    if (typeof obj.firstName === "string" && obj.firstName.trim()) {
      const lastName = typeof obj.lastName === "string" ? obj.lastName.trim() : "";
      return `${obj.firstName.trim()} ${lastName}`.trim();
    }
    if (typeof obj.email === "string" && obj.email.trim()) return obj.email.trim();
    if (typeof obj.username === "string" && obj.username.trim()) return obj.username.trim();
    if (typeof obj.title === "string" && obj.title.trim()) return obj.title.trim();
    if (typeof obj.label === "string" && obj.label.trim()) return obj.label.trim();

    // Check nested user property
    if (obj.user && typeof obj.user === "object") {
      const nestedUser = obj.user as Record<string, unknown>;
      if (typeof nestedUser.name === "string" && nestedUser.name.trim()) return nestedUser.name.trim();
      if (typeof nestedUser.fullName === "string" && nestedUser.fullName.trim()) return nestedUser.fullName.trim();
      if (typeof nestedUser.email === "string" && nestedUser.email.trim()) return nestedUser.email.trim();
      if (typeof nestedUser.username === "string" && nestedUser.username.trim()) return nestedUser.username.trim();
    }

    if (typeof obj.id === "string" && obj.id.trim()) return obj.id.trim();
    if (typeof obj.id === "number") return String(obj.id);
  }

  return defaultText;
};

/**
 * Safely extracts a display category string from a category relation object or string.
 */
export const formatCategoryDisplay = (catVal: unknown, defaultText = tr("auto.17859487")): string => {
  if (catVal === null || catVal === undefined) return defaultText;
  if (typeof catVal === "string") return catVal.trim() || defaultText;
  if (typeof catVal === "number") return String(catVal);

  if (typeof catVal === "object") {
    const obj = catVal as Record<string, unknown>;
    if (typeof obj.name === "string" && obj.name.trim()) return obj.name.trim();
    if (typeof obj.label === "string" && obj.label.trim()) return obj.label.trim();
    if (typeof obj.labelAr === "string" && obj.labelAr.trim()) return obj.labelAr.trim();
    if (typeof obj.title === "string" && obj.title.trim()) return obj.title.trim();
    if (typeof obj.categoryName === "string" && obj.categoryName.trim()) return obj.categoryName.trim();
    if (typeof obj.slug === "string" && obj.slug.trim()) return obj.slug.trim();
    if (typeof obj.key === "string" && obj.key.trim()) return obj.key.trim();
    if (typeof obj.id === "string" && obj.id.trim()) return obj.id.trim();
    if (typeof obj.id === "number") return String(obj.id);
  }

  return defaultText;
};

/**
 * Safely extracts a text string from any primitive or object value (e.g. name, sku, description, id).
 */
export const formatTextDisplay = (val: unknown, defaultText = ""): string => {
  if (val === null || val === undefined) return defaultText;
  if (typeof val === "string") return val.trim() || defaultText;
  if (typeof val === "number" || typeof val === "boolean") return String(val);

  if (typeof val === "object") {
    const obj = val as Record<string, unknown>;
    if (typeof obj.name === "string" && obj.name.trim()) return obj.name.trim();
    if (typeof obj.title === "string" && obj.title.trim()) return obj.title.trim();
    if (typeof obj.label === "string" && obj.label.trim()) return obj.label.trim();
    if (typeof obj.ar === "string" && obj.ar.trim()) return obj.ar.trim();
    if (typeof obj.en === "string" && obj.en.trim()) return obj.en.trim();
    if (typeof obj.text === "string" && obj.text.trim()) return obj.text.trim();
    if (typeof obj.value === "string" && obj.value.trim()) return obj.value.trim();
    if (typeof obj.url === "string" && obj.url.trim()) return obj.url.trim();
    if (typeof obj.id === "string" && obj.id.trim()) return obj.id.trim();
    if (typeof obj.id === "number") return String(obj.id);
    if (typeof obj.code === "string" && obj.code.trim()) return obj.code.trim();
  }

  return defaultText;
};

/**
 * Safely converts price values (number, string, or money object) into a numeric price value.
 */
export const formatPriceDisplay = (priceVal: unknown, defaultPrice = 0): number => {
  if (typeof priceVal === "number" && !isNaN(priceVal)) return priceVal;
  if (typeof priceVal === "string") {
    const parsed = parseFloat(priceVal);
    return isNaN(parsed) ? defaultPrice : parsed;
  }
  if (typeof priceVal === "object" && priceVal !== null) {
    const obj = priceVal as Record<string, unknown>;
    if (typeof obj.amount === "number" && !isNaN(obj.amount)) return obj.amount;
    if (typeof obj.price === "number" && !isNaN(obj.price)) return obj.price;
    if (typeof obj.value === "number" && !isNaN(obj.value)) return obj.value;
    if (typeof obj.amount === "string") {
      const parsed = parseFloat(obj.amount);
      if (!isNaN(parsed)) return parsed;
    }
    if (typeof obj.price === "string") {
      const parsed = parseFloat(obj.price);
      if (!isNaN(parsed)) return parsed;
    }
  }
  return defaultPrice;
};

/**
 * Safely extracts image URL from a string or image relation object.
 */
export const formatImageDisplay = (imgVal: unknown): string => {
  if (!imgVal) return "";
  if (typeof imgVal === "string") return imgVal.trim();

  if (typeof imgVal === "object" && imgVal !== null) {
    const obj = imgVal as Record<string, unknown>;
    if (typeof obj.url === "string" && obj.url.trim()) return obj.url.trim();
    if (typeof obj.src === "string" && obj.src.trim()) return obj.src.trim();
    if (typeof obj.href === "string" && obj.href.trim()) return obj.href.trim();
  }

  return "";
};

/**
 * Safely formats date values (string, number, Date instance, or date object) into a localized string representation.
 */
export const formatDateDisplay = (dateVal: unknown, defaultText = "—"): string => {
  if (!dateVal) return defaultText;

  try {
    let dateObj: Date | null = null;

    if (dateVal instanceof Date) {
      dateObj = dateVal;
    } else if (typeof dateVal === "string" || typeof dateVal === "number") {
      dateObj = new Date(dateVal);
    } else if (typeof dateVal === "object" && dateVal !== null) {
      const obj = dateVal as Record<string, unknown>;
      const rawDate = obj.iso || obj.date || obj.timestamp || obj.createdAt || obj.updatedAt;
      if (typeof rawDate === "string" || typeof rawDate === "number" || rawDate instanceof Date) {
        dateObj = new Date(rawDate);
      }
    }

    if (dateObj && !isNaN(dateObj.getTime())) {
      return dateObj.toLocaleString(locale());
    }
  } catch {
    // Fallback to default
  }

  return defaultText;
};
