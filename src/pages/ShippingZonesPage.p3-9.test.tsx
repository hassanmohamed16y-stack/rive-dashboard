import React from "react";
import { render, waitFor, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import ShippingZonesPage from "./ShippingZonesPage";
import * as zonesApi from "../api/shippingZonesApi";
import { ToastProvider } from "../components/Toast";

vi.mock("../api/shippingZonesApi");
vi.mock("../context/RoleContext", () => ({
  useRole: () => ({ currentRole: "full_admin", hasPermission: () => true }),
}));

describe("P3-9 P2d-14: an empty price is not saved as free shipping", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(zonesApi.getAdminShippingZones).mockResolvedValue([]);
    vi.mocked(zonesApi.createShippingZone).mockResolvedValue({} as never);
  });

  it("rejects '' and a 3-decimal price, accepts a normal price", async () => {
    const { container } = render(
      <ToastProvider>
        <ShippingZonesPage />
      </ToastProvider>,
    );
    await waitFor(() => expect(zonesApi.getAdminShippingZones).toHaveBeenCalled());
    fireEvent.click(container.querySelector("button.btn-primary")!);
    const form = await waitFor(() => {
      const f = container.querySelector("form");
      expect(f).not.toBeNull();
      return f!;
    });
    fireEvent.change(form.querySelector('input[type="text"]')!, { target: { value: "القاهرة" } });
    const price = form.querySelector('input[type="number"]') as HTMLInputElement;
    for (const bad of ["", "5.123"]) {
      fireEvent.change(price, { target: { value: bad } });
      fireEvent.submit(form);
    }
    expect(zonesApi.createShippingZone).not.toHaveBeenCalled();
    fireEvent.change(price, { target: { value: "45.5" } });
    fireEvent.submit(form);
    await waitFor(() =>
      expect(zonesApi.createShippingZone).toHaveBeenCalledWith(expect.objectContaining({ price: 45.5 })),
    );
  });
});
