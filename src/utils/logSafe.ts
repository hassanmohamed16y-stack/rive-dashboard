/**
 * P3-6 / P2d-17: an Axios error carries the whole request (`config.headers.Authorization`,
 * `config.data` with customer details, cookies). Logging the object puts all of that in the
 * console (and in any error-collector that hooks it). Log only what helps debugging.
 */
export function logSafe(err: unknown): unknown {
  if (err === null || typeof err !== "object") return err;
  const e = err as {
    name?: unknown;
    message?: unknown;
    code?: unknown;
    response?: { status?: unknown };
  };
  const out: Record<string, unknown> = {};
  if (typeof e.name === "string") out.name = e.name;
  if (typeof e.message === "string") out.message = e.message;
  if (typeof e.code === "string") out.code = e.code;
  if (e.response && typeof e.response.status === "number") out.status = e.response.status;
  return out;
}
