import { describe, it, expect } from "vitest";
import {
  adjustedPrice,
  isValidPricePercent,
  PRICE_PERCENT_MAX,
  PRICE_PERCENT_MIN,
  resolveBulkTargets,
} from "./productsBulk";

describe("P3-6-P2d-3 bulk price change bounds", () => {
  it("accepts a sane percentage and rejects the rest", () => {
    expect(isValidPricePercent(10)).toBe(true);
    expect(isValidPricePercent(PRICE_PERCENT_MIN)).toBe(true);
    expect(isValidPricePercent(PRICE_PERCENT_MAX)).toBe(true);
    for (const bad of [0, -100, -150, PRICE_PERCENT_MAX + 1, NaN, Infinity])
      expect(isValidPricePercent(bad)).toBe(false);
  });
  it("keeps two decimals instead of rounding to whole units", () => {
    expect(adjustedPrice(99.5, 10)).toBe(109.45);
    expect(adjustedPrice(250, 10)).toBe(275);
  });
  it("never produces a zero, negative or non-finite price", () => {
    expect(adjustedPrice(100, -100)).toBeNull();
    expect(adjustedPrice(0, 10)).toBeNull();
    expect(adjustedPrice(NaN, 10)).toBeNull();
    expect(adjustedPrice(0.01, -90)).toBeNull();
  });
});

describe("P3-6-P2d-1 the confirmed list is exactly what is changed", () => {
  const known = new Map([
    ["a", { id: "a", n: 1 }],
    ["b", { id: "b", n: 2 }],
    ["c", { id: "c", n: 3 }],
  ]);
  it("lists every selected id, including ones from other pages that are no longer loaded", () => {
    const r = resolveBulkTargets(["a", "c", "zz"], known);
    expect(r.found.map((x) => x.id)).toEqual(["a", "c"]);
    expect(r.missingIds).toEqual(["zz"]);
    expect(r.found.length + r.missingIds.length).toBe(3);
  });
  it("ignores duplicates", () => {
    expect(resolveBulkTargets(["a", "a"], known).found).toHaveLength(1);
  });
});
