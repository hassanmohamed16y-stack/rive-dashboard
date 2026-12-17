import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import SafeRemoteImage from "./SafeRemoteImage";
import { CouponFormModal } from "./CouponFormModal";

describe("P3-9 P2d-11 SafeRemoteImage", () => {
  it("renders http(s) images with no-referrer and nothing for other schemes", () => {
    const { container, rerender } = render(<SafeRemoteImage src="https://cdn.example/a.png" alt="a" />);
    const img = container.querySelector("img");
    expect(img?.getAttribute("referrerpolicy")).toBe("no-referrer");
    rerender(<SafeRemoteImage src="javascript:alert(1)" alt="a" />);
    expect(container.querySelector("img")).toBeNull();
    rerender(<SafeRemoteImage src="//evil.example/p.gif" alt="a" />);
    expect(container.querySelector("img")).toBeNull();
  });
});

describe("P3-9 P2d-14 coupon form numbers", () => {
  it("a minimum order amount with 3 decimals is not submitted", () => {
    const onSubmit = vi.fn();
    render(<CouponFormModal isOpen onClose={() => {}} onSubmit={onSubmit} />);
    const inputs = screen.getAllByRole("spinbutton") as HTMLInputElement[];
    fireEvent.change(screen.getAllByRole("textbox")[0], { target: { value: "SALE10" } });
    fireEvent.change(inputs[0], { target: { value: "10" } });
    fireEvent.change(inputs[1], { target: { value: "5.123" } });
    fireEvent.submit(inputs[0].closest("form")!);
    expect(onSubmit).not.toHaveBeenCalled();
  });
  it("a normal coupon is still submitted", () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<CouponFormModal isOpen onClose={() => {}} onSubmit={onSubmit} />);
    const inputs = screen.getAllByRole("spinbutton") as HTMLInputElement[];
    fireEvent.change(screen.getAllByRole("textbox")[0], { target: { value: "SALE10" } });
    fireEvent.change(inputs[0], { target: { value: "10" } });
    fireEvent.submit(inputs[0].closest("form")!);
    expect(onSubmit).toHaveBeenCalled();
  });
});
