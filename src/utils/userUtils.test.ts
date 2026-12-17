import { describe, it, expect } from "vitest";
import {
  formatUserDisplay,
  formatDateDisplay,
  formatCategoryDisplay,
  formatTextDisplay,
  formatPriceDisplay,
  formatImageDisplay,
} from "./userUtils";

describe("userUtils", () => {
  describe("formatUserDisplay", () => {
    it("returns default text when value is null, undefined, or empty", () => {
      expect(formatUserDisplay(null)).toBe("النظام / الأدمن");
      expect(formatUserDisplay(undefined)).toBe("النظام / الأدمن");
      expect(formatUserDisplay("")).toBe("النظام / الأدمن");
      expect(formatUserDisplay("   ")).toBe("النظام / الأدمن");
      expect(formatUserDisplay(null, "مجهول")).toBe("مجهول");
    });

    it("returns trimmed string when value is a string", () => {
      expect(formatUserDisplay("أحمد محمود")).toBe("أحمد محمود");
      expect(formatUserDisplay("  admin@rive.com  ")).toBe("admin@rive.com");
    });

    it("returns number string when value is a number", () => {
      expect(formatUserDisplay(102)).toBe("102");
    });

    it("extracts name or email when value is an object", () => {
      expect(formatUserDisplay({ name: "سارة علي" })).toBe("سارة علي");
      expect(formatUserDisplay({ fullName: "سارة علي" })).toBe("سارة علي");
      expect(formatUserDisplay({ email: "sara@rive.com" })).toBe("sara@rive.com");
      expect(formatUserDisplay({ adminName: "مدير النظام" })).toBe("مدير النظام");
      expect(formatUserDisplay({ firstName: "محمود", lastName: "عثمان" })).toBe("محمود عثمان");
      expect(formatUserDisplay({ user: { name: "علي حسن" } })).toBe("علي حسن");
      expect(formatUserDisplay({ user: { email: "ali@rive.com" } })).toBe("ali@rive.com");
      expect(formatUserDisplay({ id: "user-789" })).toBe("user-789");
    });

    it("returns default text for empty object or unrecognized object structure", () => {
      expect(formatUserDisplay({})).toBe("النظام / الأدمن");
      expect(formatUserDisplay({ foo: "bar" })).toBe("النظام / الأدمن");
    });
  });

  describe("formatCategoryDisplay", () => {
    it("handles string and default value correctly", () => {
      expect(formatCategoryDisplay(null)).toBe("عام");
      expect(formatCategoryDisplay("ملابس")).toBe("ملابس");
      expect(formatCategoryDisplay("   ")).toBe("عام");
      expect(formatCategoryDisplay(null, "تصنيف عام")).toBe("تصنيف عام");
    });

    it("safely extracts category string from relation objects", () => {
      expect(formatCategoryDisplay({ name: "أحذية" })).toBe("أحذية");
      expect(formatCategoryDisplay({ labelAr: "لانجري" })).toBe("لانجري");
      expect(formatCategoryDisplay({ categoryName: "عطور" })).toBe("عطور");
      expect(formatCategoryDisplay({ slug: "clothes" })).toBe("clothes");
      expect(formatCategoryDisplay({ id: "cat-123" })).toBe("cat-123");
    });
  });

  describe("formatTextDisplay", () => {
    it("handles primitives correctly", () => {
      expect(formatTextDisplay("قميص")).toBe("قميص");
      expect(formatTextDisplay(150)).toBe("150");
      expect(formatTextDisplay(true)).toBe("true");
      expect(formatTextDisplay(null, "بدون")).toBe("بدون");
    });

    it("safely extracts text from objects", () => {
      expect(formatTextDisplay({ name: "فستان صيفي" })).toBe("فستان صيفي");
      expect(formatTextDisplay({ ar: "منتج ممتاز" })).toBe("منتج ممتاز");
      expect(formatTextDisplay({ title: "العنوان" })).toBe("العنوان");
    });
  });

  describe("formatPriceDisplay", () => {
    it("handles numeric and string prices", () => {
      expect(formatPriceDisplay(250)).toBe(250);
      expect(formatPriceDisplay("350.5")).toBe(350.5);
      expect(formatPriceDisplay("invalid", 100)).toBe(100);
      expect(formatPriceDisplay(null)).toBe(0);
    });

    it("safely extracts price from money objects", () => {
      expect(formatPriceDisplay({ amount: 499 })).toBe(499);
      expect(formatPriceDisplay({ price: "199.99" })).toBe(199.99);
      expect(formatPriceDisplay({ value: 300 })).toBe(300);
    });
  });

  describe("formatImageDisplay", () => {
    it("handles simple image URLs and image objects", () => {
      expect(formatImageDisplay("https://example.com/img.jpg")).toBe("https://example.com/img.jpg");
      expect(formatImageDisplay({ url: "https://example.com/item.png" })).toBe("https://example.com/item.png");
      expect(formatImageDisplay({ src: "https://example.com/item.webp" })).toBe("https://example.com/item.webp");
      expect(formatImageDisplay(null)).toBe("");
    });
  });

  describe("formatDateDisplay", () => {
    it("returns default text for null, undefined, or invalid dates", () => {
      expect(formatDateDisplay(null)).toBe("—");
      expect(formatDateDisplay(undefined)).toBe("—");
      expect(formatDateDisplay("invalid-date-string")).toBe("—");
    });

    it("formats ISO date strings and Date instances correctly", () => {
      const isoStr = "2026-03-01T10:30:00.000Z";
      expect(formatDateDisplay(isoStr)).not.toBe("—");

      const dateObj = new Date("2026-03-01T10:30:00.000Z");
      expect(formatDateDisplay(dateObj)).not.toBe("—");
    });

    it("formats date object wrapped in object property", () => {
      expect(formatDateDisplay({ iso: "2026-03-01T10:30:00.000Z" })).not.toBe("—");
      expect(formatDateDisplay({ createdAt: "2026-03-01T10:30:00.000Z" })).not.toBe("—");
    });
  });
});
