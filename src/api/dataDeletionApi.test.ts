import { describe, it, expect, vi, beforeEach } from "vitest";
import apiClient from "./apiClient";
import { getDataDeletionRequests, approveDataDeletionRequest, rejectDataDeletionRequest } from "./dataDeletionApi";

vi.mock("./apiClient");

describe("dataDeletionApi", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("calls GET /api/v1/admin/data-deletion-requests with status filter and pagination", async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce({
      data: {
        data: [
          {
            id: "req-1",
            userId: "u1",
            status: "PENDING",
            reason: "Privacy",
            createdAt: "2025-01-01T00:00:00Z",
            user: { id: "u1", email: "u1@test.com", fullName: "User One" },
          },
        ],
        meta: { total: 1, page: 1, limit: 10, totalPages: 1 },
      },
    });

    const res = await getDataDeletionRequests({ page: 1, limit: 10, status: "PENDING" });

    expect(apiClient.get).toHaveBeenCalledWith("/api/v1/admin/data-deletion-requests", {
      params: { page: 1, limit: 10, status: "PENDING" },
    });
    expect(res.requests).toHaveLength(1);
    expect(res.total).toBe(1);
  });

  it("calls PATCH /api/v1/admin/data-deletion-requests/:id/approve with no body", async () => {
    vi.mocked(apiClient.patch).mockResolvedValueOnce({
      data: { id: "req-1", status: "APPROVED" },
    });

    const res = await approveDataDeletionRequest("req-1");

    expect(apiClient.patch).toHaveBeenCalledWith("/api/v1/admin/data-deletion-requests/req-1/approve");
    expect(res.status).toBe("APPROVED");
  });

  it("calls PATCH /api/v1/admin/data-deletion-requests/:id/reject with strictly reason body", async () => {
    vi.mocked(apiClient.patch).mockResolvedValueOnce({
      data: { id: "req-1", status: "REJECTED", adminNotes: "Duplicate request" },
    });

    const res = await rejectDataDeletionRequest("req-1", "Duplicate request");

    expect(apiClient.patch).toHaveBeenCalledWith("/api/v1/admin/data-deletion-requests/req-1/reject", {
      adminNotes: "Duplicate request",
    });
    expect(res.status).toBe("REJECTED");
  });
});
