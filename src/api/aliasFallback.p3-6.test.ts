import { describe, it, expect, vi, beforeEach } from "vitest";
import apiClient from "./apiClient";
import * as automation from "./automationApi";
import * as lists from "./systemListsApi";

vi.mock("./apiClient");

const httpError = (status?: number) =>
  Object.assign(new Error(status ? `HTTP ${status}` : "timeout of 30000ms exceeded"), {
    isAxiosError: true,
    response: status ? { status, data: {} } : undefined,
  });

type Call = { name: string; method: "post" | "patch"; run: () => Promise<unknown> };
const calls: Call[] = [
  { name: "toggleWorkflow", method: "patch", run: () => automation.toggleWorkflow("w1", true) },
  { name: "updateTrustLevel", method: "patch", run: () => automation.updateTrustLevel("w1", "requires_approval") },
  { name: "approvePendingAction", method: "post", run: () => automation.approvePendingAction("p1") },
  { name: "rejectPendingAction", method: "post", run: () => automation.rejectPendingAction("p1") },
  {
    name: "createSystemListItem",
    method: "post",
    run: () => lists.createSystemListItem("k", { key: "a", labelAr: "أ" } as never),
  },
  {
    name: "updateSystemListItem",
    method: "patch",
    run: () => lists.updateSystemListItem("1", { labelAr: "ب" } as never),
  },
  { name: "deactivateSystemListItem", method: "patch", run: () => lists.deactivateSystemListItem("1") },
];

describe("P3-6-P2d-5 a write is never re-sent on another path unless the first path does not exist (404)", () => {
  beforeEach(() => vi.resetAllMocks());

  describe.each(calls)("$name", ({ method, run }) => {
    it.each([
      ["timeout", undefined],
      ["500", 500],
      ["403", 403],
      ["502", 502],
    ])("a %s on the first path is NOT retried on the alias path", async (_label, status) => {
      vi.mocked(apiClient[method]).mockRejectedValue(httpError(status as number | undefined));
      await expect(run()).rejects.toBeDefined();
      expect(apiClient[method]).toHaveBeenCalledTimes(1);
    });

    it("a 404 on the first path falls back to the alias path exactly once", async () => {
      vi.mocked(apiClient[method])
        .mockRejectedValueOnce(httpError(404))
        .mockResolvedValueOnce({ data: { data: {} } });
      await run();
      expect(apiClient[method]).toHaveBeenCalledTimes(2);
    });
  });
});
