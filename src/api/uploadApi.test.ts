import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import apiClient from "./apiClient";
import {
  isAllowedImageFile,
  isGifFile,
  uploadImageDetailed,
  uploadImage,
  processImageIfNeeded,
  changeExtension,
} from "./uploadApi";

vi.mock("./apiClient");

describe("uploadApi", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    // Default mock for createImageBitmap in jsdom
    vi.stubGlobal(
      "createImageBitmap",
      vi.fn().mockResolvedValue({
        width: 1000,
        height: 1000,
        close: vi.fn(),
      }),
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  describe("isGifFile", () => {
    it("identifies gif files by mime type or extension", () => {
      const gifMime = new File([""], "photo.gif", { type: "image/gif" });
      const gifExt = new File([""], "ANiMaTiON.GIF", { type: "application/octet-stream" });
      const jpg = new File([""], "photo.jpg", { type: "image/jpeg" });

      expect(isGifFile(gifMime)).toBe(true);
      expect(isGifFile(gifExt)).toBe(true);
      expect(isGifFile(jpg)).toBe(false);
    });
  });

  describe("isAllowedImageFile", () => {
    it("returns true for JPEG, PNG, WEBP", () => {
      const jpg = new File([""], "photo.jpg", { type: "image/jpeg" });
      const png = new File([""], "photo.png", { type: "image/png" });
      const webp = new File([""], "photo.webp", { type: "image/webp" });

      expect(isAllowedImageFile(jpg)).toBe(true);
      expect(isAllowedImageFile(png)).toBe(true);
      expect(isAllowedImageFile(webp)).toBe(true);
    });

    it("returns false for GIF files", () => {
      const gif = new File([""], "photo.gif", { type: "image/gif" });
      expect(isAllowedImageFile(gif)).toBe(false);
    });

    it("returns true when file.type is empty or generic but extension is allowed", () => {
      const androidPng = new File(["data"], "screenshot.png", { type: "" });
      const androidJpg = new File(["data"], "photo.JPG", { type: "application/octet-stream" });
      const androidWebp = new File(["data"], "image.webp", { type: "" });

      expect(isAllowedImageFile(androidPng)).toBe(true);
      expect(isAllowedImageFile(androidJpg)).toBe(true);
      expect(isAllowedImageFile(androidWebp)).toBe(true);
    });

    it("returns false for disallowed files", () => {
      const pdf = new File(["pdf data"], "doc.pdf", { type: "application/pdf" });
      const exe = new File(["exe data"], "app.exe", { type: "" });

      expect(isAllowedImageFile(pdf)).toBe(false);
      expect(isAllowedImageFile(exe)).toBe(false);
    });
  });

  describe("changeExtension", () => {
    it("changes or appends extension correctly", () => {
      expect(changeExtension("photo.png", "jpg")).toBe("photo.jpg");
      expect(changeExtension("banner.jpeg", "webp")).toBe("banner.webp");
      expect(changeExtension("my.file.name.png", "jpg")).toBe("my.file.name.jpg");
      expect(changeExtension("noext", "jpg")).toBe("noext.jpg");
    });
  });

  describe("processImageIfNeeded", () => {
    const setupCanvasMock = (opts: {
      width?: number;
      height?: number;
      hasTransparency?: boolean;
      toBlobSizes?: number[];
    }) => {
      const width = opts.width ?? 2000;
      const height = opts.height ?? 1000;
      const hasTransparency = opts.hasTransparency ?? false;
      const toBlobSizes = opts.toBlobSizes ?? [500000];

      let blobCallIndex = 0;

      vi.stubGlobal(
        "createImageBitmap",
        vi.fn().mockResolvedValue({
          width,
          height,
          close: vi.fn(),
        }),
      );

      const toBlobCalls: Array<{ mimeType: string; quality: number }> = [];

      const mockCanvas = {
        width: 0,
        height: 0,
        getContext: vi.fn().mockReturnValue({
          drawImage: vi.fn(),
          getImageData: vi.fn().mockReturnValue({
            data: new Uint8Array(100).map((_, idx) => (idx % 4 === 3 && hasTransparency ? 128 : 255)),
          }),
        }),
        toBlob: vi.fn((callback: (blob: Blob | null) => void, mimeType: string, quality: number) => {
          toBlobCalls.push({ mimeType, quality });
          const size = toBlobSizes[blobCallIndex] ?? toBlobSizes[toBlobSizes.length - 1];
          blobCallIndex++;
          const blob = new Blob([new Uint8Array(size)], { type: mimeType });
          callback(blob);
        }),
      };

      const origCreateElement = document.createElement.bind(document);
      vi.spyOn(document, "createElement").mockImplementation((tagName: string) => {
        if (tagName.toLowerCase() === "canvas") {
          return mockCanvas as unknown as HTMLCanvasElement;
        }
        return origCreateElement(tagName);
      });

      return { mockCanvas, toBlobCalls };
    };

    it("passes small files (<= 1MB and longest side <= 1600px) through unchanged", async () => {
      setupCanvasMock({ width: 1200, height: 800 });
      const smallFile = new File(["small data"], "small.jpg", { type: "image/jpeg" });
      Object.defineProperty(smallFile, "size", { value: 500 * 1024 });

      const result = await processImageIfNeeded(smallFile);
      expect(result).toBe(smallFile);
    });

    it("resizes large dimensions (>1600px) down to 1600px max side as JPEG with quality 0.82", async () => {
      const { mockCanvas, toBlobCalls } = setupCanvasMock({ width: 3200, height: 1600, toBlobSizes: [800000] });
      const largeFile = new File(["data"], "heavy.jpg", { type: "image/jpeg" });
      Object.defineProperty(largeFile, "size", { value: 500 * 1024 });

      const result = await processImageIfNeeded(largeFile);

      // Longest side 3200 -> scaled down by 0.5 to 1600 x 800
      expect(mockCanvas.width).toBe(1600);
      expect(mockCanvas.height).toBe(800);
      expect(toBlobCalls).toHaveLength(1);
      expect(toBlobCalls[0]).toEqual({ mimeType: "image/jpeg", quality: 0.82 });
      expect(result.name).toBe("heavy.jpg");
      expect(result.type).toBe("image/jpeg");
    });

    it("exports transparent PNG as WEBP with quality 0.85 and .webp extension", async () => {
      const { toBlobCalls } = setupCanvasMock({
        width: 2000,
        height: 2000,
        hasTransparency: true,
        toBlobSizes: [600000],
      });
      const pngFile = new File(["data"], "logo.png", { type: "image/png" });
      Object.defineProperty(pngFile, "size", { value: 2 * 1024 * 1024 });

      const result = await processImageIfNeeded(pngFile);

      expect(toBlobCalls[0]).toEqual({ mimeType: "image/webp", quality: 0.85 });
      expect(result.name).toBe("logo.webp");
      expect(result.type).toBe("image/webp");
    });

    it("retries with quality 0.6 and max side 1200px if initial compressed size exceeds 4MB", async () => {
      const { mockCanvas, toBlobCalls } = setupCanvasMock({
        width: 2400,
        height: 1800,
        toBlobSizes: [4.5 * 1024 * 1024, 2 * 1024 * 1024], // 1st attempt 4.5MB (>4MB), 2nd attempt 2MB
      });

      const bigFile = new File(["data"], "huge.jpg", { type: "image/jpeg" });
      Object.defineProperty(bigFile, "size", { value: 8 * 1024 * 1024 });

      const result = await processImageIfNeeded(bigFile);

      expect(toBlobCalls).toHaveLength(2);
      expect(toBlobCalls[0]).toEqual({ mimeType: "image/jpeg", quality: 0.82 });
      expect(toBlobCalls[1]).toEqual({ mimeType: "image/jpeg", quality: 0.6 });
      expect(mockCanvas.width).toBe(1200); // 2400 scaled down to max side 1200
      expect(result.size).toBe(2 * 1024 * 1024);
    });

    it("throws clear Arabic error if file remains > 4MB after retry", async () => {
      setupCanvasMock({
        width: 3000,
        height: 2000,
        toBlobSizes: [5 * 1024 * 1024, 4.2 * 1024 * 1024], // Both attempts > 4MB
      });

      const oversizedFile = new File(["data"], "giant.jpg", { type: "image/jpeg" });
      Object.defineProperty(oversizedFile, "size", { value: 10 * 1024 * 1024 });

      await expect(processImageIfNeeded(oversizedFile)).rejects.toThrow("الصورة كبيرة جدا، اختر صورة أصغر");
    });
  });

  describe("uploadImageDetailed", () => {
    it('sends multipart request with field "file", attached File object, and Content-Type: undefined', async () => {
      const originalFile = new File(["dummy content"], "test-android-shot.png", { type: "image/png" });
      const mockResponse = {
        data: {
          url: "https://cdn.example.com/uploads/test-android-shot.png",
          publicId: "uploads/test-android-shot",
        },
      };

      vi.mocked(apiClient.post).mockResolvedValueOnce(mockResponse);

      const res = await uploadImageDetailed(originalFile);

      expect(res.url).toBe("https://cdn.example.com/uploads/test-android-shot.png");
      expect(res.publicId).toBe("uploads/test-android-shot");

      expect(apiClient.post).toHaveBeenCalledTimes(1);
      const [url, formData, config] = vi.mocked(apiClient.post).mock.calls[0];

      expect(url).toBe("/api/v1/upload/image");
      expect(formData).toBeInstanceOf(FormData);

      const attachedFile = (formData as FormData).get("file") as File;
      expect(attachedFile).toBeDefined();
      expect(attachedFile.name).toBe(originalFile.name);

      // Verify Content-Type is explicitly set to undefined so Axios/browser populates multipart boundary
      expect(config?.headers?.["Content-Type"]).toBeUndefined();
    });

    it("throws clear error when GIF file is uploaded", async () => {
      const gifFile = new File(["gif data"], "animation.gif", { type: "image/gif" });

      await expect(uploadImageDetailed(gifFile)).rejects.toThrow(
        "ملفات GIF غير مدعومة. يرجى اختيار صورة بصيغة JPEG أو PNG أو WEBP.",
      );
    });

    it("throws error when file type/extension is invalid", async () => {
      const invalidFile = new File(["text"], "file.txt", { type: "text/plain" });

      await expect(uploadImageDetailed(invalidFile)).rejects.toThrow(
        "نوع الملف غير مدعوم. الأنواع المسموحة هي JPEG, PNG, WEBP.",
      );
    });
  });

  describe("uploadImage", () => {
    it("returns the uploaded image URL string directly", async () => {
      const originalFile = new File(["image bytes"], "photo.jpg", { type: "image/jpeg" });
      vi.mocked(apiClient.post).mockResolvedValueOnce({
        data: {
          imageUrl: "https://cdn.example.com/uploads/photo.jpg",
        },
      });

      const url = await uploadImage(originalFile);
      expect(url).toBe("https://cdn.example.com/uploads/photo.jpg");
    });
  });
});
