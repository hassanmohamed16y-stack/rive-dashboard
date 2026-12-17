import { describe, it, expect, beforeEach, vi } from "vitest";
import apiClient from "./apiClient";
import suppliersApi, {
  getSuppliers,
  createSupplier,
  getSupplierById,
  updateSupplier,
  deleteSupplier,
} from "./suppliersApi";

vi.mock("./apiClient", () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

describe("Suppliers API", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("getSuppliers", () => {
    it("fetches suppliers with default pagination parameters", async () => {
      const mockResponse = {
        data: {
          data: [
            {
              id: "sup-1",
              name: "مورد 1",
              createdAt: "2025-01-01T00:00:00Z",
              updatedAt: "2025-01-01T00:00:00Z",
            },
          ],
          meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
        },
      };

      (apiClient.get as ReturnType<typeof vi.fn>).mockResolvedValueOnce(mockResponse);

      const result = await getSuppliers();

      expect(apiClient.get).toHaveBeenCalledWith("/api/v1/admin/suppliers", {
        params: { page: 1, limit: 20, search: undefined },
      });
      expect(result.data).toHaveLength(1);
      expect(result.meta.total).toBe(1);
    });

    it("passes search param when provided", async () => {
      const mockResponse = {
        data: {
          data: [],
          meta: { page: 1, limit: 10, total: 0, totalPages: 0 },
        },
      };

      (apiClient.get as ReturnType<typeof vi.fn>).mockResolvedValueOnce(mockResponse);

      await getSuppliers({ page: 1, limit: 10, search: " النيل " });

      expect(apiClient.get).toHaveBeenCalledWith("/api/v1/admin/suppliers", {
        params: { page: 1, limit: 10, search: "النيل" },
      });
    });
  });

  describe("createSupplier", () => {
    it("sends cleaned payload and omits empty optional fields", async () => {
      const mockCreated = {
        id: "sup-2",
        name: "مورد النسيج",
        email: "info@textile.eg",
        createdAt: "2025-01-01T00:00:00Z",
        updatedAt: "2025-01-01T00:00:00Z",
      };

      (apiClient.post as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ data: mockCreated });

      const result = await createSupplier({
        name: "  مورد النسيج  ",
        email: "info@textile.eg",
        phone: "   ",
        address: "",
        notes: undefined,
      });

      expect(apiClient.post).toHaveBeenCalledWith("/api/v1/admin/suppliers", {
        name: "مورد النسيج",
        email: "info@textile.eg",
      });
      expect(result.id).toBe("sup-2");
    });

    it("throws error if name is empty", async () => {
      await expect(createSupplier({ name: "   " })).rejects.toThrow("اسم المورد مطلوب ولا يمكن أن يكون فارغاً.");
    });
  });

  describe("getSupplierById", () => {
    it("fetches supplier details by ID", async () => {
      const mockSupplier = { id: "sup-10", name: "مورد المحلة" };
      (apiClient.get as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ data: mockSupplier });

      const result = await getSupplierById("sup-10");

      expect(apiClient.get).toHaveBeenCalledWith("/api/v1/admin/suppliers/sup-10");
      expect(result.name).toBe("مورد المحلة");
    });
  });

  describe("updateSupplier", () => {
    it("sends updated fields and sends null for emptied optional fields (P3-9 P2d-19, intentional change)", async () => {
      const mockUpdated = { id: "sup-1", name: "اسم جديد" };
      (apiClient.patch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ data: mockUpdated });

      const result = await updateSupplier("sup-1", {
        name: "اسم جديد",
        phone: "0100000000",
        contactName: "  ",
      });

      expect(apiClient.patch).toHaveBeenCalledWith("/api/v1/admin/suppliers/sup-1", {
        name: "اسم جديد",
        phone: "0100000000",
        contactName: null,
      });
      expect(result.name).toBe("اسم جديد");
    });

    it("throws error when name is updated to empty string", async () => {
      await expect(updateSupplier("sup-1", { name: "  " })).rejects.toThrow("اسم المورد لا يمكن أن يكون فارغاً.");
    });
  });

  describe("deleteSupplier", () => {
    it("performs soft delete on supplier", async () => {
      const mockDeleted = { id: "sup-1", name: "مورد ملغي", deletedAt: "2025-01-01T12:00:00Z" };
      (apiClient.delete as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ data: mockDeleted });

      const result = await deleteSupplier("sup-1");

      expect(apiClient.delete).toHaveBeenCalledWith("/api/v1/admin/suppliers/sup-1");
      expect(result.deletedAt).toBe("2025-01-01T12:00:00Z");
    });
  });

  it("exports default module correctly", () => {
    expect(suppliersApi.getSuppliers).toBe(getSuppliers);
  });
});
