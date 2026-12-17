import { describe, it, expect, vi, beforeEach } from "vitest";
import apiClient from "./apiClient";
import { getStaticPages, updateStaticPage } from "./staticPagesApi";

vi.mock("./apiClient");

describe("staticPagesApi", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("getStaticPages returns pages array when call succeeds with array", async () => {
    const mockPages = [{ id: "p1", titleAr: "سياسة الخصوصية", slug: "privacy-policy", contentAr: "Sample text" }];
    vi.mocked(apiClient.get).mockResolvedValueOnce({ data: mockPages });

    const res = await getStaticPages();
    expect(res.pages).toEqual(mockPages);
    expect(res.isFallback).toBe(false);
    expect(apiClient.get).toHaveBeenCalledWith("/api/v1/static-pages");
  });

  it("getStaticPages handles staticPages key in response object", async () => {
    const mockPages = [{ id: "p1", titleAr: "من نحن", slug: "about-us", contentAr: "Sample text" }];
    vi.mocked(apiClient.get).mockResolvedValueOnce({ data: { staticPages: mockPages } });

    const res = await getStaticPages();
    expect(res.pages).toEqual(mockPages);
    expect(res.isFallback).toBe(false);
  });

  it("getStaticPages throws error on network or server failure without fallback", async () => {
    vi.mocked(apiClient.get).mockRejectedValue(new Error("Server Error"));

    await expect(getStaticPages()).rejects.toThrow("Server Error");
  });

  it("getStaticPages returns empty array if server returns empty list", async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce({ data: [] });

    const res = await getStaticPages();
    expect(res.pages).toEqual([]);
    expect(res.isFallback).toBe(false);
  });

  it("updateStaticPage sends patch request with whitelisted fields only", async () => {
    const updated = { id: "p1", titleAr: "Updated Title", contentAr: "New text", isPublished: true };
    vi.mocked(apiClient.patch).mockResolvedValueOnce({ data: updated });

    const res = await updateStaticPage("p1", { titleAr: "Updated Title", contentAr: "New text", isPublished: true });
    expect(res).toEqual(updated);
    expect(apiClient.patch).toHaveBeenCalledWith("/api/v1/static-pages/p1", {
      titleAr: "Updated Title",
      contentAr: "New text",
      isPublished: true,
    });
  });
});
