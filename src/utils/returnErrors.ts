import axios from "axios";
import { RETURN_NOTE_MAX, RETURN_NOTE_MIN } from "../api/returnsApi";
import { tr } from "../i18n/tr";
import { getApiErrorMessage } from "./apiUtils";

/**
 * Every RETURN_* code the backend (src/returns/returns.service.ts) can send, and the translation that
 * replaces its English text. Only codes checked against the backend are listed; any other error keeps
 * the generic handling (server text or the fallback), so an unknown code is never guessed.
 */
export const RETURN_ERROR_CODES = [
  "RETURN_ALREADY_OPEN",
  "RETURN_CHANGED",
  "RETURN_INSPECTION_NOT_PASSED",
  "RETURN_INSPECTION_RESULT_REQUIRED",
  "RETURN_INVALID_TRANSITION",
  "RETURN_NOTE_REQUIRED",
  "RETURN_NOT_FOUND",
  "RETURN_ORDER_NOT_RETURNABLE",
  "RETURN_REFUND_IN_PROGRESS",
  "RETURN_USE_DECISION_ENDPOINT",
] as const;

const KNOWN = new Set<string>(RETURN_ERROR_CODES);

/** The RETURN_* code of an API error, when it is one this screen knows. */
export const returnErrorCode = (err: unknown): string | undefined => {
  if (!axios.isAxiosError(err)) return undefined;
  const code = (err.response?.data as { code?: unknown } | undefined)?.code;
  return typeof code === "string" && KNOWN.has(code) ? code : undefined;
};

/** A translated message for a known return error; otherwise the usual API error message. */
export const getReturnErrorMessage = (err: unknown, fallback: string): string => {
  const code = returnErrorCode(err);
  if (code) return tr(`appReturns.errors.${code}`, { v0: RETURN_NOTE_MIN, v1: RETURN_NOTE_MAX });
  return getApiErrorMessage(err, fallback);
};
