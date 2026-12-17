import React from "react";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { StockPage } from "./StockPage";
import { ToastProvider } from "../components/Toast";
import { RoleProvider } from "../context/RoleContext";
import * as productsApi from "../api/productsApi";
import { signInAs } from "../test/session";

vi.mock("../api/productsApi", async (orig) => ({
  ...(await orig<typeof import("../api/productsApi")>()),
  lookupVariants: vi.fn(),
  updateProductVariant: vi.fn(),
}));

const row = {
  variantId: "v1",
  productId: "p1",
  productName: "Satin Robe",
  productStatus: "ACTIVE",
  sku: "RIV-ROBE-M",
  size: "M",
  colorHex: "#000000",
  stock: 3,
  price: "450.00",
  isAvailable: true,
  updatedAt: "2026-11-05T10:00:00.000Z",
};

const renderPage = () =>
  render(
    <RoleProvider>
      <ToastProvider>
        <StockPage />
      </ToastProvider>
    </RoleProvider>,
  );

describe("StockPage", () => {
  beforeEach(() => {
    signInAs(); // Phase 4D: the server profile decides (full_admin here)
    vi.clearAllMocks();
    vi.mocked(productsApi.lookupVariants).mockResolvedValue([row]);
    vi.mocked(productsApi.updateProductVariant).mockResolvedValue({} as never);
  });

  it("finds a size and saves a corrected quantity after confirmation", async () => {
    renderPage();
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "RIV-ROBE-M" } });
    fireEvent.click(screen.getByRole("button", { name: /بحث|Search/ }));
    await waitFor(() => expect(screen.getAllByTestId("stock-row")).toHaveLength(1));
    expect(productsApi.lookupVariants).toHaveBeenCalledWith("RIV-ROBE-M");

    fireEvent.click(screen.getByRole("button", { name: /قلّل|Minus/ }));
    expect(screen.getByTestId("stock-value")).toHaveTextContent("2");
    fireEvent.click(screen.getByRole("button", { name: /حفظ الكمية|Save quantity/ }));
    const confirmButtons = await screen.findAllByRole("button", { name: /حفظ الكمية|Save quantity/ });
    fireEvent.click(confirmButtons[confirmButtons.length - 1]);
    await waitFor(() =>
      expect(productsApi.updateProductVariant).toHaveBeenCalledWith("p1", "v1", {
        expectedUpdatedAt: "2026-11-05T10:00:00.000Z",
        stock: 2,
      }),
    );
  });
});
