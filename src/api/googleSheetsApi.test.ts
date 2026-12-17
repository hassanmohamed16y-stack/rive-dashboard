import { beforeEach, describe, expect, it, vi } from "vitest";
import apiClient from "./apiClient";
import { testGoogleSheetsIntegration } from "./googleSheetsApi";

vi.mock("./apiClient", () => ({ default: { post: vi.fn() } }));

describe("googleSheetsApi.testGoogleSheetsIntegration", () => {
  beforeEach(() => {
    vi.mocked(apiClient.post).mockReset();
  });

  it("posts an empty body: the backend takes only an optional rowData and rejects every other key", async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: { success: true, updatedRange: "Sheet1!A2" } });
    const res = await testGoogleSheetsIntegration();
    expect(apiClient.post).toHaveBeenCalledTimes(1);
    expect(apiClient.post).toHaveBeenCalledWith("/api/v1/admin/integrations/google-sheets/test", {});
    expect(res.success).toBe(true);
  });

  it("turns a backend refusal into an Error carrying the backend message", async () => {
    vi.mocked(apiClient.post).mockRejectedValueOnce({
      response: { data: { message: "credentials are not configured" } },
    });
    await expect(testGoogleSheetsIntegration()).rejects.toThrow("credentials are not configured");
  });
});
