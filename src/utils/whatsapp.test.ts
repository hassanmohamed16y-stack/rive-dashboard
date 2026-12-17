import { describe, expect, it } from "vitest";
import { toWhatsAppNumber, whatsAppLink } from "./whatsapp";

describe("whatsapp links", () => {
  it("normalizes Egyptian numbers", () => {
    expect(toWhatsAppNumber("01012345678")).toBe("201012345678");
    expect(toWhatsAppNumber("+20 101 234 5678")).toBe("201012345678");
    expect(toWhatsAppNumber("00201012345678")).toBe("201012345678");
    expect(toWhatsAppNumber("1012345678")).toBe("201012345678");
    expect(toWhatsAppNumber("123")).toBeNull();
    expect(toWhatsAppNumber(null)).toBeNull();
  });

  it("builds a wa.me link with an optional message", () => {
    expect(whatsAppLink("01012345678")).toBe("https://wa.me/201012345678");
    expect(whatsAppLink("01012345678", "أهلًا")).toBe(`https://wa.me/201012345678?text=${encodeURIComponent("أهلًا")}`);
  });
});
