/**
 * Phase 4C: the returns client follows the backend workflow (receive -> inspect -> approve /
 * reject -> close) and calls the routes that carry each permission. apiClient mocked.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { apiClient } from "./apiClient";
import {
  RETURN_ACTION_PERMISSION,
  returnActionsFor,
  returnAuthorizesRefund,
  runReturnAction,
  type ReturnRequest,
} from "./returnsApi";

vi.mock("./apiClient");

const base: ReturnRequest = {
  id: "r1",
  orderId: "o1",
  type: "RETURN",
  status: "REQUESTED",
  reason: "Size",
  note: null,
  source: "admin",
  createdAt: "2026-11-10T10:00:00Z",
  decidedAt: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(apiClient.post).mockResolvedValue({ data: { id: "r1" } } as never);
  vi.mocked(apiClient.patch).mockResolvedValue({ data: { id: "r1" } } as never);
});

describe("returnActionsFor (same order as the backend)", () => {
  it("approval only after receipt and a passed inspection", () => {
    expect(returnActionsFor({ ...base, status: "REQUESTED" })).toEqual(["receive", "reject"]);
    expect(returnActionsFor({ ...base, status: "RECEIVED" })).toEqual(["inspect", "reject"]);
    expect(returnActionsFor({ ...base, status: "INSPECTED", inspectionResult: "PASSED" })).toEqual([
      "approve",
      "reject",
    ]);
    expect(returnActionsFor({ ...base, status: "INSPECTED", inspectionResult: "FAILED" })).toEqual(["reject"]);
    expect(returnActionsFor({ ...base, status: "APPROVED", receivedAt: "2026-11-10T11:00:00Z" })).toEqual(["close"]);
    expect(returnActionsFor({ ...base, status: "REJECTED" })).toEqual([]);
    expect(returnActionsFor({ ...base, status: "CLOSED" })).toEqual([]);
  });

  it("an approval made before Phase 4C (no receipt) goes back through receipt", () => {
    expect(returnActionsFor({ ...base, status: "APPROVED", receivedAt: null })).toEqual(["receive", "close"]);
  });

  it("approval and rejection need returns.approve; the rest orders.update_status", () => {
    expect(RETURN_ACTION_PERMISSION).toEqual({
      receive: "orders.update_status",
      inspect: "orders.update_status",
      close: "orders.update_status",
      approve: "returns.approve",
      reject: "returns.approve",
    });
  });
});

describe("runReturnAction", () => {
  it.each([
    ["receive", {}, "post", "/api/v1/admin/returns/r1/receive", {}],
    ["receive", { note: " Box ok " }, "post", "/api/v1/admin/returns/r1/receive", { note: "Box ok" }],
    [
      "inspect",
      { result: "PASSED", note: "Tags on" },
      "post",
      "/api/v1/admin/returns/r1/inspect",
      { result: "PASSED", note: "Tags on" },
    ],
    ["approve", { note: "Approved" }, "post", "/api/v1/admin/returns/r1/approve", { note: "Approved" }],
    ["reject", { note: "Worn item" }, "post", "/api/v1/admin/returns/r1/reject", { note: "Worn item" }],
    ["close", {}, "patch", "/api/v1/admin/returns/r1", { status: "CLOSED" }],
  ] as const)("%s %j -> %s %s", async (action, input, method, url, body) => {
    await runReturnAction("r1", action, input);
    const fn = method === "post" ? apiClient.post : apiClient.patch;
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenCalledWith(url, body);
  });

  it("the id is URL-encoded (no path tricks)", async () => {
    await runReturnAction("../orders/x", "receive");
    expect(apiClient.post).toHaveBeenCalledWith("/api/v1/admin/returns/..%2Forders%2Fx/receive", {});
  });
});

describe("returnAuthorizesRefund", () => {
  const approved = {
    ...base,
    status: "APPROVED" as const,
    receivedAt: "a",
    inspectedAt: "b",
    inspectionResult: "PASSED" as const,
    decidedAt: "c",
  };
  it("true only for a received, passed, approved RETURN", () => {
    expect(returnAuthorizesRefund(approved)).toBe(true);
    expect(returnAuthorizesRefund({ ...approved, type: "EXCHANGE" })).toBe(false);
    expect(returnAuthorizesRefund({ ...approved, receivedAt: null })).toBe(false);
    expect(returnAuthorizesRefund({ ...approved, inspectionResult: "FAILED" })).toBe(false);
    expect(returnAuthorizesRefund({ ...approved, status: "INSPECTED" })).toBe(false);
  });
});
