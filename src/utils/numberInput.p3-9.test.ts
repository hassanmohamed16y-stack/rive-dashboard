import { describe, it, expect } from "vitest";
import { parseMoneyInput } from "./numberInput";
import { isSafeLinkUrl } from "./urlUtils";

describe("P3-9 P2d-14 parseMoneyInput", () => {
  it("accepts plain amounts with up to 2 decimals (and Arabic digits)", () => {
    expect(parseMoneyInput("120")).toBe(120);
    expect(parseMoneyInput("49.5")).toBe(49.5);
    expect(parseMoneyInput(" 10.25 ")).toBe(10.25);
    expect(parseMoneyInput("١٢٠")).toBe(120);
    expect(parseMoneyInput("0")).toBe(0);
  });
  it("rejects empty, junk, exponent, infinity, negatives and 3 decimals", () => {
    for (const bad of [
      "",
      "   ",
      "12abc",
      "1e999",
      "1e3",
      "Infinity",
      "NaN",
      "-5",
      "1.234",
      ".5",
      "5.",
      "1,5",
      null,
      undefined,
    ]) {
      expect(parseMoneyInput(bad as never)).toBeNull();
    }
  });
  it("respects allowZero and the upper bound", () => {
    expect(parseMoneyInput("0", { allowZero: false })).toBeNull();
    expect(parseMoneyInput("100000000")).toBeNull();
    expect(parseMoneyInput("500", { max: 100 })).toBeNull();
  });
});

describe("P3-9 P2d-11 isSafeLinkUrl", () => {
  it("allows https/http and in-site paths only", () => {
    expect(isSafeLinkUrl("https://rive.example/shop")).toBe(true);
    expect(isSafeLinkUrl("/shop/dresses")).toBe(true);
    for (const bad of [
      "javascript:alert(1)",
      "data:text/html,x",
      "//evil.example",
      "/\\evil",
      "shop",
      "",
      "vbscript:x",
    ]) {
      expect(isSafeLinkUrl(bad)).toBe(false);
    }
  });
});
