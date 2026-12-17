import { describe, it, expect, vi } from "vitest";
import { copyText } from "./clipboard";

describe("P3-6-P2d-10: copyText reports the real outcome", () => {
  it("returns true only after writeText resolves", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    await expect(copyText("abc")).resolves.toBe(true);
    expect(writeText).toHaveBeenCalledWith("abc");
  });
  it("returns false when the browser refuses (no false success toast)", async () => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: vi.fn().mockRejectedValue(new Error("denied")) },
      configurable: true,
    });
    await expect(copyText("abc")).resolves.toBe(false);
  });
  it("returns false when the clipboard API is missing", async () => {
    Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true });
    await expect(copyText("abc")).resolves.toBe(false);
  });
});
