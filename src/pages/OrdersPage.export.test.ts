import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

/**
 * RIV-REV-034 (structural guard): the orders screen must not fall back to a file built from the rows on screen when the
 * server export fails. The behaviour of the server export itself is covered by exportApi.test.ts and the backend export spec.
 */
describe("OrdersPage export", () => {
  const src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "OrdersPage.tsx"), "utf8");
  it("has no local current-page CSV fallback", () => {
    expect(src).not.toMatch(/handleLocalExportOrdersCSV/);
    expect(src).not.toMatch(/exportToCSV/);
  });
  it("sends the screen filters through buildOrdersExportParams and reports truncation", () => {
    expect(src).toMatch(/buildOrdersExportParams\(\{ search: searchQuery, status: selectedStatus \}\)/);
    expect(src).toMatch(/exports\.ordersTruncated/);
  });
});
