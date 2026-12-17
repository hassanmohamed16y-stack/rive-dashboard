/** R5-01: the two customer exports, as requests (the page tests mock these functions). */
import { describe, it, expect, vi, beforeEach } from "vitest";
import apiClient from "./apiClient";
import {
  CustomerExportNoFiltersError,
  buildFilteredCustomersExportParams,
  exportAllCustomers,
  exportFilteredCustomers,
} from "./customersApi";
import { CUSTOMERS_EXPORT_ENDPOINT } from "./exportApi";

vi.mock("./apiClient");

const answer = (headers: Record<string, string> = {}) => ({ data: new Blob(["x"], { type: "text/csv" }), headers });
beforeEach(() => {
  vi.clearAllMocks();
  window.URL.createObjectURL = vi.fn().mockReturnValue("blob:x");
  window.URL.revokeObjectURL = vi.fn();
});

describe("buildFilteredCustomersExportParams", () => {
  it('keeps only what is set, trimmed; "all" tiers is no tier', () => {
    expect(buildFilteredCustomersExportParams({ search: "  mona ", tier: "all" })).toEqual({ search: "mona" });
    expect(buildFilteredCustomersExportParams({ search: "", tier: "VIP" })).toEqual({ tier: "VIP" });
    expect(buildFilteredCustomersExportParams({ search: "a", tier: "NEW" })).toEqual({ search: "a", tier: "NEW" });
    expect(buildFilteredCustomersExportParams({ search: "   ", tier: "all" })).toEqual({});
    expect(buildFilteredCustomersExportParams({})).toEqual({});
  });
});

describe("exportFilteredCustomers", () => {
  it("asks the customers export endpoint with the filters, in one request (every match, no page)", async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce(
      answer({ "x-export-total-matched": "120", "x-export-count": "120", "x-export-truncated": "false" }),
    );
    const result = await exportFilteredCustomers({ search: "mona", tier: "VIP" }, "xlsx");
    expect(apiClient.get).toHaveBeenCalledTimes(1);
    expect(apiClient.get).toHaveBeenCalledWith(CUSTOMERS_EXPORT_ENDPOINT, {
      params: { search: "mona", tier: "VIP", format: "xlsx" },
      responseType: "blob",
    });
    expect(result).toMatchObject({ empty: false, totalMatched: 120, truncated: false });
  });

  it('with no filter it refuses to run (that is "export all"), and sends nothing', async () => {
    await expect(exportFilteredCustomers({ search: " ", tier: "all" }, "csv")).rejects.toBeInstanceOf(
      CustomerExportNoFiltersError,
    );
    expect(apiClient.get).not.toHaveBeenCalled();
  });

  it("no match: no file", async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce(answer({ "x-export-total-matched": "0" }));
    await expect(exportFilteredCustomers({ search: "nobody" }, "csv")).resolves.toMatchObject({ empty: true });
    expect(window.URL.createObjectURL).not.toHaveBeenCalled();
  });

  it("a failing request rejects (no partial file, no fallback)", async () => {
    vi.mocked(apiClient.get).mockRejectedValueOnce(new Error("boom"));
    await expect(exportFilteredCustomers({ tier: "VIP" }, "csv")).rejects.toThrow("boom");
    expect(window.URL.createObjectURL).not.toHaveBeenCalled();
  });

  it("the server row cap is reported", async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce(
      answer({ "x-export-total-matched": "6000", "x-export-count": "5000", "x-export-truncated": "true" }),
    );
    await expect(exportFilteredCustomers({ tier: "NEW" }, "csv")).resolves.toMatchObject({
      truncated: true,
      count: 5000,
      totalMatched: 6000,
    });
  });
});

describe("exportAllCustomers", () => {
  it("sends no filter at all, only the format", async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce(answer());
    await exportAllCustomers("csv");
    expect(apiClient.get).toHaveBeenCalledWith(CUSTOMERS_EXPORT_ENDPOINT, {
      params: { format: "csv" },
      responseType: "blob",
    });
  });

  it("is a file even when the server says zero customers (the existing behaviour)", async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce(answer({ "x-export-total-matched": "0" }));
    await expect(exportAllCustomers("csv")).resolves.toMatchObject({ empty: false });
    expect(window.URL.createObjectURL).toHaveBeenCalledTimes(1);
  });

  it("the two exports use the same endpoint but different queries", async () => {
    vi.mocked(apiClient.get).mockResolvedValue(answer());
    await exportAllCustomers("csv");
    await exportFilteredCustomers({ search: "x" }, "csv");
    const [all, filtered] = vi.mocked(apiClient.get).mock.calls;
    expect(all[0]).toBe(filtered[0]);
    expect((all[1] as { params: object }).params).toEqual({ format: "csv" });
    expect((filtered[1] as { params: object }).params).toEqual({ search: "x", format: "csv" });
  });
});
