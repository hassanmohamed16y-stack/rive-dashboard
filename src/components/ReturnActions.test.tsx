/**
 * Phase 4C: the return step buttons follow the workflow and the admin's permissions, each step
 * collects what the backend requires, and one click sends one request.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import ReturnActions from "./ReturnActions";
import * as returnsApi from "../api/returnsApi";
import type { ReturnRequest } from "../api/returnsApi";

vi.mock("../api/returnsApi", async () => {
  const actual = await vi.importActual<typeof import("../api/returnsApi")>("../api/returnsApi");
  return { ...actual, runReturnAction: vi.fn() };
});
const perms = { current: ["*"] as string[] };
vi.mock("../context/RoleContext", () => ({
  useRole: () => ({ hasPermission: (k: string) => perms.current.includes("*") || perms.current.includes(k) }),
}));

const row = (over: Partial<ReturnRequest> = {}): ReturnRequest => ({
  id: "r1",
  orderId: "o1",
  type: "RETURN",
  status: "REQUESTED",
  reason: "Size",
  note: null,
  source: "admin",
  createdAt: "2026-11-10T10:00:00Z",
  decidedAt: null,
  order: {
    id: "o1",
    orderNumber: "RIV-9",
    customerName: null,
    shippingPhone: null,
    totalAmount: 100,
    status: "DELIVERED",
  },
  ...over,
});
const inspected = row({
  status: "INSPECTED",
  receivedAt: "2026-11-10T11:00:00Z",
  inspectedAt: "2026-11-10T12:00:00Z",
  inspectionResult: "PASSED",
});

describe("ReturnActions (Phase 4C)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    perms.current = ["*"];
    vi.mocked(returnsApi.runReturnAction).mockResolvedValue(row({ status: "RECEIVED" }));
  });

  it("orders.update_status alone never sees approve or reject on an inspected return", () => {
    perms.current = ["orders.view", "orders.update_status"];
    render(<ReturnActions row={inspected} onDone={vi.fn()} />);
    expect(screen.queryByTestId("return-action-approve")).not.toBeInTheDocument();
    expect(screen.queryByTestId("return-action-reject")).not.toBeInTheDocument();
  });

  it("returns.approve sees approve and reject, but not receipt on a new request", () => {
    perms.current = ["orders.view", "returns.approve"];
    const { rerender } = render(<ReturnActions row={inspected} onDone={vi.fn()} />);
    expect(screen.getByTestId("return-action-approve")).toBeInTheDocument();
    expect(screen.getByTestId("return-action-reject")).toBeInTheDocument();
    rerender(<ReturnActions row={row()} onDone={vi.fn()} />);
    expect(screen.queryByTestId("return-action-receive")).not.toBeInTheDocument();
    expect(screen.getByTestId("return-action-reject")).toBeInTheDocument();
  });

  it("a failed inspection offers only rejection; finished returns offer nothing", () => {
    const { rerender, container } = render(
      <ReturnActions row={{ ...inspected, inspectionResult: "FAILED" }} onDone={vi.fn()} />,
    );
    expect(screen.queryByTestId("return-action-approve")).not.toBeInTheDocument();
    expect(screen.getByTestId("return-action-reject")).toBeInTheDocument();
    rerender(<ReturnActions row={row({ status: "REJECTED" })} onDone={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("inspection needs a result and a note of 5+ characters, then sends exactly that once", async () => {
    const onDone = vi.fn();
    render(<ReturnActions row={row({ status: "RECEIVED", receivedAt: "2026-11-10T11:00:00Z" })} onDone={onDone} />);
    fireEvent.click(screen.getByTestId("return-action-inspect"));
    const dialog = screen.getByTestId("return-action-dialog");
    const submit = within(dialog).getByTestId("return-action-submit");
    expect(submit).toBeDisabled();
    fireEvent.change(within(dialog).getByRole("textbox"), { target: { value: "ok" } });
    fireEvent.click(within(dialog).getByRole("radio", { name: /^(سليمة|Passed)$/ }));
    expect(submit).toBeDisabled(); // note too short
    fireEvent.change(within(dialog).getByRole("textbox"), { target: { value: "Tags on, unworn" } });
    expect(submit).not.toBeDisabled();
    fireEvent.click(submit);
    fireEvent.click(submit); // a double click sends nothing more
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    expect(returnsApi.runReturnAction).toHaveBeenCalledTimes(1);
    expect(returnsApi.runReturnAction).toHaveBeenCalledWith("r1", "inspect", {
      note: "Tags on, unworn",
      result: "PASSED",
    });
    expect(screen.queryByTestId("return-action-dialog")).not.toBeInTheDocument();
  });

  it("a refusal from the server is shown in the dialog and nothing is reported as done", async () => {
    const onDone = vi.fn();
    const onError = vi.fn();
    vi.mocked(returnsApi.runReturnAction).mockRejectedValueOnce({
      isAxiosError: true,
      response: {
        status: 400,
        data: { message: "Only a return that passed inspection can be approved", code: "RETURN_INSPECTION_NOT_PASSED" },
      },
    });
    render(<ReturnActions row={inspected} onDone={onDone} onError={onError} />);
    fireEvent.click(screen.getByTestId("return-action-approve"));
    fireEvent.change(within(screen.getByTestId("return-action-dialog")).getByRole("textbox"), {
      target: { value: "Approved after inspection" },
    });
    fireEvent.click(screen.getByTestId("return-action-submit"));
    expect(await screen.findByTestId("return-action-error")).toBeInTheDocument();
    expect(onDone).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("return-action-dialog")).toBeInTheDocument();
  });
});
