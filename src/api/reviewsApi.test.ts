import { describe, it, expect, vi, beforeEach } from "vitest";
import apiClient from "./apiClient";
import { getAdminReviews, approveReview, deleteReview } from "./reviewsApi";

vi.mock("./apiClient", () => ({
  default: {
    get: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

describe("reviewsApi", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("fetches admin reviews with filter", async () => {
    const mockReviews = [{ id: "rev-1", rating: 5, comment: "ممتاز جداً", isApproved: true }];
    vi.mocked(apiClient.get).mockResolvedValueOnce({
      data: { items: mockReviews, meta: { total: 1, page: 1, totalPages: 1 } },
    });

    const result = await getAdminReviews(true);
    expect(apiClient.get).toHaveBeenCalledWith("/api/v1/admin/reviews", { params: { isApproved: true } });
    expect(result.reviews).toEqual(mockReviews);
    expect(result.meta?.total).toBe(1);
  });

  it("approves a review", async () => {
    vi.mocked(apiClient.patch).mockResolvedValueOnce({ data: { review: { id: "rev-1", isApproved: true } } });

    const result = await approveReview("rev-1");
    expect(apiClient.patch).toHaveBeenCalledWith("/api/v1/admin/reviews/rev-1/approve", { isApproved: true });
    expect(result.isApproved).toBe(true);
  });

  it("deletes a review", async () => {
    vi.mocked(apiClient.delete).mockResolvedValueOnce({ data: { success: true } });

    await deleteReview("rev-1");
    expect(apiClient.delete).toHaveBeenCalledWith("/api/v1/admin/reviews/rev-1");
  });
});
