import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * The dashboard's Content-Security-Policy is `style-src 'self' <fonts>` with no 'unsafe-inline'. React 19 moves a rendered
 * <style> element into <head>, where the browser refuses it ("style-src-elem") and logs a CSP error. Styles belong in index.css.
 */
function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

describe("no inline <style> elements in components", () => {
  it("finds none in src/**/*.tsx", () => {
    const offenders = walk(resolve(dirname(fileURLToPath(import.meta.url)), ".."))
      .filter((f) => f.endsWith(".tsx") && !/\.test\.tsx$/.test(f))
      .filter((f) => /<style[\s>]/.test(readFileSync(f, "utf8")));
    expect(offenders).toEqual([]);
  });
});
