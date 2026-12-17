import React from "react";
import { render, screen, waitFor, fireEvent, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { ReturnsPage } from "./ReturnsPage";
import { ToastProvider } from "../components/Toast";
import { RoleProvider } from "../context/RoleContext";
import * as returnsApi from "../api/returnsApi";
import { signInAs } from "../test/session";

vi.mock("../api/returnsApi", async (orig) => ({
  ...(await orig<typeof import("../api/returnsApi")>()),
  getReturns: vi.fn(),
  createReturn: vi.fn(),
  runReturnAction: vi.fn(),
}));

const renderPage = (path = "/dashboard/returns") =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <RoleProvider>
        <ToastProvider>
          <ReturnsPage />
        </ToastProvider>
      </RoleProvider>
    </MemoryRouter>,
  );

describe("ReturnsPage", () => {
  beforeEach(() => {
    signInAs(); // Phase 4D: the server profile decides (full_admin here)
    vi.clearAllMocks();
    vi.mocked(returnsApi.getReturns).mockResolvedValue({
      total: 1,
      data: [
        {
          id: "r1",
          orderId: "o1",
          type: "EXCHANGE",
          status: "REQUESTED",
          reason: "المقاس صغير",
          note: null,
          source: "admin",
          createdAt: "2026-11-05T10:00:00Z",
          decidedAt: null,
          order: {
            id: "o1",
            orderNumber: "RIV-1",
            customerName: "Mona",
            shippingPhone: "01012345678",
            totalAmount: "450",
            status: "DELIVERED",
          },
        },
      ],
    });
    vi.mocked(returnsApi.createReturn).mockResolvedValue({} as never);
    vi.mocked(returnsApi.runReturnAction).mockResolvedValue({} as never);
  });

  it("opens a request for the order number given in the link", async () => {
    renderPage("/dashboard/returns?order=RIV-7");
    expect(await screen.findByDisplayValue("RIV-7")).toBeInTheDocument(); // the form shows once /auth/me confirmed the role
    fireEvent.change(screen.getByLabelText(/السبب|Reason/), { target: { value: "اللون مختلف" } });
    fireEvent.click(screen.getByRole("button", { name: /سجّل الطلب|Open request/ }));
    await waitFor(() =>
      expect(returnsApi.createReturn).toHaveBeenCalledWith({ order: "RIV-7", type: "RETURN", reason: "اللون مختلف" }),
    );
  });

  it("Phase 4C: a new request offers receipt and rejection only, never approval", async () => {
    renderPage();
    const row = await screen.findByTestId("return-row");
    expect(within(row).getByText("RIV-1")).toBeInTheDocument();
    expect(within(row).getByTestId("return-action-receive")).toBeInTheDocument();
    expect(within(row).getByTestId("return-action-reject")).toBeInTheDocument();
    expect(within(row).queryByTestId("return-action-approve")).not.toBeInTheDocument();
  });

  it("Phase 4C: marks a request received and reloads the list from the server", async () => {
    renderPage();
    const row = await screen.findByTestId("return-row");
    fireEvent.click(within(row).getByTestId("return-action-receive"));
    fireEvent.click(await screen.findByTestId("return-action-submit"));
    await waitFor(() =>
      expect(returnsApi.runReturnAction).toHaveBeenCalledWith("r1", "receive", { note: undefined, result: undefined }),
    );
    await waitFor(() => expect(returnsApi.getReturns).toHaveBeenCalledTimes(2));
  });

  it("Phase 4C: an inspected return that passed can be approved, with a note", async () => {
    vi.mocked(returnsApi.getReturns).mockResolvedValue({
      total: 1,
      data: [
        {
          id: "r2",
          orderId: "o2",
          type: "RETURN",
          status: "INSPECTED",
          reason: "Too big",
          note: null,
          source: "admin",
          createdAt: "2026-11-05T10:00:00Z",
          receivedAt: "2026-11-06T10:00:00Z",
          inspectedAt: "2026-11-06T11:00:00Z",
          inspectionResult: "PASSED",
          inspectionNote: "Tags on, unworn",
          decidedAt: null,
          order: {
            id: "o2",
            orderNumber: "RIV-2",
            customerName: "Sara",
            shippingPhone: null,
            totalAmount: "300",
            status: "DELIVERED",
          },
        },
      ],
    });
    renderPage();
    const row = await screen.findByTestId("return-row");
    expect(within(row).getByTestId("return-summary")).toHaveTextContent("Tags on, unworn");
    fireEvent.click(within(row).getByTestId("return-action-approve"));
    const submit = await screen.findByTestId("return-action-submit");
    expect(submit).toBeDisabled(); // the note is required
    fireEvent.change(within(screen.getByTestId("return-action-dialog")).getByRole("textbox"), {
      target: { value: "Approved after inspection" },
    });
    fireEvent.click(submit);
    await waitFor(() =>
      expect(returnsApi.runReturnAction).toHaveBeenCalledWith("r2", "approve", {
        note: "Approved after inspection",
        result: undefined,
      }),
    );
  });

  describe("F-04: loading, empty, failed and denied are different states", () => {
    const axiosFailure = (status?: number) => ({
      isAxiosError: true,
      message: "x",
      response: status ? { status, data: {} } : undefined,
    });

    it("a non-empty answer lists the rows and shows neither the empty text nor an error", async () => {
      renderPage();
      expect(await screen.findAllByTestId("return-row")).toHaveLength(1);
      expect(screen.queryByTestId("returns-empty")).not.toBeInTheDocument();
      expect(screen.queryByTestId("returns-error")).not.toBeInTheDocument();
      expect(screen.queryByTestId("returns-denied")).not.toBeInTheDocument();
    });

    it("while the request runs only the loading text shows", async () => {
      let release!: (v: { total: number; data: [] }) => void;
      vi.mocked(returnsApi.getReturns).mockReturnValueOnce(new Promise((r) => (release = r)));
      renderPage();
      expect(await screen.findByTestId("returns-loading")).toBeInTheDocument();
      expect(screen.queryByTestId("returns-empty")).not.toBeInTheDocument();
      release({ total: 0, data: [] });
      expect(await screen.findByTestId("returns-empty")).toBeInTheDocument();
    });

    it("a successful empty answer shows the empty text and no error", async () => {
      vi.mocked(returnsApi.getReturns).mockResolvedValue({ total: 0, data: [] });
      renderPage();
      expect(await screen.findByTestId("returns-empty")).toBeInTheDocument();
      expect(screen.queryByTestId("returns-error")).not.toBeInTheDocument();
    });

    it("a failed request shows an error with retry and NEVER the empty text", async () => {
      vi.mocked(returnsApi.getReturns).mockRejectedValue(axiosFailure(500));
      renderPage();
      const box = await screen.findByTestId("returns-error");
      expect(box).toHaveAttribute("role", "alert");
      expect(within(box).getByRole("button")).toBeInTheDocument();
      expect(screen.queryByTestId("returns-empty")).not.toBeInTheDocument();
      expect(screen.queryByTestId("return-row")).not.toBeInTheDocument();
    });

    it("a network failure (no response) is also an error, not an empty list", async () => {
      vi.mocked(returnsApi.getReturns).mockRejectedValue(axiosFailure());
      renderPage();
      expect(await screen.findByTestId("returns-error")).toBeInTheDocument();
      expect(screen.queryByTestId("returns-empty")).not.toBeInTheDocument();
    });

    it("retry reloads and shows the list when the server answers this time", async () => {
      vi.mocked(returnsApi.getReturns).mockRejectedValueOnce(axiosFailure(503));
      renderPage();
      const box = await screen.findByTestId("returns-error");
      fireEvent.click(within(box).getByRole("button"));
      expect(await screen.findAllByTestId("return-row")).toHaveLength(1);
      expect(screen.queryByTestId("returns-error")).not.toBeInTheDocument();
      expect(returnsApi.getReturns).toHaveBeenCalledTimes(2);
    });

    it.each([401, 403])("a %i answer is a permission message (no retry loop, no empty text)", async (status) => {
      vi.mocked(returnsApi.getReturns).mockRejectedValue(axiosFailure(status));
      renderPage();
      expect(await screen.findByTestId("returns-denied")).toBeInTheDocument();
      expect(screen.queryByTestId("returns-error")).not.toBeInTheDocument();
      expect(screen.queryByTestId("returns-empty")).not.toBeInTheDocument();
    });

    it("a failure after a good load clears the old rows instead of showing them as current", async () => {
      renderPage();
      expect(await screen.findAllByTestId("return-row")).toHaveLength(1);
      vi.mocked(returnsApi.getReturns).mockRejectedValueOnce(axiosFailure(500));
      fireEvent.click(screen.getByRole("tab", { name: /الكل|All/ }));
      fireEvent.click(screen.getAllByRole("tab")[1]);
      expect(await screen.findByTestId("returns-error")).toBeInTheDocument();
      expect(screen.queryByTestId("return-row")).not.toBeInTheDocument();
    });
  });

  it("F-06: a refused create shows the translated message, not the backend English text or its code", async () => {
    vi.mocked(returnsApi.createReturn).mockRejectedValueOnce({
      isAxiosError: true,
      response: {
        status: 400,
        data: { message: "This order already has an open return request", code: "RETURN_ALREADY_OPEN" },
      },
    });
    renderPage("/dashboard/returns?order=RIV-7");
    fireEvent.change(await screen.findByLabelText(/السبب|Reason/), { target: { value: "اللون مختلف" } });
    fireEvent.click(screen.getByRole("button", { name: /سجّل الطلب|Open request/ }));
    const text = await screen.findByText(/مرتجع مفتوح|open return request/i);
    expect(text.textContent).not.toMatch(/RETURN_ALREADY_OPEN/);
  });
});
