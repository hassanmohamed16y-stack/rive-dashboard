import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import React from "react";
import StatusBadge from "./StatusBadge";

describe("StatusBadge Component", () => {
  it("renders order status delivered correctly", () => {
    render(<StatusBadge status="delivered" label="تم التسليم" />);
    expect(screen.getByText("تم التسليم")).toBeInTheDocument();
  });

  it("renders payment status paid correctly", () => {
    render(<StatusBadge status="paid" label="تم الدفع" />);
    expect(screen.getByText("تم الدفع")).toBeInTheDocument();
  });

  it("renders refunded status correctly", () => {
    render(<StatusBadge status="refunded" label="مسترجع" />);
    expect(screen.getByText("مسترجع")).toBeInTheDocument();
  });
});

describe("P3-6-P2d-2 StatusBadge never paints a negative status green", () => {
  const GREEN = "5E8C6A";
  const RED = "A94438";
  const cls = (status: string) => {
    const { container } = render(<StatusBadge status={status} label={`L-${status}`} />);
    return container.innerHTML;
  };
  it.each(["inactive", "unpaid", "غير نشط", "غير مدفوع", "not_active", "Inactive"])("%s is red, not green", (s) => {
    const html = cls(s);
    expect(html).toContain(RED);
    expect(html).not.toContain(GREEN);
  });
  it.each(["active", "paid", "نشط", "مدفوع"])("%s stays green", (s) => {
    const html = cls(s);
    expect(html).toContain(GREEN);
    expect(html).not.toContain(RED);
  });
});
