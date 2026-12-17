import { tr } from "../i18n/tr";
/**
 * Utility functions for Audit Log translations and safe formatting
 */

/**
 * Translates known audit action strings into clear Arabic descriptions.
 * For unknown action keys, returns the key as-is to ensure no records are hidden.
 */
export const translateAuditAction = (action: string): string => {
  if (!action) return "";

  const translations: Record<string, string> = {
    "product.create": tr("auto.a9305d0d"),
    "product.update": tr("auto.a775511b"),
    "product.delete": tr("auto.5f74cf2f"),
    "product.reorder": tr("auto.50cf245a"),
    "order.status-transition": tr("auto.ea4bb397"),
    "coupon.create": tr("auto.34bb6ccc"),
    "coupon.update": tr("auto.fce3747a"),
    "coupon.delete": tr("auto.2c6ac2bd"),
    "role.created": tr("auto.971570ca"),
    "role.updated": tr("auto.7b533bac"),
    "role.deleted": tr("auto.46e19cb9"),
    "role.permissions-updated": tr("auto.51da80a3"),
    "auth.password-change": tr("auto.1b24f075"),
    "auth.account-locked": tr("auto.a3f02324"),
    "automation.workflow.toggle": tr("auto.8eada0dc"),
    "payment.reconciliation_mismatch": tr("auto.0b584451"),
    "user.created": tr("auto.b2d7fe3b"),
    "user.updated": tr("auto.f969c7d7"),
    "user.disabled": tr("auto.e4da1af1"),
    "static-page.update": tr("auto.e69780dd"),
    "shipping_zone.create": tr("auto.2ac926f9"),
    "shipping_zone.update": tr("auto.314aabfb"),
    "shipping_zone.delete": tr("auto.1402fc96"),
    "banner.create": tr("auto.cea20cf0"),
    "banner.update": tr("auto.a0dffee5"),
    "banner.delete": tr("auto.569fa4ec"),
    "message-template.update": tr("auto.a5401617"),
  };

  return translations[action] || action;
};

/**
 * Translates entity types to clear Arabic labels for filters and UI display.
 */
export const translateEntityType = (entityType: string): string => {
  if (!entityType) return "";

  const translations: Record<string, string> = {
    Product: tr("auto.96ef1a38"),
    ProductVariant: tr("auto.5f2f73de"),
    ProductImage: tr("auto.fc5dbab1"),
    Category: tr("auto.9a631aa9"),
    Collection: tr("auto.45b133d3"),
    Bundle: tr("auto.3e0601d3"),
    Order: tr("auto.381aafc1"),
    Payment: tr("auto.d02b7e55"),
    Coupon: tr("auto.1a5841fe"),
    BANNER: tr("auto.68502b4e"),
    StaticPage: tr("auto.cd9c8263"),
    ShippingZone: tr("auto.0cf32b52"),
    ListItem: tr("auto.69e4c6c8"),
    MessageTemplate: tr("auto.8b40bc99"),
    Review: tr("auto.6f207901"),
    User: tr("auto.7fac456c"),
    Role: tr("auto.44fe790c"),
    Permission: tr("auto.1100b31d"),
    Workflow: tr("auto.b30a18b2"),
    PendingApproval: tr("auto.5dce98a8"),
  };

  return translations[entityType] || entityType;
};

/**
 * Formats `changes` object into a human-readable text string (e.g. "price: 150 ← 120").
 * Safely handles null, undefined, primitives, arrays, and nested objects.
 * GUARANTEED to return a primitive string to prevent React child rendering error #31.
 */
export const formatChangesDisplay = (changes: unknown): string => {
  if (changes === null || changes === undefined) return "-";
  if (typeof changes !== "object") return String(changes);

  const obj = changes as Record<string, unknown>;
  const keys = Object.keys(obj);
  if (keys.length === 0) return "-";

  // Direct { old, new } top level object
  if ("old" in obj && "new" in obj && keys.length === 2) {
    const oldVal =
      obj.old !== undefined && obj.old !== null
        ? typeof obj.old === "object"
          ? JSON.stringify(obj.old)
          : String(obj.old)
        : tr("auto.87e8e1d5");
    const newVal =
      obj.new !== undefined && obj.new !== null
        ? typeof obj.new === "object"
          ? JSON.stringify(obj.new)
          : String(obj.new)
        : tr("auto.87e8e1d5");
    return `${oldVal} ← ${newVal}`;
  }

  const parts: string[] = [];
  for (const key of keys) {
    const val = obj[key];
    if (
      val &&
      typeof val === "object" &&
      ("old" in (val as Record<string, unknown>) || "new" in (val as Record<string, unknown>))
    ) {
      const subObj = val as Record<string, unknown>;
      const oldVal =
        subObj.old !== undefined && subObj.old !== null
          ? typeof subObj.old === "object"
            ? JSON.stringify(subObj.old)
            : String(subObj.old)
          : tr("auto.87e8e1d5");
      const newVal =
        subObj.new !== undefined && subObj.new !== null
          ? typeof subObj.new === "object"
            ? JSON.stringify(subObj.new)
            : String(subObj.new)
          : tr("auto.87e8e1d5");
      parts.push(`${key}: ${oldVal} ← ${newVal}`);
    } else if (val && typeof val === "object") {
      parts.push(`${key}: ${JSON.stringify(val)}`);
    } else {
      parts.push(`${key}: ${val ?? "-"}`);
    }
  }

  return parts.join(" | ");
};
