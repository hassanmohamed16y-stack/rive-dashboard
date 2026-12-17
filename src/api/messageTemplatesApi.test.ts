import { describe, it, expect, vi, beforeEach } from "vitest";
import apiClient from "./apiClient";
import { getMessageTemplates, updateMessageTemplate } from "./messageTemplatesApi";

vi.mock("./apiClient");

describe("messageTemplatesApi", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("getMessageTemplates returns templates when request succeeds", async () => {
    const mockTemplates = [{ id: "1", key: "order_confirmed", channel: "email", bodyAr: "Hello {{customerName}}" }];
    vi.mocked(apiClient.get).mockResolvedValueOnce({ data: mockTemplates });

    const res = await getMessageTemplates();
    expect(res.templates).toEqual(mockTemplates);
    expect(res.isFallback).toBe(false);
    expect(apiClient.get).toHaveBeenCalledWith("/api/v1/message-templates");
  });

  it("getMessageTemplates throws error on server failure", async () => {
    vi.mocked(apiClient.get).mockRejectedValue(new Error("Network Error"));

    await expect(getMessageTemplates()).rejects.toThrow("Network Error");
  });

  it("updateMessageTemplate sends patch request with whitelisted fields only", async () => {
    const updated = { id: "1", key: "order_confirmed", channel: "email", bodyAr: "Updated body" };
    vi.mocked(apiClient.patch).mockResolvedValueOnce({ data: updated });

    const res = await updateMessageTemplate("order_confirmed", {
      subject: "New Subject",
      bodyAr: "Updated body",
      isActive: true,
    });
    expect(res).toEqual(updated);
    expect(apiClient.patch).toHaveBeenCalledWith("/api/v1/message-templates/order_confirmed", {
      subject: "New Subject",
      bodyAr: "Updated body",
      isActive: true,
    });
  });
});
