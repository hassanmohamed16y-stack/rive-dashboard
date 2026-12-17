import { describe, expect, it } from "vitest";
import { guessDeviceLabel, urlBase64ToUint8Array } from "./push";
import { minutesToTime, timeToMinutes } from "../utils/timeOfDay";

describe("push helpers", () => {
  it("decodes a base64url VAPID key", () => {
    const bytes = urlBase64ToUint8Array("AQID_-8");
    expect(Array.from(bytes)).toEqual([1, 2, 3, 255, 239]);
  });

  it("names devices from the user agent", () => {
    expect(
      guessDeviceLabel("Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36"),
    ).toBe("Chrome - Android");
    expect(
      guessDeviceLabel(
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36 Edg/131.0",
      ),
    ).toBe("Edge - Windows");
    expect(
      guessDeviceLabel(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Safari/604.1",
      ),
    ).toBe("Safari - iPhone");
  });

  it("converts quiet-hour times", () => {
    expect(minutesToTime(23 * 60 + 5)).toBe("23:05");
    expect(minutesToTime(null)).toBe("");
    expect(timeToMinutes("08:30")).toBe(510);
    expect(timeToMinutes("25:00")).toBeNull();
    expect(timeToMinutes("bad")).toBeNull();
  });
});
