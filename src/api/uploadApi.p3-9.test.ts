import { describe, it, expect } from "vitest";
import { isAllowedImageFile, isAllowedVideoFile } from "./uploadApi";

const f = (name: string, type: string) => new File(["x"], name, { type });

describe("P3-9 P2d-20 upload type checks need MIME and extension to agree", () => {
  it("images: a renamed/forged file is refused", () => {
    expect(isAllowedImageFile(f("a.png", "image/png"))).toBe(true);
    expect(isAllowedImageFile(f("a.exe", "image/png"))).toBe(false);
    expect(isAllowedImageFile(f("a.png", "application/x-msdownload"))).toBe(false);
    expect(isAllowedImageFile(f("a.png", "text/html"))).toBe(false);
  });
  it("images: an empty MIME (some Android browsers) falls back to the extension, and vice versa", () => {
    expect(isAllowedImageFile(f("a.jpg", ""))).toBe(true);
    expect(isAllowedImageFile(f("a.exe", ""))).toBe(false);
    expect(isAllowedImageFile(f("noext", "image/png"))).toBe(true);
    expect(isAllowedImageFile(f("noext", ""))).toBe(false);
  });
  it("videos: mp4/webm only, MIME and extension must agree", () => {
    expect(isAllowedVideoFile(f("a.mp4", "video/mp4"))).toBe(true);
    expect(isAllowedVideoFile(f("a.webm", ""))).toBe(true);
    expect(isAllowedVideoFile(f("a.exe", "video/mp4"))).toBe(false);
    expect(isAllowedVideoFile(f("a.mp4", "application/zip"))).toBe(false);
    expect(isAllowedVideoFile(f("a.mov", "video/quicktime"))).toBe(false);
  });
});
