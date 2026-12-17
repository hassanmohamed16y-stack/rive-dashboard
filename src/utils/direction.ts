export type Direction = "up" | "down" | "flat" | "none";

export const directionOf = (changePct: number | null): Direction =>
  changePct === null || !Number.isFinite(changePct) ? "none" : changePct > 0 ? "up" : changePct < 0 ? "down" : "flat";
