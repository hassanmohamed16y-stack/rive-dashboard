import { describe, it, expect } from "vitest";
import { getTrackingUrl } from "./shipping";

describe("shipping - getTrackingUrl", () => {
  it("should generate valid HTTPS tracking URLs for standard carriers", () => {
    expect(getTrackingUrl("123456789", "aramex")).toBe(
      "https://www.aramex.com/track/results?mode=0&ShipmentNumber=123456789",
    );
    expect(getTrackingUrl("DHL9988", "dhl")).toBe("https://www.dhl.com/en/express/tracking.html?AWB=DHL9988");
    expect(getTrackingUrl("FX-1234", "fedex")).toBe("https://www.fedex.com/fedextrack/?trknbr=FX-1234");
  });

  it("should reject dangerous protocols and JavaScript injection attempts", () => {
    expect(getTrackingUrl("javascript:alert(1)", "other")).toBeNull();
    expect(getTrackingUrl("javascript:alert(document.cookie)", "aramex")).toBeNull();
    expect(getTrackingUrl("data:text/html,<script>alert(1)</script>", "dhl")).toBeNull();
    expect(getTrackingUrl("vbscript:msgbox(1)", "fedex")).toBeNull();
  });

  it("should reject tracking numbers containing unsafe special characters or HTML tags", () => {
    expect(getTrackingUrl('<script>alert("xss")</script>', "other")).toBeNull();
    expect(getTrackingUrl('1234" onmouseover="alert(1)', "bosta")).toBeNull();
    expect(getTrackingUrl("1234' OR '1'='1", "smsa")).toBeNull();
  });

  it("should handle null, empty, or whitespace-only inputs gracefully", () => {
    expect(getTrackingUrl("", "aramex")).toBeNull();
    expect(getTrackingUrl("   ", "other")).toBeNull();
    expect(getTrackingUrl(undefined, "other")).toBeNull();
  });
});
