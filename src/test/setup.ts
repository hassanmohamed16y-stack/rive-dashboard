import "@testing-library/jest-dom";
import { afterAll, vi } from "vitest";
import { configure } from "@testing-library/react";
import i18n from "../i18n/i18n";

// Slow CI runners made the default 1s waitFor flaky; give async queries more room
configure({ asyncUtilTimeout: 4000 });

// الاختبارات تعمل بالعربية افتراضياً
void i18n.changeLanguage("ar");

// Mock window.matchMedia
Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: vi.fn().mockImplementation((query) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
});

// Mock window.scrollTo
Object.defineProperty(window, "scrollTo", {
  writable: true,
  value: vi.fn(),
});

// A page can still log (console.error from a late API mock) right after its last test.
// Give those pending logs a moment to reach the runner before the worker closes, so the
// run does not end with "Closing rpc while onUserConsoleLog was pending".
afterAll(async () => {
  await new Promise((resolve) => setTimeout(resolve, 50));
});
