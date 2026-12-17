import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import ErrorBoundary from "./ErrorBoundary";

function Boom(): never {
  throw new Error("SELECT * FROM secret_table failed at /srv/app.js:12");
}

describe("P3-6-P2d-21: ErrorBoundary does not leak internals in production", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("shows the generic text (not error.message) in production", () => {
    vi.stubEnv("DEV", false);
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <ErrorBoundary>
        <Boom />
      </ErrorBoundary>,
    );
    expect(screen.queryByText(/secret_table/)).toBeNull();
    expect(screen.getByText("يرجى محاولة تحديث الصفحة أو التواصل مع الدعم الفني.")).toBeInTheDocument();
  });
});
