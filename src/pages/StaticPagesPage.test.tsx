import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { StaticPagesPage } from "./StaticPagesPage";
import { RoleProvider } from "../context/RoleContext";
import { ToastProvider } from "../components/Toast";
import * as staticPagesApi from "../api/staticPagesApi";
import { signInAs } from "../test/session";

vi.mock("../api/staticPagesApi");

const renderWithProviders = (ui: React.ReactElement) => {
  return render(
    <RoleProvider>
      <ToastProvider>{ui}</ToastProvider>
    </RoleProvider>,
  );
};

describe("StaticPagesPage", () => {
  beforeEach(() => {
    signInAs(); // Phase 4D: the server profile decides (full_admin here)
    vi.clearAllMocks();
  });

  it("renders static content pages table", async () => {
    vi.spyOn(staticPagesApi, "getStaticPages").mockResolvedValueOnce({
      pages: [
        {
          id: "p1",
          title: "سياسة الخصوصية",
          slug: "privacy-policy",
          content: "نحن نهتم بخصوصيتك",
          isPublished: true,
        },
      ],
      isFallback: false,
    });

    renderWithProviders(<StaticPagesPage />);

    await waitFor(() => {
      expect(screen.getByText("سياسة الخصوصية")).toBeInTheDocument();
      expect(screen.getByText("/privacy-policy")).toBeInTheDocument();
    });
  });

  it("renders clear error message when getStaticPages rejects", async () => {
    vi.spyOn(staticPagesApi, "getStaticPages").mockRejectedValueOnce(new Error("Network Error"));

    renderWithProviders(<StaticPagesPage />);

    await waitFor(() => {
      expect(screen.getAllByText(/Network Error/i).length).toBeGreaterThan(0);
    });
  });
});
