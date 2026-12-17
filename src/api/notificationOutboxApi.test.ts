import { describe, it, expect, vi, beforeEach } from "vitest";
import { AxiosError } from "axios";
import apiClient from "./apiClient";
import {
  getOutboxSummary,
  listOutbox,
  markOutboxDelivered,
  OutboxRequestError,
  parseOutboxRow,
  requeueOutbox,
} from "./notificationOutboxApi";

vi.mock("./apiClient");
const fail = (status: number, data: unknown) =>
  new AxiosError("x", "ERR_BAD_RESPONSE", undefined, undefined, {
    status,
    data,
    statusText: "",
    headers: {},
    config: {},
  } as never);
const raw = {
  id: "ob1",
  orderId: "o1",
  type: "payment_verified_late",
  channel: "whatsapp",
  status: "UNKNOWN",
  attempts: 1,
  lastError: "TIMEOUT",
  createdAt: "2026-11-15T10:00:00Z",
  updatedAt: "2026-11-15T10:01:00Z",
  order: { orderNumber: "RIV-1" },
};

beforeEach(() => vi.resetAllMocks());

describe("notificationOutboxApi", () => {
  it("A-01 list sends only the set filters to the right route and reads rows defensively (bad rows are counted)", async () => {
    vi.mocked(apiClient.get).mockResolvedValue({
      data: {
        data: [raw, { ...raw, id: "x", status: "DELIVERED" }, null],
        meta: { page: 1, limit: 20, total: 3, totalPages: 1 },
      },
    });
    const r = await listOutbox({ status: "UNKNOWN", orderNumber: " RIV-1 ", page: 1, limit: 20 });
    expect(apiClient.get).toHaveBeenCalledWith("/api/v1/admin/notification-outbox", {
      params: { status: "UNKNOWN", orderNumber: "RIV-1", page: 1, limit: 20 },
    });
    expect(r.data).toHaveLength(1);
    expect(r.data[0]).toMatchObject({ orderNumber: "RIV-1", status: "UNKNOWN", providerMessageId: null });
    expect(r.unreadable).toBe(2); // an unknown state is never shown as something else
  });

  it("A-02 a state the dashboard does not know is not a row (never guessed to be SENT)", () => {
    expect(parseOutboxRow({ ...raw, status: "DONE" })).toBeNull();
    expect(parseOutboxRow({ ...raw, status: undefined })).toBeNull();
    expect(parseOutboxRow("x")).toBeNull();
  });

  it("A-03 the summary must carry every state as a non-negative integer, otherwise it is an error (never zeros by default)", async () => {
    vi.mocked(apiClient.get).mockResolvedValue({
      data: { counts: { PENDING: 1, SENDING: 0, SENT: 5, FAILED: 2, UNKNOWN: 3 }, needsAttention: 99 },
    });
    expect(await getOutboxSummary()).toEqual({
      counts: { PENDING: 1, SENDING: 0, SENT: 5, FAILED: 2, UNKNOWN: 3 },
      needsAttention: 5,
    });
    vi.mocked(apiClient.get).mockResolvedValue({ data: { counts: { PENDING: 1 } } });
    await expect(getOutboxSummary()).rejects.toBeInstanceOf(OutboxRequestError);
  });

  it("A-04 requeue sends the duplicate flag only when given; mark-delivered sends the evidence", async () => {
    vi.mocked(apiClient.post).mockResolvedValue({ data: {} });
    await requeueOutbox("ob/1", { note: "n" });
    expect(apiClient.post).toHaveBeenLastCalledWith("/api/v1/admin/notification-outbox/ob%2F1/requeue", { note: "n" });
    await requeueOutbox("ob1", { note: "n", acceptPossibleDuplicate: true });
    expect(apiClient.post).toHaveBeenLastCalledWith("/api/v1/admin/notification-outbox/ob1/requeue", {
      note: "n",
      acceptPossibleDuplicate: true,
    });
    await markOutboxDelivered("ob1", { note: "n", providerMessageId: "wamid.X1234567" });
    expect(apiClient.post).toHaveBeenLastCalledWith("/api/v1/admin/notification-outbox/ob1/mark-delivered", {
      note: "n",
      providerMessageId: "wamid.X1234567",
    });
  });

  it.each([
    ["OUTBOX_DUPLICATE_RISK", 400, "احتمال التكرار"],
    ["OUTBOX_NOT_REQUEUEABLE", 409, "لا يمكن إعادة"],
    ["OUTBOX_NOT_RESOLVABLE", 409, "غير المحسومة"],
    ["OUTBOX_EVIDENCE_REQUIRED", 400, "wamid"],
  ])("A-05 %s becomes its own Arabic message and stays a failure", async (code, status, text) => {
    vi.mocked(apiClient.post).mockRejectedValue(fail(status as number, { code, message: "english text" }));
    const err = (await requeueOutbox("ob1", { note: "n" }).then(
      () => null,
      (e) => e,
    )) as OutboxRequestError;
    expect(err).toBeInstanceOf(OutboxRequestError);
    expect(err.code).toBe(code);
    expect(err.httpStatus).toBe(status);
    expect(err.message).toContain(text);
  });
});
