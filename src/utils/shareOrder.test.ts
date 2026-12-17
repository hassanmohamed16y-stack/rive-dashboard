import { afterEach, describe, expect, it, vi } from "vitest";
import { shareText } from "./shareOrder";

const setNav = (props: Record<string, unknown>) => {
  for (const [k, v] of Object.entries(props)) Object.defineProperty(navigator, k, { value: v, configurable: true });
};

describe("shareText", () => {
  afterEach(() => {
    setNav({ share: undefined, clipboard: undefined });
    vi.restoreAllMocks();
  });

  it("uses the share sheet when available and passes title + text", async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    setNav({ share });
    await expect(shareText("Order #1", "details")).resolves.toBe("shared");
    expect(share).toHaveBeenCalledWith({ title: "Order #1", text: "details" });
  });

  it("falls back to the clipboard when sharing is unsupported", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    setNav({ share: undefined, clipboard: { writeText } });
    await expect(shareText("t", "body")).resolves.toBe("copied");
    expect(writeText).toHaveBeenCalledWith("body");
  });

  it('reports "failed" when the person cancels the share sheet', async () => {
    setNav({ share: vi.fn().mockRejectedValue(new globalThis.DOMException("cancel", "AbortError")) });
    await expect(shareText("t", "b")).resolves.toBe("failed");
  });

  it('reports "failed" when the clipboard is blocked or missing, never throws', async () => {
    setNav({ share: undefined, clipboard: { writeText: vi.fn().mockRejectedValue(new Error("denied")) } });
    await expect(shareText("t", "b")).resolves.toBe("failed");
    setNav({ share: undefined, clipboard: undefined });
    await expect(shareText("t", "b")).resolves.toBe("failed");
  });
});
