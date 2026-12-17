/** App text size (per device). */
export type FontSize = "small" | "normal" | "large";
const KEY = "rive_admin_font_size";
const PX: Record<FontSize, string> = { small: "14px", normal: "16px", large: "18px" };

export function getFontSize(): FontSize {
  try {
    const v = localStorage.getItem(KEY);
    return v === "small" || v === "large" ? v : "normal";
  } catch {
    return "normal";
  }
}

export function applyFontSize(size: FontSize = getFontSize()): void {
  document.documentElement.style.fontSize = PX[size];
}

export function setFontSize(size: FontSize): void {
  try {
    localStorage.setItem(KEY, size);
  } catch {
    /* keeps working for this visit */
  }
  applyFontSize(size);
}
