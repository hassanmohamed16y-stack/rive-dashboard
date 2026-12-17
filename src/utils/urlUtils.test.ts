import { describe, it, expect } from "vitest";
import { isInternalPath, isValidImageUrl, slugify } from "./urlUtils";

describe("urlUtils - isValidImageUrl", () => {
  it("should validate http and https image URLs", () => {
    expect(isValidImageUrl("https://example.com/image.jpg")).toBe(true);
    expect(isValidImageUrl("http://example.com/product.png")).toBe(true);
  });

  it("should validate data URI image URLs", () => {
    expect(
      isValidImageUrl(
        "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
      ),
    ).toBe(true);
    expect(isValidImageUrl("data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD")).toBe(true);
  });

  it("should reject dangerous protocols and non-image data URIs", () => {
    expect(isValidImageUrl("javascript:alert(1)")).toBe(false);
    expect(isValidImageUrl('javascript:alert("XSS")')).toBe(false);
    expect(isValidImageUrl("vbscript:msgbox(1)")).toBe(false);
    expect(isValidImageUrl("data:text/html,<script>alert(1)</script>")).toBe(false);
    expect(isValidImageUrl("file:///etc/passwd")).toBe(false);
    expect(isValidImageUrl("ftp://example.com/image.jpg")).toBe(false);
    expect(isValidImageUrl("")).toBe(false);
    expect(isValidImageUrl(null)).toBe(false);
  });
});

describe("urlUtils - slugify", () => {
  const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

  it("should convert English strings to valid slugs", () => {
    const res = slugify("Classic Cotton T-Shirt 2026!");
    expect(res).toBe("classic-cotton-t-shirt-2026");
    expect(SLUG_REGEX.test(res)).toBe(true);
  });

  it("should transliterate Arabic strings to valid slugs matching regex", () => {
    const res = slugify("قميص قطني أبيض");
    expect(SLUG_REGEX.test(res)).toBe(true);
    expect(res).toBe("qmys-qtny-abyd");
  });

  it("should fallback to prefix when input is invalid or special symbols only", () => {
    const res = slugify("!!!", "product");
    expect(SLUG_REGEX.test(res)).toBe(true);
    expect(res.startsWith("product-")).toBe(true);
  });
});

import { safeHttpUrl } from "./urlUtils";

describe("P3-6-S4-13 safeHttpUrl", () => {
  it("keeps http(s) URLs", () => {
    expect(safeHttpUrl("https://example.com/a.jpg")).toBe("https://example.com/a.jpg");
    expect(safeHttpUrl(" http://example.com/x ")).toBe("http://example.com/x");
  });
  it.each([
    "javascript:alert(1)",
    "JaVaScRiPt:alert(1)",
    "data:text/html,<b>x</b>",
    "vbscript:x",
    "//evil.example/x",
    "/relative",
    "",
    null,
    undefined,
    "ftp://x/y",
  ])("rejects %s", (u) => {
    expect(safeHttpUrl(u as string | null | undefined)).toBeNull();
  });
});

describe("P3-6-P2d-21: isInternalPath", () => {
  it("accepts app paths and rejects protocol-relative or backslash tricks", () => {
    expect(isInternalPath("/dashboard/orders")).toBe(true);
    expect(isInternalPath("//evil.example")).toBe(false);
    expect(isInternalPath("/\\evil.example")).toBe(false);
    expect(isInternalPath("https://evil.example")).toBe(false);
    expect(isInternalPath("")).toBe(false);
    expect(isInternalPath(undefined)).toBe(false);
  });
});
