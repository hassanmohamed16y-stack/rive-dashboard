/** Notification outbox page: what a person sees and is allowed to do. No network (the API module is mocked). */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import NotificationOutboxPage from "./NotificationOutboxPage";
import * as api from "../api/notificationOutboxApi";

const perms = vi.hoisted(() => ({ list: ["orders.view", "orders.update_status"] as string[] }));
vi.mock("../context/RoleContext", () => ({
  useRole: () => ({ hasPermission: (p: string) => perms.list.includes(p) }),
}));
const toast = vi.hoisted(() => ({ showSuccess: vi.fn(), showError: vi.fn() }));
vi.mock("../components/Toast", () => ({ useToast: () => toast }));

const row = (over: Partial<api.OutboxRow>): api.OutboxRow => ({
  id: "ob1",
  orderId: "o1",
  orderNumber: "RIV-100",
  type: "payment_verified_late",
  channel: "whatsapp",
  status: "FAILED",
  attempts: 2,
  lastError: "TEMPLATE_NOT_CONFIGURED",
  providerMessageId: null,
  sentAs: null,
  createdAt: "2026-11-15T10:00:00.000Z",
  updatedAt: "2026-11-15T10:05:00.000Z",
  sentAt: null,
  nextAttemptAt: null,
  resolvedNote: null,
  ...over,
});
const page = (data: api.OutboxRow[], unreadable = 0): api.OutboxList => ({
  data,
  unreadable,
  meta: { page: 1, limit: 20, total: data.length, totalPages: 1 },
});
const summary: api.OutboxSummary = {
  counts: { PENDING: 1, SENDING: 0, SENT: 7, FAILED: 2, UNKNOWN: 3 },
  needsAttention: 5,
};
const show = (url = "/dashboard/notification-outbox") =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <NotificationOutboxPage />
    </MemoryRouter>,
  );

beforeEach(() => {
  vi.restoreAllMocks();
  toast.showSuccess.mockReset();
  toast.showError.mockReset();
  perms.list = ["orders.view", "orders.update_status"];
  vi.spyOn(api, "getOutboxSummary").mockResolvedValue(summary);
});

describe("NotificationOutboxPage", () => {
  it("U-01 shows the counts per state and, by default, the rows that need a person (UNKNOWN and FAILED)", async () => {
    const list = vi
      .spyOn(api, "listOutbox")
      .mockImplementation(async (p) =>
        page(
          p.status === "UNKNOWN" ? [row({ id: "u1", status: "UNKNOWN", lastError: "TIMEOUT" })] : [row({ id: "f1" })],
        ),
      );
    show();
    expect(await screen.findByTestId("outbox-count-UNKNOWN")).toHaveTextContent("3");
    expect(screen.getByTestId("outbox-count-FAILED")).toHaveTextContent("2");
    expect(screen.getByTestId("outbox-count-SENT")).toHaveTextContent("7");
    expect(list.mock.calls.map((c) => c[0].status).sort()).toEqual(["FAILED", "UNKNOWN"]);
    expect(screen.getByTestId("outbox-row-u1")).toHaveAttribute("data-status", "UNKNOWN");
    expect(within(screen.getByTestId("outbox-row-u1")).getByRole("note")).toHaveTextContent("لا يمكن الجزم");
    expect(within(screen.getByTestId("outbox-row-f1")).getByTestId("outbox-reason")).toHaveTextContent(
      "لا يوجد قالب واتساب معتمد",
    );
  });

  it("U-02 a row shows order, type, attempts, dates, and the provider id only when there is one; SENT rows offer no action at all", async () => {
    vi.spyOn(api, "listOutbox").mockResolvedValue(
      page([
        row({ id: "s1", status: "SENT", lastError: null, providerMessageId: "wamid.ABCDEFGH123", attempts: 1 }),
        row({ id: "p1", status: "PENDING", lastError: null, attempts: 0 }),
      ]),
    );
    show("/dashboard/notification-outbox?filter=all");
    const sent = await screen.findByTestId("outbox-row-s1");
    expect(within(sent).getByTestId("outbox-provider-id")).toHaveTextContent("wamid.ABCDEFGH123");
    expect(within(sent).getByText("RIV-100")).toBeInTheDocument();
    expect(within(sent).getByText("تأكيد دفع متأخر")).toBeInTheDocument();
    expect(within(sent).queryByTestId("outbox-requeue")).not.toBeInTheDocument();
    expect(within(sent).queryByTestId("outbox-mark-delivered")).not.toBeInTheDocument();
    const pending = screen.getByTestId("outbox-row-p1");
    expect(within(pending).queryByTestId("outbox-provider-id")).not.toBeInTheDocument();
    expect(within(pending).queryByTestId("outbox-requeue")).not.toBeInTheDocument();
  });

  it("U-03 FAILED: retry needs a note, is sent without the duplicate flag, and the list is reloaded", async () => {
    const list = vi.spyOn(api, "listOutbox").mockResolvedValue(page([row({ id: "f1" })]));
    const requeue = vi.spyOn(api, "requeueOutbox").mockResolvedValue();
    show("/dashboard/notification-outbox?filter=FAILED");
    fireEvent.click(await screen.findByTestId("outbox-requeue"));
    expect(screen.getByTestId("outbox-confirm")).toBeDisabled();
    expect(screen.queryByTestId("outbox-accept-duplicate")).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/ملاحظة/), { target: { value: "تم إعداد القالب" } });
    fireEvent.click(screen.getByTestId("outbox-confirm"));
    await waitFor(() =>
      expect(requeue).toHaveBeenCalledWith("f1", { note: "تم إعداد القالب", acceptPossibleDuplicate: undefined }),
    );
    await waitFor(() => expect(list.mock.calls.length).toBeGreaterThanOrEqual(2));
    expect(toast.showSuccess).toHaveBeenCalled();
  });

  it("U-04 UNKNOWN: sending again is impossible until the duplicate risk is explicitly accepted", async () => {
    vi.spyOn(api, "listOutbox").mockResolvedValue(page([row({ id: "u1", status: "UNKNOWN", lastError: "TIMEOUT" })]));
    const requeue = vi.spyOn(api, "requeueOutbox").mockResolvedValue();
    show("/dashboard/notification-outbox?filter=UNKNOWN");
    fireEvent.click(await screen.findByTestId("outbox-requeue"));
    fireEvent.change(screen.getByLabelText(/ملاحظة/), { target: { value: "العميلة تقول لم يصل" } });
    expect(screen.getByTestId("outbox-confirm")).toBeDisabled();
    fireEvent.click(screen.getByTestId("outbox-accept-duplicate"));
    expect(screen.getByTestId("outbox-confirm")).toBeEnabled();
    fireEvent.click(screen.getByTestId("outbox-confirm"));
    await waitFor(() =>
      expect(requeue).toHaveBeenCalledWith("u1", { note: "العميلة تقول لم يصل", acceptPossibleDuplicate: true }),
    );
  });

  it('U-05 UNKNOWN: "it arrived" is only possible with the WhatsApp message id as evidence', async () => {
    vi.spyOn(api, "listOutbox").mockResolvedValue(page([row({ id: "u1", status: "UNKNOWN", lastError: "TIMEOUT" })]));
    const mark = vi.spyOn(api, "markOutboxDelivered").mockResolvedValue();
    show("/dashboard/notification-outbox?filter=UNKNOWN");
    fireEvent.click(await screen.findByTestId("outbox-mark-delivered"));
    fireEvent.change(screen.getByLabelText(/ملاحظة/), { target: { value: "ظهرت في WhatsApp Manager" } });
    expect(screen.getByTestId("outbox-confirm")).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/wamid/), { target: { value: "it arrived, trust me" } });
    expect(screen.getByTestId("outbox-confirm")).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/wamid/), { target: { value: "wamid.HBgMMjAxMDEy" } });
    fireEvent.click(screen.getByTestId("outbox-confirm"));
    await waitFor(() =>
      expect(mark).toHaveBeenCalledWith("u1", {
        note: "ظهرت في WhatsApp Manager",
        providerMessageId: "wamid.HBgMMjAxMDEy",
      }),
    );
  });

  it("U-06 a refused action shows the server reason, keeps nothing as done, and reloads the rows", async () => {
    const list = vi.spyOn(api, "listOutbox").mockResolvedValue(page([row({ id: "f1" })]));
    vi.spyOn(api, "requeueOutbox").mockRejectedValue(
      new api.OutboxRequestError("لا يمكن إعادة هذا الإشعار", 409, "OUTBOX_NOT_REQUEUEABLE"),
    );
    show("/dashboard/notification-outbox?filter=FAILED");
    fireEvent.click(await screen.findByTestId("outbox-requeue"));
    fireEvent.change(screen.getByLabelText(/ملاحظة/), { target: { value: "x" } });
    fireEvent.click(screen.getByTestId("outbox-confirm"));
    await waitFor(() => expect(toast.showError).toHaveBeenCalledWith("لا يمكن إعادة هذا الإشعار"));
    expect(toast.showSuccess).not.toHaveBeenCalled();
    await waitFor(() => expect(list.mock.calls.length).toBeGreaterThanOrEqual(2));
  });

  it("U-07 loading, empty and error states; an error is never shown as an empty list", async () => {
    let release!: (v: api.OutboxList) => void;
    vi.spyOn(api, "listOutbox").mockImplementation(
      () =>
        new Promise((r) => {
          release = r;
        }),
    );
    const { unmount } = show("/dashboard/notification-outbox?filter=SENT");
    expect(screen.getByTestId("outbox-loading")).toBeInTheDocument();
    release(page([]));
    expect(await screen.findByTestId("outbox-empty")).toBeInTheDocument();
    unmount();
    vi.spyOn(api, "listOutbox").mockRejectedValue(new api.OutboxRequestError("تعذر التحميل", 500));
    show("/dashboard/notification-outbox?filter=SENT");
    expect(await screen.findByTestId("outbox-error")).toHaveTextContent("تعذر التحميل");
    expect(screen.queryByTestId("outbox-empty")).not.toBeInTheDocument();
  });

  it("U-08 filter by state and search by order number go to the server", async () => {
    const list = vi.spyOn(api, "listOutbox").mockResolvedValue(page([]));
    show("/dashboard/notification-outbox?filter=all");
    await screen.findByTestId("outbox-empty");
    fireEvent.click(screen.getByTestId("outbox-filter-FAILED"));
    await waitFor(() => expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ status: "FAILED" })));
    fireEvent.change(screen.getByLabelText("رقم الطلب"), { target: { value: " RIV-77 " } });
    fireEvent.click(screen.getByText("بحث"));
    await waitFor(() => expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ orderNumber: "RIV-77" })));
  });

  it("U-09 permissions: without orders.view nothing is requested; without orders.update_status the rows show no action; a 403 from the server shows the denied state", async () => {
    perms.list = [];
    const list = vi.spyOn(api, "listOutbox").mockResolvedValue(page([row({})]));
    const a = show();
    expect(screen.getByTestId("outbox-denied")).toBeInTheDocument();
    expect(list).not.toHaveBeenCalled();
    a.unmount();
    perms.list = ["orders.view"];
    const b = show("/dashboard/notification-outbox?filter=FAILED");
    await screen.findByTestId("outbox-row-ob1");
    expect(screen.queryByTestId("outbox-requeue")).not.toBeInTheDocument();
    b.unmount();
    vi.spyOn(api, "listOutbox").mockRejectedValue(new api.OutboxRequestError("forbidden", 403));
    show("/dashboard/notification-outbox?filter=FAILED");
    expect(await screen.findByTestId("outbox-denied")).toBeInTheDocument();
  });

  it("U-10 rows the server sent that could not be read are counted in a warning, never silently dropped", async () => {
    vi.spyOn(api, "listOutbox").mockResolvedValue(page([row({})], 2));
    show("/dashboard/notification-outbox?filter=FAILED");
    expect(await screen.findByTestId("outbox-unreadable")).toHaveTextContent("2");
  });
});
