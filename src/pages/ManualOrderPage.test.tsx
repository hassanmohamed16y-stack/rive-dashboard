import { describe, it, expect } from "vitest";
import { calcManualTotals } from "./ManualOrderPage";

const line = { variantId: "v1", label: "x", unitPrice: 300, stock: 5, quantity: 2 };

describe("calcManualTotals", () => {
  it("adds shipping and subtracts discount", () => {
    expect(calcManualTotals([line], 100, 50)).toEqual({ subtotal: 600, appliedDiscount: 100, total: 550 });
  });
  it("caps the discount at the subtotal", () => {
    expect(calcManualTotals([line], 9999, 0).total).toBe(0);
  });
});
