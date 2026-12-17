import { describe, it, expect, beforeEach, vi } from "vitest";
import apiClient from "./apiClient";
import {
  getSystemListTypes,
  getSystemListItems,
  createSystemListItem,
  updateSystemListItem,
  deactivateSystemListItem,
  activateSystemListItem,
  deleteSystemListItem,
} from "./systemListsApi";

vi.mock("./apiClient");

describe("systemListsApi", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("fetches system list types", async () => {
    const mockTypes = [
      { key: "categories", nameAr: "أقسام المنتجات" },
      { key: "tags", nameAr: "تصنيفات المنتجات" },
    ];
    vi.mocked(apiClient.get).mockResolvedValueOnce({ data: { data: mockTypes } });

    const result = await getSystemListTypes();
    expect(apiClient.get).toHaveBeenCalledWith("/api/v1/system-lists/types");
    expect(result).toEqual(mockTypes);
  });

  it("fetches system list items for a type with includeInactive", async () => {
    const mockItems = [{ id: "1", key: "jewelry", labelAr: "مجوهرات", sortOrder: 1, isActive: true }];
    vi.mocked(apiClient.get).mockResolvedValueOnce({ data: { data: mockItems } });

    const result = await getSystemListItems("categories");
    expect(apiClient.get).toHaveBeenCalledWith("/api/v1/system-lists/categories/items", {
      params: { includeInactive: true },
    });
    expect(result).toEqual(mockItems);
  });

  it("creates a system list item with strict contract payload (key, labelAr, labelEn, sortOrder)", async () => {
    const input = { key: "perfumes", labelAr: "عطور", labelEn: "Perfumes", sortOrder: 2 };
    const created = { id: "2", ...input, isActive: true };
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: { data: created } });

    const result = await createSystemListItem("categories", input);
    expect(apiClient.post).toHaveBeenCalledWith("/api/v1/system-lists/categories/items", {
      key: "perfumes",
      labelAr: "عطور",
      labelEn: "Perfumes",
      sortOrder: 2,
    });
    expect(result).toEqual(created);
  });

  it("creates a system list item omitting empty labelEn and empty sortOrder", async () => {
    const input = { key: "perfumes", labelAr: "عطور", labelEn: "   ", sortOrder: "" };
    const created = { id: "2", key: "perfumes", labelAr: "عطور", isActive: true };
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: { data: created } });

    const result = await createSystemListItem("categories", input);
    expect(apiClient.post).toHaveBeenCalledWith("/api/v1/system-lists/categories/items", {
      key: "perfumes",
      labelAr: "عطور",
    });
    expect(result).toEqual(created);
  });

  it("updates a system list item with strict contract payload", async () => {
    const input = { labelAr: "عطور فاخرة" };
    const updated = { id: "2", key: "perfumes", labelAr: "عطور فاخرة", isActive: true };
    vi.mocked(apiClient.patch).mockResolvedValueOnce({ data: { data: updated } });

    const result = await updateSystemListItem("2", input);
    expect(apiClient.patch).toHaveBeenCalledWith("/api/v1/system-lists/items/2", {
      labelAr: "عطور فاخرة",
    });
    expect(result).toEqual(updated);
  });

  it("deactivates a system list item using PATCH /deactivate without body", async () => {
    const deactivated = { id: "2", key: "perfumes", labelAr: "عطور", isActive: false };
    vi.mocked(apiClient.patch).mockResolvedValueOnce({ data: { data: deactivated } });

    const result = await deactivateSystemListItem("2");
    expect(apiClient.patch).toHaveBeenCalledWith("/api/v1/system-lists/items/2/deactivate");
    expect(result).toEqual(deactivated);
  });

  it("activates a system list item using PATCH /items/:id with { isActive: true }", async () => {
    const activated = { id: "2", key: "perfumes", labelAr: "عطور", isActive: true };
    vi.mocked(apiClient.patch).mockResolvedValueOnce({ data: { data: activated } });

    const result = await activateSystemListItem("2");
    expect(apiClient.patch).toHaveBeenCalledWith("/api/v1/system-lists/items/2", { isActive: true });
    expect(result).toEqual(activated);
  });

  it("permanently deletes a system list item with DELETE /items/:id", async () => {
    vi.mocked(apiClient.delete).mockResolvedValueOnce({ data: { id: "2", deleted: true } });

    await deleteSystemListItem("2");
    expect(apiClient.delete).toHaveBeenCalledWith("/api/v1/system-lists/items/2");
    expect(apiClient.patch).not.toHaveBeenCalled();
  });
});
