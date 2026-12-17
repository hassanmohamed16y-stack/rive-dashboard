import { describe, it, expect } from "vitest";
import { render, screen, act } from "@testing-library/react";
import "../i18n/i18n";
import { OfflineBanner } from "./OfflineBanner";

describe("OfflineBanner", () => {
  it("appears when the connection drops and goes away when it is back", () => {
    render(<OfflineBanner />);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();

    act(() => {
      window.dispatchEvent(new Event("offline"));
    });
    expect(screen.getByRole("status")).toHaveTextContent("مفيش إنترنت");

    act(() => {
      window.dispatchEvent(new Event("online"));
    });
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });
});
