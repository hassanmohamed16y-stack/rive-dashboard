import { describe, it, expect, vi, beforeEach } from "vitest";
import apiClient from "./apiClient";
import { getAdminBanners, createBanner, updateBanner, deleteBanner } from "./bannersApi";

vi.mock("./apiClient");

describe("bannersApi", () => {
  beforeEach(() => vi.clearAllMocks());

  it("fetches admin banners from backend", async () => {
    const mockBanners = [{ id: "b1", titleAr: "Summer Sale", imageUrl: "https://example.com/b1.png", sortOrder: 0 }];
    vi.mocked(apiClient.get).mockResolvedValueOnce({ data: { items: mockBanners } });

    const res = await getAdminBanners();
    expect(res.banners).toEqual([
      { id: "b1", titleAr: "Summer Sale", title: "Summer Sale", imageUrl: "https://example.com/b1.png", sortOrder: 0 },
    ]);
    expect(apiClient.get).toHaveBeenCalledWith("/api/v1/banners/admin");
  });

  it("creates banner with contract body", async () => {
    const newBanner = {
      titleAr: "New Banner",
      startsAt: "2025-01-01T00:00:00.000Z",
      endsAt: "2025-12-31T23:59:59.000Z",
      imageUrl: "https://example.com/b2.png",
      linkUrl: "/sale",
      sortOrder: 0,
      isActive: true,
    };
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: { id: "b2", ...newBanner } });

    await createBanner(newBanner);
    expect(apiClient.post).toHaveBeenCalledWith("/api/v1/banners", newBanner);
  });

  it("updates banner with contract body", async () => {
    vi.mocked(apiClient.patch).mockResolvedValueOnce({ data: { id: "b1", titleAr: "Updated Banner Title" } });

    await updateBanner("b1", { titleAr: "Updated Banner Title" });
    expect(apiClient.patch).toHaveBeenCalledWith("/api/v1/banners/b1", { titleAr: "Updated Banner Title" });
  });

  it("deletes banner", async () => {
    vi.mocked(apiClient.delete).mockResolvedValueOnce({ data: { success: true } });
    await deleteBanner("b1");
    expect(apiClient.delete).toHaveBeenCalledWith("/api/v1/banners/b1");
  });
});
