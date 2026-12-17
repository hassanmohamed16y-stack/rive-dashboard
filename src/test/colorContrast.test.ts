import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

/** WCAG 2.x relative luminance / contrast ratio. */
function luminance(hex: string): number {
  const h = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4]
    .map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const ratio = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

const css = readFileSync(resolve(process.cwd(), "src/index.css"), "utf8");
const token = (name: string) => css.match(new RegExp(`--${name}:\\s*(#[0-9A-Fa-f]{6})`))?.[1] as string;

describe("secondary text colour meets WCAG AA (4.5:1) on every light surface of the admin", () => {
  const warmGray = token("color-warm-gray");
  it.each(["#FFFFFF", "#FFFBF7", "#FAF6F1", "#F5EEE6"])("warm-gray on %s", (bg) => {
    expect(ratio(warmGray, bg)).toBeGreaterThanOrEqual(4.5);
  });
  it("the token is not the old failing grey (#8A7768 was 4.14:1 on #FFFBF7)", () => {
    expect(warmGray.toLowerCase()).not.toBe("#8a7768");
  });
});
