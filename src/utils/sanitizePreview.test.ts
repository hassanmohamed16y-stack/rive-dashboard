import { describe, it, expect } from "vitest";
import DOMPurify from "dompurify";

describe("static page preview sanitizing", () => {
  it("strips scripts and event handlers but keeps normal markup", () => {
    const out = DOMPurify.sanitize('<p onclick="x()">مرحبا</p><script>alert(1)</script><img src=x onerror=alert(1)>');
    expect(out).toContain("<p>مرحبا</p>");
    expect(out).not.toMatch(/script|onclick|onerror/i);
  });
});
