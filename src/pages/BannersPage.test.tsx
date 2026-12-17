import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { BannersPage } from "./BannersPage";
import { RoleProvider } from "../context/RoleContext";
import { ToastProvider } from "../components/Toast";
import * as bannersApi from "../api/bannersApi";
import { signInAs } from "../test/session";

vi.mock("../api/bannersApi");

const renderWithProviders = (ui: React.ReactElement) => {
  return render(
    <RoleProvider>
      <ToastProvider>{ui}</ToastProvider>
    </RoleProvider>,
  );
};

describe("BannersPage", () => {
  beforeEach(() => {
    signInAs(); // Phase 4D: the server profile decides (full_admin here)
    vi.clearAllMocks();
  });

  it("renders homepage banners list", async () => {
    vi.spyOn(bannersApi, "getAdminBanners").mockResolvedValueOnce({
      banners: [
        {
          id: "b1",
          title: "عرض الصيف الكبير",
          imageUrl: "https://example.com/banner.png",
          isActive: true,
        },
      ],
      isFallback: false,
    });

    renderWithProviders(<BannersPage />);

    await waitFor(() => {
      expect(screen.getByText("عرض الصيف الكبير")).toBeInTheDocument();
    });
  });
});
