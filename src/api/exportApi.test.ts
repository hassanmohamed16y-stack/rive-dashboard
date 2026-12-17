import { describe, it, expect, vi, beforeEach } from "vitest";
import apiClient from "./apiClient";
import {
  BACKEND_PAYMENT_STATUSES,
  CUSTOMERS_EXPORT_ENDPOINT,
  EXPORT_QUERY_KEYS,
  ORDERS_EXPORT_ENDPOINT,
  buildOrdersExportParams,
  exportOrders,
  PAYMENTS_EXPORT_ENDPOINT,
  buildPaymentsExportParams,
  exportOrderCustomers,
  exportOrderPayments,
  exportReport,
  toBackendPaymentStatus,
} from "./exportApi";

vi.mock("./apiClient");

describe("exportApi", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("exportReport calls API with params, format and responseType blob", async () => {
    const mockBlobData = new Blob(["col1,col2\nval1,val2"], { type: "text/csv" });
    vi.mocked(apiClient.get).mockResolvedValueOnce({
      data: mockBlobData,
      headers: { "content-disposition": 'attachment; filename="orders.csv"' },
    });

    // Mock DOM download elements
    const createObjectURLMock = vi.fn().mockReturnValue("blob:http://localhost/123");
    const revokeObjectURLMock = vi.fn();
    window.URL.createObjectURL = createObjectURLMock;
    window.URL.revokeObjectURL = revokeObjectURLMock;

    await exportReport("/orders/export", { status: "delivered" }, "csv", "orders_test");

    expect(apiClient.get).toHaveBeenCalledWith("/orders/export", {
      params: { status: "delivered", format: "csv" },
      responseType: "blob",
    });
  });
});

const okBlob = () => ({ data: new Blob(["x"], { type: "text/csv" }), headers: {} });
const stubDownload = () => {
  window.URL.createObjectURL = vi.fn().mockReturnValue("blob:x");
  window.URL.revokeObjectURL = vi.fn();
};

describe("payments export filter", () => {
  it("maps every screen state to the backend enum, and only to those values", () => {
    expect(toBackendPaymentStatus("paid")).toBe("PAID");
    expect(toBackendPaymentStatus("pending")).toBe("PENDING");
    expect(toBackendPaymentStatus("failed")).toBe("FAILED");
    expect(toBackendPaymentStatus("refunded")).toBe("REFUNDED");
    expect(toBackendPaymentStatus("PAID")).toBe("PAID");
    expect(BACKEND_PAYMENT_STATUSES).toEqual(["PENDING", "PAID", "FAILED", "REFUNDED"]);
  });

  it.each(["", "delivered", "all", "cancelled", "PAID;DROP", "unknown"])(
    'rejects "%s" instead of sending it',
    (value) => {
      expect(() => toBackendPaymentStatus(value)).toThrow(/Unsupported payment status/);
    },
  );

  it('"all" adds no parameter; a state adds paymentStatus only', () => {
    expect(buildPaymentsExportParams("all")).toEqual({});
    expect(buildPaymentsExportParams("paid")).toEqual({ paymentStatus: "PAID" });
    expect(() => buildPaymentsExportParams("bogus")).toThrow();
  });
});

describe("export query allow-list", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    stubDownload();
  });

  it("customers export: sends the supported keys, plus format", async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce(okBlob());
    await exportOrderCustomers({ startDate: "2026-01-01", endDate: "2026-02-01" }, "xlsx");
    expect(apiClient.get).toHaveBeenCalledWith(CUSTOMERS_EXPORT_ENDPOINT, {
      params: { startDate: "2026-01-01", endDate: "2026-02-01", format: "xlsx" },
      responseType: "blob",
    });
  });

  it.each([["status"], ["limit"], ["role"], ["paymentStatus"]])(
    'customers export refuses "%s" before any request',
    async (key) => {
      await expect(exportOrderCustomers({ [key]: "x" }, "csv")).rejects.toThrow(/Unsupported export filter/);
      expect(apiClient.get).not.toHaveBeenCalled();
    },
  );

  it("customers export (R5-01): search and tier are accepted and sent with format", async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce(okBlob());
    await exportOrderCustomers({ search: "mona", tier: "VIP" }, "csv");
    expect(apiClient.get).toHaveBeenCalledWith(CUSTOMERS_EXPORT_ENDPOINT, {
      params: { search: "mona", tier: "VIP", format: "csv" },
      responseType: "blob",
    });
  });

  it('payments export: paymentStatus passes, the old "status" key is refused', async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce(okBlob());
    await exportOrderPayments({ paymentStatus: "PAID" }, "csv");
    expect(apiClient.get).toHaveBeenCalledWith(PAYMENTS_EXPORT_ENDPOINT, {
      params: { paymentStatus: "PAID", format: "csv" },
      responseType: "blob",
    });
    await expect(exportOrderPayments({ status: "paid" }, "csv")).rejects.toThrow(/Unsupported export filter.*status/);
    expect(apiClient.get).toHaveBeenCalledTimes(1);
  });

  it("RIV-REV-034: the orders export gets the screen filters (search + status in the backend spelling); unknown states are refused, not dropped", async () => {
    expect(buildOrdersExportParams({ search: "  sara ", status: "pending" })).toEqual({
      search: "sara",
      status: "PENDING",
    });
    expect(buildOrdersExportParams({ search: "", status: "all" })).toEqual({});
    expect(() => buildOrdersExportParams({ status: "nonsense" })).toThrow(/Unsupported order status/);
    vi.mocked(apiClient.get).mockResolvedValueOnce(okBlob());
    await exportOrders(buildOrdersExportParams({ search: "sara", status: "delivered" }), "csv");
    expect(apiClient.get).toHaveBeenCalledWith(ORDERS_EXPORT_ENDPOINT, {
      params: { search: "sara", status: "DELIVERED", format: "csv" },
      responseType: "blob",
    });
  });

  it("the allow-list keys are exactly the ones in the table", () => {
    expect(Object.keys(EXPORT_QUERY_KEYS).sort()).toEqual(
      [CUSTOMERS_EXPORT_ENDPOINT, PAYMENTS_EXPORT_ENDPOINT, ORDERS_EXPORT_ENDPOINT].sort(),
    );
  });
});

describe("export failures keep the server message", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    stubDownload();
  });

  it("reads a JSON error body that arrived as a Blob (responseType blob) and downloads nothing", async () => {
    const error = Object.assign(new Error("Request failed with status code 400"), {
      isAxiosError: true,
      response: {
        status: 400,
        data: new Blob([JSON.stringify({ message: ["property search should not exist"] })], {
          type: "application/json",
        }),
      },
    });
    vi.mocked(apiClient.get).mockRejectedValueOnce(error);

    await expect(exportReport("/some/export", {}, "csv")).rejects.toBe(error);
    expect(error.response.data).toEqual({ message: ["property search should not exist"] });
    expect(window.URL.createObjectURL).not.toHaveBeenCalled();
  });

  it("leaves a non-JSON error body as it is", async () => {
    const blob = new Blob(["<html>bad gateway</html>"]);
    const error = Object.assign(new Error("x"), { isAxiosError: true, response: { status: 502, data: blob } });
    vi.mocked(apiClient.get).mockRejectedValueOnce(error);
    await expect(exportReport("/some/export", {}, "csv")).rejects.toBe(error);
    expect(error.response.data).toBe(blob);
  });
});

describe("export result (R5-01): size headers, empty matches, the row cap", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    stubDownload();
  });
  const answer = (headers: Record<string, string>) => ({ data: new Blob(["x"], { type: "text/csv" }), headers });

  it("reports what the server said and downloads the file", async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce(
      answer({ "x-export-total-matched": "42", "x-export-count": "42", "x-export-truncated": "false" }),
    );
    await expect(exportOrderCustomers({ tier: "VIP" }, "csv")).resolves.toEqual({
      empty: false,
      totalMatched: 42,
      count: 42,
      truncated: false,
    });
    expect(window.URL.createObjectURL).toHaveBeenCalledTimes(1);
  });

  it("flags a file that holds only the first rows of a larger result", async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce(
      answer({ "x-export-total-matched": "7000", "x-export-count": "5000", "x-export-truncated": "true" }),
    );
    await expect(exportOrderCustomers({}, "csv")).resolves.toMatchObject({
      truncated: true,
      totalMatched: 7000,
      count: 5000,
    });
  });

  it("skipWhenEmpty: a filter that matches nothing makes no file", async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce(
      answer({ "x-export-total-matched": "0", "x-export-count": "0", "x-export-truncated": "false" }),
    );
    await expect(exportOrderCustomers({ search: "nobody" }, "csv", { skipWhenEmpty: true })).resolves.toMatchObject({
      empty: true,
    });
    expect(window.URL.createObjectURL).not.toHaveBeenCalled();
  });

  it("without skipWhenEmpty an empty result still downloads (existing behaviour)", async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce(answer({ "x-export-total-matched": "0" }));
    await expect(exportOrderCustomers({}, "csv")).resolves.toMatchObject({ empty: false });
    expect(window.URL.createObjectURL).toHaveBeenCalledTimes(1);
  });

  it("an older server without the headers still works (sizes unknown, not truncated)", async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce(answer({}));
    await expect(exportOrderCustomers({ tier: "NEW" }, "csv", { skipWhenEmpty: true })).resolves.toEqual({
      empty: false,
      totalMatched: undefined,
      count: undefined,
      truncated: false,
    });
  });

  it("garbage header values are ignored", async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce(answer({ "x-export-total-matched": "-3", "x-export-count": "abc" }));
    await expect(exportOrderCustomers({}, "csv")).resolves.toMatchObject({ totalMatched: undefined, count: undefined });
  });
});
