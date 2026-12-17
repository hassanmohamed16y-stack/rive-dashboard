import { describe, it, expect } from "vitest";
import { calculateCustomerCategory } from "./customerUtils";
import { type Order } from "../api/ordersApi";

describe("Customer Utils", () => {
  it("should categorize customer as VIP when orders count is 5 or more", () => {
    const orders: Order[] = Array.from({ length: 5 }, (_, i) => ({
      id: `${i + 1}`,
      orderNumber: `#100${i + 1}`,
      customer: { name: "VIP User", email: "vip@example.com" },
      items: [],
      status: "delivered",
      paymentStatus: "paid",
      totalAmount: 1000,
      currency: "ج.م",
      createdAt: new Date(Date.now() - (10 - i) * 86400000).toISOString(),
      updatedAt: new Date().toISOString(),
      history: [],
    }));

    const category = calculateCustomerCategory(orders);
    expect(category.key).toBe("vip");
    expect(category.label).toContain("مميز");
  });

  it("should categorize customer as Regular when first order is older than 30 days and last order is recent", () => {
    const fortyDaysAgo = new Date(Date.now() - 40 * 86400000).toISOString();
    const tenDaysAgo = new Date(Date.now() - 10 * 86400000).toISOString();

    const orders: Order[] = [
      {
        id: "1",
        orderNumber: "#1001",
        customer: { name: "Reg User", email: "reg@example.com" },
        items: [],
        status: "delivered",
        paymentStatus: "paid",
        totalAmount: 1500,
        currency: "ج.م",
        createdAt: fortyDaysAgo,
        updatedAt: fortyDaysAgo,
        history: [],
      },
      {
        id: "2",
        orderNumber: "#1002",
        customer: { name: "Reg User", email: "reg@example.com" },
        items: [],
        status: "delivered",
        paymentStatus: "paid",
        totalAmount: 1500,
        currency: "ج.م",
        createdAt: tenDaysAgo,
        updatedAt: tenDaysAgo,
        history: [],
      },
    ];

    const category = calculateCustomerCategory(orders);
    expect(category.key).toBe("regular");
  });

  it("should categorize customer as New when first order is within 30 days and orders count is under 5", () => {
    const orders: Order[] = [
      {
        id: "1",
        orderNumber: "#1001",
        customer: { name: "New User", email: "new@example.com" },
        items: [],
        status: "pending",
        paymentStatus: "pending",
        totalAmount: 200,
        currency: "ج.م",
        createdAt: new Date(Date.now() - 5 * 86400000).toISOString(),
        updatedAt: new Date().toISOString(),
        history: [],
      },
    ];

    const category = calculateCustomerCategory(orders);
    expect(category.key).toBe("new");
  });
});
