import { describe, it, expect, vi, beforeEach } from "vitest";
import apiClient from "./apiClient";
import { uploadVideo, isAllowedVideoFile, MAX_VIDEO_BYTES } from "./uploadApi";
import { createBanner, updateBanner } from "./bannersApi";
import { updateStoreSettings } from "./settingsApi";

vi.mock("./apiClient");

const mp4 = (size = 1024) => {
  const f = new File([new Uint8Array(8)], "hero.mp4", { type: "video/mp4" });
  Object.defineProperty(f, "size", { value: size });
  return f;
};

describe("uploadVideo", () => {
  beforeEach(() => vi.clearAllMocks());

  it("accepts only MP4 and WEBM", () => {
    expect(isAllowedVideoFile(mp4())).toBe(true);
    expect(isAllowedVideoFile(new File([""], "a.webm", { type: "video/webm" }))).toBe(true);
    expect(isAllowedVideoFile(new File([""], "a.mov", { type: "video/quicktime" }))).toBe(false);
    expect(isAllowedVideoFile(new File([""], "a.png", { type: "image/png" }))).toBe(false);
  });

  it("posts the file to /api/v1/upload/video and returns the url", async () => {
    vi.mocked(apiClient.post).mockResolvedValue({ data: { url: "https://res.cloudinary.com/v.mp4" } });
    await expect(uploadVideo(mp4())).resolves.toBe("https://res.cloudinary.com/v.mp4");
    expect(apiClient.post).toHaveBeenCalledWith("/api/v1/upload/video", expect.any(FormData), {
      headers: { "Content-Type": undefined },
    });
  });

  it("rejects files over 20MB without calling the server", async () => {
    await expect(uploadVideo(mp4(MAX_VIDEO_BYTES + 1))).rejects.toThrow();
    expect(apiClient.post).not.toHaveBeenCalled();
  });
});

describe("banner video payload", () => {
  beforeEach(() => vi.clearAllMocks());

  it("sends video urls, and an empty string to remove one", async () => {
    vi.mocked(apiClient.patch).mockResolvedValue({ data: { id: "b1", imageUrl: "x" } });
    await updateBanner("b1", { videoUrl: " https://v/desk.mp4 ", mobileVideoUrl: "" });
    const payload = vi.mocked(apiClient.patch).mock.calls[0][1] as Record<string, unknown>;
    expect(payload.videoUrl).toBe("https://v/desk.mp4");
    expect(payload.mobileVideoUrl).toBe("");
  });

  it("leaves video fields out when they are not part of the change", async () => {
    vi.mocked(apiClient.post).mockResolvedValue({ data: { id: "b1", imageUrl: "x" } });
    await createBanner({ titleAr: "ت", startsAt: "2026-01-01", endsAt: "2026-02-01", imageUrl: "https://i/1.jpg" });
    const payload = vi.mocked(apiClient.post).mock.calls[0][1] as Record<string, unknown>;
    expect(payload).not.toHaveProperty("videoUrl");
    expect(payload).not.toHaveProperty("mobileVideoUrl");
  });
});

describe("brand story image setting", () => {
  beforeEach(() => vi.clearAllMocks());

  it("sends the image url, and an empty string to remove it", async () => {
    vi.mocked(apiClient.patch).mockResolvedValue({ data: { storeName: "RIVÉ" } });
    await updateStoreSettings({ storeName: "RIVÉ", brandStoryImageUrl: "https://i/story.jpg" });
    await updateStoreSettings({ storeName: "RIVÉ", brandStoryImageUrl: "" });
    await updateStoreSettings({ storeName: "RIVÉ" });
    const calls = vi.mocked(apiClient.patch).mock.calls.map((c) => c[1] as Record<string, unknown>);
    expect(calls[0].brandStoryImageUrl).toBe("https://i/story.jpg");
    expect(calls[1].brandStoryImageUrl).toBe("");
    expect(calls[2].brandStoryImageUrl).toBeUndefined();
  });
});
